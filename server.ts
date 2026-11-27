import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import express, { type Request, type Response, type NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { build as viteBuild, createServer as createViteServer } from 'vite';
import { db, initializeDatabase } from './server/db.ts';
import {
  clearSessionCookie,
  createSession,
  extractSessionToken,
  hashPassword,
  hashToken,
  requireAuth,
  requireRole,
  revokeAllUserSessions,
  revokeSession,
  setSessionCookie,
  verifyPassword,
  type AuthRequest,
} from './server/auth.ts';
import { citizenRouter } from './server/citizenRoutes.ts';
import { officerRouter } from './server/officerRoutes.ts';
import { adminRouter } from './server/adminRoutes.ts';
import { UPLOAD_DIR } from './server/uploads.ts';

initializeDatabase();

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;

// Top-level body & cookie parsing middleware mounted strictly before any route handlers
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// Security headers compatible with iframe preview
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim().slice(0, maxLength);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  try {
    const row = db.prepare('SELECT COUNT(*) AS departments FROM departments').get() as { departments: number };
    res.json({ status: 'ok', database: 'connected', departments: row.departments });
  } catch (err) {
    console.error('Health check failed:', err);
    res.status(500).json({ status: 'error', error: 'Database unavailable' });
  }
});

// Live public landing statistics derived from actual SQL rows
app.get('/api/public/stats', (_req: Request, res: Response) => {
  try {
    const totals = db
      .prepare(`
        SELECT
          COUNT(*) AS totalComplaints,
          SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS resolvedComplaints,
          SUM(CASE WHEN status IN ('ASSIGNED', 'IN_PROGRESS') THEN 1 ELSE 0 END) AS inProgressComplaints,
          SUM(CASE WHEN status IN ('SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'REOPENED') THEN 1 ELSE 0 END) AS pendingComplaints
        FROM complaints
      `)
      .get() as {
        totalComplaints: number;
        resolvedComplaints: number | null;
        inProgressComplaints: number | null;
        pendingComplaints: number | null;
      };

    const deptCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM departments WHERE active = 1')
      .get() as { cnt: number };

    const officerCount = db
      .prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'OFFICER' AND active = 1")
      .get() as { cnt: number };

    const avgResolution = db
      .prepare(`
        SELECT AVG((julianday(updated_at) - julianday(submitted_at)) * 24.0) AS avgHours
        FROM complaints
        WHERE status IN ('RESOLVED', 'CLOSED')
      `)
      .get() as { avgHours: number | null };

    const categoryRows = db
      .prepare(`
        SELECT category, COUNT(*) AS count
        FROM complaints
        GROUP BY category
        ORDER BY count DESC
      `)
      .all() as Array<{ category: string; count: number }>;

    const total = totals.totalComplaints || 0;
    const resolved = totals.resolvedComplaints || 0;
    const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;

    res.json({
      totalComplaints: total,
      resolvedComplaints: resolved,
      inProgressComplaints: totals.inProgressComplaints || 0,
      pendingComplaints: totals.pendingComplaints || 0,
      activeDepartments: deptCount.cnt || 0,
      activeOfficers: officerCount.cnt || 0,
      resolutionRate,
      avgResolutionHours: avgResolution.avgHours ? Math.round(avgResolution.avgHours) : 0,
      categoryBreakdown: categoryRows,
    });
  } catch (err) {
    console.error('Failed to fetch public stats:', err);
    res.status(500).json({ error: 'Unable to compute platform statistics.' });
  }
});

// Active municipal departments & live complaint counters
app.get('/api/public/departments', (_req: Request, res: Response) => {
  try {
    const rows = db
      .prepare(`
        SELECT
          d.id,
          d.department_name AS departmentName,
          d.description,
          d.contact_email AS contactEmail,
          COUNT(c.id) AS totalCases,
          SUM(CASE WHEN c.status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS resolvedCases
        FROM departments d
        LEFT JOIN complaints c ON c.department_id = d.id
        WHERE d.active = 1
        GROUP BY d.id
        ORDER BY d.id ASC
      `)
      .all();

    res.json({ departments: rows });
  } catch (err) {
    console.error('Failed to fetch departments:', err);
    res.status(500).json({ error: 'Unable to load departments.' });
  }
});

// Public complaint tracking by unique complaint number (strictly PII-redacted)
app.get('/api/public/track/:complaintNumber', (req: Request, res: Response) => {
  try {
    const rawNumber = typeof req.params.complaintNumber === 'string' ? req.params.complaintNumber : '';
    const complaintNumber = rawNumber.trim().toUpperCase();

    if (!/^CS-\d{4}-\d{3,6}$/.test(complaintNumber)) {
      res.status(400).json({
        error: 'Enter a valid Complaint ID in the format CS-YYYY-NNNNN (e.g., CS-2026-00101).',
      });
      return;
    }

    const complaint = db
      .prepare(`
        SELECT
          c.id,
          c.complaint_number AS complaintNumber,
          c.title,
          c.category,
          c.area,
          c.city,
          c.priority,
          c.status,
          c.is_demo AS isDemo,
          c.submitted_at AS submittedAt,
          c.updated_at AS updatedAt,
          d.department_name AS departmentName
        FROM complaints c
        LEFT JOIN departments d ON d.id = c.department_id
        WHERE c.complaint_number = ?
      `)
      .get(complaintNumber) as Record<string, unknown> | undefined;

    if (!complaint) {
      res.status(404).json({ error: `No complaint record found for ID ${complaintNumber}.` });
      return;
    }

    const timeline = db
      .prepare(`
        SELECT
          cu.id,
          cu.old_status AS oldStatus,
          cu.new_status AS newStatus,
          cu.remarks,
          cu.created_at AS createdAt,
          u.role AS updatedByRole
        FROM complaint_updates cu
        JOIN users u ON u.id = cu.updated_by
        WHERE cu.complaint_id = ?
        ORDER BY cu.created_at ASC, cu.id ASC
      `)
      .all(Number(complaint.id));

    res.json({
      complaint: {
        complaintNumber: complaint.complaintNumber,
        title: complaint.title,
        category: complaint.category,
        area: complaint.area,
        city: complaint.city,
        priority: complaint.priority,
        status: complaint.status,
        departmentName: complaint.departmentName || 'Pending Department Triage',
        isDemo: Boolean(complaint.isDemo),
        submittedAt: complaint.submittedAt,
        updatedAt: complaint.updatedAt,
      },
      timeline,
    });
  } catch (err) {
    console.error('Complaint tracking error:', err);
    res.status(500).json({ error: 'Unable to retrieve complaint tracking details.' });
  }
});

// Public contact / general inquiry submission persisted to messages table
app.post('/api/public/contact', (req: Request, res: Response) => {
  try {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const fullName = sanitizeText(body.fullName, 120);
    const email = sanitizeText(body.email, 191).toLowerCase();
    const subject = sanitizeText(body.subject, 180);
    const message = sanitizeText(body.message, 2000);

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please provide your full name (at least 2 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (subject.length < 4) {
      res.status(400).json({ error: 'Subject must be at least 4 characters long.' });
      return;
    }
    if (message.length < 10) {
      res.status(400).json({ error: 'Please enter a detailed inquiry (at least 10 characters).' });
      return;
    }

    let insertedId = 0;
    db.exec('BEGIN');
    try {
      const insertMsg = db.prepare(`
        INSERT INTO messages (
          complaint_id, sender_id, receiver_id, sender_name, sender_email,
          subject, message, message_type, read_status
        )
        VALUES (NULL, NULL, NULL, ?, ?, ?, ?, 'GENERAL_QUERY', 0)
      `);
      const result = insertMsg.run(fullName, email, subject, message);
      insertedId = Number(result.lastInsertRowid);

      db.prepare(`
        INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
        VALUES (NULL, 'PUBLIC_CONTACT_SUBMITTED', 'MESSAGE', ?, ?)
      `).run(insertedId, `Public inquiry submitted by ${fullName} (${email})`);

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    const referenceCode = `INQ-2026-${String(insertedId).padStart(5, '0')}`;
    res.status(201).json({
      success: true,
      referenceCode,
      message: 'Your inquiry has been saved for municipal administration review.',
    });
  } catch (err) {
    console.error('Failed to save public contact inquiry:', err);
    res.status(500).json({ error: 'Unable to save your inquiry right now. Please try again.' });
  }
});

// ============================================================================
// PHASE 2: AUTHENTICATION & ROLE-BASED ACCESS CONTROL
// ============================================================================

function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must include uppercase, lowercase, and at least one number.';
  }
  return null;
}

// 1. Citizen Registration (never permits ADMIN or OFFICER role creation)
app.post('/api/auth/register', async (req: Request, res: Response) => {
  try {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};

    if (typeof body.role === 'string' && body.role.toUpperCase() !== 'CITIZEN') {
      res.status(403).json({ error: 'Public registration is restricted to citizen accounts only.' });
      return;
    }

    const fullName = sanitizeText(body.fullName, 120);
    const email = sanitizeText(body.email, 191).toLowerCase();
    const mobileRaw = sanitizeText(body.mobile, 20);
    const mobile = mobileRaw.replace(/\D/g, '');
    const password = typeof body.password === 'string' ? body.password : '';
    const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';
    const address = sanitizeText(body.address, 255);
    const city = sanitizeText(body.city, 100);
    const pincode = sanitizeText(body.pincode, 12);

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (!/^\d{10,15}$/.test(mobile)) {
      res.status(400).json({ error: 'Mobile number must contain 10 to 15 digits.' });
      return;
    }
    const pwdError = validatePasswordStrength(password);
    if (pwdError) {
      res.status(400).json({ error: pwdError });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Password and Confirm Password do not match.' });
      return;
    }
    if (address.length < 5) {
      res.status(400).json({ error: 'Please provide a complete residential address.' });
      return;
    }
    if (city.length < 2) {
      res.status(400).json({ error: 'Please enter your city.' });
      return;
    }
    if (!/^\d{6}$/.test(pincode)) {
      res.status(400).json({ error: 'PIN code must be a valid 6-digit number.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
    if (existing) {
      res.status(409).json({ error: 'An account with this email address already exists.' });
      return;
    }

    const hashed = await hashPassword(password);
    let userId = 0;

    db.exec('BEGIN');
    try {
      const insert = db.prepare(`
        INSERT INTO users (full_name, email, mobile, password, role, department_id, address, city, pincode, active)
        VALUES (?, ?, ?, ?, 'CITIZEN', NULL, ?, ?, ?, 1)
      `);
      const result = insert.run(fullName, email, mobile, hashed, address, city, pincode);
      userId = Number(result.lastInsertRowid);

      db.prepare(`
        INSERT INTO notifications (user_id, title, message, notification_type, reference_id, read_status)
        VALUES (?, ?, ?, 'SYSTEM', NULL, 0)
      `).run(
        userId,
        'Welcome to CivicShield',
        'Your citizen account is active. You can track civic updates and manage your profile.'
      );

      db.prepare(`
        INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
        VALUES (?, 'CITIZEN_REGISTERED', 'USER', ?, ?)
      `).run(userId, userId, `Citizen registered: ${email}`);

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    const { rawToken } = createSession(userId);
    setSessionCookie(req, res, rawToken);

    const user = db
      .prepare(`
        SELECT
          id, full_name AS fullName, email, mobile, role, department_id AS departmentId,
          NULL AS departmentName, address, city, pincode, active, created_at AS createdAt
        FROM users WHERE id = ?
      `)
      .get(userId) as Record<string, unknown>;

    res.status(201).json({
      user: { ...user, active: Boolean(user.active) },
      sessionToken: rawToken,
      redirectTo: '/citizen/dashboard',
    });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Registration failed due to a server error.' });
  }
});

// 2. Login
app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const email = sanitizeText(body.email, 191).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Please enter both a valid email address and password.' });
      return;
    }

    const row = db
      .prepare(`
        SELECT
          u.id,
          u.full_name AS fullName,
          u.email,
          u.mobile,
          u.password,
          u.role,
          u.department_id AS departmentId,
          d.department_name AS departmentName,
          u.address,
          u.city,
          u.pincode,
          u.active,
          u.block_reason AS blockReason,
          u.created_at AS createdAt
        FROM users u
        LEFT JOIN departments d ON d.id = u.department_id
        WHERE u.email = ?
      `)
      .get(email) as
      | {
          id: number;
          fullName: string;
          email: string;
          mobile: string;
          password: string;
          role: 'CITIZEN' | 'OFFICER' | 'ADMIN';
          departmentId: number | null;
          departmentName: string | null;
          address: string | null;
          city: string | null;
          pincode: string | null;
          active: number;
          blockReason: string | null;
          createdAt: string;
        }
      | undefined;

    if (!row) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const valid = await verifyPassword(password, row.password);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (row.active !== 1) {
      res.status(403).json({
        error: row.blockReason
          ? `Account suspended: ${row.blockReason}`
          : 'This account is deactivated. Please contact administration.',
      });
      return;
    }

    const { rawToken } = createSession(row.id);
    setSessionCookie(req, res, rawToken);

    db.prepare(`
      INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
      VALUES (?, 'USER_LOGIN', 'USER', ?, ?)
    `).run(row.id, row.id, `Authenticated login (${row.role})`);

    const redirectTo =
      row.role === 'ADMIN'
        ? '/admin/dashboard'
        : row.role === 'OFFICER'
          ? '/officer/dashboard'
          : '/citizen/dashboard';

    res.json({
      user: {
        id: row.id,
        fullName: row.fullName,
        email: row.email,
        mobile: row.mobile,
        role: row.role,
        departmentId: row.departmentId,
        departmentName: row.departmentName,
        address: row.address,
        city: row.city,
        pincode: row.pincode,
        active: true,
        createdAt: row.createdAt,
      },
      sessionToken: rawToken,
      redirectTo,
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Unable to process login right now.' });
  }
});

// 3. Logout
app.post('/api/auth/logout', (req: AuthRequest, res: Response) => {
  try {
    const rawToken = extractSessionToken(req);
    if (rawToken) {
      const tokenHash = hashToken(rawToken);
      const sess = db
        .prepare('SELECT user_id AS userId FROM sessions WHERE token_hash = ?')
        .get(tokenHash) as { userId: number } | undefined;
      revokeSession(rawToken);
      if (sess?.userId) {
        db.prepare(`
          INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
          VALUES (?, 'USER_LOGOUT', 'USER', ?, 'User signed out')
        `).run(sess.userId, sess.userId);
      }
    }
    clearSessionCookie(req, res);
    res.json({ success: true });
  } catch (err) {
    console.error('Logout error:', err);
    clearSessionCookie(req, res);
    res.status(500).json({ error: 'Failed to clear session cleanly.' });
  }
});

// 4. Current Authenticated User
app.get('/api/auth/me', requireAuth, (req: AuthRequest, res: Response) => {
  res.json({ user: req.user });
});

// 5. Forgot Password (cryptographically signed token stored as SHA-256 hash; outbox log on server only)
app.post('/api/auth/forgot-password', (req: Request, res: Response) => {
  try {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const email = sanitizeText(body.email, 191).toLowerCase();

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid registered email address.' });
      return;
    }

    const user = db
      .prepare('SELECT id, email, active FROM users WHERE email = ?')
      .get(email) as { id: number; email: string; active: number } | undefined;

    if (user && user.active === 1) {
      const rawResetToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawResetToken);
      const expiryIso = new Date(Date.now() + 30 * 60 * 1000)
        .toISOString()
        .slice(0, 19)
        .replace('T', ' ');

      db.exec('BEGIN');
      try {
        db.prepare('UPDATE password_reset_tokens SET used = 1 WHERE user_id = ? AND used = 0').run(
          user.id
        );
        db.prepare(`
          INSERT INTO password_reset_tokens (user_id, token_hash, expiry_at, used)
          VALUES (?, ?, ?, 0)
        `).run(user.id, tokenHash, expiryIso);

        db.prepare(`
          INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
          VALUES (?, 'PASSWORD_RESET_REQUESTED', 'USER', ?, 'Issued 30-minute password reset token')
        `).run(user.id, user.id);
        db.exec('COMMIT');
      } catch (txErr) {
        db.exec('ROLLBACK');
        throw txErr;
      }

      // Server-side mail outbox log when SMTP is not configured (never returned in HTTP response)
      const outboxPath = path.resolve(process.cwd(), './data/mail-outbox.log');
      const logEntry = `[${new Date().toISOString()}] PASSWORD_RESET to=${user.email} token=${rawResetToken} expires=${expiryIso}\n`;
      fs.appendFileSync(outboxPath, logEntry, { mode: 0o600 });
    }

    // Generic non-enumerating response
    res.json({
      success: true,
      message:
        'If an active account matches that email address, a one-time password reset token has been generated (valid for 30 minutes).',
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

// 6. Complete Password Reset
app.post('/api/auth/reset-password', async (req: Request, res: Response) => {
  try {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

    if (token.length < 32) {
      res.status(400).json({ error: 'Invalid or malformed reset token.' });
      return;
    }
    const pwdError = validatePasswordStrength(newPassword);
    if (pwdError) {
      res.status(400).json({ error: pwdError });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New password and confirmation do not match.' });
      return;
    }

    const tokenHash = hashToken(token);
    const resetRow = db
      .prepare(`
        SELECT id, user_id AS userId
        FROM password_reset_tokens
        WHERE token_hash = ? AND used = 0 AND expiry_at > datetime('now')
      `)
      .get(tokenHash) as { id: number; userId: number } | undefined;

    if (!resetRow) {
      res.status(400).json({ error: 'Reset token is invalid or has expired.' });
      return;
    }

    const newHash = await hashPassword(newPassword);
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE users SET password = ? WHERE id = ?').run(newHash, resetRow.userId);
      db.prepare('UPDATE password_reset_tokens SET used = 1 WHERE id = ?').run(resetRow.id);
      revokeAllUserSessions(resetRow.userId);
      db.prepare(`
        INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
        VALUES (?, 'PASSWORD_RESET_COMPLETED', 'USER', ?, 'Password reset completed and active sessions revoked')
      `).run(resetRow.userId, resetRow.userId);
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({
      success: true,
      message: 'Your password has been updated. Please sign in with your new credentials.',
    });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Unable to reset password right now.' });
  }
});

// ============================================================================
// PROTECTED ATTACHMENT STREAMING (STRICTLY ROLE & OWNERSHIP GUARDED)
// ============================================================================

app.get('/api/attachments/:id', requireAuth, (req: AuthRequest, res: Response) => {
  try {
    const attachmentId = Number(req.params.id);
    if (!Number.isInteger(attachmentId) || attachmentId <= 0) {
      res.status(400).json({ error: 'Invalid attachment ID.' });
      return;
    }

    const record = db
      .prepare(`
        SELECT
          a.id,
          a.complaint_id AS complaintId,
          a.file_name AS fileName,
          a.file_path AS filePath,
          a.file_type AS fileType,
          c.citizen_id AS citizenId
        FROM attachments a
        JOIN complaints c ON c.id = a.complaint_id
        WHERE a.id = ?
      `)
      .get(attachmentId) as
      | {
          id: number;
          complaintId: number;
          fileName: string;
          filePath: string;
          fileType: string;
          citizenId: number;
        }
      | undefined;

    if (!record) {
      res.status(404).json({ error: 'Attachment not found.' });
      return;
    }

    const user = req.user!;
    let allowed = false;
    if (user.role === 'ADMIN') {
      allowed = true;
    } else if (user.role === 'CITIZEN' && record.citizenId === user.id) {
      allowed = true;
    } else if (user.role === 'OFFICER') {
      const assigned = db
        .prepare('SELECT id FROM assignments WHERE complaint_id = ? AND officer_id = ? AND active = 1')
        .get(record.complaintId, user.id);
      allowed = Boolean(assigned);
    }

    if (!allowed) {
      res.status(403).json({ error: 'Access denied to this attachment.' });
      return;
    }

    const safeFile = path.resolve(UPLOAD_DIR, path.basename(record.filePath));
    if (!safeFile.startsWith(`${UPLOAD_DIR}${path.sep}`) || !fs.existsSync(safeFile)) {
      res.status(404).json({ error: 'File unavailable on disk.' });
      return;
    }

    res.setHeader('Content-Type', record.fileType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${record.fileName.replace(/["\r\n]/g, '_')}"`
    );
    res.sendFile(safeFile);
  } catch (err) {
    console.error('Attachment download error:', err);
    res.status(500).json({ error: 'Unable to retrieve file.' });
  }
});

// ============================================================================
// PROTECTED ROLE PANELS & DASHBOARDS (RBAC ENFORCED ON SERVER)
// ============================================================================

app.use('/api/citizen', citizenRouter);
app.use('/api/officer', officerRouter);
app.use('/api/admin', adminRouter);

async function startServer(): Promise<void> {
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndex = path.join(distDir, 'index.html');
    if (!fs.existsSync(distIndex)) {
      console.log('[CivicShield] Building production frontend bundle into dist/...');
      await viteBuild();
    }
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(distIndex);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CivicShield server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
