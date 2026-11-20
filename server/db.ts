import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';

const dbPath = path.resolve(process.cwd(), process.env.DB_PATH || './data/civicshield.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

function hashPasswordSync(raw: string): string {
  return bcrypt.hashSync(raw, 10);
}

function writeBootstrapCredentialsNotice(adminEmail: string, adminPass: string, demoPass: string): void {
  const outPath = path.resolve(process.cwd(), './data/bootstrap-credentials.txt');
  const content = [
    '# CivicShield Initial Bootstrap Credentials (Development/Demo Seed)',
    '# Keep this file private and delete it after changing passwords.',
    `ADMIN_EMAIL=${adminEmail}`,
    `ADMIN_PASSWORD=${adminPass}`,
    `DEMO_OFFICER_1=rohan.officer@civicshield.gov.example`,
    `DEMO_OFFICER_2=meera.officer@civicshield.gov.example`,
    `DEMO_CITIZEN_1=aarav.demo@citizen.example`,
    `DEMO_CITIZEN_2=priya.demo@citizen.example`,
    `DEMO_ACCOUNTS_PASSWORD=${demoPass}`,
    '',
  ].join('\n');

  fs.writeFileSync(outPath, content, { mode: 0o600 });
  console.log(
    `[CivicShield] Initial BCrypt seed credentials generated and stored locally in ${outPath}`
  );
}

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_name TEXT NOT NULL UNIQUE,
      description TEXT,
      contact_email TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      mobile TEXT NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('CITIZEN', 'OFFICER', 'ADMIN')) DEFAULT 'CITIZEN',
      department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
      address TEXT,
      city TEXT,
      pincode TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      block_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_number TEXT NOT NULL UNIQUE,
      citizen_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      location TEXT NOT NULL,
      contact_info TEXT,
      city TEXT,
      area TEXT,
      pincode TEXT,
      latitude REAL,
      longitude REAL,
      priority TEXT NOT NULL CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')) DEFAULT 'MEDIUM',
      status TEXT NOT NULL CHECK (
        status IN (
          'SUBMITTED',
          'UNDER_REVIEW',
          'VERIFIED',
          'ASSIGNED',
          'IN_PROGRESS',
          'RESOLVED',
          'CLOSED',
          'REJECTED',
          'REOPENED'
        )
      ) DEFAULT 'SUBMITTED',
      rejection_reason TEXT,
      is_demo INTEGER NOT NULL DEFAULT 0,
      submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
      officer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      assigned_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
      remarks TEXT,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS complaint_updates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
      updated_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      old_status TEXT,
      new_status TEXT NOT NULL,
      remarks TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_id INTEGER REFERENCES complaints(id) ON DELETE SET NULL,
      sender_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      receiver_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      sender_name TEXT,
      sender_email TEXT,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      message_type TEXT NOT NULL CHECK (
        message_type IN (
          'COMPLAINT_MESSAGE',
          'ADDITIONAL_INFO',
          'GENERAL_QUERY',
          'REOPEN_REQUEST',
          'CANCEL_REQUEST',
          'SERVICE_REQUEST',
          'ADMIN_REPLY'
        )
      ) DEFAULT 'GENERAL_QUERY',
      read_status INTEGER NOT NULL DEFAULT 0,
      archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
      uploaded_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_role TEXT NOT NULL CHECK (
        file_role IN ('EVIDENCE', 'DOCUMENT', 'BEFORE_PHOTO', 'AFTER_PHOTO', 'RESOLUTION_PROOF')
      ) DEFAULT 'EVIDENCE',
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_id INTEGER NOT NULL UNIQUE REFERENCES complaints(id) ON DELETE CASCADE,
      citizen_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comments TEXT,
      read_status INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      notification_type TEXT NOT NULL,
      reference_id INTEGER,
      read_status INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS service_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_number TEXT NOT NULL UNIQUE,
      citizen_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      service_type TEXT NOT NULL,
      description TEXT NOT NULL,
      location TEXT NOT NULL,
      status TEXT NOT NULL CHECK (
        status IN ('PENDING', 'IN_REVIEW', 'APPROVED', 'COMPLETED', 'REJECTED')
      ) DEFAULT 'PENDING',
      read_status INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      details TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expiry_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
    CREATE INDEX IF NOT EXISTS idx_complaints_category ON complaints(category);
    CREATE INDEX IF NOT EXISTS idx_complaints_priority ON complaints(priority);
    CREATE INDEX IF NOT EXISTS idx_assignments_complaint ON assignments(complaint_id, active);
    CREATE INDEX IF NOT EXISTS idx_updates_complaint ON complaint_updates(complaint_id);
    CREATE INDEX IF NOT EXISTS idx_messages_type_read ON messages(message_type, read_status);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read_status);
    CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_reset_token ON password_reset_tokens(token_hash);
  `);

  const complaintCols = db.prepare('PRAGMA table_info(complaints)').all() as Array<{ name: string }>;
  if (!complaintCols.some((col) => col.name === 'contact_info')) {
    db.exec('ALTER TABLE complaints ADD COLUMN contact_info TEXT');
  }

  const feedbackCols = db.prepare('PRAGMA table_info(feedback)').all() as Array<{ name: string }>;
  if (!feedbackCols.some((col) => col.name === 'read_status')) {
    db.exec('ALTER TABLE feedback ADD COLUMN read_status INTEGER NOT NULL DEFAULT 0');
  }

  const serviceReqCols = db.prepare('PRAGMA table_info(service_requests)').all() as Array<{ name: string }>;
  if (!serviceReqCols.some((col) => col.name === 'read_status')) {
    db.exec('ALTER TABLE service_requests ADD COLUMN read_status INTEGER NOT NULL DEFAULT 0');
  }

  seedDemonstrationData();
  ensureSeededPasswordsUseBcrypt();
}

function ensureSeededPasswordsUseBcrypt(): void {
  // Upgrade any Phase 1 scrypt-seeded demo accounts to BCrypt so all accounts support BCrypt login
  const nonBcryptUsers = db
    .prepare("SELECT id, email, role, password FROM users WHERE password NOT LIKE '$2%'")
    .all() as Array<{ id: number; email: string; role: string; password: string }>;

  if (nonBcryptUsers.length === 0) return;

  const adminPass = process.env.SEED_ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
  const demoPass = process.env.SEED_DEMO_PASSWORD || crypto.randomBytes(9).toString('base64url');
  const adminHash = hashPasswordSync(adminPass);
  const demoHash = hashPasswordSync(demoPass);

  const updateStmt = db.prepare('UPDATE users SET password = ? WHERE id = ?');
  db.exec('BEGIN');
  try {
    for (const u of nonBcryptUsers) {
      updateStmt.run(u.role === 'ADMIN' ? adminHash : demoHash, u.id);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  if (!process.env.SEED_ADMIN_PASSWORD || !process.env.SEED_DEMO_PASSWORD) {
    writeBootstrapCredentialsNotice('admin.demo@civicshield.gov.example', adminPass, demoPass);
  }
}

function seedDemonstrationData(): void {
  const existingDepts = db.prepare('SELECT COUNT(*) AS cnt FROM departments').get() as { cnt: number };
  if (existingDepts.cnt > 0) {
    return;
  }

  const adminPass = process.env.SEED_ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
  const demoPass = process.env.SEED_DEMO_PASSWORD || crypto.randomBytes(9).toString('base64url');
  const adminHash = hashPasswordSync(adminPass);
  const demoHash = hashPasswordSync(demoPass);

  db.exec('BEGIN');
  try {
    const insertDept = db.prepare(`
      INSERT INTO departments (department_name, description, contact_email, active)
      VALUES (?, ?, ?, 1)
    `);

    const departments = [
      [
        'Road Maintenance Department',
        'Repairs potholes, damaged asphalt, pedestrian sidewalks, and arterial road signage.',
        'roads@civicshield.gov.example',
      ],
      [
        'Water Supply Department',
        'Handles municipal water pressure drops, pipeline bursts, and distribution scheduling.',
        'water@civicshield.gov.example',
      ],
      [
        'Electricity & Streetlight Department',
        'Maintains public streetlights, junction boxes, and municipal corridor illumination.',
        'lighting@civicshield.gov.example',
      ],
      [
        'Sanitation & Waste Management',
        'Oversees daily waste collection routes, bin overflow clearance, and street sweeping.',
        'sanitation@civicshield.gov.example',
      ],
      [
        'Drainage & Sewer Department',
        'Clears blocked storm drains, sewer manholes, and monsoon waterlogging hotspots.',
        'drainage@civicshield.gov.example',
      ],
      [
        'Public Infrastructure Department',
        'Restores damaged public parks, municipal benches, transit shelters, and civic assets.',
        'infrastructure@civicshield.gov.example',
      ],
    ];

    for (const [name, desc, email] of departments) {
      insertDept.run(name, desc, email);
    }

    const insertUser = db.prepare(`
      INSERT INTO users (full_name, email, mobile, password, role, department_id, address, city, pincode, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const adminRes = insertUser.run(
      'Ananya Deshmukh (Demo Admin)',
      'admin.demo@civicshield.gov.example',
      '9800000001',
      adminHash,
      'ADMIN',
      null,
      'Municipal Secretariat, Ward 1',
      'Pune',
      '411001'
    );
    const officer1Res = insertUser.run(
      'Rohan Kulkarni (Demo Officer)',
      'rohan.officer@civicshield.gov.example',
      '9800000002',
      demoHash,
      'OFFICER',
      1,
      'Engineering Depot, Sector 4',
      'Pune',
      '411004'
    );
    const officer2Res = insertUser.run(
      'Meera Nair (Demo Officer)',
      'meera.officer@civicshield.gov.example',
      '9800000003',
      demoHash,
      'OFFICER',
      2,
      'Water Works Division, Sector 2',
      'Pune',
      '411002'
    );
    const citizen1Res = insertUser.run(
      'Aarav Sharma (Demo Citizen)',
      'aarav.demo@citizen.example',
      '9800000011',
      demoHash,
      'CITIZEN',
      null,
      '42 MG Road, Shivajinagar',
      'Pune',
      '411005'
    );
    const citizen2Res = insertUser.run(
      'Priya Verma (Demo Citizen)',
      'priya.demo@citizen.example',
      '9800000012',
      demoHash,
      'CITIZEN',
      null,
      '18 Lakeview Enclave, Kothrud',
      'Pune',
      '411038'
    );

    const adminId = Number(adminRes.lastInsertRowid);
    const officer1Id = Number(officer1Res.lastInsertRowid);
    const officer2Id = Number(officer2Res.lastInsertRowid);
    const citizen1Id = Number(citizen1Res.lastInsertRowid);
    const citizen2Id = Number(citizen2Res.lastInsertRowid);

    const insertComplaint = db.prepare(`
      INSERT INTO complaints (
        complaint_number, citizen_id, department_id, title, category, description,
        location, city, area, pincode, latitude, longitude, priority, status, is_demo, submitted_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    const insertUpdate = db.prepare(`
      INSERT INTO complaint_updates (complaint_id, updated_by, old_status, new_status, remarks, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const insertAssignment = db.prepare(`
      INSERT INTO assignments (complaint_id, officer_id, assigned_by, assigned_at, remarks, active)
      VALUES (?, ?, ?, ?, ?, 1)
    `);

    const c1 = insertComplaint.run(
      'CS-2026-00101',
      citizen1Id,
      1,
      'Deep pothole cluster near Shivajinagar bus bay',
      'Damaged roads and potholes',
      'Three wide potholes across the inbound lane causing two-wheeler skids and peak-hour congestion.',
      'Opposite Shivajinagar Bus Terminal, Gate 2',
      'Pune',
      'Shivajinagar',
      '411005',
      18.5308,
      73.8475,
      'HIGH',
      'RESOLVED',
      '2026-11-12 09:15:00',
      '2026-11-14 16:40:00'
    );
    const c1Id = Number(c1.lastInsertRowid);
    insertUpdate.run(c1Id, citizen1Id, null, 'SUBMITTED', 'Complaint filed with location pin and photo evidence.', '2026-11-12 09:15:00');
    insertUpdate.run(c1Id, adminId, 'SUBMITTED', 'VERIFIED', 'Verified via municipal GIS corridor check.', '2026-11-12 11:05:00');
    insertUpdate.run(c1Id, adminId, 'VERIFIED', 'ASSIGNED', 'Assigned to Road Maintenance Department.', '2026-11-12 11:20:00');
    insertUpdate.run(c1Id, officer1Id, 'ASSIGNED', 'IN_PROGRESS', 'Cold-mix asphalt patching crew deployed on site.', '2026-11-13 08:30:00');
    insertUpdate.run(c1Id, officer1Id, 'IN_PROGRESS', 'RESOLVED', 'Surface milled, compacted, and reopened to traffic.', '2026-11-14 16:40:00');
    insertAssignment.run(c1Id, officer1Id, adminId, '2026-11-12 11:20:00', 'Priority arterial patching');

    const c2 = insertComplaint.run(
      'CS-2026-00102',
      citizen2Id,
      2,
      'Main distribution valve leakage on Paud Road',
      'Water leakage',
      'Continuous clean water seepage from underground valve chamber flooding the pedestrian footpath.',
      'Near Paud Phata Junction, Lane 3',
      'Pune',
      'Kothrud',
      '411038',
      18.5089,
      73.8167,
      'URGENT',
      'IN_PROGRESS',
      '2026-11-17 07:45:00',
      '2026-11-18 14:10:00'
    );
    const c2Id = Number(c2.lastInsertRowid);
    insertUpdate.run(c2Id, citizen2Id, null, 'SUBMITTED', 'Reported active potable water leakage.', '2026-11-17 07:45:00');
    insertUpdate.run(c2Id, adminId, 'SUBMITTED', 'VERIFIED', 'Escalated to urgent priority to prevent water loss.', '2026-11-17 08:20:00');
    insertUpdate.run(c2Id, adminId, 'VERIFIED', 'ASSIGNED', 'Dispatched to Water Supply Department.', '2026-11-17 08:35:00');
    insertUpdate.run(c2Id, officer2Id, 'ASSIGNED', 'IN_PROGRESS', 'Valve chamber isolated; gasket replacement underway.', '2026-11-18 14:10:00');
    insertAssignment.run(c2Id, officer2Id, adminId, '2026-11-17 08:35:00', 'Urgent valve repair');

    const c3 = insertComplaint.run(
      'CS-2026-00103',
      citizen1Id,
      3,
      'Twelve streetlights non-functional along Canal Road',
      'Streetlights not working',
      'Entire 400m stretch between Bridge 2 and School Crosswalk has been dark for three nights.',
      'Canal Road Corridor, Pole 14 to Pole 25',
      'Pune',
      'Deccan',
      '411004',
      18.5162,
      73.8396,
      'HIGH',
      'ASSIGNED',
      '2026-11-18 19:20:00',
      '2026-11-19 10:05:00'
    );
    const c3Id = Number(c3.lastInsertRowid);
    insertUpdate.run(c3Id, citizen1Id, null, 'SUBMITTED', 'Submitted evening visibility hazard report.', '2026-11-18 19:20:00');
    insertUpdate.run(c3Id, adminId, 'SUBMITTED', 'VERIFIED', 'Confirmed feeder circuit outage on Ward 4 map.', '2026-11-19 09:40:00');
    insertUpdate.run(c3Id, adminId, 'VERIFIED', 'ASSIGNED', 'Assigned for ladder truck inspection.', '2026-11-19 10:05:00');
    insertAssignment.run(c3Id, officer1Id, adminId, '2026-11-19 10:05:00', 'Night inspection scheduled');

    const c4 = insertComplaint.run(
      'CS-2026-00104',
      citizen2Id,
      5,
      'Stormwater drain grating clogged before weekend rain',
      'Drainage and sewer problems',
      'Silt and plastic debris blocking two storm grates causing ankle-deep pooling near residential entry.',
      'Law College Road, Block C',
      'Pune',
      'Erandwane',
      '411004',
      18.5114,
      73.8295,
      'MEDIUM',
      'UNDER_REVIEW',
      '2026-11-19 16:30:00',
      '2026-11-20 07:10:00'
    );
    const c4Id = Number(c4.lastInsertRowid);
    insertUpdate.run(c4Id, citizen2Id, null, 'SUBMITTED', 'Initial drainage blockage report submitted.', '2026-11-19 16:30:00');
    insertUpdate.run(c4Id, adminId, 'SUBMITTED', 'UNDER_REVIEW', 'Admin reviewing ward sanitation schedule.', '2026-11-20 07:10:00');

    const c5 = insertComplaint.run(
      'CS-2026-00105',
      citizen1Id,
      4,
      'Missed waste collection at Sector 7 community bins',
      'Garbage collection problems',
      'Collection truck skipped morning pickup cycle for two consecutive days.',
      'Sector 7 Community Park Gate',
      'Pune',
      'Aundh',
      '411007',
      18.558,
      73.8075,
      'MEDIUM',
      'CLOSED',
      '2026-11-08 08:00:00',
      '2026-11-09 15:00:00'
    );
    const c5Id = Number(c5.lastInsertRowid);
    insertUpdate.run(c5Id, citizen1Id, null, 'SUBMITTED', 'Reported missed morning pickup.', '2026-11-08 08:00:00');
    insertUpdate.run(c5Id, adminId, 'SUBMITTED', 'ASSIGNED', 'Routed to Sanitation Zone 4.', '2026-11-08 09:15:00');
    insertUpdate.run(c5Id, officer1Id, 'ASSIGNED', 'RESOLVED', 'Special clearance vehicle cleared all bins.', '2026-11-08 16:30:00');
    insertUpdate.run(c5Id, citizen1Id, 'RESOLVED', 'CLOSED', 'Citizen confirmed resolution and closed ticket.', '2026-11-09 15:00:00');

    const c6 = insertComplaint.run(
      'CS-2026-00106',
      citizen2Id,
      6,
      'Broken pedestrian railing near riverfront walkway',
      'Public property damage',
      'Two steel guardrails detached along the jogging path posing a safety risk.',
      'Riverside Promenade, Gate 4',
      'Pune',
      'Koregaon Park',
      '411001',
      18.5362,
      73.8939,
      'HIGH',
      'CLOSED',
      '2026-11-05 10:15:00',
      '2026-11-07 17:45:00'
    );
    const c6Id = Number(c6.lastInsertRowid);
    insertUpdate.run(c6Id, citizen2Id, null, 'SUBMITTED', 'Submitted guardrail damage report.', '2026-11-05 10:15:00');
    insertUpdate.run(c6Id, adminId, 'SUBMITTED', 'VERIFIED', 'Verified structural safety issue.', '2026-11-05 12:00:00');
    insertUpdate.run(c6Id, officer1Id, 'VERIFIED', 'RESOLVED', 'Welded new anchor bolts and repainted rail.', '2026-11-07 14:00:00');
    insertUpdate.run(c6Id, citizen2Id, 'RESOLVED', 'CLOSED', 'Confirmed sturdy repair.', '2026-11-07 17:45:00');

    db.prepare(`
      INSERT INTO feedback (complaint_id, citizen_id, rating, comments)
      VALUES (?, ?, ?, ?)
    `).run(c5Id, citizen1Id, 5, 'Bins were cleared the same afternoon. Appreciate the fast dispatch.');

    db.prepare(`
      INSERT INTO notifications (user_id, title, message, notification_type, reference_id, read_status)
      VALUES (?, ?, ?, ?, ?, 0)
    `).run(
      citizen1Id,
      'Complaint CS-2026-00103 Assigned',
      'Your streetlight outage report along Canal Road has been assigned to an engineering officer.',
      'ASSIGNMENT',
      c3Id
    );

    db.prepare(`
      INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
      VALUES (?, ?, ?, ?, ?)
    `).run(adminId, 'SEED_INIT', 'SYSTEM', null, 'Initialized CivicShield database schema and demonstration records.');

    db.exec('COMMIT');

    if (!process.env.SEED_ADMIN_PASSWORD || !process.env.SEED_DEMO_PASSWORD) {
      writeBootstrapCredentialsNotice('admin.demo@civicshield.gov.example', adminPass, demoPass);
    }
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
