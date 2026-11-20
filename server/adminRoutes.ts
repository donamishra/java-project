import { Router, type Response } from 'express';
import { db } from './db.ts';
import { hashPassword, requireAuth, requireRole, revokeAllUserSessions, type AuthRequest } from './auth.ts';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN'));

const VALID_PRIORITIES = new Set(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);
const VALID_STATUSES = new Set([
  'SUBMITTED',
  'UNDER_REVIEW',
  'VERIFIED',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
  'REJECTED',
  'REOPENED',
]);
const VALID_SERVICE_STATUSES = new Set([
  'PENDING',
  'IN_REVIEW',
  'APPROVED',
  'COMPLETED',
  'REJECTED',
]);

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim().slice(0, maxLength);
}

function notifyUser(
  userId: number | null | undefined,
  title: string,
  message: string,
  type: string,
  referenceId: number | null
): void {
  if (!userId) return;
  db.prepare(`
    INSERT INTO notifications (user_id, title, message, notification_type, reference_id, read_status)
    VALUES (?, ?, ?, ?, ?, 0)
  `).run(userId, title, message, type, referenceId);
}

function logAdminActivity(
  adminId: number,
  action: string,
  entityType: string,
  entityId: number | null,
  details: string
): void {
  db.prepare(`
    INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
    VALUES (?, ?, ?, ?, ?)
  `).run(adminId, action, entityType, entityId, details);
}

function getUnreadCommunicationsCount(): number {
  const row = db
    .prepare(`
      SELECT
        (SELECT COUNT(*) FROM messages WHERE read_status = 0 AND archived = 0 AND message_type != 'ADMIN_REPLY')
        + (SELECT COUNT(*) FROM feedback WHERE read_status = 0)
        + (SELECT COUNT(*) FROM service_requests WHERE read_status = 0) AS totalUnread
    `)
    .get() as { totalUnread: number };
  return row.totalUnread || 0;
}

// ============================================================================
// 1. ADMIN DASHBOARD (12 Live KPIs + 4 Chart Datasets + Lookups)
// ============================================================================

adminRouter.get('/dashboard', (_req: AuthRequest, res: Response) => {
  try {
    const stats = db
      .prepare(`
        SELECT
          COUNT(*) AS totalComplaints,
          SUM(CASE WHEN status = 'SUBMITTED' THEN 1 ELSE 0 END) AS newComplaints,
          SUM(CASE WHEN status IN ('SUBMITTED', 'UNDER_REVIEW', 'VERIFIED') THEN 1 ELSE 0 END) AS pendingComplaints,
          SUM(CASE WHEN status IN ('ASSIGNED', 'IN_PROGRESS') THEN 1 ELSE 0 END) AS inProgressComplaints,
          SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS resolvedComplaints,
          SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) AS rejectedComplaints,
          SUM(CASE WHEN status = 'REOPENED' THEN 1 ELSE 0 END) AS reopenedComplaints,
          SUM(CASE WHEN priority = 'URGENT' THEN 1 ELSE 0 END) AS urgentComplaints
        FROM complaints
      `)
      .get() as Record<string, number | null>;

    const counts = db
      .prepare(`
        SELECT
          (SELECT COUNT(*) FROM users WHERE role = 'CITIZEN') AS totalCitizens,
          (SELECT COUNT(*) FROM users WHERE role = 'OFFICER' AND active = 1) AS totalOfficers,
          (SELECT COUNT(*) FROM departments WHERE active = 1) AS totalDepartments
      `)
      .get() as Record<string, number>;

    const unreadMessages = getUnreadCommunicationsCount();
    const adminUnreadNotifRow = db
      .prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_status = 0')
      .get(_req.user!.id) as { count: number };
    const unreadNotifications = adminUnreadNotifRow.count || 0;

    // Chart 1: Monthly complaints
    const monthly = db
      .prepare(`
        SELECT
          strftime('%Y-%m', submitted_at) AS month,
          COUNT(*) AS total,
          SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS resolved
        FROM complaints
        GROUP BY strftime('%Y-%m', submitted_at)
        ORDER BY month ASC
        LIMIT 12
      `)
      .all();

    // Chart 2: Category-wise complaints
    const byCategory = db
      .prepare(`
        SELECT category, COUNT(*) AS count
        FROM complaints
        GROUP BY category
        ORDER BY count DESC
      `)
      .all();

    // Chart 3: Department-wise complaints
    const byDepartment = db
      .prepare(`
        SELECT
          COALESCE(d.department_name, 'Unassigned') AS departmentName,
          COUNT(c.id) AS count
        FROM complaints c
        LEFT JOIN departments d ON d.id = c.department_id
        GROUP BY COALESCE(d.department_name, 'Unassigned')
        ORDER BY count DESC
      `)
      .all();

    // Chart 4: Resolved vs Pending breakdown
    const resolvedVsPending = {
      resolved: stats.resolvedComplaints || 0,
      inProgress: stats.inProgressComplaints || 0,
      pending: (stats.pendingComplaints || 0) + (stats.reopenedComplaints || 0),
      rejected: stats.rejectedComplaints || 0,
    };

    const recentComplaints = db
      .prepare(`
        SELECT
          c.id,
          c.complaint_number AS complaintNumber,
          c.title,
          c.category,
          c.priority,
          c.status,
          c.submitted_at AS submittedAt,
          u.full_name AS citizenName,
          d.department_name AS departmentName
        FROM complaints c
        JOIN users u ON u.id = c.citizen_id
        LEFT JOIN departments d ON d.id = c.department_id
        ORDER BY c.submitted_at DESC, c.id DESC
        LIMIT 8
      `)
      .all();

    const recentActivity = db
      .prepare(`
        SELECT
          al.id,
          al.action,
          al.entity_type AS entityType,
          al.details,
          al.created_at AS createdAt,
          u.email AS actorEmail
        FROM activity_logs al
        LEFT JOIN users u ON u.id = al.user_id
        ORDER BY al.id DESC
        LIMIT 10
      `)
      .all();

    res.json({
      summary: {
        totalCitizens: counts.totalCitizens || 0,
        totalComplaints: stats.totalComplaints || 0,
        newComplaints: stats.newComplaints || 0,
        pendingComplaints: stats.pendingComplaints || 0,
        inProgressComplaints: stats.inProgressComplaints || 0,
        resolvedComplaints: stats.resolvedComplaints || 0,
        rejectedComplaints: stats.rejectedComplaints || 0,
        reopenedComplaints: stats.reopenedComplaints || 0,
        urgentComplaints: stats.urgentComplaints || 0,
        unreadMessages,
        unreadNotifications,
        totalOfficers: counts.totalOfficers || 0,
        totalDepartments: counts.totalDepartments || 0,
      },
      charts: {
        monthly,
        byCategory,
        byDepartment,
        resolvedVsPending,
      },
      recentComplaints,
      recentActivity,
    });
  } catch (err) {
    console.error('Admin dashboard error:', err);
    res.status(500).json({ error: 'Unable to load admin dashboard.' });
  }
});

adminRouter.get('/lookups', (_req: AuthRequest, res: Response) => {
  try {
    const departments = db
      .prepare(`
        SELECT id, department_name AS departmentName, contact_email AS contactEmail
        FROM departments
        WHERE active = 1
        ORDER BY department_name ASC
      `)
      .all();

    const officers = db
      .prepare(`
        SELECT
          u.id,
          u.full_name AS fullName,
          u.email,
          u.department_id AS departmentId,
          d.department_name AS departmentName
        FROM users u
        LEFT JOIN departments d ON d.id = u.department_id
        WHERE u.role = 'OFFICER' AND u.active = 1
        ORDER BY u.full_name ASC
      `)
      .all();

    res.json({ departments, officers });
  } catch (err) {
    console.error('Admin lookups error:', err);
    res.status(500).json({ error: 'Unable to load departments and officers.' });
  }
});

// ============================================================================
// 2. ALL COMPLAINTS MANAGEMENT (Search, Filters, Sorting, Pagination)
// ============================================================================

adminRouter.get('/complaints', (req: AuthRequest, res: Response) => {
  try {
    const search = sanitizeText(req.query.search, 120).toLowerCase();
    const status = sanitizeText(req.query.status, 32).toUpperCase();
    const category = sanitizeText(req.query.category, 80);
    const priority = sanitizeText(req.query.priority, 16).toUpperCase();
    const departmentIdRaw = sanitizeText(req.query.departmentId, 16);
    const sort = sanitizeText(req.query.sort, 20);
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(50, Math.max(5, Number(req.query.pageSize) || 10));

    const conditions: string[] = ['1=1'];
    const params: Array<string | number> = [];

    if (search) {
      conditions.push(`(
        LOWER(c.complaint_number) LIKE ?
        OR LOWER(c.title) LIKE ?
        OR LOWER(c.location) LIKE ?
        OR LOWER(COALESCE(c.area, '')) LIKE ?
        OR LOWER(u.full_name) LIKE ?
        OR LOWER(u.email) LIKE ?
        OR LOWER(u.mobile) LIKE ?
      )`);
      const p = `%${search}%`;
      params.push(p, p, p, p, p, p, p);
    }

    if (status && status !== 'ALL') {
      conditions.push('c.status = ?');
      params.push(status);
    }
    if (category && category !== 'ALL') {
      conditions.push('c.category = ?');
      params.push(category);
    }
    if (priority && priority !== 'ALL') {
      conditions.push('c.priority = ?');
      params.push(priority);
    }
    if (departmentIdRaw && departmentIdRaw !== 'ALL') {
      if (departmentIdRaw === 'UNASSIGNED') {
        conditions.push('c.department_id IS NULL');
      } else {
        const deptId = Number(departmentIdRaw);
        if (Number.isInteger(deptId) && deptId > 0) {
          conditions.push('c.department_id = ?');
          params.push(deptId);
        }
      }
    }

    let orderBy = 'c.submitted_at DESC, c.id DESC';
    if (sort === 'oldest') {
      orderBy = 'c.submitted_at ASC, c.id ASC';
    } else if (sort === 'priority') {
      orderBy =
        "CASE c.priority WHEN 'URGENT' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END ASC, c.submitted_at DESC";
    } else if (sort === 'status') {
      orderBy = 'c.status ASC, c.submitted_at DESC';
    }

    const whereSql = conditions.join(' AND ');

    const countRow = db
      .prepare(`
        SELECT COUNT(*) AS total
        FROM complaints c
        JOIN users u ON u.id = c.citizen_id
        WHERE ${whereSql}
      `)
      .get(...params) as { total: number };

    const totalCount = countRow.total || 0;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * pageSize;

    const complaints = db
      .prepare(`
        SELECT
          c.id,
          c.complaint_number AS complaintNumber,
          c.citizen_id AS citizenId,
          u.full_name AS citizenName,
          u.email AS citizenEmail,
          u.mobile AS citizenMobile,
          c.title,
          c.category,
          c.location,
          c.city,
          c.area,
          c.pincode,
          c.submitted_at AS submittedAt,
          c.updated_at AS updatedAt,
          c.priority,
          c.department_id AS departmentId,
          d.department_name AS departmentName,
          a.officer_id AS assignedOfficerId,
          off.full_name AS assignedOfficerName,
          c.status
        FROM complaints c
        JOIN users u ON u.id = c.citizen_id
        LEFT JOIN departments d ON d.id = c.department_id
        LEFT JOIN assignments a ON a.complaint_id = c.id AND a.active = 1
        LEFT JOIN users off ON off.id = a.officer_id
        WHERE ${whereSql}
        ORDER BY ${orderBy}
        LIMIT ? OFFSET ?
      `)
      .all(...params, pageSize, offset);

    res.json({
      complaints,
      pagination: {
        page: safePage,
        pageSize,
        totalCount,
        totalPages,
      },
    });
  } catch (err) {
    console.error('Admin complaints list error:', err);
    res.status(500).json({ error: 'Unable to load complaints.' });
  }
});

// ============================================================================
// 3. COMPLAINT DETAILS (Citizen Profile, Attachments, Timeline, Notes, Messages)
// ============================================================================

adminRouter.get('/complaints/:id', (req: AuthRequest, res: Response) => {
  try {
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
          a.officer_id AS assignedOfficerId,
          off.full_name AS assignedOfficerName,
          off.email AS assignedOfficerEmail,
          a.assigned_at AS assignedAt,
          a.remarks AS assignmentRemarks
        FROM complaints c
        LEFT JOIN departments d ON d.id = c.department_id
        LEFT JOIN assignments a ON a.complaint_id = c.id AND a.active = 1
        LEFT JOIN users off ON off.id = a.officer_id
        WHERE c.id = ?
      `)
      .get(complaintId) as Record<string, unknown> | undefined;

    if (!complaint) {
      res.status(404).json({ error: 'Complaint record not found.' });
      return;
    }

    const citizen = db
      .prepare(`
        SELECT
          id, full_name AS fullName, email, mobile, address, city, pincode, active,
          block_reason AS blockReason, created_at AS createdAt
        FROM users
        WHERE id = ?
      `)
      .get(Number(complaint.citizenId)) as Record<string, unknown>;

    const attachments = db
      .prepare(`
        SELECT
          a.id,
          a.file_name AS fileName,
          a.file_type AS fileType,
          a.file_role AS fileRole,
          a.uploaded_at AS uploadedAt,
          u.full_name AS uploadedByName,
          u.role AS uploadedByRole
        FROM attachments a
        JOIN users u ON u.id = a.uploaded_by
        WHERE a.complaint_id = ?
        ORDER BY a.uploaded_at ASC, a.id ASC
      `)
      .all(complaintId);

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

    const messages = db
      .prepare(`
        SELECT
          m.id,
          m.sender_id AS senderId,
          COALESCE(u.full_name, m.sender_name, 'Citizen') AS senderName,
          COALESCE(u.role, CASE WHEN m.message_type = 'ADMIN_REPLY' THEN 'ADMIN' ELSE 'CITIZEN' END) AS senderRole,
          m.subject,
          m.message,
          m.message_type AS messageType,
          m.read_status AS readStatus,
          m.created_at AS createdAt
        FROM messages m
        LEFT JOIN users u ON u.id = m.sender_id
        WHERE m.complaint_id = ?
        ORDER BY m.created_at ASC, m.id ASC
      `)
      .all(complaintId);

    const internalNotes = db
      .prepare(`
        SELECT
          al.id,
          al.details AS note,
          al.created_at AS createdAt,
          COALESCE(u.full_name, 'Administrator') AS authorName,
          u.email AS authorEmail
        FROM activity_logs al
        LEFT JOIN users u ON u.id = al.user_id
        WHERE al.entity_type = 'COMPLAINT' AND al.entity_id = ? AND al.action = 'ADMIN_INTERNAL_NOTE'
        ORDER BY al.id DESC
      `)
      .all(complaintId);

    const feedback = db
      .prepare(`
        SELECT id, rating, comments, created_at AS createdAt
        FROM feedback
        WHERE complaint_id = ?
      `)
      .get(complaintId);

    const assignmentHistory = db
      .prepare(`
        SELECT
          a.id,
          a.officer_id AS officerId,
          off.full_name AS officerName,
          off.email AS officerEmail,
          d.department_name AS departmentName,
          adm.full_name AS assignedByName,
          a.assigned_at AS assignedAt,
          a.remarks,
          a.active
        FROM assignments a
        JOIN users off ON off.id = a.officer_id
        LEFT JOIN departments d ON d.id = off.department_id
        JOIN users adm ON adm.id = a.assigned_by
        WHERE a.complaint_id = ?
        ORDER BY a.id DESC
      `)
      .all(complaintId) as Array<Record<string, unknown>>;

    const complaintActivityLogs = db
      .prepare(`
        SELECT
          al.id,
          al.action,
          al.details,
          al.created_at AS createdAt,
          COALESCE(u.full_name, 'System') AS actorName,
          u.role AS actorRole
        FROM activity_logs al
        LEFT JOIN users u ON u.id = al.user_id
        WHERE al.entity_type = 'COMPLAINT' AND al.entity_id = ?
        ORDER BY al.id DESC
      `)
      .all(complaintId);

    res.json({
      complaint,
      citizen: { ...citizen, active: Boolean(citizen.active) },
      attachments,
      timeline,
      messages,
      internalNotes,
      assignmentHistory: assignmentHistory.map((row) => ({ ...row, active: Boolean(row.active) })),
      complaintActivityLogs,
      feedback: feedback || null,
    });
  } catch (err) {
    console.error('Admin complaint details error:', err);
    res.status(500).json({ error: 'Unable to load complaint details.' });
  }
});

// ============================================================================
// 4. COMPLAINT ACTIONS
// ============================================================================

adminRouter.post('/complaints/:id/verify', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const complaintId = Number(req.params.id);
    const remarks =
      sanitizeText(req.body?.remarks, 500) ||
      'Complaint verified by Municipal Administration and cleared for department dispatch.';

    const row = db
      .prepare('SELECT id, complaint_number AS num, citizen_id AS citizenId, status FROM complaints WHERE id = ?')
      .get(complaintId) as { id: number; num: string; citizenId: number; status: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`UPDATE complaints SET status = 'VERIFIED', updated_at = datetime('now') WHERE id = ?`).run(
        complaintId
      );
      db.prepare(`
        INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
        VALUES (?, ?, ?, 'VERIFIED', ?)
      `).run(complaintId, adminId, row.status, remarks);

      notifyUser(
        row.citizenId,
        `Complaint ${row.num} Verified`,
        remarks,
        'STATUS_UPDATE',
        complaintId
      );

      logAdminActivity(
        adminId,
        'COMPLAINT_VERIFIED',
        'COMPLAINT',
        complaintId,
        `Verified ${row.num} (from ${row.status})`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, status: 'VERIFIED' });
  } catch (err) {
    console.error('Verify complaint error:', err);
    res.status(500).json({ error: 'Unable to verify complaint.' });
  }
});

adminRouter.post('/complaints/:id/reject', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const complaintId = Number(req.params.id);
    const reason = sanitizeText(req.body?.reason, 1000);

    if (reason.length < 8) {
      res.status(400).json({ error: 'A mandatory rejection reason (minimum 8 characters) is required.' });
      return;
    }

    const row = db
      .prepare('SELECT id, complaint_number AS num, citizen_id AS citizenId, status FROM complaints WHERE id = ?')
      .get(complaintId) as { id: number; num: string; citizenId: number; status: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE complaints
        SET status = 'REJECTED', rejection_reason = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(reason, complaintId);

      db.prepare(`
        INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
        VALUES (?, ?, ?, 'REJECTED', ?)
      `).run(complaintId, adminId, row.status, `Rejected by Admin: ${reason}`);

      notifyUser(
        row.citizenId,
        `Complaint ${row.num} Rejected`,
        `Reason: ${reason}`,
        'COMPLAINT_REJECTED',
        complaintId
      );

      logAdminActivity(
        adminId,
        'COMPLAINT_REJECTED',
        'COMPLAINT',
        complaintId,
        `Rejected ${row.num}: ${reason}`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, status: 'REJECTED' });
  } catch (err) {
    console.error('Reject complaint error:', err);
    res.status(500).json({ error: 'Unable to reject complaint.' });
  }
});

adminRouter.patch('/complaints/:id/priority', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const complaintId = Number(req.params.id);
    const priority = sanitizeText(req.body?.priority, 16).toUpperCase();

    if (!VALID_PRIORITIES.has(priority)) {
      res.status(400).json({ error: 'Priority must be LOW, MEDIUM, HIGH, or URGENT.' });
      return;
    }

    const row = db
      .prepare('SELECT id, complaint_number AS num, priority, status, citizen_id AS citizenId FROM complaints WHERE id = ?')
      .get(complaintId) as
      | { id: number; num: string; priority: string; status: string; citizenId: number }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`UPDATE complaints SET priority = ?, updated_at = datetime('now') WHERE id = ?`).run(
        priority,
        complaintId
      );
      db.prepare(`
        INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        complaintId,
        adminId,
        row.status,
        row.status,
        `Priority adjusted from ${row.priority} to ${priority} by Administration.`
      );
      logAdminActivity(
        adminId,
        'PRIORITY_CHANGED',
        'COMPLAINT',
        complaintId,
        `Changed priority on ${row.num}: ${row.priority} -> ${priority}`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, priority });
  } catch (err) {
    console.error('Change priority error:', err);
    res.status(500).json({ error: 'Unable to update complaint priority.' });
  }
});

adminRouter.patch('/complaints/:id/department', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const complaintId = Number(req.params.id);
    const departmentId = Number(req.body?.departmentId);

    const dept = db
      .prepare('SELECT id, department_name AS name FROM departments WHERE id = ? AND active = 1')
      .get(departmentId) as { id: number; name: string } | undefined;

    if (!dept) {
      res.status(400).json({ error: 'Selected department was not found.' });
      return;
    }

    const row = db
      .prepare('SELECT id, complaint_number AS num, status, citizen_id AS citizenId FROM complaints WHERE id = ?')
      .get(complaintId) as { id: number; num: string; status: string; citizenId: number } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`UPDATE complaints SET department_id = ?, updated_at = datetime('now') WHERE id = ?`).run(
        dept.id,
        complaintId
      );
      db.prepare(`
        INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
        VALUES (?, ?, ?, ?, ?)
      `).run(complaintId, adminId, row.status, row.status, `Routed to ${dept.name}.`);

      notifyUser(
        row.citizenId,
        `Department Updated (${row.num})`,
        `Your complaint has been routed to ${dept.name}.`,
        'DEPARTMENT_ASSIGNED',
        complaintId
      );

      logAdminActivity(
        adminId,
        'DEPARTMENT_CHANGED',
        'COMPLAINT',
        complaintId,
        `Assigned ${row.num} to ${dept.name}`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, departmentId: dept.id, departmentName: dept.name });
  } catch (err) {
    console.error('Assign department error:', err);
    res.status(500).json({ error: 'Unable to assign department.' });
  }
});

adminRouter.post('/complaints/:id/assign-officer', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const complaintId = Number(req.params.id);
    const officerId = Number(req.body?.officerId);
    const remarks =
      sanitizeText(req.body?.remarks, 500) || 'Assigned to field officer for inspection and action.';

    const officer = db
      .prepare(`
        SELECT id, full_name AS fullName, department_id AS departmentId
        FROM users
        WHERE id = ? AND role = 'OFFICER' AND active = 1
      `)
      .get(officerId) as { id: number; fullName: string; departmentId: number | null } | undefined;

    if (!officer) {
      res.status(400).json({ error: 'Please select an active field officer.' });
      return;
    }

    const complaint = db
      .prepare(`
        SELECT id, complaint_number AS num, citizen_id AS citizenId, department_id AS departmentId, status
        FROM complaints
        WHERE id = ?
      `)
      .get(complaintId) as
      | { id: number; num: string; citizenId: number; departmentId: number | null; status: string }
      | undefined;

    if (!complaint) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    const nextDeptId = complaint.departmentId || officer.departmentId;
    const nextStatus = complaint.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'ASSIGNED';

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE assignments SET active = 0 WHERE complaint_id = ? AND active = 1').run(complaintId);

      db.prepare(`
        INSERT INTO assignments (complaint_id, officer_id, assigned_by, remarks, active)
        VALUES (?, ?, ?, ?, 1)
      `).run(complaintId, officer.id, adminId, remarks);

      db.prepare(`
        UPDATE complaints
        SET department_id = ?, status = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(nextDeptId, nextStatus, complaintId);

      db.prepare(`
        INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        complaintId,
        adminId,
        complaint.status,
        nextStatus,
        `Assigned to Officer ${officer.fullName}. ${remarks}`
      );

      notifyUser(
        complaint.citizenId,
        `Officer Assigned (${complaint.num})`,
        `${officer.fullName} has been assigned to resolve your complaint.`,
        'ASSIGNMENT',
        complaintId
      );

      notifyUser(
        officer.id,
        `New Assignment: ${complaint.num}`,
        `Admin assigned ${complaint.num} to you. Instructions: ${remarks}`,
        'OFFICER_ASSIGNMENT',
        complaintId
      );

      logAdminActivity(
        adminId,
        'OFFICER_ASSIGNED',
        'COMPLAINT',
        complaintId,
        `Assigned Officer ${officer.fullName} to ${complaint.num}`
      );

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, status: nextStatus, assignedOfficerName: officer.fullName });
  } catch (err) {
    console.error('Assign officer error:', err);
    res.status(500).json({ error: 'Unable to assign officer.' });
  }
});

adminRouter.patch('/complaints/:id/status', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const complaintId = Number(req.params.id);
    const status = sanitizeText(req.body?.status, 32).toUpperCase();
    const remarks = sanitizeText(req.body?.remarks, 1000);

    if (!VALID_STATUSES.has(status)) {
      res.status(400).json({ error: 'Invalid complaint status.' });
      return;
    }
    if (status === 'REJECTED' && remarks.length < 8) {
      res.status(400).json({ error: 'Rejecting a complaint requires a clear reason (8+ characters).' });
      return;
    }

    const row = db
      .prepare('SELECT id, complaint_number AS num, citizen_id AS citizenId, status FROM complaints WHERE id = ?')
      .get(complaintId) as { id: number; num: string; citizenId: number; status: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    const updateRemark = remarks || `Status updated from ${row.status} to ${status} by Administration.`;

    db.exec('BEGIN');
    try {
      if (status === 'REJECTED') {
        db.prepare(`
          UPDATE complaints SET status = ?, rejection_reason = ?, updated_at = datetime('now') WHERE id = ?
        `).run(status, remarks, complaintId);
      } else {
        db.prepare(`
          UPDATE complaints SET status = ?, updated_at = datetime('now') WHERE id = ?
        `).run(status, complaintId);
      }

      db.prepare(`
        INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
        VALUES (?, ?, ?, ?, ?)
      `).run(complaintId, adminId, row.status, status, updateRemark);

      notifyUser(
        row.citizenId,
        `Status Updated (${row.num})`,
        `Status is now ${status.replace(/_/g, ' ')}. ${updateRemark}`,
        'STATUS_UPDATE',
        complaintId
      );

      const activeAssign = db
        .prepare('SELECT officer_id AS officerId FROM assignments WHERE complaint_id = ? AND active = 1')
        .get(complaintId) as { officerId: number } | undefined;
      if (activeAssign) {
        notifyUser(
          activeAssign.officerId,
          `Status Updated (${row.num})`,
          `Admin updated status to ${status.replace(/_/g, ' ')}. ${updateRemark}`,
          'STATUS_UPDATE',
          complaintId
        );
      }

      logAdminActivity(
        adminId,
        'STATUS_CHANGED',
        'COMPLAINT',
        complaintId,
        `Changed ${row.num} status: ${row.status} -> ${status}`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, status });
  } catch (err) {
    console.error('Update status error:', err);
    res.status(500).json({ error: 'Unable to update complaint status.' });
  }
});

adminRouter.post('/complaints/:id/notes', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const complaintId = Number(req.params.id);
    const note = sanitizeText(req.body?.note, 1500);

    if (note.length < 4) {
      res.status(400).json({ error: 'Internal note must be at least 4 characters.' });
      return;
    }

    const row = db
      .prepare('SELECT id, complaint_number AS num FROM complaints WHERE id = ?')
      .get(complaintId) as { id: number; num: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    logAdminActivity(adminId, 'ADMIN_INTERNAL_NOTE', 'COMPLAINT', complaintId, note);
    res.status(201).json({ success: true });
  } catch (err) {
    console.error('Internal note error:', err);
    res.status(500).json({ error: 'Unable to save internal note.' });
  }
});

adminRouter.post('/complaints/:id/message', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const complaintId = Number(req.params.id);
    const subject = sanitizeText(req.body?.subject, 180) || 'Administrative Update';
    const message = sanitizeText(req.body?.message, 2500);

    if (message.length < 3) {
      res.status(400).json({ error: 'Please write a message before sending.' });
      return;
    }

    const row = db
      .prepare('SELECT id, complaint_number AS num, citizen_id AS citizenId FROM complaints WHERE id = ?')
      .get(complaintId) as { id: number; num: string; citizenId: number } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO messages (
          complaint_id, sender_id, receiver_id, sender_name, sender_email,
          subject, message, message_type, read_status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 'ADMIN_REPLY', 1)
      `).run(
        complaintId,
        adminId,
        row.citizenId,
        req.user!.fullName,
        req.user!.email,
        subject,
        message
      );

      notifyUser(
        row.citizenId,
        `Message from Administration (${row.num})`,
        `${subject}: ${message.slice(0, 140)}`,
        'ADMIN_MESSAGE',
        complaintId
      );

      logAdminActivity(
        adminId,
        'ADMIN_MESSAGE_SENT',
        'COMPLAINT',
        complaintId,
        `Sent message to citizen on ${row.num}: ${subject}`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.status(201).json({ success: true });
  } catch (err) {
    console.error('Admin send message error:', err);
    res.status(500).json({ error: 'Unable to send message to citizen.' });
  }
});

adminRouter.post('/complaints/:id/close', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const complaintId = Number(req.params.id);
    const remarks =
      sanitizeText(req.body?.remarks, 800) ||
      'Resolution proof reviewed and complaint officially closed by Administration.';

    const row = db
      .prepare('SELECT id, complaint_number AS num, citizen_id AS citizenId, status FROM complaints WHERE id = ?')
      .get(complaintId) as { id: number; num: string; citizenId: number; status: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`UPDATE complaints SET status = 'CLOSED', updated_at = datetime('now') WHERE id = ?`).run(
        complaintId
      );
      db.prepare(`
        INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
        VALUES (?, ?, ?, 'CLOSED', ?)
      `).run(complaintId, adminId, row.status, remarks);

      notifyUser(
        row.citizenId,
        `Complaint ${row.num} Closed`,
        remarks,
        'COMPLAINT_CLOSED',
        complaintId
      );

      logAdminActivity(
        adminId,
        'COMPLAINT_CLOSED',
        'COMPLAINT',
        complaintId,
        `Closed ${row.num}: ${remarks}`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, status: 'CLOSED' });
  } catch (err) {
    console.error('Admin close complaint error:', err);
    res.status(500).json({ error: 'Unable to close complaint.' });
  }
});

adminRouter.post('/complaints/:id/reopen-review', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const complaintId = Number(req.params.id);
    const decision = sanitizeText(req.body?.decision, 24).toUpperCase();
    const remarks = sanitizeText(req.body?.remarks, 800);

    if (decision !== 'APPROVE' && decision !== 'DECLINE') {
      res.status(400).json({ error: 'Decision must be APPROVE or DECLINE.' });
      return;
    }
    if (remarks.length < 6) {
      res.status(400).json({ error: 'Please include review remarks (minimum 6 characters).' });
      return;
    }

    const row = db
      .prepare('SELECT id, complaint_number AS num, citizen_id AS citizenId, status FROM complaints WHERE id = ?')
      .get(complaintId) as { id: number; num: string; citizenId: number; status: string } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    const nextStatus = decision === 'APPROVE' ? 'UNDER_REVIEW' : 'CLOSED';

    db.exec('BEGIN');
    try {
      db.prepare(`UPDATE complaints SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
        nextStatus,
        complaintId
      );
      db.prepare(`
        INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        complaintId,
        adminId,
        row.status,
        nextStatus,
        `Reopening Request ${decision === 'APPROVE' ? 'Approved' : 'Reviewed & Closed'}: ${remarks}`
      );

      notifyUser(
        row.citizenId,
        `Reopening Request Reviewed (${row.num})`,
        remarks,
        'REOPEN_REVIEWED',
        complaintId
      );

      const activeAssign = db
        .prepare('SELECT officer_id AS officerId FROM assignments WHERE complaint_id = ? AND active = 1')
        .get(complaintId) as { officerId: number } | undefined;
      if (activeAssign) {
        notifyUser(
          activeAssign.officerId,
          `Reopening Reviewed (${row.num})`,
          `Admin decision: ${decision}. ${remarks}`,
          'REOPEN_REVIEWED',
          complaintId
        );
      }

      logAdminActivity(
        adminId,
        'REOPEN_REVIEWED',
        'COMPLAINT',
        complaintId,
        `Reopening ${decision} on ${row.num}: ${remarks}`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, status: nextStatus });
  } catch (err) {
    console.error('Reopen review error:', err);
    res.status(500).json({ error: 'Unable to review reopening request.' });
  }
});

// ============================================================================
// 5. CITIZEN COMMUNICATION CENTER (All Messages, Feedback, Service Requests, Docs)
// ============================================================================

interface UnifiedCommunicationRow {
  uid: string;
  source: 'MESSAGE' | 'FEEDBACK' | 'SERVICE_REQUEST';
  sourceId: number;
  itemType: string;
  complaintId: number | null;
  complaintNumber: string | null;
  senderId: number | null;
  senderName: string;
  senderEmail: string | null;
  senderMobile: string | null;
  subject: string;
  body: string;
  rating: number | null;
  serviceStatus: string | null;
  readStatus: number;
  attachmentCount: number;
  createdAt: string;
}

adminRouter.get('/communications', (req: AuthRequest, res: Response) => {
  try {
    const filter = sanitizeText(req.query.filter, 32).toUpperCase() || 'ALL';
    const search = sanitizeText(req.query.search, 120).toLowerCase();

    const msgRows = db
      .prepare(`
        SELECT
          m.id AS sourceId,
          m.message_type AS itemType,
          m.complaint_id AS complaintId,
          c.complaint_number AS complaintNumber,
          m.sender_id AS senderId,
          COALESCE(u.full_name, m.sender_name, 'Public Visitor') AS senderName,
          COALESCE(u.email, m.sender_email) AS senderEmail,
          u.mobile AS senderMobile,
          m.subject,
          m.message AS body,
          m.read_status AS readStatus,
          m.created_at AS createdAt,
          (SELECT COUNT(*) FROM attachments a WHERE a.complaint_id = m.complaint_id) AS attachmentCount
        FROM messages m
        LEFT JOIN users u ON u.id = m.sender_id
        LEFT JOIN complaints c ON c.id = m.complaint_id
        WHERE m.archived = 0 AND m.message_type != 'ADMIN_REPLY'
      `)
      .all() as Array<Omit<UnifiedCommunicationRow, 'uid' | 'source' | 'rating' | 'serviceStatus'>>;

    const fbRows = db
      .prepare(`
        SELECT
          f.id AS sourceId,
          f.complaint_id AS complaintId,
          c.complaint_number AS complaintNumber,
          c.title AS complaintTitle,
          f.citizen_id AS senderId,
          u.full_name AS senderName,
          u.email AS senderEmail,
          u.mobile AS senderMobile,
          f.rating,
          COALESCE(f.comments, 'Citizen submitted star rating without written comments.') AS body,
          f.read_status AS readStatus,
          f.created_at AS createdAt,
          (SELECT COUNT(*) FROM attachments a WHERE a.complaint_id = f.complaint_id) AS attachmentCount
        FROM feedback f
        JOIN users u ON u.id = f.citizen_id
        JOIN complaints c ON c.id = f.complaint_id
      `)
      .all() as Array<{
      sourceId: number;
      complaintId: number;
      complaintNumber: string;
      complaintTitle: string;
      senderId: number;
      senderName: string;
      senderEmail: string;
      senderMobile: string;
      rating: number;
      body: string;
      readStatus: number;
      createdAt: string;
      attachmentCount: number;
    }>;

    const srRows = db
      .prepare(`
        SELECT
          sr.id AS sourceId,
          sr.request_number AS requestNumber,
          sr.citizen_id AS senderId,
          u.full_name AS senderName,
          u.email AS senderEmail,
          u.mobile AS senderMobile,
          sr.service_type AS serviceType,
          sr.description AS body,
          sr.location,
          sr.status AS serviceStatus,
          sr.read_status AS readStatus,
          sr.created_at AS createdAt
        FROM service_requests sr
        JOIN users u ON u.id = sr.citizen_id
      `)
      .all() as Array<{
      sourceId: number;
      requestNumber: string;
      senderId: number;
      senderName: string;
      senderEmail: string;
      senderMobile: string;
      serviceType: string;
      body: string;
      location: string;
      serviceStatus: string;
      readStatus: number;
      createdAt: string;
    }>;

    let combined: UnifiedCommunicationRow[] = [
      ...msgRows.map((m) => ({
        uid: `MESSAGE-${m.sourceId}`,
        source: 'MESSAGE' as const,
        sourceId: m.sourceId,
        itemType: m.itemType,
        complaintId: m.complaintId,
        complaintNumber: m.complaintNumber,
        senderId: m.senderId,
        senderName: m.senderName,
        senderEmail: m.senderEmail,
        senderMobile: m.senderMobile,
        subject: m.subject,
        body: m.body,
        rating: null,
        serviceStatus: null,
        readStatus: m.readStatus,
        attachmentCount: m.attachmentCount || 0,
        createdAt: m.createdAt,
      })),
      ...fbRows.map((f) => ({
        uid: `FEEDBACK-${f.sourceId}`,
        source: 'FEEDBACK' as const,
        sourceId: f.sourceId,
        itemType: 'FEEDBACK',
        complaintId: f.complaintId,
        complaintNumber: f.complaintNumber,
        senderId: f.senderId,
        senderName: f.senderName,
        senderEmail: f.senderEmail,
        senderMobile: f.senderMobile,
        subject: `Citizen Feedback (${f.rating}/5) · ${f.complaintTitle}`,
        body: f.body,
        rating: f.rating,
        serviceStatus: null,
        readStatus: f.readStatus,
        attachmentCount: f.attachmentCount || 0,
        createdAt: f.createdAt,
      })),
      ...srRows.map((sr) => ({
        uid: `SERVICE_REQUEST-${sr.sourceId}`,
        source: 'SERVICE_REQUEST' as const,
        sourceId: sr.sourceId,
        itemType: 'SERVICE_REQUEST',
        complaintId: null,
        complaintNumber: sr.requestNumber,
        senderId: sr.senderId,
        senderName: sr.senderName,
        senderEmail: sr.senderEmail,
        senderMobile: sr.senderMobile,
        subject: `Service Request ${sr.requestNumber}: ${sr.serviceType}`,
        body: `${sr.body} (Location: ${sr.location})`,
        rating: null,
        serviceStatus: sr.serviceStatus,
        readStatus: sr.readStatus,
        attachmentCount: 0,
        createdAt: sr.createdAt,
      })),
    ];

    // Sort newest first
    combined.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.sourceId - a.sourceId));

    const counts = {
      all: combined.length,
      unread: combined.filter((i) => i.readStatus === 0).length,
      complaintRelated: combined.filter(
        (i) =>
          i.source === 'MESSAGE' &&
          (i.itemType === 'COMPLAINT_MESSAGE' ||
            i.itemType === 'ADDITIONAL_INFO' ||
            i.itemType === 'CANCEL_REQUEST' ||
            i.complaintId !== null)
      ).length,
      generalInquiries: combined.filter(
        (i) => i.source === 'MESSAGE' && i.itemType === 'GENERAL_QUERY'
      ).length,
      feedback: combined.filter((i) => i.itemType === 'FEEDBACK').length,
      serviceRequests: combined.filter((i) => i.itemType === 'SERVICE_REQUEST').length,
      reopeningRequests: combined.filter((i) => i.itemType === 'REOPEN_REQUEST').length,
    };

    if (filter === 'UNREAD') {
      combined = combined.filter((i) => i.readStatus === 0);
    } else if (filter === 'COMPLAINT_RELATED') {
      combined = combined.filter(
        (i) =>
          i.itemType === 'COMPLAINT_MESSAGE' ||
          i.itemType === 'ADDITIONAL_INFO' ||
          i.itemType === 'CANCEL_REQUEST' ||
          (i.source === 'MESSAGE' && i.complaintId !== null)
      );
    } else if (filter === 'GENERAL_INQUIRIES') {
      combined = combined.filter((i) => i.itemType === 'GENERAL_QUERY');
    } else if (filter === 'FEEDBACK') {
      combined = combined.filter((i) => i.itemType === 'FEEDBACK');
    } else if (filter === 'SERVICE_REQUESTS') {
      combined = combined.filter((i) => i.itemType === 'SERVICE_REQUEST');
    } else if (filter === 'REOPENING_REQUESTS') {
      combined = combined.filter((i) => i.itemType === 'REOPEN_REQUEST');
    }

    if (search) {
      combined = combined.filter((i) => {
        const hay = `${i.subject} ${i.body} ${i.senderName} ${i.senderEmail || ''} ${i.complaintNumber || ''}`.toLowerCase();
        return hay.includes(search);
      });
    }

    res.json({ items: combined, counts });
  } catch (err) {
    console.error('Admin communications list error:', err);
    res.status(500).json({ error: 'Unable to load citizen communications.' });
  }
});

adminRouter.get('/communications/:source/:id', (req: AuthRequest, res: Response) => {
  try {
    const source = sanitizeText(req.params.source, 32).toUpperCase();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid communication ID.' });
      return;
    }

    let senderId: number | null = null;
    let senderEmail: string | null = null;
    let senderName = 'Citizen';
    let senderMobile: string | null = null;
    let complaintId: number | null = null;
    let item: Record<string, unknown> | null = null;

    if (source === 'MESSAGE') {
      const row = db
        .prepare(`
          SELECT
            m.id, m.complaint_id AS complaintId, m.sender_id AS senderId,
            m.sender_name AS rawName, m.sender_email AS rawEmail,
            m.subject, m.message AS body, m.message_type AS itemType,
            m.read_status AS readStatus, m.created_at AS createdAt
          FROM messages m
          WHERE m.id = ?
        `)
        .get(id) as Record<string, unknown> | undefined;

      if (!row) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      senderId = (row.senderId as number | null) ?? null;
      senderEmail = (row.rawEmail as string | null) ?? null;
      senderName = (row.rawName as string | null) || 'Visitor';
      complaintId = (row.complaintId as number | null) ?? null;
      item = { ...row, source: 'MESSAGE', sourceId: id };
    } else if (source === 'FEEDBACK') {
      const row = db
        .prepare(`
          SELECT
            f.id, f.complaint_id AS complaintId, f.citizen_id AS senderId,
            f.rating, f.comments AS body, f.read_status AS readStatus, f.created_at AS createdAt,
            c.title AS complaintTitle
          FROM feedback f
          JOIN complaints c ON c.id = f.complaint_id
          WHERE f.id = ?
        `)
        .get(id) as Record<string, unknown> | undefined;

      if (!row) {
        res.status(404).json({ error: 'Feedback record not found.' });
        return;
      }
      senderId = row.senderId as number;
      complaintId = row.complaintId as number;
      item = {
        ...row,
        source: 'FEEDBACK',
        sourceId: id,
        itemType: 'FEEDBACK',
        subject: `Resolution Rating ${row.rating}/5 · ${row.complaintTitle}`,
      };
    } else if (source === 'SERVICE_REQUEST') {
      const row = db
        .prepare(`
          SELECT
            sr.id, sr.request_number AS requestNumber, sr.citizen_id AS senderId,
            sr.service_type AS serviceType, sr.description AS body,
            sr.location, sr.status AS serviceStatus, sr.read_status AS readStatus,
            sr.created_at AS createdAt
          FROM service_requests sr
          WHERE sr.id = ?
        `)
        .get(id) as Record<string, unknown> | undefined;

      if (!row) {
        res.status(404).json({ error: 'Service request not found.' });
        return;
      }
      senderId = row.senderId as number;
      item = {
        ...row,
        source: 'SERVICE_REQUEST',
        sourceId: id,
        itemType: 'SERVICE_REQUEST',
        subject: `Service Request ${row.requestNumber}: ${row.serviceType}`,
      };
    } else {
      res.status(400).json({ error: 'Unsupported communication source.' });
      return;
    }

    let senderProfile: Record<string, unknown> | null = null;
    if (senderId) {
      senderProfile = db
        .prepare(`
          SELECT id, full_name AS fullName, email, mobile, address, city, pincode, active, created_at AS createdAt
          FROM users WHERE id = ?
        `)
        .get(senderId) as Record<string, unknown> | null;
      if (senderProfile) {
        senderName = senderProfile.fullName as string;
        senderEmail = senderProfile.email as string;
        senderMobile = senderProfile.mobile as string;
        senderProfile = { ...senderProfile, active: Boolean(senderProfile.active) };
      }
    }

    let relatedComplaint: Record<string, unknown> | null = null;
    let attachments: Array<Record<string, unknown>> = [];
    if (complaintId) {
      relatedComplaint = db
        .prepare(`
          SELECT
            c.id, c.complaint_number AS complaintNumber, c.title, c.category, c.status,
            c.priority, c.location, c.submitted_at AS submittedAt,
            d.department_name AS departmentName
          FROM complaints c
          LEFT JOIN departments d ON d.id = c.department_id
          WHERE c.id = ?
        `)
        .get(complaintId) as Record<string, unknown> | null;

      attachments = db
        .prepare(`
          SELECT
            a.id, a.file_name AS fileName, a.file_type AS fileType, a.file_role AS fileRole,
            a.uploaded_at AS uploadedAt, u.role AS uploadedByRole
          FROM attachments a
          JOIN users u ON u.id = a.uploaded_by
          WHERE a.complaint_id = ?
          ORDER BY a.uploaded_at ASC
        `)
        .all(complaintId) as Array<Record<string, unknown>>;
    }

    // Complete conversation history: by complaint_id if linked, else by sender user or email
    let conversationHistory: Array<Record<string, unknown>> = [];
    if (complaintId) {
      conversationHistory = db
        .prepare(`
          SELECT
            m.id, m.sender_id AS senderId,
            COALESCE(u.full_name, m.sender_name, 'Citizen') AS senderName,
            COALESCE(u.role, CASE WHEN m.message_type = 'ADMIN_REPLY' THEN 'ADMIN' ELSE 'CITIZEN' END) AS senderRole,
            m.subject, m.message, m.message_type AS messageType, m.created_at AS createdAt
          FROM messages m
          LEFT JOIN users u ON u.id = m.sender_id
          WHERE m.complaint_id = ?
          ORDER BY m.created_at ASC, m.id ASC
        `)
        .all(complaintId) as Array<Record<string, unknown>>;
    } else if (senderId) {
      conversationHistory = db
        .prepare(`
          SELECT
            m.id, m.sender_id AS senderId,
            COALESCE(u.full_name, m.sender_name, 'Citizen') AS senderName,
            COALESCE(u.role, CASE WHEN m.message_type = 'ADMIN_REPLY' THEN 'ADMIN' ELSE 'CITIZEN' END) AS senderRole,
            m.subject, m.message, m.message_type AS messageType, m.created_at AS createdAt
          FROM messages m
          LEFT JOIN users u ON u.id = m.sender_id
          WHERE m.sender_id = ? OR m.receiver_id = ?
          ORDER BY m.created_at ASC, m.id ASC
        `)
        .all(senderId, senderId) as Array<Record<string, unknown>>;
    } else if (senderEmail) {
      conversationHistory = db
        .prepare(`
          SELECT
            m.id, m.sender_id AS senderId,
            COALESCE(u.full_name, m.sender_name, 'Visitor') AS senderName,
            COALESCE(u.role, CASE WHEN m.message_type = 'ADMIN_REPLY' THEN 'ADMIN' ELSE 'VISITOR' END) AS senderRole,
            m.subject, m.message, m.message_type AS messageType, m.created_at AS createdAt
          FROM messages m
          LEFT JOIN users u ON u.id = m.sender_id
          WHERE LOWER(m.sender_email) = LOWER(?)
          ORDER BY m.created_at ASC, m.id ASC
        `)
        .all(senderEmail) as Array<Record<string, unknown>>;
    }

    res.json({
      item,
      sender: {
        id: senderId,
        fullName: senderName,
        email: senderEmail,
        mobile: senderMobile,
        profile: senderProfile,
      },
      relatedComplaint,
      attachments,
      conversationHistory,
    });
  } catch (err) {
    console.error('Communication detail error:', err);
    res.status(500).json({ error: 'Unable to load communication details.' });
  }
});

adminRouter.patch('/communications/:source/:id/read', (req: AuthRequest, res: Response) => {
  try {
    const source = sanitizeText(req.params.source, 32).toUpperCase();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid ID.' });
      return;
    }

    if (source === 'MESSAGE') {
      db.prepare('UPDATE messages SET read_status = 1 WHERE id = ?').run(id);
    } else if (source === 'FEEDBACK') {
      db.prepare('UPDATE feedback SET read_status = 1 WHERE id = ?').run(id);
    } else if (source === 'SERVICE_REQUEST') {
      db.prepare('UPDATE service_requests SET read_status = 1 WHERE id = ?').run(id);
    } else {
      res.status(400).json({ error: 'Unsupported communication source.' });
      return;
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Mark communication read error:', err);
    res.status(500).json({ error: 'Unable to mark item as read.' });
  }
});

adminRouter.post('/communications/:source/:id/reply', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const source = sanitizeText(req.params.source, 32).toUpperCase();
    const id = Number(req.params.id);
    const subjectInput = sanitizeText(req.body?.subject, 180);
    const replyText = sanitizeText(req.body?.message, 2500);

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid communication ID.' });
      return;
    }
    if (replyText.length < 3) {
      res.status(400).json({ error: 'Please write a reply message before sending.' });
      return;
    }

    let receiverId: number | null = null;
    let complaintId: number | null = null;
    let targetEmail: string | null = null;
    let defaultSubject = 'Administration Reply';

    if (source === 'MESSAGE') {
      const m = db
        .prepare('SELECT id, complaint_id AS complaintId, sender_id AS senderId, sender_email AS senderEmail, subject FROM messages WHERE id = ?')
        .get(id) as
        | { id: number; complaintId: number | null; senderId: number | null; senderEmail: string | null; subject: string }
        | undefined;
      if (!m) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      receiverId = m.senderId;
      complaintId = m.complaintId;
      targetEmail = m.senderEmail;
      defaultSubject = `Re: ${m.subject}`;
    } else if (source === 'FEEDBACK') {
      const f = db
        .prepare('SELECT id, complaint_id AS complaintId, citizen_id AS citizenId FROM feedback WHERE id = ?')
        .get(id) as { id: number; complaintId: number; citizenId: number } | undefined;
      if (!f) {
        res.status(404).json({ error: 'Feedback not found.' });
        return;
      }
      receiverId = f.citizenId;
      complaintId = f.complaintId;
      defaultSubject = 'Re: Resolution Feedback';
    } else if (source === 'SERVICE_REQUEST') {
      const sr = db
        .prepare('SELECT id, request_number AS reqNum, citizen_id AS citizenId FROM service_requests WHERE id = ?')
        .get(id) as { id: number; reqNum: string; citizenId: number } | undefined;
      if (!sr) {
        res.status(404).json({ error: 'Service request not found.' });
        return;
      }
      receiverId = sr.citizenId;
      defaultSubject = `Re: Service Request ${sr.reqNum}`;
    } else {
      res.status(400).json({ error: 'Unsupported communication source.' });
      return;
    }

    const finalSubject = subjectInput || defaultSubject;

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO messages (
          complaint_id, sender_id, receiver_id, sender_name, sender_email,
          subject, message, message_type, read_status
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 'ADMIN_REPLY', 1)
      `).run(
        complaintId,
        adminId,
        receiverId,
        req.user!.fullName,
        targetEmail || req.user!.email,
        finalSubject,
        replyText
      );

      if (source === 'MESSAGE') {
        db.prepare('UPDATE messages SET read_status = 1 WHERE id = ?').run(id);
      } else if (source === 'FEEDBACK') {
        db.prepare('UPDATE feedback SET read_status = 1 WHERE id = ?').run(id);
      } else {
        db.prepare('UPDATE service_requests SET read_status = 1 WHERE id = ?').run(id);
      }

      if (receiverId) {
        notifyUser(
          receiverId,
          finalSubject,
          replyText.slice(0, 160),
          'ADMIN_REPLY',
          complaintId
        );
      }

      logAdminActivity(
        adminId,
        'ADMIN_MESSAGE_SENT',
        source,
        id,
        `Replied (${finalSubject}) to ${targetEmail || `User #${receiverId ?? 'Guest'}`}`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.status(201).json({ success: true });
  } catch (err) {
    console.error('Reply to communication error:', err);
    res.status(500).json({ error: 'Unable to send reply.' });
  }
});

adminRouter.patch('/service-requests/:id/status', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const id = Number(req.params.id);
    const status = sanitizeText(req.body?.status, 24).toUpperCase();

    if (!VALID_SERVICE_STATUSES.has(status)) {
      res.status(400).json({ error: 'Invalid service request status.' });
      return;
    }

    const row = db
      .prepare('SELECT id, request_number AS reqNum, citizen_id AS citizenId FROM service_requests WHERE id = ?')
      .get(id) as { id: number; reqNum: string; citizenId: number } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Service request not found.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE service_requests SET status = ?, read_status = 1 WHERE id = ?').run(status, id);
      notifyUser(
        row.citizenId,
        `Service Request ${row.reqNum} Updated`,
        `Your service request status is now ${status.replace(/_/g, ' ')}.`,
        'SERVICE_REQUEST_UPDATE',
        id
      );
      logAdminActivity(
        adminId,
        'SERVICE_REQUEST_UPDATED',
        'SERVICE_REQUEST',
        id,
        `Updated ${row.reqNum} to ${status}`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, status });
  } catch (err) {
    console.error('Update service request error:', err);
    res.status(500).json({ error: 'Unable to update service request status.' });
  }
});

// ============================================================================
// 6. CITIZEN MANAGEMENT
// ============================================================================

adminRouter.get('/citizens', (req: AuthRequest, res: Response) => {
  try {
    const search = sanitizeText(req.query.search, 120).toLowerCase();
    const status = sanitizeText(req.query.status, 16).toUpperCase();

    const conditions: string[] = ["u.role = 'CITIZEN'"];
    const params: Array<string | number> = [];

    if (search) {
      conditions.push(`(
        LOWER(u.full_name) LIKE ?
        OR LOWER(u.email) LIKE ?
        OR LOWER(u.mobile) LIKE ?
        OR LOWER(COALESCE(u.city, '')) LIKE ?
        OR LOWER(COALESCE(u.pincode, '')) LIKE ?
      )`);
      const p = `%${search}%`;
      params.push(p, p, p, p, p);
    }

    if (status === 'ACTIVE') {
      conditions.push('u.active = 1');
    } else if (status === 'INACTIVE') {
      conditions.push('u.active = 0');
    }

    const citizens = db
      .prepare(`
        SELECT
          u.id,
          u.full_name AS fullName,
          u.email,
          u.mobile,
          u.city,
          u.pincode,
          u.active,
          u.block_reason AS blockReason,
          u.created_at AS createdAt,
          (SELECT COUNT(*) FROM complaints c WHERE c.citizen_id = u.id) AS totalComplaints,
          (SELECT COUNT(*) FROM complaints c WHERE c.citizen_id = u.id AND c.status NOT IN ('RESOLVED', 'CLOSED', 'REJECTED')) AS activeComplaints,
          (SELECT COUNT(*) FROM messages m WHERE m.sender_id = u.id) AS messageCount
        FROM users u
        WHERE ${conditions.join(' AND ')}
        ORDER BY u.created_at DESC, u.id DESC
      `)
      .all(...params) as Array<Record<string, unknown>>;

    res.json({
      citizens: citizens.map((c) => ({ ...c, active: Boolean(c.active) })),
    });
  } catch (err) {
    console.error('Admin citizens list error:', err);
    res.status(500).json({ error: 'Unable to load citizens directory.' });
  }
});

adminRouter.get('/citizens/:id', (req: AuthRequest, res: Response) => {
  try {
    const citizenId = Number(req.params.id);
    if (!Number.isInteger(citizenId) || citizenId <= 0) {
      res.status(400).json({ error: 'Invalid citizen ID.' });
      return;
    }

    const profile = db
      .prepare(`
        SELECT
          id, full_name AS fullName, email, mobile, address, city, pincode,
          active, block_reason AS blockReason, created_at AS createdAt
        FROM users
        WHERE id = ? AND role = 'CITIZEN'
      `)
      .get(citizenId) as Record<string, unknown> | undefined;

    if (!profile) {
      res.status(404).json({ error: 'Citizen account not found.' });
      return;
    }

    const complaints = db
      .prepare(`
        SELECT
          c.id,
          c.complaint_number AS complaintNumber,
          c.title,
          c.category,
          c.priority,
          c.status,
          c.submitted_at AS submittedAt,
          d.department_name AS departmentName
        FROM complaints c
        LEFT JOIN departments d ON d.id = c.department_id
        WHERE c.citizen_id = ?
        ORDER BY c.submitted_at DESC, c.id DESC
      `)
      .all(citizenId);

    const messages = db
      .prepare(`
        SELECT
          m.id,
          m.complaint_id AS complaintId,
          c.complaint_number AS complaintNumber,
          m.subject,
          m.message,
          m.message_type AS messageType,
          m.created_at AS createdAt
        FROM messages m
        LEFT JOIN complaints c ON c.id = m.complaint_id
        WHERE m.sender_id = ? OR m.receiver_id = ?
        ORDER BY m.created_at DESC, m.id DESC
      `)
      .all(citizenId, citizenId);

    const feedback = db
      .prepare(`
        SELECT
          f.id,
          f.complaint_id AS complaintId,
          c.complaint_number AS complaintNumber,
          f.rating,
          f.comments,
          f.created_at AS createdAt
        FROM feedback f
        JOIN complaints c ON c.id = f.complaint_id
        WHERE f.citizen_id = ?
        ORDER BY f.created_at DESC
      `)
      .all(citizenId);

    res.json({
      citizen: { ...profile, active: Boolean(profile.active) },
      complaints,
      messages,
      feedback,
    });
  } catch (err) {
    console.error('Admin citizen detail error:', err);
    res.status(500).json({ error: 'Unable to load citizen profile.' });
  }
});

adminRouter.patch('/citizens/:id/status', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const citizenId = Number(req.params.id);
    const active = Boolean(req.body?.active);
    const reason = sanitizeText(req.body?.reason, 500);

    if (reason.length < 5) {
      res.status(400).json({ error: 'Please record a clear reason (minimum 5 characters) for this account action.' });
      return;
    }

    const row = db
      .prepare("SELECT id, email, full_name AS fullName, active FROM users WHERE id = ? AND role = 'CITIZEN'")
      .get(citizenId) as { id: number; email: string; fullName: string; active: number } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Citizen account not found.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE users SET active = ?, block_reason = ? WHERE id = ?').run(
        active ? 1 : 0,
        active ? null : reason,
        citizenId
      );

      if (!active) {
        revokeAllUserSessions(citizenId);
      }

      logAdminActivity(
        adminId,
        active ? 'CITIZEN_ACTIVATED' : 'CITIZEN_DEACTIVATED',
        'USER',
        citizenId,
        `${active ? 'Activated' : 'Deactivated'} ${row.email} (${reason})`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, active });
  } catch (err) {
    console.error('Update citizen status error:', err);
    res.status(500).json({ error: 'Unable to update citizen account status.' });
  }
});

// ============================================================================
// 7. ACTIVITY LOGS
// ============================================================================

adminRouter.get('/activity-logs', (req: AuthRequest, res: Response) => {
  try {
    const search = sanitizeText(req.query.search, 120).toLowerCase();
    const action = sanitizeText(req.query.action, 80).toUpperCase();
    const entityType = sanitizeText(req.query.entityType, 40).toUpperCase();
    const dateFrom = sanitizeText(req.query.dateFrom, 20);
    const dateTo = sanitizeText(req.query.dateTo, 20);
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(50, Math.max(10, Number(req.query.pageSize) || 20));

    const conditions: string[] = ['1=1'];
    const params: Array<string | number> = [];

    if (search) {
      conditions.push(`(
        LOWER(al.action) LIKE ?
        OR LOWER(COALESCE(al.details, '')) LIKE ?
        OR LOWER(COALESCE(u.email, '')) LIKE ?
        OR LOWER(COALESCE(u.full_name, '')) LIKE ?
      )`);
      const p = `%${search}%`;
      params.push(p, p, p, p);
    }

    if (action && action !== 'ALL') {
      conditions.push('al.action = ?');
      params.push(action);
    }

    if (entityType && entityType !== 'ALL') {
      conditions.push('al.entity_type = ?');
      params.push(entityType);
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
      conditions.push('date(al.created_at) >= date(?)');
      params.push(dateFrom);
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
      conditions.push('date(al.created_at) <= date(?)');
      params.push(dateTo);
    }

    const whereSql = conditions.join(' AND ');
    const totalRow = db
      .prepare(`
        SELECT COUNT(*) AS total
        FROM activity_logs al
        LEFT JOIN users u ON u.id = al.user_id
        WHERE ${whereSql}
      `)
      .get(...params) as { total: number };

    const totalCount = totalRow.total || 0;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * pageSize;

    const logs = db
      .prepare(`
        SELECT
          al.id,
          al.user_id AS userId,
          COALESCE(u.full_name, 'System / Public') AS actorName,
          u.email AS actorEmail,
          u.role AS actorRole,
          al.action,
          al.entity_type AS entityType,
          al.entity_id AS entityId,
          al.details,
          al.created_at AS createdAt
        FROM activity_logs al
        LEFT JOIN users u ON u.id = al.user_id
        WHERE ${whereSql}
        ORDER BY al.id DESC
        LIMIT ? OFFSET ?
      `)
      .all(...params, pageSize, offset);

    const actions = db
      .prepare('SELECT DISTINCT action FROM activity_logs ORDER BY action ASC')
      .all() as Array<{ action: string }>;

    const entityTypes = db
      .prepare('SELECT DISTINCT entity_type AS entityType FROM activity_logs ORDER BY entity_type ASC')
      .all() as Array<{ entityType: string }>;

    res.json({
      logs,
      availableActions: actions.map((a) => a.action),
      availableEntityTypes: entityTypes.map((e) => e.entityType),
      pagination: {
        page: safePage,
        pageSize,
        totalCount,
        totalPages,
      },
    });
  } catch (err) {
    console.error('Admin activity logs error:', err);
    res.status(500).json({ error: 'Unable to load activity logs.' });
  }
});

// ============================================================================
// 8. DEPARTMENT MANAGEMENT
// ============================================================================

adminRouter.get('/departments', (req: AuthRequest, res: Response) => {
  try {
    const search = sanitizeText(req.query.search, 120).toLowerCase();
    const status = sanitizeText(req.query.status, 16).toUpperCase();

    const conditions: string[] = ['1=1'];
    const params: Array<string | number> = [];

    if (search) {
      conditions.push(`(
        LOWER(d.department_name) LIKE ?
        OR LOWER(d.contact_email) LIKE ?
        OR LOWER(COALESCE(d.description, '')) LIKE ?
      )`);
      const p = `%${search}%`;
      params.push(p, p, p);
    }

    if (status === 'ACTIVE') {
      conditions.push('d.active = 1');
    } else if (status === 'INACTIVE') {
      conditions.push('d.active = 0');
    }

    const departments = db
      .prepare(`
        SELECT
          d.id,
          d.department_name AS departmentName,
          d.description,
          d.contact_email AS contactEmail,
          d.active,
          d.created_at AS createdAt,
          (SELECT COUNT(*) FROM users u WHERE u.department_id = d.id AND u.role = 'OFFICER' AND u.active = 1) AS officerCount,
          (SELECT COUNT(*) FROM complaints c WHERE c.department_id = d.id) AS totalComplaints,
          (SELECT COUNT(*) FROM complaints c WHERE c.department_id = d.id AND c.status NOT IN ('RESOLVED', 'CLOSED', 'REJECTED')) AS openComplaints,
          (SELECT COUNT(*) FROM complaints c WHERE c.department_id = d.id AND c.status IN ('RESOLVED', 'CLOSED')) AS resolvedComplaints
        FROM departments d
        WHERE ${conditions.join(' AND ')}
        ORDER BY d.id ASC
      `)
      .all(...params) as Array<Record<string, unknown>>;

    res.json({
      departments: departments.map((d) => ({ ...d, active: Boolean(d.active) })),
    });
  } catch (err) {
    console.error('List departments error:', err);
    res.status(500).json({ error: 'Unable to load departments.' });
  }
});

adminRouter.post('/departments', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const departmentName = sanitizeText(req.body?.departmentName, 120);
    const description = sanitizeText(req.body?.description, 500);
    const contactEmail = sanitizeText(req.body?.contactEmail, 191).toLowerCase();

    if (departmentName.length < 3) {
      res.status(400).json({ error: 'Department name must be at least 3 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contactEmail)) {
      res.status(400).json({ error: 'Enter a valid department contact email.' });
      return;
    }

    const dup = db
      .prepare('SELECT id FROM departments WHERE LOWER(department_name) = LOWER(?)')
      .get(departmentName);
    if (dup) {
      res.status(409).json({ error: 'A department with this name already exists.' });
      return;
    }

    let deptId = 0;
    db.exec('BEGIN');
    try {
      const result = db
        .prepare(`
          INSERT INTO departments (department_name, description, contact_email, active)
          VALUES (?, ?, ?, 1)
        `)
        .run(departmentName, description || null, contactEmail);
      deptId = Number(result.lastInsertRowid);
      logAdminActivity(
        adminId,
        'DEPARTMENT_CREATED',
        'DEPARTMENT',
        deptId,
        `Created department ${departmentName}`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.status(201).json({ success: true, id: deptId });
  } catch (err) {
    console.error('Create department error:', err);
    res.status(500).json({ error: 'Unable to create department.' });
  }
});

adminRouter.put('/departments/:id', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const deptId = Number(req.params.id);
    const departmentName = sanitizeText(req.body?.departmentName, 120);
    const description = sanitizeText(req.body?.description, 500);
    const contactEmail = sanitizeText(req.body?.contactEmail, 191).toLowerCase();

    if (!Number.isInteger(deptId) || deptId <= 0) {
      res.status(400).json({ error: 'Invalid department ID.' });
      return;
    }
    if (departmentName.length < 3) {
      res.status(400).json({ error: 'Department name must be at least 3 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contactEmail)) {
      res.status(400).json({ error: 'Enter a valid department contact email.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM departments WHERE id = ?').get(deptId);
    if (!existing) {
      res.status(404).json({ error: 'Department not found.' });
      return;
    }

    const dup = db
      .prepare('SELECT id FROM departments WHERE LOWER(department_name) = LOWER(?) AND id != ?')
      .get(departmentName, deptId);
    if (dup) {
      res.status(409).json({ error: 'Another department already uses that name.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE departments
        SET department_name = ?, description = ?, contact_email = ?
        WHERE id = ?
      `).run(departmentName, description || null, contactEmail, deptId);
      logAdminActivity(
        adminId,
        'DEPARTMENT_UPDATED',
        'DEPARTMENT',
        deptId,
        `Updated department ${departmentName}`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Update department error:', err);
    res.status(500).json({ error: 'Unable to update department.' });
  }
});

adminRouter.patch('/departments/:id/status', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const deptId = Number(req.params.id);
    const active = Boolean(req.body?.active);

    const row = db
      .prepare('SELECT id, department_name AS name FROM departments WHERE id = ?')
      .get(deptId) as { id: number; name: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Department not found.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE departments SET active = ? WHERE id = ?').run(active ? 1 : 0, deptId);
      logAdminActivity(
        adminId,
        active ? 'DEPARTMENT_ACTIVATED' : 'DEPARTMENT_DEACTIVATED',
        'DEPARTMENT',
        deptId,
        `${active ? 'Activated' : 'Deactivated'} department ${row.name}`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, active });
  } catch (err) {
    console.error('Toggle department status error:', err);
    res.status(500).json({ error: 'Unable to update department status.' });
  }
});

// ============================================================================
// 9. OFFICER MANAGEMENT
// ============================================================================

adminRouter.get('/officers', (req: AuthRequest, res: Response) => {
  try {
    const search = sanitizeText(req.query.search, 120).toLowerCase();
    const departmentIdRaw = sanitizeText(req.query.departmentId, 16);
    const status = sanitizeText(req.query.status, 16).toUpperCase();

    const conditions: string[] = ["u.role = 'OFFICER'"];
    const params: Array<string | number> = [];

    if (search) {
      conditions.push(`(
        LOWER(u.full_name) LIKE ?
        OR LOWER(u.email) LIKE ?
        OR LOWER(u.mobile) LIKE ?
      )`);
      const p = `%${search}%`;
      params.push(p, p, p);
    }

    if (departmentIdRaw && departmentIdRaw !== 'ALL') {
      const deptId = Number(departmentIdRaw);
      if (Number.isInteger(deptId) && deptId > 0) {
        conditions.push('u.department_id = ?');
        params.push(deptId);
      }
    }

    if (status === 'ACTIVE') {
      conditions.push('u.active = 1');
    } else if (status === 'INACTIVE') {
      conditions.push('u.active = 0');
    }

    const officers = db
      .prepare(`
        SELECT
          u.id,
          u.full_name AS fullName,
          u.email,
          u.mobile,
          u.department_id AS departmentId,
          d.department_name AS departmentName,
          u.address,
          u.city,
          u.pincode,
          u.active,
          u.block_reason AS blockReason,
          u.created_at AS createdAt,
          (
            SELECT COUNT(*) FROM assignments a
            WHERE a.officer_id = u.id AND a.active = 1
          ) AS activeAssignments,
          (
            SELECT COUNT(*) FROM assignments a
            JOIN complaints c ON c.id = a.complaint_id
            WHERE a.officer_id = u.id AND a.active = 1 AND c.status = 'IN_PROGRESS'
          ) AS inProgressCount,
          (
            SELECT COUNT(*) FROM assignments a
            JOIN complaints c ON c.id = a.complaint_id
            WHERE a.officer_id = u.id AND a.active = 1 AND c.status IN ('RESOLVED', 'CLOSED')
          ) AS resolvedCount,
          (
            SELECT COUNT(*) FROM assignments a
            WHERE a.officer_id = u.id
          ) AS totalHistoricalAssignments
        FROM users u
        LEFT JOIN departments d ON d.id = u.department_id
        WHERE ${conditions.join(' AND ')}
        ORDER BY u.created_at DESC, u.id DESC
      `)
      .all(...params) as Array<Record<string, unknown>>;

    res.json({
      officers: officers.map((o) => ({ ...o, active: Boolean(o.active) })),
    });
  } catch (err) {
    console.error('List officers error:', err);
    res.status(500).json({ error: 'Unable to load officers directory.' });
  }
});

adminRouter.get('/officers/:id', (req: AuthRequest, res: Response) => {
  try {
    const officerId = Number(req.params.id);
    if (!Number.isInteger(officerId) || officerId <= 0) {
      res.status(400).json({ error: 'Invalid officer ID.' });
      return;
    }

    const officer = db
      .prepare(`
        SELECT
          u.id, u.full_name AS fullName, u.email, u.mobile, u.department_id AS departmentId,
          d.department_name AS departmentName, u.address, u.city, u.pincode,
          u.active, u.block_reason AS blockReason, u.created_at AS createdAt
        FROM users u
        LEFT JOIN departments d ON d.id = u.department_id
        WHERE u.id = ? AND u.role = 'OFFICER'
      `)
      .get(officerId) as Record<string, unknown> | undefined;

    if (!officer) {
      res.status(404).json({ error: 'Officer account not found.' });
      return;
    }

    const assignedComplaints = db
      .prepare(`
        SELECT
          c.id,
          c.complaint_number AS complaintNumber,
          c.title,
          c.category,
          c.priority,
          c.status,
          c.location,
          a.assigned_at AS assignedAt,
          a.remarks AS assignmentRemarks,
          a.active AS assignmentActive
        FROM assignments a
        JOIN complaints c ON c.id = a.complaint_id
        WHERE a.officer_id = ?
        ORDER BY a.active DESC, a.assigned_at DESC
      `)
      .all(officerId) as Array<Record<string, unknown>>;

    res.json({
      officer: { ...officer, active: Boolean(officer.active) },
      assignedComplaints: assignedComplaints.map((c) => ({
        ...c,
        assignmentActive: Boolean(c.assignmentActive),
      })),
    });
  } catch (err) {
    console.error('Officer detail error:', err);
    res.status(500).json({ error: 'Unable to load officer details.' });
  }
});

adminRouter.post('/officers', async (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const fullName = sanitizeText(body.fullName, 120);
    const email = sanitizeText(body.email, 191).toLowerCase();
    const mobile = sanitizeText(body.mobile, 20).replace(/\D/g, '');
    const password = typeof body.password === 'string' ? body.password : '';
    const departmentId = Number(body.departmentId);
    const address = sanitizeText(body.address, 255) || 'Municipal Field Office';
    const city = sanitizeText(body.city, 100) || 'Pune';
    const pincode = sanitizeText(body.pincode, 12) || '411001';

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Officer full name must be at least 2 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (!/^\d{10,15}$/.test(mobile)) {
      res.status(400).json({ error: 'Mobile number must be 10 to 15 digits.' });
      return;
    }
    if (password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
      res.status(400).json({
        error: 'Initial password must be at least 8 characters and include uppercase, lowercase, and a number.',
      });
      return;
    }
    const dept = db
      .prepare('SELECT id, department_name AS name FROM departments WHERE id = ?')
      .get(departmentId) as { id: number; name: string } | undefined;
    if (!dept) {
      res.status(400).json({ error: 'Please assign the officer to a valid department.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const hashed = await hashPassword(password);
    let officerId = 0;

    db.exec('BEGIN');
    try {
      const result = db
        .prepare(`
          INSERT INTO users (full_name, email, mobile, password, role, department_id, address, city, pincode, active)
          VALUES (?, ?, ?, ?, 'OFFICER', ?, ?, ?, ?, 1)
        `)
        .run(fullName, email, mobile, hashed, dept.id, address, city, pincode);
      officerId = Number(result.lastInsertRowid);

      notifyUser(
        officerId,
        'Officer Account Created',
        `Your CivicShield Officer account is active for ${dept.name}.`,
        'SYSTEM',
        null
      );

      logAdminActivity(
        adminId,
        'OFFICER_CREATED',
        'USER',
        officerId,
        `Created Officer ${fullName} (${email}) in ${dept.name}`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.status(201).json({ success: true, id: officerId });
  } catch (err) {
    console.error('Create officer error:', err);
    res.status(500).json({ error: 'Unable to create officer account.' });
  }
});

adminRouter.put('/officers/:id', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const officerId = Number(req.params.id);
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const fullName = sanitizeText(body.fullName, 120);
    const mobile = sanitizeText(body.mobile, 20).replace(/\D/g, '');
    const departmentId = Number(body.departmentId);
    const address = sanitizeText(body.address, 255);
    const city = sanitizeText(body.city, 100);
    const pincode = sanitizeText(body.pincode, 12);

    const existing = db
      .prepare("SELECT id, email FROM users WHERE id = ? AND role = 'OFFICER'")
      .get(officerId) as { id: number; email: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Officer account not found.' });
      return;
    }
    if (fullName.length < 2 || !/^\d{10,15}$/.test(mobile)) {
      res.status(400).json({ error: 'Provide a valid full name and 10-15 digit mobile number.' });
      return;
    }
    const dept = db
      .prepare('SELECT id, department_name AS name FROM departments WHERE id = ?')
      .get(departmentId) as { id: number; name: string } | undefined;
    if (!dept) {
      res.status(400).json({ error: 'Select a valid department.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`
        UPDATE users
        SET full_name = ?, mobile = ?, department_id = ?, address = ?, city = ?, pincode = ?
        WHERE id = ?
      `).run(fullName, mobile, dept.id, address || null, city || null, pincode || null, officerId);

      logAdminActivity(
        adminId,
        'OFFICER_UPDATED',
        'USER',
        officerId,
        `Updated Officer ${fullName} (${existing.email}) -> ${dept.name}`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Update officer error:', err);
    res.status(500).json({ error: 'Unable to update officer profile.' });
  }
});

adminRouter.patch('/officers/:id/status', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const officerId = Number(req.params.id);
    const active = Boolean(req.body?.active);
    const reason = sanitizeText(req.body?.reason, 500);

    if (reason.length < 5) {
      res.status(400).json({ error: 'Record a reason (minimum 5 characters) for this officer status change.' });
      return;
    }

    const row = db
      .prepare("SELECT id, email FROM users WHERE id = ? AND role = 'OFFICER'")
      .get(officerId) as { id: number; email: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Officer account not found.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE users SET active = ?, block_reason = ? WHERE id = ?').run(
        active ? 1 : 0,
        active ? null : reason,
        officerId
      );
      if (!active) {
        revokeAllUserSessions(officerId);
      }
      logAdminActivity(
        adminId,
        active ? 'OFFICER_ACTIVATED' : 'OFFICER_DEACTIVATED',
        'USER',
        officerId,
        `${active ? 'Activated' : 'Deactivated'} Officer ${row.email} (${reason})`
      );
      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, active });
  } catch (err) {
    console.error('Update officer status error:', err);
    res.status(500).json({ error: 'Unable to update officer status.' });
  }
});

// ============================================================================
// 10. ADMIN NOTIFICATIONS CENTER
// ============================================================================

adminRouter.get('/notifications', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const unreadOnly = sanitizeText(req.query.unreadOnly, 10).toLowerCase() === 'true';

    const where = unreadOnly ? 'WHERE user_id = ? AND read_status = 0' : 'WHERE user_id = ?';
    const notifications = db
      .prepare(`
        SELECT
          id,
          title,
          message,
          notification_type AS notificationType,
          reference_id AS referenceId,
          read_status AS readStatus,
          created_at AS createdAt
        FROM notifications
        ${where}
        ORDER BY id DESC
        LIMIT 80
      `)
      .all(adminId);

    const unreadRow = db
      .prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_status = 0')
      .get(adminId) as { count: number };

    res.json({
      notifications,
      unreadCount: unreadRow.count || 0,
    });
  } catch (err) {
    console.error('Admin notifications error:', err);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

adminRouter.patch('/notifications/:id/read', (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    db.prepare('UPDATE notifications SET read_status = 1 WHERE id = ? AND user_id = ?').run(
      id,
      req.user!.id
    );
    res.json({ success: true });
  } catch (err) {
    console.error('Mark admin notification error:', err);
    res.status(500).json({ error: 'Unable to update notification.' });
  }
});

adminRouter.post('/notifications/read-all', (req: AuthRequest, res: Response) => {
  try {
    db.prepare('UPDATE notifications SET read_status = 1 WHERE user_id = ? AND read_status = 0').run(
      req.user!.id
    );
    res.json({ success: true });
  } catch (err) {
    console.error('Mark all admin notifications error:', err);
    res.status(500).json({ error: 'Unable to mark notifications as read.' });
  }
});

// ============================================================================
// 11. SERVICE REQUESTS MANAGEMENT
// ============================================================================

adminRouter.get('/service-requests', (req: AuthRequest, res: Response) => {
  try {
    const search = sanitizeText(req.query.search, 120).toLowerCase();
    const status = sanitizeText(req.query.status, 24).toUpperCase();

    const allRows = db
      .prepare(`
        SELECT
          sr.id,
          sr.request_number AS requestNumber,
          sr.citizen_id AS citizenId,
          u.full_name AS citizenName,
          u.email AS citizenEmail,
          u.mobile AS citizenMobile,
          sr.service_type AS serviceType,
          sr.description,
          sr.location,
          sr.status,
          sr.read_status AS readStatus,
          sr.created_at AS createdAt
        FROM service_requests sr
        JOIN users u ON u.id = sr.citizen_id
        ORDER BY sr.created_at DESC, sr.id DESC
      `)
      .all() as Array<{
      id: number;
      requestNumber: string;
      citizenId: number;
      citizenName: string;
      citizenEmail: string;
      citizenMobile: string;
      serviceType: string;
      description: string;
      location: string;
      status: string;
      readStatus: number;
      createdAt: string;
    }>;

    const counts = {
      all: allRows.length,
      pending: allRows.filter((r) => r.status === 'PENDING').length,
      inReview: allRows.filter((r) => r.status === 'IN_REVIEW').length,
      approved: allRows.filter((r) => r.status === 'APPROVED').length,
      completed: allRows.filter((r) => r.status === 'COMPLETED').length,
      rejected: allRows.filter((r) => r.status === 'REJECTED').length,
    };

    let filtered = allRows;
    if (status && status !== 'ALL') {
      filtered = filtered.filter((r) => r.status === status);
    }
    if (search) {
      filtered = filtered.filter((r) => {
        const hay = `${r.requestNumber} ${r.serviceType} ${r.description} ${r.location} ${r.citizenName} ${r.citizenEmail}`.toLowerCase();
        return hay.includes(search);
      });
    }

    res.json({ serviceRequests: filtered, counts });
  } catch (err) {
    console.error('Admin service requests error:', err);
    res.status(500).json({ error: 'Unable to load service requests.' });
  }
});

// ============================================================================
// 12. FEEDBACK & AVERAGE RATINGS ANALYTICS
// ============================================================================

adminRouter.get('/feedback', (req: AuthRequest, res: Response) => {
  try {
    const search = sanitizeText(req.query.search, 120).toLowerCase();
    const ratingFilter = sanitizeText(req.query.rating, 8);

    const rows = db
      .prepare(`
        SELECT
          f.id,
          f.complaint_id AS complaintId,
          c.complaint_number AS complaintNumber,
          c.title AS complaintTitle,
          c.category,
          COALESCE(d.department_name, 'Unassigned') AS departmentName,
          off.full_name AS officerName,
          u.full_name AS citizenName,
          u.email AS citizenEmail,
          f.rating,
          f.comments,
          f.created_at AS createdAt
        FROM feedback f
        JOIN complaints c ON c.id = f.complaint_id
        JOIN users u ON u.id = f.citizen_id
        LEFT JOIN departments d ON d.id = c.department_id
        LEFT JOIN assignments a ON a.complaint_id = c.id AND a.active = 1
        LEFT JOIN users off ON off.id = a.officer_id
        ORDER BY f.created_at DESC, f.id DESC
      `)
      .all() as Array<{
      id: number;
      complaintId: number;
      complaintNumber: string;
      complaintTitle: string;
      category: string;
      departmentName: string;
      officerName: string | null;
      citizenName: string;
      citizenEmail: string;
      rating: number;
      comments: string | null;
      createdAt: string;
    }>;

    const totalCount = rows.length;
    const sum = rows.reduce((acc, r) => acc + Number(r.rating), 0);
    const averageRating = totalCount > 0 ? Number((sum / totalCount).toFixed(2)) : 0;

    const distribution = [5, 4, 3, 2, 1].map((stars) => ({
      rating: stars,
      count: rows.filter((r) => r.rating === stars).length,
    }));

    const deptMap = new Map<string, { sum: number; count: number }>();
    for (const r of rows) {
      const entry = deptMap.get(r.departmentName) || { sum: 0, count: 0 };
      entry.sum += r.rating;
      entry.count += 1;
      deptMap.set(r.departmentName, entry);
    }
    const byDepartment = Array.from(deptMap.entries())
      .map(([departmentName, v]) => ({
        departmentName,
        avgRating: Number((v.sum / v.count).toFixed(2)),
        count: v.count,
      }))
      .sort((a, b) => b.avgRating - a.avgRating);

    let items = rows;
    if (ratingFilter && ratingFilter !== 'ALL') {
      const targetRating = Number(ratingFilter);
      if (Number.isInteger(targetRating) && targetRating >= 1 && targetRating <= 5) {
        items = items.filter((r) => r.rating === targetRating);
      }
    }
    if (search) {
      items = items.filter((r) => {
        const hay = `${r.complaintNumber} ${r.complaintTitle} ${r.citizenName} ${r.departmentName} ${r.comments || ''}`.toLowerCase();
        return hay.includes(search);
      });
    }

    res.json({
      summary: {
        averageRating,
        totalCount,
        distribution,
      },
      byDepartment,
      items,
    });
  } catch (err) {
    console.error('Admin feedback analytics error:', err);
    res.status(500).json({ error: 'Unable to load citizen feedback metrics.' });
  }
});

// ============================================================================
// 13. ADVANCED ANALYTICS & GEOTAGGED INCIDENT MAP
// ============================================================================

adminRouter.get('/analytics', (_req: AuthRequest, res: Response) => {
  try {
    const totals = db
      .prepare(`
        SELECT
          COUNT(*) AS totalComplaints,
          SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS resolvedCount,
          SUM(CASE WHEN status IN ('ASSIGNED', 'IN_PROGRESS') THEN 1 ELSE 0 END) AS inProgressCount,
          SUM(CASE WHEN status IN ('SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'REOPENED') THEN 1 ELSE 0 END) AS pendingCount,
          SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) AS rejectedCount
        FROM complaints
      `)
      .get() as Record<string, number | null>;

    const avgResRow = db
      .prepare(`
        SELECT
          AVG(
            (
              julianday(
                COALESCE(
                  (SELECT MAX(cu.created_at) FROM complaint_updates cu WHERE cu.complaint_id = c.id AND cu.new_status IN ('RESOLVED', 'CLOSED')),
                  c.updated_at
                )
              ) - julianday(c.submitted_at)
            ) * 24.0
          ) AS avgResolutionHours
        FROM complaints c
        WHERE c.status IN ('RESOLVED', 'CLOSED')
      `)
      .get() as { avgResolutionHours: number | null };

    const fbRow = db
      .prepare('SELECT AVG(rating) AS avgRating, COUNT(*) AS totalFeedback FROM feedback')
      .get() as { avgRating: number | null; totalFeedback: number };

    const monthly = db
      .prepare(`
        SELECT
          strftime('%Y-%m', submitted_at) AS month,
          COUNT(*) AS total,
          SUM(CASE WHEN status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS resolved
        FROM complaints
        GROUP BY strftime('%Y-%m', submitted_at)
        ORDER BY month ASC
        LIMIT 12
      `)
      .all();

    const byCategory = db
      .prepare(`
        SELECT category, COUNT(*) AS count
        FROM complaints
        GROUP BY category
        ORDER BY count DESC
      `)
      .all();

    const byDepartment = db
      .prepare(`
        SELECT
          COALESCE(d.department_name, 'Unassigned') AS departmentName,
          COUNT(c.id) AS count
        FROM complaints c
        LEFT JOIN departments d ON d.id = c.department_id
        GROUP BY COALESCE(d.department_name, 'Unassigned')
        ORDER BY count DESC
      `)
      .all();

    const departmentPerformance = db
      .prepare(`
        SELECT
          d.id AS departmentId,
          d.department_name AS departmentName,
          COUNT(c.id) AS total,
          SUM(CASE WHEN c.status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS resolved,
          SUM(CASE WHEN c.status NOT IN ('RESOLVED', 'CLOSED', 'REJECTED') THEN 1 ELSE 0 END) AS pending,
          ROUND(
            AVG(
              CASE
                WHEN c.status IN ('RESOLVED', 'CLOSED') THEN
                  (
                    julianday(
                      COALESCE(
                        (SELECT MAX(cu.created_at) FROM complaint_updates cu WHERE cu.complaint_id = c.id AND cu.new_status IN ('RESOLVED', 'CLOSED')),
                        c.updated_at
                      )
                    ) - julianday(c.submitted_at)
                  ) * 24.0
                ELSE NULL
              END
            ),
            1
          ) AS avgResolutionHours
        FROM departments d
        LEFT JOIN complaints c ON c.department_id = d.id
        GROUP BY d.id, d.department_name
        ORDER BY total DESC, d.department_name ASC
      `)
      .all();

    const officerPerformance = db
      .prepare(`
        SELECT
          u.id AS officerId,
          u.full_name AS fullName,
          COALESCE(d.department_name, 'General') AS departmentName,
          SUM(CASE WHEN a.active = 1 THEN 1 ELSE 0 END) AS activeAssignments,
          SUM(CASE WHEN a.active = 1 AND c.status = 'IN_PROGRESS' THEN 1 ELSE 0 END) AS inProgressCount,
          SUM(CASE WHEN a.active = 1 AND c.status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS resolvedCount,
          COUNT(a.id) AS totalHistorical,
          ROUND(
            AVG(
              CASE
                WHEN a.active = 1 AND c.status IN ('RESOLVED', 'CLOSED') THEN
                  (
                    julianday(
                      COALESCE(
                        (SELECT MAX(cu.created_at) FROM complaint_updates cu WHERE cu.complaint_id = c.id AND cu.new_status IN ('RESOLVED', 'CLOSED')),
                        c.updated_at
                      )
                    ) - julianday(a.assigned_at)
                  ) * 24.0
                ELSE NULL
              END
            ),
            1
          ) AS avgResolutionHours
        FROM users u
        LEFT JOIN departments d ON d.id = u.department_id
        LEFT JOIN assignments a ON a.officer_id = u.id
        LEFT JOIN complaints c ON c.id = a.complaint_id
        WHERE u.role = 'OFFICER' AND u.active = 1
        GROUP BY u.id, u.full_name, d.department_name
        ORDER BY resolvedCount DESC, activeAssignments DESC, u.full_name ASC
      `)
      .all() as Array<{
      officerId: number;
      fullName: string;
      departmentName: string;
      activeAssignments: number;
      inProgressCount: number;
      resolvedCount: number;
      totalHistorical: number;
      avgResolutionHours: number | null;
    }>;

    const mapComplaints = db
      .prepare(`
        SELECT
          c.id,
          c.complaint_number AS complaintNumber,
          c.title,
          c.category,
          c.priority,
          c.status,
          c.location,
          c.area,
          c.city,
          c.latitude,
          c.longitude,
          c.submitted_at AS submittedAt,
          d.department_name AS departmentName
        FROM complaints c
        LEFT JOIN departments d ON d.id = c.department_id
        WHERE c.latitude IS NOT NULL AND c.longitude IS NOT NULL
        ORDER BY c.submitted_at DESC
        LIMIT 250
      `)
      .all();

    const totalComplaints = totals.totalComplaints || 0;
    const resolvedCount = totals.resolvedCount || 0;
    const resolutionRate =
      totalComplaints > 0 ? Number(((resolvedCount / totalComplaints) * 100).toFixed(1)) : 0;

    res.json({
      overview: {
        totalComplaints,
        resolvedCount,
        inProgressCount: totals.inProgressCount || 0,
        pendingCount: totals.pendingCount || 0,
        rejectedCount: totals.rejectedCount || 0,
        resolutionRate,
        avgResolutionHours:
          avgResRow.avgResolutionHours !== null
            ? Number(Math.max(0, avgResRow.avgResolutionHours).toFixed(1))
            : 0,
        avgFeedbackRating: fbRow.avgRating !== null ? Number(fbRow.avgRating.toFixed(2)) : 0,
        totalFeedback: fbRow.totalFeedback || 0,
      },
      charts: {
        monthly,
        byCategory,
        byDepartment,
        resolvedVsPending: {
          resolved: resolvedCount,
          inProgress: totals.inProgressCount || 0,
          pending: totals.pendingCount || 0,
          rejected: totals.rejectedCount || 0,
        },
      },
      departmentPerformance,
      officerPerformance: officerPerformance.map((op) => ({
        ...op,
        resolutionRate:
          op.activeAssignments > 0
            ? Number(((op.resolvedCount / op.activeAssignments) * 100).toFixed(1))
            : 0,
        avgResolutionHours:
          op.avgResolutionHours !== null ? Math.max(0, op.avgResolutionHours) : null,
      })),
      mapComplaints,
    });
  } catch (err) {
    console.error('Admin analytics error:', err);
    res.status(500).json({ error: 'Unable to compute analytics metrics.' });
  }
});

// ============================================================================
// 14. REPORTS DATA & EXPORT AUDIT
// ============================================================================

adminRouter.get('/reports/data', (req: AuthRequest, res: Response) => {
  try {
    const dateFrom = sanitizeText(req.query.dateFrom, 20);
    const dateTo = sanitizeText(req.query.dateTo, 20);
    const status = sanitizeText(req.query.status, 32).toUpperCase();
    const category = sanitizeText(req.query.category, 80);
    const departmentIdRaw = sanitizeText(req.query.departmentId, 16);

    const conditions: string[] = ['1=1'];
    const params: Array<string | number> = [];

    if (/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
      conditions.push('date(c.submitted_at) >= date(?)');
      params.push(dateFrom);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
      conditions.push('date(c.submitted_at) <= date(?)');
      params.push(dateTo);
    }
    if (status && status !== 'ALL') {
      conditions.push('c.status = ?');
      params.push(status);
    }
    if (category && category !== 'ALL') {
      conditions.push('c.category = ?');
      params.push(category);
    }
    if (departmentIdRaw && departmentIdRaw !== 'ALL') {
      if (departmentIdRaw === 'UNASSIGNED') {
        conditions.push('c.department_id IS NULL');
      } else {
        const deptId = Number(departmentIdRaw);
        if (Number.isInteger(deptId) && deptId > 0) {
          conditions.push('c.department_id = ?');
          params.push(deptId);
        }
      }
    }

    const whereSql = conditions.join(' AND ');

    const complaints = db
      .prepare(`
        SELECT
          c.id,
          c.complaint_number AS complaintNumber,
          c.title,
          c.category,
          c.priority,
          c.status,
          c.location,
          c.city,
          c.area,
          c.submitted_at AS submittedAt,
          c.updated_at AS updatedAt,
          u.full_name AS citizenName,
          u.email AS citizenEmail,
          COALESCE(d.department_name, 'Unassigned') AS departmentName,
          COALESCE(off.full_name, 'Unassigned') AS officerName,
          f.rating AS feedbackRating,
          CASE
            WHEN c.status IN ('RESOLVED', 'CLOSED') THEN
              ROUND(
                (
                  julianday(
                    COALESCE(
                      (SELECT MAX(cu.created_at) FROM complaint_updates cu WHERE cu.complaint_id = c.id AND cu.new_status IN ('RESOLVED', 'CLOSED')),
                      c.updated_at
                    )
                  ) - julianday(c.submitted_at)
                ) * 24.0,
                1
              )
            ELSE NULL
          END AS resolutionHours
        FROM complaints c
        JOIN users u ON u.id = c.citizen_id
        LEFT JOIN departments d ON d.id = c.department_id
        LEFT JOIN assignments a ON a.complaint_id = c.id AND a.active = 1
        LEFT JOIN users off ON off.id = a.officer_id
        LEFT JOIN feedback f ON f.complaint_id = c.id
        WHERE ${whereSql}
        ORDER BY c.submitted_at DESC, c.id DESC
      `)
      .all(...params) as Array<{
      id: number;
      complaintNumber: string;
      title: string;
      category: string;
      priority: string;
      status: string;
      location: string;
      city: string | null;
      area: string | null;
      submittedAt: string;
      updatedAt: string;
      citizenName: string;
      citizenEmail: string;
      departmentName: string;
      officerName: string;
      feedbackRating: number | null;
      resolutionHours: number | null;
    }>;

    const total = complaints.length;
    const resolved = complaints.filter((c) => c.status === 'RESOLVED' || c.status === 'CLOSED').length;
    const inProgress = complaints.filter((c) => c.status === 'ASSIGNED' || c.status === 'IN_PROGRESS').length;
    const rejected = complaints.filter((c) => c.status === 'REJECTED').length;
    const pending = total - resolved - inProgress - rejected;

    const resHours = complaints
      .map((c) => c.resolutionHours)
      .filter((h): h is number => h !== null && h >= 0);
    const avgResolutionHours =
      resHours.length > 0
        ? Number((resHours.reduce((a, b) => a + b, 0) / resHours.length).toFixed(1))
        : 0;

    const ratings = complaints
      .map((c) => c.feedbackRating)
      .filter((r): r is number => r !== null);
    const avgRating =
      ratings.length > 0
        ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2))
        : 0;

    const deptAgg = new Map<string, { total: number; resolved: number; open: number }>();
    const offAgg = new Map<string, { assigned: number; resolved: number }>();

    for (const c of complaints) {
      const dEntry = deptAgg.get(c.departmentName) || { total: 0, resolved: 0, open: 0 };
      dEntry.total += 1;
      if (c.status === 'RESOLVED' || c.status === 'CLOSED') {
        dEntry.resolved += 1;
      } else if (c.status !== 'REJECTED') {
        dEntry.open += 1;
      }
      deptAgg.set(c.departmentName, dEntry);

      if (c.officerName !== 'Unassigned') {
        const oEntry = offAgg.get(c.officerName) || { assigned: 0, resolved: 0 };
        oEntry.assigned += 1;
        if (c.status === 'RESOLVED' || c.status === 'CLOSED') {
          oEntry.resolved += 1;
        }
        offAgg.set(c.officerName, oEntry);
      }
    }

    res.json({
      generatedAt: new Date().toISOString(),
      filters: {
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
        status: status || 'ALL',
        category: category || 'ALL',
        departmentId: departmentIdRaw || 'ALL',
      },
      summary: {
        total,
        resolved,
        inProgress,
        pending,
        rejected,
        avgResolutionHours,
        avgRating,
      },
      complaints,
      departmentBreakdown: Array.from(deptAgg.entries()).map(([departmentName, v]) => ({
        departmentName,
        ...v,
      })),
      officerBreakdown: Array.from(offAgg.entries()).map(([officerName, v]) => ({
        officerName,
        ...v,
      })),
    });
  } catch (err) {
    console.error('Admin reports data error:', err);
    res.status(500).json({ error: 'Unable to generate report dataset.' });
  }
});

adminRouter.post('/reports/audit', (req: AuthRequest, res: Response) => {
  try {
    const adminId = req.user!.id;
    const format = sanitizeText(req.body?.format, 16).toUpperCase();
    const recordCount = Number(req.body?.recordCount) || 0;
    const filterSummary = sanitizeText(req.body?.filterSummary, 400);

    if (format !== 'PDF' && format !== 'EXCEL') {
      res.status(400).json({ error: 'Report format must be PDF or EXCEL.' });
      return;
    }

    logAdminActivity(
      adminId,
      'REPORT_EXPORTED',
      'REPORT',
      null,
      `Exported ${format} report (${recordCount} records)${filterSummary ? ` · ${filterSummary}` : ''}`
    );

    res.status(201).json({ success: true });
  } catch (err) {
    console.error('Report audit log error:', err);
    res.status(500).json({ error: 'Unable to log report export audit.' });
  }
});
