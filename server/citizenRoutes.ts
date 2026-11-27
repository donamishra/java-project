import { Router, type Response } from 'express';
import { db } from './db.ts';
import {
  hashPassword,
  requireAuth,
  requireRole,
  revokeAllUserSessions,
  createSession,
  setSessionCookie,
  verifyPassword,
  type AuthRequest,
} from './auth.ts';
import { cleanupUploadedFiles, uploadMiddleware } from './uploads.ts';

export const citizenRouter = Router();

citizenRouter.use(requireAuth, requireRole('CITIZEN'));

const VALID_CATEGORIES = new Set([
  'Damaged roads and potholes',
  'Streetlights not working',
  'Garbage collection problems',
  'Water supply issues',
  'Water leakage',
  'Drainage and sewer problems',
  'Public property damage',
  'Pollution and cleanliness issues',
  'Other civic problems',
]);

const VALID_PRIORITIES = new Set(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim().slice(0, maxLength);
}

function notifyAllAdmins(title: string, message: string, type: string, referenceId: number | null): void {
  const admins = db
    .prepare("SELECT id FROM users WHERE role = 'ADMIN' AND active = 1")
    .all() as Array<{ id: number }>;
  const stmt = db.prepare(`
    INSERT INTO notifications (user_id, title, message, notification_type, reference_id, read_status)
    VALUES (?, ?, ?, ?, ?, 0)
  `);
  for (const admin of admins) {
    stmt.run(admin.id, title, message, type, referenceId);
  }
}

function notifyAssignedOfficer(
  complaintId: number,
  title: string,
  message: string,
  type: string
): void {
  const active = db
    .prepare('SELECT officer_id AS officerId FROM assignments WHERE complaint_id = ? AND active = 1')
    .get(complaintId) as { officerId: number } | undefined;
  if (!active) return;
  db.prepare(`
    INSERT INTO notifications (user_id, title, message, notification_type, reference_id, read_status)
    VALUES (?, ?, ?, ?, ?, 0)
  `).run(active.officerId, title, message, type, complaintId);
}

function generateUniqueComplaintNumber(): string {
  const year = new Date().getFullYear();
  const prefix = `CS-${year}-`;
  const row = db
    .prepare(
      `SELECT complaint_number AS num FROM complaints WHERE complaint_number LIKE ? ORDER BY id DESC LIMIT 1`
    )
    .get(`${prefix}%`) as { num: string } | undefined;

  let nextSeq = 101;
  if (row?.num) {
    const parts = row.num.split('-');
    const parsed = Number(parts[2]);
    if (Number.isFinite(parsed) && parsed >= 100) {
      nextSeq = parsed + 1;
    }
  }
  return `${prefix}${String(nextSeq).padStart(5, '0')}`;
}

function generateUniqueServiceRequestNumber(): string {
  const year = new Date().getFullYear();
  const prefix = `SR-${year}-`;
  const row = db
    .prepare(
      `SELECT request_number AS num FROM service_requests WHERE request_number LIKE ? ORDER BY id DESC LIMIT 1`
    )
    .get(`${prefix}%`) as { num: string } | undefined;

  let nextSeq = 101;
  if (row?.num) {
    const parts = row.num.split('-');
    const parsed = Number(parts[2]);
    if (Number.isFinite(parsed) && parsed >= 100) {
      nextSeq = parsed + 1;
    }
  }
  return `${prefix}${String(nextSeq).padStart(5, '0')}`;
}

// 1. Citizen Dashboard (KPIs + Status Chart breakdown + Recent Complaints + Notifications)
citizenRouter.get('/dashboard', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const summary = db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status IN ('SUBMITTED', 'UNDER_REVIEW', 'VERIFIED') THEN 1 ELSE 0 END) AS pending,
          SUM(CASE WHEN status IN ('ASSIGNED', 'IN_PROGRESS') THEN 1 ELSE 0 END) AS inProgress,
          SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS resolved,
          SUM(CASE WHEN status = 'REOPENED' THEN 1 ELSE 0 END) AS reopened
        FROM complaints
        WHERE citizen_id = ?
      `)
      .get(userId) as Record<string, number | null>;

    const statusBreakdown = db
      .prepare(`
        SELECT status, COUNT(*) AS count
        FROM complaints
        WHERE citizen_id = ?
        GROUP BY status
        ORDER BY count DESC
      `)
      .all(userId) as Array<{ status: string; count: number }>;

    const recentComplaints = db
      .prepare(`
        SELECT
          c.id,
          c.complaint_number AS complaintNumber,
          c.title,
          c.category,
          c.priority,
          c.status,
          c.location,
          c.submitted_at AS submittedAt,
          d.department_name AS departmentName
        FROM complaints c
        LEFT JOIN departments d ON d.id = c.department_id
        WHERE c.citizen_id = ?
        ORDER BY c.submitted_at DESC, c.id DESC
        LIMIT 6
      `)
      .all(userId);

    const notifications = db
      .prepare(`
        SELECT id, title, message, notification_type AS notificationType, reference_id AS referenceId, read_status AS readStatus, created_at AS createdAt
        FROM notifications
        WHERE user_id = ?
        ORDER BY created_at DESC, id DESC
        LIMIT 6
      `)
      .all(userId);

    const unreadNotifications = db
      .prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND read_status = 0')
      .get(userId) as { cnt: number };

    res.json({
      summary: {
        total: summary.total || 0,
        pending: summary.pending || 0,
        inProgress: summary.inProgress || 0,
        resolved: summary.resolved || 0,
        reopened: summary.reopened || 0,
        unreadNotifications: unreadNotifications.cnt || 0,
      },
      statusBreakdown,
      recentComplaints,
      notifications,
    });
  } catch (err) {
    console.error('Citizen dashboard error:', err);
    res.status(500).json({ error: 'Unable to load citizen dashboard.' });
  }
});

// 2. My Complaints (Search, Filters, Sorting)
citizenRouter.get('/complaints', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const search = sanitizeText(req.query.search, 120).toLowerCase();
    const category = sanitizeText(req.query.category, 80);
    const status = sanitizeText(req.query.status, 32).toUpperCase();
    const priority = sanitizeText(req.query.priority, 16).toUpperCase();
    const sort = sanitizeText(req.query.sort, 20);

    const conditions: string[] = ['c.citizen_id = ?'];
    const params: Array<string | number> = [userId];

    if (search) {
      conditions.push(
        '(LOWER(c.complaint_number) LIKE ? OR LOWER(c.title) LIKE ? OR LOWER(c.location) LIKE ? OR LOWER(COALESCE(c.area, \'\')) LIKE ?)'
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern);
    }
    if (category && category !== 'ALL') {
      conditions.push('c.category = ?');
      params.push(category);
    }
    if (status && status !== 'ALL') {
      conditions.push('c.status = ?');
      params.push(status);
    }
    if (priority && priority !== 'ALL') {
      conditions.push('c.priority = ?');
      params.push(priority);
    }

    let orderBy = 'c.submitted_at DESC, c.id DESC';
    if (sort === 'oldest') {
      orderBy = 'c.submitted_at ASC, c.id ASC';
    } else if (sort === 'priority') {
      orderBy =
        "CASE c.priority WHEN 'URGENT' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END ASC, c.submitted_at DESC";
    }

    const complaints = db
      .prepare(`
        SELECT
          c.id,
          c.complaint_number AS complaintNumber,
          c.title,
          c.category,
          c.location,
          c.city,
          c.area,
          c.pincode,
          c.priority,
          c.status,
          c.submitted_at AS submittedAt,
          c.updated_at AS updatedAt,
          d.department_name AS departmentName
        FROM complaints c
        LEFT JOIN departments d ON d.id = c.department_id
        WHERE ${conditions.join(' AND ')}
        ORDER BY ${orderBy}
      `)
      .all(...params);

    res.json({ complaints });
  } catch (err) {
    console.error('List citizen complaints error:', err);
    res.status(500).json({ error: 'Unable to load your complaints.' });
  }
});

// 3. Submit New Complaint (with multipart images + supporting docs)
citizenRouter.post(
  '/complaints',
  (req, res, next) => {
    uploadMiddleware.fields([
      { name: 'images', maxCount: 4 },
      { name: 'documents', maxCount: 2 },
    ])(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Invalid file upload.';
        res.status(400).json({ error: message });
        return;
      }
      next();
    });
  },
  (req: AuthRequest, res: Response) => {
    const fileMap = (req.files || {}) as Record<string, Express.Multer.File[]>;
    const imageFiles = fileMap.images || [];
    const docFiles = fileMap.documents || [];
    const allFiles = [...imageFiles, ...docFiles];

    try {
      const userId = req.user!.id;
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};

      const title = sanitizeText(body.title, 180);
      const category = sanitizeText(body.category, 80);
      const description = sanitizeText(body.description, 4000);
      const location = sanitizeText(body.location, 255);
      const city = sanitizeText(body.city, 100);
      const area = sanitizeText(body.area, 120);
      const pincode = sanitizeText(body.pincode, 12);
      const priorityInput = sanitizeText(body.priority, 16).toUpperCase() || 'MEDIUM';
      const priority = VALID_PRIORITIES.has(priorityInput) ? priorityInput : 'MEDIUM';
      const contactInfo = sanitizeText(body.contactInfo, 120) || req.user!.mobile;

      const latRaw = body.latitude !== undefined && body.latitude !== '' ? Number(body.latitude) : null;
      const lngRaw = body.longitude !== undefined && body.longitude !== '' ? Number(body.longitude) : null;
      const latitude = latRaw !== null && Number.isFinite(latRaw) && latRaw >= -90 && latRaw <= 90 ? latRaw : null;
      const longitude = lngRaw !== null && Number.isFinite(lngRaw) && lngRaw >= -180 && lngRaw <= 180 ? lngRaw : null;

      if (title.length < 5) {
        cleanupUploadedFiles(allFiles);
        res.status(400).json({ error: 'Complaint title must be at least 5 characters.' });
        return;
      }
      if (!VALID_CATEGORIES.has(category)) {
        cleanupUploadedFiles(allFiles);
        res.status(400).json({ error: 'Please select a valid complaint category.' });
        return;
      }
      if (description.length < 15) {
        cleanupUploadedFiles(allFiles);
        res.status(400).json({ error: 'Please provide a detailed description (at least 15 characters).' });
        return;
      }
      if (location.length < 4) {
        cleanupUploadedFiles(allFiles);
        res.status(400).json({ error: 'Please provide the street address or landmark.' });
        return;
      }
      if (city.length < 2 || area.length < 2) {
        cleanupUploadedFiles(allFiles);
        res.status(400).json({ error: 'Please specify both city and area/locality.' });
        return;
      }
      if (!/^\d{6}$/.test(pincode)) {
        cleanupUploadedFiles(allFiles);
        res.status(400).json({ error: 'PIN code must be a valid 6-digit number.' });
        return;
      }

      let complaintId = 0;
      let complaintNumber = '';

      db.exec('BEGIN');
      try {
        complaintNumber = generateUniqueComplaintNumber();

        const insertComplaint = db.prepare(`
          INSERT INTO complaints (
            complaint_number, citizen_id, department_id, title, category, description,
            location, contact_info, city, area, pincode, latitude, longitude, priority, status, is_demo
          )
          VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SUBMITTED', 0)
        `);
        const result = insertComplaint.run(
          complaintNumber,
          userId,
          title,
          category,
          description,
          location,
          contactInfo,
          city,
          area,
          pincode,
          latitude,
          longitude,
          priority
        );
        complaintId = Number(result.lastInsertRowid);

        db.prepare(`
          INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
          VALUES (?, ?, NULL, 'SUBMITTED', ?)
        `).run(
          complaintId,
          userId,
          `Complaint submitted by citizen (${allFiles.length} attachment${allFiles.length === 1 ? '' : 's'}).`
        );

        const insertAtt = db.prepare(`
          INSERT INTO attachments (complaint_id, uploaded_by, file_name, file_path, file_type, file_role)
          VALUES (?, ?, ?, ?, ?, ?)
        `);

        for (const f of imageFiles) {
          insertAtt.run(complaintId, userId, sanitizeText(f.originalname, 200), f.filename, f.mimetype, 'EVIDENCE');
        }
        for (const f of docFiles) {
          insertAtt.run(complaintId, userId, sanitizeText(f.originalname, 200), f.filename, f.mimetype, 'DOCUMENT');
        }

        db.prepare(`
          INSERT INTO notifications (user_id, title, message, notification_type, reference_id, read_status)
          VALUES (?, ?, ?, 'COMPLAINT_SUBMITTED', ?, 0)
        `).run(
          userId,
          `Complaint ${complaintNumber} Submitted`,
          `Your complaint "${title}" has been registered and queued for administrative review.`,
          complaintId
        );

        notifyAllAdmins(
          `New Complaint ${complaintNumber}`,
          `${req.user!.fullName} submitted "${title}" (${category}, Priority: ${priority}).`,
          'NEW_COMPLAINT',
          complaintId
        );

        db.prepare(`
          INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
          VALUES (?, 'COMPLAINT_SUBMITTED', 'COMPLAINT', ?, ?)
        `).run(userId, complaintId, `Submitted ${complaintNumber} (${category})`);

        db.exec('COMMIT');
      } catch (txErr) {
        db.exec('ROLLBACK');
        cleanupUploadedFiles(allFiles);
        throw txErr;
      }

      res.status(201).json({
        success: true,
        complaintId,
        complaintNumber,
        status: 'SUBMITTED',
      });
    } catch (err) {
      cleanupUploadedFiles(allFiles);
      console.error('Submit complaint error:', err);
      res.status(500).json({ error: 'Failed to submit complaint. Your inputs were not lost—please retry.' });
    }
  }
);

// 4. Complaint Full Details + Timeline + Attachments + Messages + Feedback
citizenRouter.get('/complaints/:id', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const complaintId = Number(req.params.id);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
      res.status(400).json({ error: 'Invalid complaint ID.' });
      return;
    }

    const complaint = db
      .prepare(`
        SELECT
          c.id,
          c.complaint_number AS complaintNumber,
          c.citizen_id AS citizenId,
          c.department_id AS departmentId,
          d.department_name AS departmentName,
          c.title,
          c.category,
          c.description,
          c.location,
          c.contact_info AS contactInfo,
          c.city,
          c.area,
          c.pincode,
          c.latitude,
          c.longitude,
          c.priority,
          c.status,
          c.rejection_reason AS rejectionReason,
          c.submitted_at AS submittedAt,
          c.updated_at AS updatedAt,
          off.full_name AS assignedOfficerName
        FROM complaints c
        LEFT JOIN departments d ON d.id = c.department_id
        LEFT JOIN assignments a ON a.complaint_id = c.id AND a.active = 1
        LEFT JOIN users off ON off.id = a.officer_id
        WHERE c.id = ? AND c.citizen_id = ?
      `)
      .get(complaintId, userId) as Record<string, unknown> | undefined;

    if (!complaint) {
      res.status(404).json({ error: 'Complaint not found or access denied.' });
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
          u.full_name AS updatedByName,
          u.role AS updatedByRole
        FROM complaint_updates cu
        JOIN users u ON u.id = cu.updated_by
        WHERE cu.complaint_id = ?
        ORDER BY cu.created_at ASC, cu.id ASC
      `)
      .all(complaintId);

    const attachments = db
      .prepare(`
        SELECT
          a.id,
          a.file_name AS fileName,
          a.file_type AS fileType,
          a.file_role AS fileRole,
          a.uploaded_at AS uploadedAt,
          u.role AS uploadedByRole
        FROM attachments a
        JOIN users u ON u.id = a.uploaded_by
        WHERE a.complaint_id = ?
        ORDER BY a.uploaded_at ASC
      `)
      .all(complaintId);

    const messages = db
      .prepare(`
        SELECT
          m.id,
          m.sender_id AS senderId,
          COALESCE(u.full_name, m.sender_name, 'Administration') AS senderName,
          COALESCE(u.role, 'ADMIN') AS senderRole,
          m.subject,
          m.message,
          m.message_type AS messageType,
          m.created_at AS createdAt
        FROM messages m
        LEFT JOIN users u ON u.id = m.sender_id
        WHERE m.complaint_id = ?
        ORDER BY m.created_at ASC, m.id ASC
      `)
      .all(complaintId);

    const feedback = db
      .prepare(`
        SELECT id, rating, comments, created_at AS createdAt
        FROM feedback
        WHERE complaint_id = ? AND citizen_id = ?
      `)
      .get(complaintId, userId);

    res.json({
      complaint,
      timeline,
      attachments,
      messages,
      feedback: feedback || null,
    });
  } catch (err) {
    console.error('Complaint details error:', err);
    res.status(500).json({ error: 'Unable to load complaint details.' });
  }
});

// 5. Send message / additional information on a complaint
citizenRouter.post('/complaints/:id/messages', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const complaintId = Number(req.params.id);
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const subject = sanitizeText(body.subject, 180) || 'Citizen Follow-up';
    const message = sanitizeText(body.message, 2500);
    const messageType =
      body.messageType === 'ADDITIONAL_INFO' ? 'ADDITIONAL_INFO' : 'COMPLAINT_MESSAGE';

    if (!Number.isInteger(complaintId) || complaintId <= 0) {
      res.status(400).json({ error: 'Invalid complaint ID.' });
      return;
    }
    if (message.length < 3) {
      res.status(400).json({ error: 'Please enter a message before sending.' });
      return;
    }

    const complaint = db
      .prepare('SELECT id, complaint_number AS complaintNumber FROM complaints WHERE id = ? AND citizen_id = ?')
      .get(complaintId, userId) as { id: number; complaintNumber: string } | undefined;

    if (!complaint) {
      res.status(404).json({ error: 'Complaint not found or access denied.' });
      return;
    }

    db.exec('BEGIN');
    try {
      const msgRes = db
        .prepare(`
          INSERT INTO messages (
            complaint_id, sender_id, receiver_id, sender_name, sender_email,
            subject, message, message_type, read_status
          )
          VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 0)
        `)
        .run(
          complaintId,
          userId,
          req.user!.fullName,
          req.user!.email,
          subject,
          message,
          messageType
        );

      notifyAllAdmins(
        `Message on ${complaint.complaintNumber}`,
        `${req.user!.fullName} sent ${messageType === 'ADDITIONAL_INFO' ? 'additional info' : 'a message'}: "${subject}".`,
        'CITIZEN_MESSAGE',
        complaintId
      );

      db.prepare(`
        INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
        VALUES (?, 'CITIZEN_MESSAGE_SENT', 'MESSAGE', ?, ?)
      `).run(userId, Number(msgRes.lastInsertRowid), `Sent ${messageType} on ${complaint.complaintNumber}`);

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.status(201).json({ success: true });
  } catch (err) {
    console.error('Send complaint message error:', err);
    res.status(500).json({ error: 'Unable to send message.' });
  }
});

// 6. Upload additional evidence to existing complaint
citizenRouter.post(
  '/complaints/:id/evidence',
  (req, res, next) => {
    uploadMiddleware.array('files', 4)(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Invalid evidence upload.';
        res.status(400).json({ error: message });
        return;
      }
      next();
    });
  },
  (req: AuthRequest, res: Response) => {
    const files = (req.files || []) as Express.Multer.File[];
    try {
      const userId = req.user!.id;
      const complaintId = Number(req.params.id);
      const note = sanitizeText(req.body?.note, 500) || 'Uploaded additional supporting evidence.';

      if (!Number.isInteger(complaintId) || complaintId <= 0) {
        cleanupUploadedFiles(files);
        res.status(400).json({ error: 'Invalid complaint ID.' });
        return;
      }
      if (files.length === 0) {
        res.status(400).json({ error: 'Please select at least one image or document to upload.' });
        return;
      }

      const complaint = db
        .prepare('SELECT id, complaint_number AS complaintNumber FROM complaints WHERE id = ? AND citizen_id = ?')
        .get(complaintId, userId) as { id: number; complaintNumber: string } | undefined;

      if (!complaint) {
        cleanupUploadedFiles(files);
        res.status(404).json({ error: 'Complaint not found or access denied.' });
        return;
      }

      db.exec('BEGIN');
      try {
        const insertAtt = db.prepare(`
          INSERT INTO attachments (complaint_id, uploaded_by, file_name, file_path, file_type, file_role)
          VALUES (?, ?, ?, ?, ?, ?)
        `);

        for (const f of files) {
          const role = f.mimetype.startsWith('image/') ? 'EVIDENCE' : 'DOCUMENT';
          insertAtt.run(complaintId, userId, sanitizeText(f.originalname, 200), f.filename, f.mimetype, role);
        }

        db.prepare(`
          INSERT INTO messages (
            complaint_id, sender_id, receiver_id, sender_name, sender_email,
            subject, message, message_type, read_status
          )
          VALUES (?, ?, NULL, ?, ?, ?, ?, 'ADDITIONAL_INFO', 0)
        `).run(
          complaintId,
          userId,
          req.user!.fullName,
          req.user!.email,
          `Additional Evidence (${files.length} file${files.length === 1 ? '' : 's'})`,
          note
        );

        notifyAllAdmins(
          `Evidence Added to ${complaint.complaintNumber}`,
          `${req.user!.fullName} uploaded ${files.length} supporting file(s).`,
          'ADDITIONAL_EVIDENCE',
          complaintId
        );

        db.prepare(`
          INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
          VALUES (?, 'EVIDENCE_UPLOADED', 'COMPLAINT', ?, ?)
        `).run(userId, complaintId, `Uploaded ${files.length} additional file(s) to ${complaint.complaintNumber}`);

        db.exec('COMMIT');
      } catch (txErr) {
        db.exec('ROLLBACK');
        cleanupUploadedFiles(files);
        throw txErr;
      }

      res.status(201).json({ success: true, uploadedCount: files.length });
    } catch (err) {
      cleanupUploadedFiles(files);
      console.error('Upload evidence error:', err);
      res.status(500).json({ error: 'Failed to save supporting evidence.' });
    }
  }
);

// 7. Submit Feedback (allowed when RESOLVED or CLOSED)
citizenRouter.post('/complaints/:id/feedback', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const complaintId = Number(req.params.id);
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rating = Number(body.rating);
    const comments = sanitizeText(body.comments, 1000);

    if (!Number.isInteger(complaintId) || complaintId <= 0) {
      res.status(400).json({ error: 'Invalid complaint ID.' });
      return;
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Rating must be between 1 and 5.' });
      return;
    }

    const complaint = db
      .prepare('SELECT id, complaint_number AS complaintNumber, status FROM complaints WHERE id = ? AND citizen_id = ?')
      .get(complaintId, userId) as { id: number; complaintNumber: string; status: string } | undefined;

    if (!complaint) {
      res.status(404).json({ error: 'Complaint not found or access denied.' });
      return;
    }
    if (complaint.status !== 'RESOLVED' && complaint.status !== 'CLOSED') {
      res.status(400).json({ error: 'Feedback can only be submitted after the complaint is resolved.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM feedback WHERE complaint_id = ?').get(complaintId);
    if (existing) {
      res.status(409).json({ error: 'Feedback has already been recorded for this complaint.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO feedback (complaint_id, citizen_id, rating, comments)
        VALUES (?, ?, ?, ?)
      `).run(complaintId, userId, rating, comments);

      notifyAllAdmins(
        `Feedback Received (${complaint.complaintNumber})`,
        `${req.user!.fullName} rated resolution ${rating}/5.`,
        'FEEDBACK',
        complaintId
      );

      db.prepare(`
        INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
        VALUES (?, 'FEEDBACK_SUBMITTED', 'COMPLAINT', ?, ?)
      `).run(userId, complaintId, `Rated ${complaint.complaintNumber}: ${rating}/5`);

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.status(201).json({ success: true });
  } catch (err) {
    console.error('Feedback error:', err);
    res.status(500).json({ error: 'Unable to submit feedback.' });
  }
});

// 8. Confirm Resolution & Close Complaint
citizenRouter.post('/complaints/:id/close', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const complaintId = Number(req.params.id);
    const remarks = sanitizeText(req.body?.remarks, 500) || 'Citizen confirmed resolution and closed ticket.';

    const complaint = db
      .prepare('SELECT id, complaint_number AS complaintNumber, status FROM complaints WHERE id = ? AND citizen_id = ?')
      .get(complaintId, userId) as { id: number; complaintNumber: string; status: string } | undefined;

    if (!complaint) {
      res.status(404).json({ error: 'Complaint not found or access denied.' });
      return;
    }
    if (complaint.status !== 'RESOLVED') {
      res.status(400).json({ error: 'Only RESOLVED complaints can be closed by the citizen.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE complaints SET status = 'CLOSED', updated_at = datetime('now') WHERE id = ?
      `).run(complaintId);

      db.prepare(`
        INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
        VALUES (?, ?, 'RESOLVED', 'CLOSED', ?)
      `).run(complaintId, userId, remarks);

      db.prepare(`
        INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
        VALUES (?, 'COMPLAINT_CLOSED_BY_CITIZEN', 'COMPLAINT', ?, ?)
      `).run(userId, complaintId, `Citizen closed ${complaint.complaintNumber}`);

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, status: 'CLOSED' });
  } catch (err) {
    console.error('Close complaint error:', err);
    res.status(500).json({ error: 'Unable to close complaint.' });
  }
});

// 9. Reopening Request (eligible when RESOLVED or CLOSED)
citizenRouter.post('/complaints/:id/reopen', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const complaintId = Number(req.params.id);
    const reason = sanitizeText(req.body?.reason, 1000);

    if (reason.length < 10) {
      res.status(400).json({ error: 'Please explain why this complaint needs reopening (at least 10 characters).' });
      return;
    }

    const complaint = db
      .prepare('SELECT id, complaint_number AS complaintNumber, status FROM complaints WHERE id = ? AND citizen_id = ?')
      .get(complaintId, userId) as { id: number; complaintNumber: string; status: string } | undefined;

    if (!complaint) {
      res.status(404).json({ error: 'Complaint not found or access denied.' });
      return;
    }
    if (complaint.status !== 'RESOLVED' && complaint.status !== 'CLOSED') {
      res.status(400).json({ error: 'Only RESOLVED or CLOSED complaints are eligible for reopening.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE complaints SET status = 'REOPENED', updated_at = datetime('now') WHERE id = ?
      `).run(complaintId);

      db.prepare(`
        INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
        VALUES (?, ?, ?, 'REOPENED', ?)
      `).run(complaintId, userId, complaint.status, `Citizen requested reopening: ${reason}`);

      db.prepare(`
        INSERT INTO messages (
          complaint_id, sender_id, receiver_id, sender_name, sender_email,
          subject, message, message_type, read_status
        )
        VALUES (?, ?, NULL, ?, ?, ?, ?, 'REOPEN_REQUEST', 0)
      `).run(
        complaintId,
        userId,
        req.user!.fullName,
        req.user!.email,
        `Reopening Request for ${complaint.complaintNumber}`,
        reason
      );

      notifyAllAdmins(
        `Reopening Requested: ${complaint.complaintNumber}`,
        `${req.user!.fullName} reopened ${complaint.complaintNumber}: "${reason.slice(0, 100)}"`,
        'REOPEN_REQUEST',
        complaintId
      );

      notifyAssignedOfficer(
        complaintId,
        `Reopening Requested: ${complaint.complaintNumber}`,
        `Citizen requested reopening: "${reason.slice(0, 100)}"`,
        'REOPEN_REQUEST'
      );

      db.prepare(`
        INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
        VALUES (?, 'COMPLAINT_REOPENED', 'COMPLAINT', ?, ?)
      `).run(userId, complaintId, `Reopened ${complaint.complaintNumber}`);

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, status: 'REOPENED' });
  } catch (err) {
    console.error('Reopen complaint error:', err);
    res.status(500).json({ error: 'Unable to submit reopening request.' });
  }
});

// 10. Citizen Messages Center (list with search/filter + general inquiry to admin)
citizenRouter.get('/messages', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const search = sanitizeText(req.query.search, 120).toLowerCase();
    const messageType = sanitizeText(req.query.messageType, 32).toUpperCase();

    const conditions: string[] = ['(m.sender_id = ? OR m.receiver_id = ? OR c.citizen_id = ?)'];
    const params: Array<string | number> = [userId, userId, userId];

    if (messageType && messageType !== 'ALL') {
      conditions.push('m.message_type = ?');
      params.push(messageType);
    }

    if (search) {
      conditions.push(`(
        LOWER(m.subject) LIKE ?
        OR LOWER(m.message) LIKE ?
        OR LOWER(COALESCE(c.complaint_number, '')) LIKE ?
      )`);
      const p = `%${search}%`;
      params.push(p, p, p);
    }

    const messages = db
      .prepare(`
        SELECT
          m.id,
          m.complaint_id AS complaintId,
          c.complaint_number AS complaintNumber,
          m.sender_id AS senderId,
          COALESCE(u.full_name, m.sender_name, 'Administration') AS senderName,
          COALESCE(u.role, 'ADMIN') AS senderRole,
          m.subject,
          m.message,
          m.message_type AS messageType,
          m.read_status AS readStatus,
          m.created_at AS createdAt
        FROM messages m
        LEFT JOIN complaints c ON c.id = m.complaint_id
        LEFT JOIN users u ON u.id = m.sender_id
        WHERE ${conditions.join(' AND ')}
        ORDER BY m.created_at DESC, m.id DESC
      `)
      .all(...params);

    res.json({ messages });
  } catch (err) {
    console.error('Citizen messages error:', err);
    res.status(500).json({ error: 'Unable to load message history.' });
  }
});

citizenRouter.post('/messages', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const subject = sanitizeText(body.subject, 180);
    const message = sanitizeText(body.message, 2500);
    const complaintId =
      body.complaintId !== undefined && body.complaintId !== null && body.complaintId !== ''
        ? Number(body.complaintId)
        : null;

    if (subject.length < 4) {
      res.status(400).json({ error: 'Subject must be at least 4 characters.' });
      return;
    }
    if (message.length < 10) {
      res.status(400).json({ error: 'Message must be at least 10 characters.' });
      return;
    }

    let linkedNumber: string | null = null;
    if (complaintId !== null) {
      const own = db
        .prepare('SELECT complaint_number AS num FROM complaints WHERE id = ? AND citizen_id = ?')
        .get(complaintId, userId) as { num: string } | undefined;
      if (!own) {
        res.status(403).json({ error: 'Cannot link message to a complaint you do not own.' });
        return;
      }
      linkedNumber = own.num;
    }

    db.exec('BEGIN');
    try {
      const msgType = complaintId ? 'COMPLAINT_MESSAGE' : 'GENERAL_QUERY';
      const result = db
        .prepare(`
          INSERT INTO messages (
            complaint_id, sender_id, receiver_id, sender_name, sender_email,
            subject, message, message_type, read_status
          )
          VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 0)
        `)
        .run(
          complaintId,
          userId,
          req.user!.fullName,
          req.user!.email,
          subject,
          message,
          msgType
        );

      notifyAllAdmins(
        linkedNumber ? `Citizen Message (${linkedNumber})` : 'New Citizen Inquiry',
        `${req.user!.fullName}: ${subject}`,
        'CITIZEN_MESSAGE',
        complaintId
      );

      db.prepare(`
        INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
        VALUES (?, 'CITIZEN_MESSAGE_SENT', 'MESSAGE', ?, ?)
      `).run(userId, Number(result.lastInsertRowid), `Subject: ${subject}`);

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.status(201).json({ success: true });
  } catch (err) {
    console.error('Create citizen message error:', err);
    res.status(500).json({ error: 'Unable to send message.' });
  }
});

// 11. Notifications
citizenRouter.get('/notifications', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const notifications = db
      .prepare(`
        SELECT id, title, message, notification_type AS notificationType, reference_id AS referenceId, read_status AS readStatus, created_at AS createdAt
        FROM notifications
        WHERE user_id = ?
        ORDER BY created_at DESC, id DESC
      `)
      .all(userId);
    res.json({ notifications });
  } catch (err) {
    console.error('Fetch notifications error:', err);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

citizenRouter.patch('/notifications/:id/read', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const id = Number(req.params.id);
    db.prepare('UPDATE notifications SET read_status = 1 WHERE id = ? AND user_id = ?').run(id, userId);
    res.json({ success: true });
  } catch (err) {
    console.error('Mark notification read error:', err);
    res.status(500).json({ error: 'Unable to update notification.' });
  }
});

citizenRouter.post('/notifications/read-all', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    db.prepare('UPDATE notifications SET read_status = 1 WHERE user_id = ? AND read_status = 0').run(userId);
    res.json({ success: true });
  } catch (err) {
    console.error('Mark all notifications read error:', err);
    res.status(500).json({ error: 'Unable to mark notifications read.' });
  }
});

// 12. Profile Management & Password Change
citizenRouter.put('/profile', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const fullName = sanitizeText(body.fullName, 120);
    const mobile = sanitizeText(body.mobile, 20).replace(/\D/g, '');
    const address = sanitizeText(body.address, 255);
    const city = sanitizeText(body.city, 100);
    const pincode = sanitizeText(body.pincode, 12);

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!/^\d{10,15}$/.test(mobile)) {
      res.status(400).json({ error: 'Mobile number must be 10 to 15 digits.' });
      return;
    }
    if (address.length < 5 || city.length < 2 || !/^\d{6}$/.test(pincode)) {
      res.status(400).json({ error: 'Please provide a valid address, city, and 6-digit PIN code.' });
      return;
    }

    db.prepare(`
      UPDATE users
      SET full_name = ?, mobile = ?, address = ?, city = ?, pincode = ?
      WHERE id = ?
    `).run(fullName, mobile, address, city, pincode, userId);

    db.prepare(`
      INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
      VALUES (?, 'PROFILE_UPDATED', 'USER', ?, 'Citizen updated profile details')
    `).run(userId, userId);

    const updated = db
      .prepare(`
        SELECT id, full_name AS fullName, email, mobile, role, department_id AS departmentId,
        NULL AS departmentName, address, city, pincode, active, created_at AS createdAt
        FROM users WHERE id = ?
      `)
      .get(userId) as Record<string, unknown>;

    res.json({ user: { ...updated, active: Boolean(updated.active) } });
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

citizenRouter.post('/change-password', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Please enter your current and new passwords.' });
      return;
    }
    if (
      newPassword.length < 8 ||
      !/[A-Z]/.test(newPassword) ||
      !/[a-z]/.test(newPassword) ||
      !/\d/.test(newPassword)
    ) {
      res.status(400).json({
        error: 'New password must be at least 8 characters and include uppercase, lowercase, and a number.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'New password and confirmation do not match.' });
      return;
    }

    const row = db.prepare('SELECT password FROM users WHERE id = ?').get(userId) as
      | { password: string }
      | undefined;

    if (!row || !(await verifyPassword(currentPassword, row.password))) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const newHash = await hashPassword(newPassword);
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE users SET password = ? WHERE id = ?').run(newHash, userId);
      revokeAllUserSessions(userId);
      db.prepare(`
        INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
        VALUES (?, 'PASSWORD_CHANGED', 'USER', ?, 'Citizen changed password securely')
      `).run(userId, userId);
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    const { rawToken } = createSession(userId);
    setSessionCookie(req, res, rawToken);

    res.json({ success: true, sessionToken: rawToken, message: 'Password updated successfully.' });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Unable to update password.' });
  }
});

// 13. Service Requests (Citizen submit + list with search/filter)
citizenRouter.get('/service-requests', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const search = sanitizeText(req.query.search, 120).toLowerCase();
    const status = sanitizeText(req.query.status, 24).toUpperCase();

    const conditions: string[] = ['citizen_id = ?'];
    const params: Array<string | number> = [userId];

    if (status && status !== 'ALL') {
      conditions.push('status = ?');
      params.push(status);
    }
    if (search) {
      conditions.push(`(
        LOWER(request_number) LIKE ?
        OR LOWER(service_type) LIKE ?
        OR LOWER(description) LIKE ?
        OR LOWER(location) LIKE ?
      )`);
      const p = `%${search}%`;
      params.push(p, p, p, p);
    }

    const serviceRequests = db
      .prepare(`
        SELECT
          id,
          request_number AS requestNumber,
          service_type AS serviceType,
          description,
          location,
          status,
          created_at AS createdAt
        FROM service_requests
        WHERE ${conditions.join(' AND ')}
        ORDER BY created_at DESC, id DESC
      `)
      .all(...params);

    res.json({ serviceRequests });
  } catch (err) {
    console.error('List citizen service requests error:', err);
    res.status(500).json({ error: 'Unable to load your service requests.' });
  }
});

citizenRouter.post('/service-requests', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const serviceType = sanitizeText(body.serviceType, 120);
    const location = sanitizeText(body.location, 255);
    const description = sanitizeText(body.description, 2000);

    if (serviceType.length < 3) {
      res.status(400).json({ error: 'Please select or enter a valid municipal service type.' });
      return;
    }
    if (location.length < 4) {
      res.status(400).json({ error: 'Please provide the service location or street address (min 4 characters).' });
      return;
    }
    if (description.length < 12) {
      res.status(400).json({ error: 'Please describe your service request in detail (min 12 characters).' });
      return;
    }

    let requestId = 0;
    let requestNumber = '';

    db.exec('BEGIN');
    try {
      requestNumber = generateUniqueServiceRequestNumber();
      const result = db
        .prepare(`
          INSERT INTO service_requests (
            request_number, citizen_id, service_type, description, location, status, read_status
          )
          VALUES (?, ?, ?, ?, ?, 'PENDING', 0)
        `)
        .run(requestNumber, userId, serviceType, description, location);
      requestId = Number(result.lastInsertRowid);

      db.prepare(`
        INSERT INTO notifications (user_id, title, message, notification_type, reference_id, read_status)
        VALUES (?, ?, ?, 'SERVICE_REQUEST', ?, 0)
      `).run(
        userId,
        `Service Request ${requestNumber} Received`,
        `Your request for "${serviceType}" has been queued for municipal review.`,
        requestId
      );

      notifyAllAdmins(
        `New Service Request: ${requestNumber}`,
        `${req.user!.fullName} requested ${serviceType} at ${location}.`,
        'SERVICE_REQUEST',
        requestId
      );

      db.prepare(`
        INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
        VALUES (?, 'SERVICE_REQUEST_SUBMITTED', 'SERVICE_REQUEST', ?, ?)
      `).run(userId, requestId, `Submitted ${requestNumber}: ${serviceType}`);

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.status(201).json({
      success: true,
      requestId,
      requestNumber,
      status: 'PENDING',
    });
  } catch (err) {
    console.error('Submit service request error:', err);
    res.status(500).json({ error: 'Unable to submit service request.' });
  }
});

