import { Router, type Response } from 'express';
import { db } from './db.ts';
import { requireAuth, requireRole, type AuthRequest } from './auth.ts';
import { cleanupUploadedFiles, uploadMiddleware } from './uploads.ts';

export const officerRouter = Router();

officerRouter.use(requireAuth, requireRole('OFFICER'));

const VALID_OFFICER_PHOTO_ROLES = new Set(['BEFORE_PHOTO', 'AFTER_PHOTO', 'RESOLUTION_PROOF']);

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim().slice(0, maxLength);
}

function notifyAllAdmins(
  title: string,
  message: string,
  type: string,
  referenceId: number | null
): void {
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

function notifyCitizen(
  citizenId: number,
  title: string,
  message: string,
  type: string,
  referenceId: number
): void {
  db.prepare(`
    INSERT INTO notifications (user_id, title, message, notification_type, reference_id, read_status)
    VALUES (?, ?, ?, ?, ?, 0)
  `).run(citizenId, title, message, type, referenceId);
}

function getActiveAssignmentForOfficer(complaintId: number, officerId: number) {
  return db
    .prepare(`
      SELECT
        a.id AS assignmentId,
        a.assigned_at AS assignedAt,
        a.remarks AS assignmentRemarks,
        c.id AS complaintId,
        c.complaint_number AS complaintNumber,
        c.citizen_id AS citizenId,
        c.status
      FROM assignments a
      JOIN complaints c ON c.id = a.complaint_id
      WHERE a.complaint_id = ? AND a.officer_id = ? AND a.active = 1
    `)
    .get(complaintId, officerId) as
    | {
        assignmentId: number;
        assignedAt: string;
        assignmentRemarks: string | null;
        complaintId: number;
        complaintNumber: string;
        citizenId: number;
        status: string;
      }
    | undefined;
}

// ============================================================================
// 1. OFFICER DASHBOARD
// ============================================================================

officerRouter.get('/dashboard', (req: AuthRequest, res: Response) => {
  try {
    const officerId = req.user!.id;

    const summary = db
      .prepare(`
        SELECT
          COUNT(*) AS totalAssigned,
          SUM(CASE WHEN c.status = 'ASSIGNED' THEN 1 ELSE 0 END) AS newAssignments,
          SUM(CASE WHEN c.status = 'IN_PROGRESS' THEN 1 ELSE 0 END) AS inProgress,
          SUM(CASE WHEN c.status IN ('RESOLVED', 'CLOSED') THEN 1 ELSE 0 END) AS resolved
        FROM assignments a
        JOIN complaints c ON c.id = a.complaint_id
        WHERE a.officer_id = ? AND a.active = 1
      `)
      .get(officerId) as Record<string, number | null>;

    const assignedComplaints = db
      .prepare(`
        SELECT
          c.id,
          c.complaint_number AS complaintNumber,
          c.title,
          c.category,
          c.location,
          c.city,
          c.area,
          c.priority,
          c.status,
          c.submitted_at AS submittedAt,
          a.assigned_at AS assignedAt,
          a.remarks AS assignmentRemarks
        FROM assignments a
        JOIN complaints c ON c.id = a.complaint_id
        WHERE a.officer_id = ? AND a.active = 1
        ORDER BY
          CASE c.status WHEN 'ASSIGNED' THEN 1 WHEN 'IN_PROGRESS' THEN 2 WHEN 'REOPENED' THEN 3 ELSE 4 END ASC,
          a.assigned_at DESC
        LIMIT 12
      `)
      .all(officerId);

    const recentActivity = db
      .prepare(`
        SELECT
          al.id,
          al.action,
          al.entity_type AS entityType,
          al.entity_id AS entityId,
          al.details,
          al.created_at AS createdAt
        FROM activity_logs al
        WHERE al.user_id = ?
        ORDER BY al.id DESC
        LIMIT 8
      `)
      .all(officerId);

    const notifications = db
      .prepare(`
        SELECT
          id, title, message, notification_type AS notificationType,
          reference_id AS referenceId, read_status AS readStatus, created_at AS createdAt
        FROM notifications
        WHERE user_id = ?
        ORDER BY id DESC
        LIMIT 6
      `)
      .all(officerId);

    res.json({
      summary: {
        totalAssigned: summary.totalAssigned || 0,
        newAssignments: summary.newAssignments || 0,
        inProgress: summary.inProgress || 0,
        resolved: summary.resolved || 0,
      },
      assignedComplaints,
      recentActivity,
      notifications,
    });
  } catch (err) {
    console.error('Officer dashboard error:', err);
    res.status(500).json({ error: 'Unable to load officer dashboard.' });
  }
});

// ============================================================================
// 2. ASSIGNED COMPLAINTS LIST (Strictly scoped to logged-in officer)
// ============================================================================

officerRouter.get('/complaints', (req: AuthRequest, res: Response) => {
  try {
    const officerId = req.user!.id;
    const search = sanitizeText(req.query.search, 120).toLowerCase();
    const status = sanitizeText(req.query.status, 32).toUpperCase();
    const priority = sanitizeText(req.query.priority, 16).toUpperCase();
    const sort = sanitizeText(req.query.sort, 20);

    const conditions: string[] = ['a.officer_id = ?', 'a.active = 1'];
    const params: Array<string | number> = [officerId];

    if (search) {
      conditions.push(`(
        LOWER(c.complaint_number) LIKE ?
        OR LOWER(c.title) LIKE ?
        OR LOWER(c.location) LIKE ?
        OR LOWER(COALESCE(c.area, '')) LIKE ?
      )`);
      const p = `%${search}%`;
      params.push(p, p, p, p);
    }

    if (status && status !== 'ALL') {
      conditions.push('c.status = ?');
      params.push(status);
    }

    if (priority && priority !== 'ALL') {
      conditions.push('c.priority = ?');
      params.push(priority);
    }

    let orderBy = 'a.assigned_at DESC, c.id DESC';
    if (sort === 'oldest') {
      orderBy = 'a.assigned_at ASC, c.id ASC';
    } else if (sort === 'priority') {
      orderBy =
        "CASE c.priority WHEN 'URGENT' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 3 ELSE 4 END ASC, a.assigned_at DESC";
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
          a.assigned_at AS assignedAt,
          a.remarks AS assignmentRemarks,
          d.department_name AS departmentName,
          u.full_name AS citizenName
        FROM assignments a
        JOIN complaints c ON c.id = a.complaint_id
        JOIN users u ON u.id = c.citizen_id
        LEFT JOIN departments d ON d.id = c.department_id
        WHERE ${conditions.join(' AND ')}
        ORDER BY ${orderBy}
      `)
      .all(...params);

    res.json({ complaints });
  } catch (err) {
    console.error('Officer complaints list error:', err);
    res.status(500).json({ error: 'Unable to load assigned complaints.' });
  }
});

// ============================================================================
// 3. ASSIGNED COMPLAINT DETAILS (Forbidden if not actively assigned to officer)
// ============================================================================

officerRouter.get('/complaints/:id', (req: AuthRequest, res: Response) => {
  try {
    const officerId = req.user!.id;
    const complaintId = Number(req.params.id);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
      res.status(400).json({ error: 'Invalid complaint ID.' });
      return;
    }

    const activeAssignment = getActiveAssignmentForOfficer(complaintId, officerId);
    if (!activeAssignment) {
      res.status(403).json({
        error: 'Access denied. This complaint is not actively assigned to your officer account.',
      });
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
          c.submitted_at AS submittedAt,
          c.updated_at AS updatedAt,
          a.assigned_at AS assignedAt,
          a.remarks AS assignmentRemarks,
          adm.full_name AS assignedByName,
          cit.full_name AS citizenName,
          cit.mobile AS citizenMobile,
          cit.email AS citizenEmail
        FROM complaints c
        JOIN assignments a ON a.complaint_id = c.id AND a.officer_id = ? AND a.active = 1
        JOIN users adm ON adm.id = a.assigned_by
        JOIN users cit ON cit.id = c.citizen_id
        LEFT JOIN departments d ON d.id = c.department_id
        WHERE c.id = ?
      `)
      .get(officerId, complaintId);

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

    const citizenMessages = db
      .prepare(`
        SELECT
          m.id,
          COALESCE(u.full_name, m.sender_name, 'Citizen') AS senderName,
          COALESCE(u.role, CASE WHEN m.message_type = 'ADMIN_REPLY' THEN 'ADMIN' ELSE 'CITIZEN' END) AS senderRole,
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

    res.json({
      complaint,
      attachments,
      timeline,
      citizenMessages,
    });
  } catch (err) {
    console.error('Officer complaint detail error:', err);
    res.status(500).json({ error: 'Unable to load assigned complaint details.' });
  }
});

// ============================================================================
// 4. OFFICER ACTIONS: ACCEPT, UPDATE PROGRESS, UPLOAD PHOTOS/PROOF, RESOLVE
// ============================================================================

officerRouter.post('/complaints/:id/accept', (req: AuthRequest, res: Response) => {
  try {
    const officerId = req.user!.id;
    const complaintId = Number(req.params.id);
    const remarks =
      sanitizeText(req.body?.remarks, 500) ||
      `Assignment accepted by Officer ${req.user!.fullName}. Field work initiated.`;

    const active = getActiveAssignmentForOfficer(complaintId, officerId);
    if (!active) {
      res.status(403).json({ error: 'Access denied. Complaint is not assigned to you.' });
      return;
    }

    if (active.status === 'RESOLVED' || active.status === 'CLOSED' || active.status === 'REJECTED') {
      res.status(400).json({ error: 'Completed or rejected complaints cannot be accepted again.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(`UPDATE complaints SET status = 'IN_PROGRESS', updated_at = datetime('now') WHERE id = ?`).run(
        complaintId
      );
      db.prepare(`
        INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
        VALUES (?, ?, ?, 'IN_PROGRESS', ?)
      `).run(complaintId, officerId, active.status, remarks);

      notifyCitizen(
        active.citizenId,
        `Work Started on ${active.complaintNumber}`,
        `Officer ${req.user!.fullName} accepted the assignment and started field work.`,
        'STATUS_UPDATE',
        complaintId
      );

      notifyAllAdmins(
        `Officer Accepted ${active.complaintNumber}`,
        `Officer ${req.user!.fullName} accepted assignment and moved ${active.complaintNumber} to IN PROGRESS.`,
        'OFFICER_UPDATE',
        complaintId
      );

      db.prepare(`
        INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
        VALUES (?, 'OFFICER_ACCEPTED_ASSIGNMENT', 'COMPLAINT', ?, ?)
      `).run(officerId, complaintId, `Accepted ${active.complaintNumber} (${remarks})`);

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, status: 'IN_PROGRESS' });
  } catch (err) {
    console.error('Officer accept error:', err);
    res.status(500).json({ error: 'Unable to accept assignment.' });
  }
});

officerRouter.post('/complaints/:id/progress', (req: AuthRequest, res: Response) => {
  try {
    const officerId = req.user!.id;
    const complaintId = Number(req.params.id);
    const remarks = sanitizeText(req.body?.remarks, 1200);

    if (remarks.length < 6) {
      res.status(400).json({ error: 'Please enter progress remarks (minimum 6 characters).' });
      return;
    }

    const active = getActiveAssignmentForOfficer(complaintId, officerId);
    if (!active) {
      res.status(403).json({ error: 'Access denied. Complaint is not assigned to you.' });
      return;
    }
    if (active.status === 'CLOSED' || active.status === 'REJECTED') {
      res.status(400).json({ error: 'Cannot add progress to a closed or rejected complaint.' });
      return;
    }

    const nextStatus = active.status === 'ASSIGNED' ? 'IN_PROGRESS' : active.status;

    db.exec('BEGIN');
    try {
      if (nextStatus !== active.status) {
        db.prepare(`UPDATE complaints SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
          nextStatus,
          complaintId
        );
      } else {
        db.prepare(`UPDATE complaints SET updated_at = datetime('now') WHERE id = ?`).run(complaintId);
      }

      db.prepare(`
        INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
        VALUES (?, ?, ?, ?, ?)
      `).run(complaintId, officerId, active.status, nextStatus, remarks);

      notifyCitizen(
        active.citizenId,
        `Progress Update (${active.complaintNumber})`,
        `Officer update: ${remarks.slice(0, 140)}`,
        'PROGRESS_UPDATE',
        complaintId
      );

      notifyAllAdmins(
        `Field Progress on ${active.complaintNumber}`,
        `Officer ${req.user!.fullName} posted progress: ${remarks.slice(0, 120)}`,
        'OFFICER_UPDATE',
        complaintId
      );

      db.prepare(`
        INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
        VALUES (?, 'OFFICER_PROGRESS_UPDATED', 'COMPLAINT', ?, ?)
      `).run(officerId, complaintId, `Updated ${active.complaintNumber}: ${remarks}`);

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    res.json({ success: true, status: nextStatus });
  } catch (err) {
    console.error('Officer progress update error:', err);
    res.status(500).json({ error: 'Unable to record work progress.' });
  }
});

officerRouter.post(
  '/complaints/:id/attachments',
  (req, res, next) => {
    uploadMiddleware.array('files', 4)(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Invalid file upload.';
        res.status(400).json({ error: message });
        return;
      }
      next();
    });
  },
  (req: AuthRequest, res: Response) => {
    const files = (req.files || []) as Express.Multer.File[];
    try {
      const officerId = req.user!.id;
      const complaintId = Number(req.params.id);
      const fileRoleRaw = sanitizeText(req.body?.fileRole, 32).toUpperCase();
      const fileRole = VALID_OFFICER_PHOTO_ROLES.has(fileRoleRaw) ? fileRoleRaw : 'BEFORE_PHOTO';
      const note = sanitizeText(req.body?.note, 400);

      const active = getActiveAssignmentForOfficer(complaintId, officerId);
      if (!active) {
        cleanupUploadedFiles(files);
        res.status(403).json({ error: 'Access denied. Complaint is not assigned to you.' });
        return;
      }
      if (files.length === 0) {
        res.status(400).json({ error: 'Please select at least one photograph or proof document.' });
        return;
      }

      db.exec('BEGIN');
      try {
        const stmt = db.prepare(`
          INSERT INTO attachments (complaint_id, uploaded_by, file_name, file_path, file_type, file_role)
          VALUES (?, ?, ?, ?, ?, ?)
        `);
        for (const f of files) {
          stmt.run(
            complaintId,
            officerId,
            sanitizeText(f.originalname, 200),
            f.filename,
            f.mimetype,
            fileRole
          );
        }

        const remarkText =
          note || `Officer uploaded ${files.length} ${fileRole.replace(/_/g, ' ').toLowerCase()} file(s).`;

        db.prepare(`
          INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
          VALUES (?, ?, ?, ?, ?)
        `).run(complaintId, officerId, active.status, active.status, remarkText);

        db.prepare(`
          INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
          VALUES (?, 'OFFICER_MEDIA_UPLOADED', 'COMPLAINT', ?, ?)
        `).run(officerId, complaintId, `Uploaded ${files.length} ${fileRole} file(s) on ${active.complaintNumber}`);

        db.exec('COMMIT');
      } catch (txErr) {
        db.exec('ROLLBACK');
        cleanupUploadedFiles(files);
        throw txErr;
      }

      res.status(201).json({ success: true, uploadedCount: files.length, fileRole });
    } catch (err) {
      cleanupUploadedFiles(files);
      console.error('Officer upload error:', err);
      res.status(500).json({ error: 'Failed to save uploaded photographs/proof.' });
    }
  }
);

officerRouter.post(
  '/complaints/:id/resolve',
  (req, res, next) => {
    uploadMiddleware.array('files', 4)(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Invalid resolution proof upload.';
        res.status(400).json({ error: message });
        return;
      }
      next();
    });
  },
  (req: AuthRequest, res: Response) => {
    const files = (req.files || []) as Express.Multer.File[];
    try {
      const officerId = req.user!.id;
      const complaintId = Number(req.params.id);
      const resolutionDetails = sanitizeText(req.body?.resolutionDetails, 2000);

      const active = getActiveAssignmentForOfficer(complaintId, officerId);
      if (!active) {
        cleanupUploadedFiles(files);
        res.status(403).json({ error: 'Access denied. Complaint is not assigned to you.' });
        return;
      }
      if (resolutionDetails.length < 10) {
        cleanupUploadedFiles(files);
        res.status(400).json({
          error: 'Please enter complete resolution details (minimum 10 characters).',
        });
        return;
      }
      if (active.status === 'CLOSED' || active.status === 'REJECTED') {
        cleanupUploadedFiles(files);
        res.status(400).json({ error: 'Closed or rejected complaints cannot be resolved.' });
        return;
      }

      db.exec('BEGIN');
      try {
        const stmt = db.prepare(`
          INSERT INTO attachments (complaint_id, uploaded_by, file_name, file_path, file_type, file_role)
          VALUES (?, ?, ?, ?, ?, 'RESOLUTION_PROOF')
        `);
        for (const f of files) {
          stmt.run(
            complaintId,
            officerId,
            sanitizeText(f.originalname, 200),
            f.filename,
            f.mimetype
          );
        }

        db.prepare(`
          UPDATE complaints
          SET status = 'RESOLVED', updated_at = datetime('now')
          WHERE id = ?
        `).run(complaintId);

        db.prepare(`
          INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks)
          VALUES (?, ?, ?, 'RESOLVED', ?)
        `).run(complaintId, officerId, active.status, resolutionDetails);

        notifyCitizen(
          active.citizenId,
          `Complaint ${active.complaintNumber} Resolved`,
          `Field work completed by Officer ${req.user!.fullName}: ${resolutionDetails.slice(0, 140)}`,
          'COMPLAINT_RESOLVED',
          complaintId
        );

        notifyAllAdmins(
          `Resolution Submitted: ${active.complaintNumber}`,
          `Officer ${req.user!.fullName} marked ${active.complaintNumber} RESOLVED for admin review (${files.length} proof file(s)).`,
          'RESOLUTION_SUBMITTED',
          complaintId
        );

        db.prepare(`
          INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
          VALUES (?, 'COMPLAINT_RESOLVED_BY_OFFICER', 'COMPLAINT', ?, ?)
        `).run(
          officerId,
          complaintId,
          `Resolved ${active.complaintNumber} (${files.length} resolution proof files): ${resolutionDetails}`
        );

        db.exec('COMMIT');
      } catch (txErr) {
        db.exec('ROLLBACK');
        cleanupUploadedFiles(files);
        throw txErr;
      }

      res.json({ success: true, status: 'RESOLVED' });
    } catch (err) {
      cleanupUploadedFiles(files);
      console.error('Officer resolve error:', err);
      res.status(500).json({ error: 'Unable to submit resolution.' });
    }
  }
);

officerRouter.patch('/notifications/:id/read', (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    db.prepare('UPDATE notifications SET read_status = 1 WHERE id = ? AND user_id = ?').run(
      id,
      req.user!.id
    );
    res.json({ success: true });
  } catch (err) {
    console.error('Officer mark notification error:', err);
    res.status(500).json({ error: 'Unable to update notification.' });
  }
});
