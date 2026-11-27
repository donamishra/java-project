import type { ComplaintPriority, ComplaintStatus, ServiceRequestStatus, UserRole } from '../types/civic';

const DB_STORAGE_KEY = 'civicshield_static_db_v1';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

const VALID_PRIORITIES = new Set<string>(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);
const VALID_STATUSES = new Set<string>([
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
const VALID_SERVICE_STATUSES = new Set<string>([
  'PENDING',
  'IN_REVIEW',
  'APPROVED',
  'COMPLETED',
  'REJECTED',
]);
const VALID_CATEGORIES = new Set<string>([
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

interface StaticUser {
  id: number;
  fullName: string;
  email: string;
  mobile: string;
  passwordHash: string;
  role: UserRole;
  departmentId: number | null;
  address: string | null;
  city: string | null;
  pincode: string | null;
  active: boolean;
  blockReason: string | null;
  createdAt: string;
}

interface StaticDepartment {
  id: number;
  departmentName: string;
  description: string | null;
  contactEmail: string;
  active: boolean;
  createdAt: string;
}

interface StaticComplaint {
  id: number;
  complaintNumber: string;
  citizenId: number;
  departmentId: number | null;
  title: string;
  category: string;
  description: string;
  location: string;
  contactInfo: string | null;
  city: string | null;
  area: string | null;
  pincode: string | null;
  latitude: number | null;
  longitude: number | null;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  rejectionReason: string | null;
  isDemo: boolean;
  submittedAt: string;
  updatedAt: string;
}

interface StaticComplaintUpdate {
  id: number;
  complaintId: number;
  updatedBy: number;
  oldStatus: ComplaintStatus | null;
  newStatus: ComplaintStatus;
  remarks: string;
  createdAt: string;
}

interface StaticAssignment {
  id: number;
  complaintId: number;
  officerId: number;
  assignedBy: number;
  assignedAt: string;
  remarks: string | null;
  active: boolean;
}

interface StaticAttachment {
  id: number;
  complaintId: number;
  uploadedBy: number;
  fileName: string;
  fileType: string;
  fileRole: string;
  dataUrl: string;
  uploadedAt: string;
}

interface StaticMessage {
  id: number;
  complaintId: number | null;
  senderId: number | null;
  receiverId: number | null;
  senderName: string | null;
  senderEmail: string | null;
  subject: string;
  message: string;
  messageType: string;
  readStatus: number;
  archived: number;
  createdAt: string;
}

interface StaticFeedback {
  id: number;
  complaintId: number;
  citizenId: number;
  rating: number;
  comments: string | null;
  readStatus: number;
  createdAt: string;
}

interface StaticNotification {
  id: number;
  userId: number;
  title: string;
  message: string;
  notificationType: string;
  referenceId: number | null;
  readStatus: number;
  createdAt: string;
}

interface StaticServiceRequest {
  id: number;
  requestNumber: string;
  citizenId: number;
  serviceType: string;
  description: string;
  location: string;
  status: ServiceRequestStatus;
  readStatus: number;
  createdAt: string;
}

interface StaticActivityLog {
  id: number;
  userId: number | null;
  action: string;
  entityType: string;
  entityId: number | null;
  details: string | null;
  createdAt: string;
}

interface StaticSession {
  id: number;
  userId: number;
  tokenHash: string;
  expiresAt: string;
  revoked: boolean;
}

interface StaticResetToken {
  id: number;
  userId: number;
  tokenHash: string;
  expiryAt: string;
  used: boolean;
}

interface StaticCivicDb {
  version: number;
  nextIds: {
    user: number;
    department: number;
    complaint: number;
    update: number;
    assignment: number;
    attachment: number;
    message: number;
    feedback: number;
    notification: number;
    serviceRequest: number;
    activityLog: number;
    session: number;
    resetToken: number;
  };
  departments: StaticDepartment[];
  users: StaticUser[];
  complaints: StaticComplaint[];
  updates: StaticComplaintUpdate[];
  assignments: StaticAssignment[];
  attachments: StaticAttachment[];
  messages: StaticMessage[];
  feedback: StaticFeedback[];
  notifications: StaticNotification[];
  serviceRequests: StaticServiceRequest[];
  activityLogs: StaticActivityLog[];
  sessions: StaticSession[];
  resetTokens: StaticResetToken[];
}

const memoryAttachmentCache = new Map<number, { fileType: string; dataUrl: string }>();

// Pure TypeScript synchronous SHA-256 implementation so hashing works identically
// across HTTPS, plain HTTP LAN previews, offline PWA mode, and test environments.
function sha256Hex(message: string): string {
  const utf8 = unescape(encodeURIComponent(message));
  const msgLen = utf8.length;
  const words: number[] = [];
  for (let i = 0; i < msgLen; i++) {
    words[i >> 2] |= (utf8.charCodeAt(i) & 0xff) << ((3 - (i & 3)) * 8);
  }
  words[msgLen >> 2] |= 0x80 << ((3 - (msgLen & 3)) * 8);
  const bitLen = msgLen * 8;
  const totalWords = (((msgLen + 8) >> 6) + 1) * 16;
  while (words.length < totalWords) words.push(0);
  words[totalWords - 2] = Math.floor(bitLen / 0x100000000);
  words[totalWords - 1] = bitLen >>> 0;

  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const rotr = (n: number, c: number) => (n >>> c) | (n << (32 - c));
  const w = new Array<number>(64);

  for (let i = 0; i < words.length; i += 16) {
    for (let j = 0; j < 16; j++) w[j] = words[i + j] | 0;
    for (let j = 16; j < 64; j++) {
      const s0 = rotr(w[j - 15], 7) ^ rotr(w[j - 15], 18) ^ (w[j - 15] >>> 3);
      const s1 = rotr(w[j - 2], 17) ^ rotr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
      w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let j = 0; j < 64; j++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[j] + w[j]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }
    H[0] = (H[0] + a) | 0;
    H[1] = (H[1] + b) | 0;
    H[2] = (H[2] + c) | 0;
    H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0;
    H[5] = (H[5] + f) | 0;
    H[6] = (H[6] + g) | 0;
    H[7] = (H[7] + h) | 0;
  }

  return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

function randomHex(byteCount = 24): string {
  const bytes = new Uint8Array(byteCount);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteCount; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hashPasswordStatic(plain: string, salt = randomHex(12)): string {
  return `s256$${salt}$${sha256Hex(`${salt}:${plain}`)}`;
}

function verifyPasswordStatic(plain: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 's256') return false;
  return sha256Hex(`${parts[1]}:${plain}`) === parts[2];
}

function nowTimestamp(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

function parseSqlDate(value: string): number {
  const normalized = value.includes('T') ? value : value.replace(' ', 'T') + 'Z';
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

function hoursBetween(start: string, end: string): number {
  return Math.max(0, (parseSqlDate(end) - parseSqlDate(start)) / (1000 * 60 * 60));
}

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim().slice(0, maxLength);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must include uppercase, lowercase, and at least one number.';
  }
  return null;
}

function createSeedDatabase(): StaticCivicDb {
  const adminHash = hashPasswordStatic('0t-7frUsHnGZ', 'adm_demo_salt_01');
  const demoHash = hashPasswordStatic('Q5FHuXmZylFz', 'usr_demo_salt_01');

  const departments: StaticDepartment[] = [
    {
      id: 1,
      departmentName: 'Road Maintenance Department',
      description: 'Repairs potholes, damaged asphalt, pedestrian sidewalks, and arterial road signage.',
      contactEmail: 'roads@civicshield.gov.example',
      active: true,
      createdAt: '2026-11-01 08:00:00',
    },
    {
      id: 2,
      departmentName: 'Water Supply Department',
      description: 'Handles municipal water pressure drops, pipeline bursts, and distribution scheduling.',
      contactEmail: 'water@civicshield.gov.example',
      active: true,
      createdAt: '2026-11-01 08:00:00',
    },
    {
      id: 3,
      departmentName: 'Electricity & Streetlight Department',
      description: 'Maintains public streetlights, junction boxes, and municipal corridor illumination.',
      contactEmail: 'lighting@civicshield.gov.example',
      active: true,
      createdAt: '2026-11-01 08:00:00',
    },
    {
      id: 4,
      departmentName: 'Sanitation & Waste Management',
      description: 'Oversees daily waste collection routes, bin overflow clearance, and street sweeping.',
      contactEmail: 'sanitation@civicshield.gov.example',
      active: true,
      createdAt: '2026-11-01 08:00:00',
    },
    {
      id: 5,
      departmentName: 'Drainage & Sewer Department',
      description: 'Clears blocked storm drains, sewer manholes, and monsoon waterlogging hotspots.',
      contactEmail: 'drainage@civicshield.gov.example',
      active: true,
      createdAt: '2026-11-01 08:00:00',
    },
    {
      id: 6,
      departmentName: 'Public Infrastructure Department',
      description: 'Restores damaged public parks, municipal benches, transit shelters, and civic assets.',
      contactEmail: 'infrastructure@civicshield.gov.example',
      active: true,
      createdAt: '2026-11-01 08:00:00',
    },
  ];

  const users: StaticUser[] = [
    {
      id: 1,
      fullName: 'Ananya Deshmukh (Demo Admin)',
      email: 'admin.demo@civicshield.gov.example',
      mobile: '9800000001',
      passwordHash: adminHash,
      role: 'ADMIN',
      departmentId: null,
      address: 'Municipal Secretariat, Ward 1',
      city: 'Pune',
      pincode: '411001',
      active: true,
      blockReason: null,
      createdAt: '2026-11-01 08:00:00',
    },
    {
      id: 2,
      fullName: 'Rohan Kulkarni (Demo Officer)',
      email: 'rohan.officer@civicshield.gov.example',
      mobile: '9800000002',
      passwordHash: demoHash,
      role: 'OFFICER',
      departmentId: 1,
      address: 'Engineering Depot, Sector 4',
      city: 'Pune',
      pincode: '411004',
      active: true,
      blockReason: null,
      createdAt: '2026-11-01 08:15:00',
    },
    {
      id: 3,
      fullName: 'Meera Nair (Demo Officer)',
      email: 'meera.officer@civicshield.gov.example',
      mobile: '9800000003',
      passwordHash: demoHash,
      role: 'OFFICER',
      departmentId: 2,
      address: 'Water Works Division, Sector 2',
      city: 'Pune',
      pincode: '411002',
      active: true,
      blockReason: null,
      createdAt: '2026-11-01 08:20:00',
    },
    {
      id: 4,
      fullName: 'Aarav Sharma (Demo Citizen)',
      email: 'aarav.demo@citizen.example',
      mobile: '9800000011',
      passwordHash: demoHash,
      role: 'CITIZEN',
      departmentId: null,
      address: '42 MG Road, Shivajinagar',
      city: 'Pune',
      pincode: '411005',
      active: true,
      blockReason: null,
      createdAt: '2026-11-02 09:00:00',
    },
    {
      id: 5,
      fullName: 'Priya Verma (Demo Citizen)',
      email: 'priya.demo@citizen.example',
      mobile: '9800000012',
      passwordHash: demoHash,
      role: 'CITIZEN',
      departmentId: null,
      address: '18 Lakeview Enclave, Kothrud',
      city: 'Pune',
      pincode: '411038',
      active: true,
      blockReason: null,
      createdAt: '2026-11-02 09:30:00',
    },
  ];

  const complaints: StaticComplaint[] = [
    {
      id: 1,
      complaintNumber: 'CS-2026-00101',
      citizenId: 4,
      departmentId: 1,
      title: 'Deep pothole cluster near Shivajinagar bus bay',
      category: 'Damaged roads and potholes',
      description: 'Three wide potholes across the inbound lane causing two-wheeler skids and peak-hour congestion.',
      location: 'Opposite Shivajinagar Bus Terminal, Gate 2',
      contactInfo: '9800000011',
      city: 'Pune',
      area: 'Shivajinagar',
      pincode: '411005',
      latitude: 18.5308,
      longitude: 73.8475,
      priority: 'HIGH',
      status: 'RESOLVED',
      rejectionReason: null,
      isDemo: true,
      submittedAt: '2026-11-12 09:15:00',
      updatedAt: '2026-11-14 16:40:00',
    },
    {
      id: 2,
      complaintNumber: 'CS-2026-00102',
      citizenId: 5,
      departmentId: 2,
      title: 'Main distribution valve leakage on Paud Road',
      category: 'Water leakage',
      description: 'Continuous clean water seepage from underground valve chamber flooding the pedestrian footpath.',
      location: 'Near Paud Phata Junction, Lane 3',
      contactInfo: '9800000012',
      city: 'Pune',
      area: 'Kothrud',
      pincode: '411038',
      latitude: 18.5089,
      longitude: 73.8167,
      priority: 'URGENT',
      status: 'IN_PROGRESS',
      rejectionReason: null,
      isDemo: true,
      submittedAt: '2026-11-17 07:45:00',
      updatedAt: '2026-11-18 14:10:00',
    },
    {
      id: 3,
      complaintNumber: 'CS-2026-00103',
      citizenId: 4,
      departmentId: 3,
      title: 'Twelve streetlights non-functional along Canal Road',
      category: 'Streetlights not working',
      description: 'Entire 400m stretch between Bridge 2 and School Crosswalk has been dark for three nights.',
      location: 'Canal Road Corridor, Pole 14 to Pole 25',
      contactInfo: '9800000011',
      city: 'Pune',
      area: 'Deccan',
      pincode: '411004',
      latitude: 18.5162,
      longitude: 73.8396,
      priority: 'HIGH',
      status: 'ASSIGNED',
      rejectionReason: null,
      isDemo: true,
      submittedAt: '2026-11-18 19:20:00',
      updatedAt: '2026-11-19 10:05:00',
    },
    {
      id: 4,
      complaintNumber: 'CS-2026-00104',
      citizenId: 5,
      departmentId: 5,
      title: 'Stormwater drain grating clogged before weekend rain',
      category: 'Drainage and sewer problems',
      description: 'Silt and plastic debris blocking two storm grates causing ankle-deep pooling near residential entry.',
      location: 'Law College Road, Block C',
      contactInfo: '9800000012',
      city: 'Pune',
      area: 'Erandwane',
      pincode: '411004',
      latitude: 18.5114,
      longitude: 73.8295,
      priority: 'MEDIUM',
      status: 'UNDER_REVIEW',
      rejectionReason: null,
      isDemo: true,
      submittedAt: '2026-11-19 16:30:00',
      updatedAt: '2026-11-20 07:10:00',
    },
    {
      id: 5,
      complaintNumber: 'CS-2026-00105',
      citizenId: 4,
      departmentId: 4,
      title: 'Missed waste collection at Sector 7 community bins',
      category: 'Garbage collection problems',
      description: 'Collection truck skipped morning pickup cycle for two consecutive days.',
      location: 'Sector 7 Community Park Gate',
      contactInfo: '9800000011',
      city: 'Pune',
      area: 'Aundh',
      pincode: '411007',
      latitude: 18.558,
      longitude: 73.8075,
      priority: 'MEDIUM',
      status: 'CLOSED',
      rejectionReason: null,
      isDemo: true,
      submittedAt: '2026-11-08 08:00:00',
      updatedAt: '2026-11-09 15:00:00',
    },
    {
      id: 6,
      complaintNumber: 'CS-2026-00106',
      citizenId: 5,
      departmentId: 6,
      title: 'Broken pedestrian railing near riverfront walkway',
      category: 'Public property damage',
      description: 'Two steel guardrails detached along the jogging path posing a safety risk.',
      location: 'Riverside Promenade, Gate 4',
      contactInfo: '9800000012',
      city: 'Pune',
      area: 'Koregaon Park',
      pincode: '411001',
      latitude: 18.5362,
      longitude: 73.8939,
      priority: 'HIGH',
      status: 'CLOSED',
      rejectionReason: null,
      isDemo: true,
      submittedAt: '2026-11-05 10:15:00',
      updatedAt: '2026-11-07 17:45:00',
    },
  ];

  const updates: StaticComplaintUpdate[] = [
    { id: 1, complaintId: 1, updatedBy: 4, oldStatus: null, newStatus: 'SUBMITTED', remarks: 'Complaint filed with location pin and photo evidence.', createdAt: '2026-11-12 09:15:00' },
    { id: 2, complaintId: 1, updatedBy: 1, oldStatus: 'SUBMITTED', newStatus: 'VERIFIED', remarks: 'Verified via municipal GIS corridor check.', createdAt: '2026-11-12 11:05:00' },
    { id: 3, complaintId: 1, updatedBy: 1, oldStatus: 'VERIFIED', newStatus: 'ASSIGNED', remarks: 'Assigned to Road Maintenance Department.', createdAt: '2026-11-12 11:20:00' },
    { id: 4, complaintId: 1, updatedBy: 2, oldStatus: 'ASSIGNED', newStatus: 'IN_PROGRESS', remarks: 'Cold-mix asphalt patching crew deployed on site.', createdAt: '2026-11-13 08:30:00' },
    { id: 5, complaintId: 1, updatedBy: 2, oldStatus: 'IN_PROGRESS', newStatus: 'RESOLVED', remarks: 'Surface milled, compacted, and reopened to traffic.', createdAt: '2026-11-14 16:40:00' },
    { id: 6, complaintId: 2, updatedBy: 5, oldStatus: null, newStatus: 'SUBMITTED', remarks: 'Reported active potable water leakage.', createdAt: '2026-11-17 07:45:00' },
    { id: 7, complaintId: 2, updatedBy: 1, oldStatus: 'SUBMITTED', newStatus: 'VERIFIED', remarks: 'Escalated to urgent priority to prevent water loss.', createdAt: '2026-11-17 08:20:00' },
    { id: 8, complaintId: 2, updatedBy: 1, oldStatus: 'VERIFIED', newStatus: 'ASSIGNED', remarks: 'Dispatched to Water Supply Department.', createdAt: '2026-11-17 08:35:00' },
    { id: 9, complaintId: 2, updatedBy: 3, oldStatus: 'ASSIGNED', newStatus: 'IN_PROGRESS', remarks: 'Valve chamber isolated; gasket replacement underway.', createdAt: '2026-11-18 14:10:00' },
    { id: 10, complaintId: 3, updatedBy: 4, oldStatus: null, newStatus: 'SUBMITTED', remarks: 'Submitted evening visibility hazard report.', createdAt: '2026-11-18 19:20:00' },
    { id: 11, complaintId: 3, updatedBy: 1, oldStatus: 'SUBMITTED', newStatus: 'VERIFIED', remarks: 'Confirmed feeder circuit outage on Ward 4 map.', createdAt: '2026-11-19 09:40:00' },
    { id: 12, complaintId: 3, updatedBy: 1, oldStatus: 'VERIFIED', newStatus: 'ASSIGNED', remarks: 'Assigned for ladder truck inspection.', createdAt: '2026-11-19 10:05:00' },
    { id: 13, complaintId: 4, updatedBy: 5, oldStatus: null, newStatus: 'SUBMITTED', remarks: 'Initial drainage blockage report submitted.', createdAt: '2026-11-19 16:30:00' },
    { id: 14, complaintId: 4, updatedBy: 1, oldStatus: 'SUBMITTED', newStatus: 'UNDER_REVIEW', remarks: 'Admin reviewing ward sanitation schedule.', createdAt: '2026-11-20 07:10:00' },
    { id: 15, complaintId: 5, updatedBy: 4, oldStatus: null, newStatus: 'SUBMITTED', remarks: 'Reported missed morning pickup.', createdAt: '2026-11-08 08:00:00' },
    { id: 16, complaintId: 5, updatedBy: 1, oldStatus: 'SUBMITTED', newStatus: 'ASSIGNED', remarks: 'Routed to Sanitation Zone 4.', createdAt: '2026-11-08 09:15:00' },
    { id: 17, complaintId: 5, updatedBy: 2, oldStatus: 'ASSIGNED', newStatus: 'RESOLVED', remarks: 'Special clearance vehicle cleared all bins.', createdAt: '2026-11-08 16:30:00' },
    { id: 18, complaintId: 5, updatedBy: 4, oldStatus: 'RESOLVED', newStatus: 'CLOSED', remarks: 'Citizen confirmed resolution and closed ticket.', createdAt: '2026-11-09 15:00:00' },
    { id: 19, complaintId: 6, updatedBy: 5, oldStatus: null, newStatus: 'SUBMITTED', remarks: 'Submitted guardrail damage report.', createdAt: '2026-11-05 10:15:00' },
    { id: 20, complaintId: 6, updatedBy: 1, oldStatus: 'SUBMITTED', newStatus: 'VERIFIED', remarks: 'Verified structural safety issue.', createdAt: '2026-11-05 12:00:00' },
    { id: 21, complaintId: 6, updatedBy: 2, oldStatus: 'VERIFIED', newStatus: 'RESOLVED', remarks: 'Welded new anchor bolts and repainted rail.', createdAt: '2026-11-07 14:00:00' },
    { id: 22, complaintId: 6, updatedBy: 5, oldStatus: 'RESOLVED', newStatus: 'CLOSED', remarks: 'Confirmed sturdy repair.', createdAt: '2026-11-07 17:45:00' },
  ];

  const assignments: StaticAssignment[] = [
    { id: 1, complaintId: 1, officerId: 2, assignedBy: 1, assignedAt: '2026-11-12 11:20:00', remarks: 'Priority arterial patching', active: true },
    { id: 2, complaintId: 2, officerId: 3, assignedBy: 1, assignedAt: '2026-11-17 08:35:00', remarks: 'Urgent valve repair', active: true },
    { id: 3, complaintId: 3, officerId: 2, assignedBy: 1, assignedAt: '2026-11-19 10:05:00', remarks: 'Night inspection scheduled', active: true },
  ];

  return {
    version: 1,
    nextIds: {
      user: 6,
      department: 7,
      complaint: 7,
      update: 23,
      assignment: 4,
      attachment: 1,
      message: 1,
      feedback: 2,
      notification: 2,
      serviceRequest: 1,
      activityLog: 2,
      session: 1,
      resetToken: 1,
    },
    departments,
    users,
    complaints,
    updates,
    assignments,
    attachments: [],
    messages: [],
    feedback: [
      {
        id: 1,
        complaintId: 5,
        citizenId: 4,
        rating: 5,
        comments: 'Bins were cleared the same afternoon. Appreciate the fast dispatch.',
        readStatus: 1,
        createdAt: '2026-11-09 15:05:00',
      },
    ],
    notifications: [
      {
        id: 1,
        userId: 4,
        title: 'Complaint CS-2026-00103 Assigned',
        message: 'Your streetlight outage report along Canal Road has been assigned to an engineering officer.',
        notificationType: 'ASSIGNMENT',
        referenceId: 3,
        readStatus: 0,
        createdAt: '2026-11-19 10:05:00',
      },
    ],
    serviceRequests: [],
    activityLogs: [
      {
        id: 1,
        userId: 1,
        action: 'SEED_INIT',
        entityType: 'SYSTEM',
        entityId: null,
        details: 'Initialized CivicShield local static workspace and demonstration records.',
        createdAt: '2026-11-01 08:00:00',
      },
    ],
    sessions: [],
    resetTokens: [],
  };
}

let inMemoryDbFallback: StaticCivicDb | null = null;

function loadDb(): StaticCivicDb {
  try {
    const raw = window.localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StaticCivicDb;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.users) && Array.isArray(parsed.complaints)) {
        return parsed;
      }
    }
  } catch {
    // Fall through to in-memory seed
  }

  if (!inMemoryDbFallback) {
    inMemoryDbFallback = createSeedDatabase();
    saveDb(inMemoryDbFallback);
  }
  return inMemoryDbFallback;
}

function saveDb(db: StaticCivicDb): void {
  inMemoryDbFallback = db;
  try {
    window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // If attachment base64 payloads exceed localStorage quota, keep attachment bytes in memory
    // while keeping metadata and relational records persisted in localStorage.
    try {
      const compact: StaticCivicDb = {
        ...db,
        attachments: db.attachments.map((att) => ({
          ...att,
          dataUrl: att.dataUrl.length > 48000 ? '' : att.dataUrl,
        })),
      };
      window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Final fallback stays in memory
    }
  }
}

function jsonResponse(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function addNotification(
  db: StaticCivicDb,
  userId: number | null | undefined,
  title: string,
  message: string,
  notificationType: string,
  referenceId: number | null
): void {
  if (!userId) return;
  db.notifications.push({
    id: db.nextIds.notification++,
    userId,
    title,
    message,
    notificationType,
    referenceId,
    readStatus: 0,
    createdAt: nowTimestamp(),
  });
}

function notifyAllAdmins(
  db: StaticCivicDb,
  title: string,
  message: string,
  notificationType: string,
  referenceId: number | null
): void {
  for (const u of db.users) {
    if (u.role === 'ADMIN' && u.active) {
      addNotification(db, u.id, title, message, notificationType, referenceId);
    }
  }
}

function logActivity(
  db: StaticCivicDb,
  userId: number | null,
  action: string,
  entityType: string,
  entityId: number | null,
  details: string | null
): void {
  db.activityLogs.push({
    id: db.nextIds.activityLog++,
    userId,
    action,
    entityType,
    entityId,
    details,
    createdAt: nowTimestamp(),
  });
}

function createSessionToken(db: StaticCivicDb, userId: number): string {
  const rawToken = randomHex(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString().slice(0, 19).replace('T', ' ');
  db.sessions.push({
    id: db.nextIds.session++,
    userId,
    tokenHash: sha256Hex(rawToken),
    expiresAt,
    revoked: false,
  });
  return rawToken;
}

function revokeAllUserSessions(db: StaticCivicDb, userId: number): void {
  for (const s of db.sessions) {
    if (s.userId === userId) {
      s.revoked = true;
    }
  }
}

function extractBearer(init?: RequestInit): string {
  const headers = new Headers(init?.headers);
  const authHeader = headers.get('Authorization') || headers.get('authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return '';
}

function serializeAuthUser(db: StaticCivicDb, user: StaticUser) {
  const dept = user.departmentId
    ? db.departments.find((d) => d.id === user.departmentId) || null
    : null;
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    mobile: user.mobile,
    role: user.role,
    departmentId: user.departmentId,
    departmentName: dept ? dept.departmentName : null,
    address: user.address,
    city: user.city,
    pincode: user.pincode,
    active: user.active,
    createdAt: user.createdAt,
  };
}

function requireStaticAuth(
  db: StaticCivicDb,
  init?: RequestInit
): { user?: StaticUser; errorResponse?: Response } {
  const token = extractBearer(init);
  if (!token) {
    return { errorResponse: jsonResponse(401, { error: 'Authentication required. Please sign in.' }) };
  }

  const tokenHash = sha256Hex(token);
  const now = nowTimestamp();
  const sess = db.sessions.find(
    (s) => s.tokenHash === tokenHash && !s.revoked && s.expiresAt > now
  );
  if (!sess) {
    return { errorResponse: jsonResponse(401, { error: 'Session expired or invalid. Please sign in again.' }) };
  }

  const user = db.users.find((u) => u.id === sess.userId);
  if (!user) {
    return { errorResponse: jsonResponse(401, { error: 'Session expired or invalid. Please sign in again.' }) };
  }
  if (!user.active) {
    sess.revoked = true;
    saveDb(db);
    return {
      errorResponse: jsonResponse(403, {
        error: 'Your account has been deactivated. Contact administration.',
      }),
    };
  }
  return { user };
}

interface ParsedFileEntry {
  fieldName: string;
  fileName: string;
  fileType: string;
  dataUrl: string;
}

async function fileToDataUrl(file: Blob): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  const b64 = btoa(binary);
  return `data:${file.type || 'application/octet-stream'};base64,${b64}`;
}

async function parseRequestBody(init?: RequestInit): Promise<{
  fields: Record<string, unknown>;
  files: ParsedFileEntry[];
}> {
  const body = init?.body;
  if (!body) return { fields: {}, files: [] };

  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    const fields: Record<string, unknown> = {};
    const files: ParsedFileEntry[] = [];
    for (const [key, val] of body.entries()) {
      if (typeof val === 'string') {
        fields[key] = val;
      } else if (val && typeof val === 'object' && 'arrayBuffer' in val) {
        const fileObj = val as File;
        const dataUrl = await fileToDataUrl(fileObj);
        files.push({
          fieldName: key,
          fileName: sanitizeText(fileObj.name || 'attachment', 200) || 'attachment',
          fileType: fileObj.type || 'application/octet-stream',
          dataUrl,
        });
      }
    }
    return { fields, files };
  }

  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      if (parsed && typeof parsed === 'object') {
        return { fields: parsed as Record<string, unknown>, files: [] };
      }
    } catch {
      return { fields: {}, files: [] };
    }
  }

  return { fields: {}, files: [] };
}

function getActiveAssignment(db: StaticCivicDb, complaintId: number): StaticAssignment | undefined {
  return db.assignments.find((a) => a.complaintId === complaintId && a.active);
}

function getDepartmentName(db: StaticCivicDb, deptId: number | null): string | null {
  if (!deptId) return null;
  return db.departments.find((d) => d.id === deptId)?.departmentName ?? null;
}

function getUserName(db: StaticCivicDb, userId: number | null, fallback = 'System'): string {
  if (!userId) return fallback;
  return db.users.find((u) => u.id === userId)?.fullName ?? fallback;
}

function generateNextNumber(prefix: string, existingNumbers: string[]): string {
  const year = new Date().getFullYear();
  const fullPrefix = `${prefix}-${year}-`;
  let maxSeq = 100;
  for (const num of existingNumbers) {
    if (num.startsWith(fullPrefix)) {
      const seq = Number(num.split('-')[2]);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${fullPrefix}${String(maxSeq + 1).padStart(5, '0')}`;
}

function sortComplaintsList<T extends { submittedAt: string; id: number; priority?: string; status?: string }>(
  items: T[],
  sort: string
): T[] {
  const copy = [...items];
  const prioRank: Record<string, number> = { URGENT: 1, HIGH: 2, MEDIUM: 3, LOW: 4 };
  if (sort === 'oldest') {
    copy.sort((a, b) => (a.submittedAt > b.submittedAt ? 1 : a.submittedAt < b.submittedAt ? -1 : a.id - b.id));
  } else if (sort === 'priority') {
    copy.sort(
      (a, b) =>
        (prioRank[a.priority || 'MEDIUM'] || 5) - (prioRank[b.priority || 'MEDIUM'] || 5) ||
        (a.submittedAt < b.submittedAt ? 1 : -1)
    );
  } else if (sort === 'status') {
    copy.sort((a, b) =>
      (a.status || '').localeCompare(b.status || '') || (a.submittedAt < b.submittedAt ? 1 : -1)
    );
  } else {
    copy.sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : a.submittedAt > b.submittedAt ? -1 : b.id - a.id));
  }
  return copy;
}

function dataUrlToBlob(dataUrl: string, fallbackMime: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    return new Blob([], { type: fallbackMime || 'application/octet-stream' });
  }
  const meta = dataUrl.slice(5, commaIdx);
  const mime = meta.split(';')[0] || fallbackMime || 'application/octet-stream';
  const b64 = dataUrl.slice(commaIdx + 1);
  const bin = atob(b64);
  const len = bin.length;
  const arr = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    arr[i] = bin.charCodeAt(i);
  }
  return new Blob([arr], { type: mime });
}

function buildAdminAnalyticsPayload(db: StaticCivicDb) {
  const totalComplaints = db.complaints.length;
  const resolvedCount = db.complaints.filter((c) => c.status === 'RESOLVED' || c.status === 'CLOSED').length;
  const inProgressCount = db.complaints.filter((c) => c.status === 'ASSIGNED' || c.status === 'IN_PROGRESS').length;
  const pendingCount = db.complaints.filter((c) =>
    ['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'REOPENED'].includes(c.status)
  ).length;
  const rejectedCount = db.complaints.filter((c) => c.status === 'REJECTED').length;

  const getResolvedHours = (c: StaticComplaint): number | null => {
    if (c.status !== 'RESOLVED' && c.status !== 'CLOSED') return null;
    const relUpdates = db.updates.filter(
      (u) => u.complaintId === c.id && (u.newStatus === 'RESOLVED' || u.newStatus === 'CLOSED')
    );
    const endAt = relUpdates.length > 0 ? relUpdates[relUpdates.length - 1].createdAt : c.updatedAt;
    return hoursBetween(c.submittedAt, endAt);
  };

  const resHoursList = db.complaints.map(getResolvedHours).filter((h): h is number => h !== null);
  const avgResolutionHours =
    resHoursList.length > 0
      ? Number((resHoursList.reduce((a, b) => a + b, 0) / resHoursList.length).toFixed(1))
      : 0;

  const totalFeedback = db.feedback.length;
  const avgFeedbackRating =
    totalFeedback > 0
      ? Number((db.feedback.reduce((a, b) => a + b.rating, 0) / totalFeedback).toFixed(2))
      : 0;

  const monthlyMap = new Map<string, { month: string; total: number; resolved: number }>();
  const categoryMap = new Map<string, number>();
  const deptChartMap = new Map<string, number>();

  for (const c of db.complaints) {
    const month = c.submittedAt.slice(0, 7);
    const mEntry = monthlyMap.get(month) || { month, total: 0, resolved: 0 };
    mEntry.total += 1;
    if (c.status === 'RESOLVED' || c.status === 'CLOSED') mEntry.resolved += 1;
    monthlyMap.set(month, mEntry);

    categoryMap.set(c.category, (categoryMap.get(c.category) || 0) + 1);
    const dName = getDepartmentName(db, c.departmentId) || 'Unassigned';
    deptChartMap.set(dName, (deptChartMap.get(dName) || 0) + 1);
  }

  const departmentPerformance = db.departments.map((d) => {
    const deptComplaints = db.complaints.filter((c) => c.departmentId === d.id);
    const resolved = deptComplaints.filter((c) => c.status === 'RESOLVED' || c.status === 'CLOSED').length;
    const pending = deptComplaints.filter((c) => !['RESOLVED', 'CLOSED', 'REJECTED'].includes(c.status)).length;
    const hours = deptComplaints.map(getResolvedHours).filter((h): h is number => h !== null);
    return {
      departmentId: d.id,
      departmentName: d.departmentName,
      total: deptComplaints.length,
      resolved,
      pending,
      avgResolutionHours:
        hours.length > 0 ? Number((hours.reduce((a, b) => a + b, 0) / hours.length).toFixed(1)) : null,
    };
  });

  const officerPerformance = db.users
    .filter((u) => u.role === 'OFFICER' && u.active)
    .map((u) => {
      const allAssigns = db.assignments.filter((a) => a.officerId === u.id);
      const activeAssigns = allAssigns.filter((a) => a.active);
      const activeWithComplaint = activeAssigns
        .map((a) => ({ a, c: db.complaints.find((cmp) => cmp.id === a.complaintId) }))
        .filter((pair): pair is { a: StaticAssignment; c: StaticComplaint } => Boolean(pair.c));

      const resolvedCnt = activeWithComplaint.filter(
        ({ c }) => c.status === 'RESOLVED' || c.status === 'CLOSED'
      ).length;
      const inProgCnt = activeWithComplaint.filter(({ c }) => c.status === 'IN_PROGRESS').length;
      const hours = activeWithComplaint
        .filter(({ c }) => c.status === 'RESOLVED' || c.status === 'CLOSED')
        .map(({ a, c }) => {
          const relUpdates = db.updates.filter(
            (up) => up.complaintId === c.id && (up.newStatus === 'RESOLVED' || up.newStatus === 'CLOSED')
          );
          const endAt = relUpdates.length > 0 ? relUpdates[relUpdates.length - 1].createdAt : c.updatedAt;
          return hoursBetween(a.assignedAt, endAt);
        });

      return {
        officerId: u.id,
        fullName: u.fullName,
        departmentName: getDepartmentName(db, u.departmentId) || 'General',
        activeAssignments: activeAssigns.length,
        inProgressCount: inProgCnt,
        resolvedCount: resolvedCnt,
        totalHistorical: allAssigns.length,
        resolutionRate:
          activeAssigns.length > 0 ? Number(((resolvedCnt / activeAssigns.length) * 100).toFixed(1)) : 0,
        avgResolutionHours:
          hours.length > 0 ? Number((hours.reduce((a, b) => a + b, 0) / hours.length).toFixed(1)) : null,
      };
    });

  const mapComplaints = db.complaints
    .filter((c) => c.latitude !== null && c.longitude !== null)
    .sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1))
    .slice(0, 250)
    .map((c) => ({
      id: c.id,
      complaintNumber: c.complaintNumber,
      title: c.title,
      category: c.category,
      priority: c.priority,
      status: c.status,
      location: c.location,
      area: c.area,
      city: c.city,
      latitude: c.latitude as number,
      longitude: c.longitude as number,
      submittedAt: c.submittedAt,
      departmentName: getDepartmentName(db, c.departmentId),
    }));

  const monthly = Array.from(monthlyMap.values()).sort((a, b) => a.month.localeCompare(b.month)).slice(0, 12);
  const byCategory = Array.from(categoryMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);
  const byDepartment = Array.from(deptChartMap.entries())
    .map(([departmentName, count]) => ({ departmentName, count }))
    .sort((a, b) => b.count - a.count);

  return {
    overview: {
      totalComplaints,
      resolvedCount,
      inProgressCount,
      pendingCount,
      rejectedCount,
      resolutionRate:
        totalComplaints > 0 ? Number(((resolvedCount / totalComplaints) * 100).toFixed(1)) : 0,
      avgResolutionHours,
      avgFeedbackRating,
      totalFeedback,
    },
    charts: {
      monthly,
      byCategory,
      byDepartment,
      resolvedVsPending: {
        resolved: resolvedCount,
        inProgress: inProgressCount,
        pending: pendingCount,
        rejected: rejectedCount,
      },
    },
    departmentPerformance,
    officerPerformance,
    mapComplaints,
  };
}

export async function handleStaticBackendRequest(
  rawUrl: string,
  init?: RequestInit
): Promise<Response> {
  const parsed = new URL(rawUrl, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  const pathname = parsed.pathname;
  const query = parsed.searchParams;
  const method = (init?.method || 'GET').toUpperCase();
  const db = loadDb();

  // --------------------------------------------------------------------------
  // PUBLIC ENDPOINTS
  // --------------------------------------------------------------------------
  if (method === 'GET' && pathname === '/api/health') {
    return jsonResponse(200, {
      status: 'ok',
      database: 'browser-local',
      departments: db.departments.length,
    });
  }

  if (method === 'GET' && pathname === '/api/public/stats') {
    const total = db.complaints.length;
    const resolved = db.complaints.filter((c) => c.status === 'RESOLVED' || c.status === 'CLOSED').length;
    const inProgress = db.complaints.filter((c) => c.status === 'ASSIGNED' || c.status === 'IN_PROGRESS').length;
    const pending = db.complaints.filter((c) =>
      ['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'REOPENED'].includes(c.status)
    ).length;
    const catMap = new Map<string, number>();
    const resHours: number[] = [];
    for (const c of db.complaints) {
      catMap.set(c.category, (catMap.get(c.category) || 0) + 1);
      if (c.status === 'RESOLVED' || c.status === 'CLOSED') {
        resHours.push(hoursBetween(c.submittedAt, c.updatedAt));
      }
    }
    const avgResolutionHours =
      resHours.length > 0 ? Math.round(resHours.reduce((a, b) => a + b, 0) / resHours.length) : 0;

    return jsonResponse(200, {
      totalComplaints: total,
      resolvedComplaints: resolved,
      inProgressComplaints: inProgress,
      pendingComplaints: pending,
      activeDepartments: db.departments.filter((d) => d.active).length,
      activeOfficers: db.users.filter((u) => u.role === 'OFFICER' && u.active).length,
      resolutionRate: total > 0 ? Math.round((resolved / total) * 100) : 0,
      avgResolutionHours,
      categoryBreakdown: Array.from(catMap.entries())
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count),
    });
  }

  if (method === 'GET' && pathname === '/api/public/departments') {
    const departments = db.departments
      .filter((d) => d.active)
      .map((d) => {
        const cases = db.complaints.filter((c) => c.departmentId === d.id);
        return {
          id: d.id,
          departmentName: d.departmentName,
          description: d.description || '',
          contactEmail: d.contactEmail,
          totalCases: cases.length,
          resolvedCases: cases.filter((c) => c.status === 'RESOLVED' || c.status === 'CLOSED').length,
        };
      });
    return jsonResponse(200, { departments });
  }

  const trackMatch = pathname.match(/^\/api\/public\/track\/([^/]+)$/);
  if (method === 'GET' && trackMatch) {
    const complaintNumber = decodeURIComponent(trackMatch[1]).trim().toUpperCase();
    if (!/^CS-\d{4}-\d{3,6}$/.test(complaintNumber)) {
      return jsonResponse(400, {
        error: 'Enter a valid Complaint ID in the format CS-YYYY-NNNNN (e.g., CS-2026-00101).',
      });
    }
    const complaint = db.complaints.find((c) => c.complaintNumber === complaintNumber);
    if (!complaint) {
      return jsonResponse(404, { error: `No complaint record found for ID ${complaintNumber}.` });
    }
    const timeline = db.updates
      .filter((u) => u.complaintId === complaint.id)
      .sort((a, b) => (a.createdAt > b.createdAt ? 1 : a.createdAt < b.createdAt ? -1 : a.id - b.id))
      .map((u) => ({
        id: u.id,
        oldStatus: u.oldStatus,
        newStatus: u.newStatus,
        remarks: u.remarks,
        createdAt: u.createdAt,
        updatedByRole: db.users.find((usr) => usr.id === u.updatedBy)?.role || 'ADMIN',
      }));

    return jsonResponse(200, {
      complaint: {
        complaintNumber: complaint.complaintNumber,
        title: complaint.title,
        category: complaint.category,
        area: complaint.area,
        city: complaint.city,
        priority: complaint.priority,
        status: complaint.status,
        departmentName: getDepartmentName(db, complaint.departmentId) || 'Pending Department Triage',
        isDemo: complaint.isDemo,
        submittedAt: complaint.submittedAt,
        updatedAt: complaint.updatedAt,
      },
      timeline,
    });
  }

  if (method === 'POST' && pathname === '/api/public/contact') {
    const { fields } = await parseRequestBody(init);
    const fullName = sanitizeText(fields.fullName, 120);
    const email = sanitizeText(fields.email, 191).toLowerCase();
    const subject = sanitizeText(fields.subject, 180);
    const message = sanitizeText(fields.message, 2000);

    if (fullName.length < 2) {
      return jsonResponse(400, { error: 'Please provide your full name (at least 2 characters).' });
    }
    if (!isValidEmail(email)) {
      return jsonResponse(400, { error: 'Please enter a valid email address.' });
    }
    if (subject.length < 4) {
      return jsonResponse(400, { error: 'Subject must be at least 4 characters long.' });
    }
    if (message.length < 10) {
      return jsonResponse(400, { error: 'Please enter a detailed inquiry (at least 10 characters).' });
    }

    const msgId = db.nextIds.message++;
    db.messages.push({
      id: msgId,
      complaintId: null,
      senderId: null,
      receiverId: null,
      senderName: fullName,
      senderEmail: email,
      subject,
      message,
      messageType: 'GENERAL_QUERY',
      readStatus: 0,
      archived: 0,
      createdAt: nowTimestamp(),
    });
    logActivity(db, null, 'PUBLIC_CONTACT_SUBMITTED', 'MESSAGE', msgId, `Public inquiry submitted by ${fullName} (${email})`);
    saveDb(db);

    return jsonResponse(201, {
      success: true,
      referenceCode: `INQ-2026-${String(msgId).padStart(5, '0')}`,
      message: 'Your inquiry has been saved for municipal administration review.',
    });
  }

  // --------------------------------------------------------------------------
  // AUTHENTICATION ENDPOINTS
  // --------------------------------------------------------------------------
  if (method === 'POST' && pathname === '/api/auth/register') {
    const { fields } = await parseRequestBody(init);
    if (typeof fields.role === 'string' && fields.role.toUpperCase() !== 'CITIZEN') {
      return jsonResponse(403, { error: 'Public registration is restricted to citizen accounts only.' });
    }

    const fullName = sanitizeText(fields.fullName, 120);
    const email = sanitizeText(fields.email, 191).toLowerCase();
    const mobile = sanitizeText(fields.mobile, 20).replace(/\D/g, '');
    const password = typeof fields.password === 'string' ? fields.password : '';
    const confirmPassword = typeof fields.confirmPassword === 'string' ? fields.confirmPassword : '';
    const address = sanitizeText(fields.address, 255);
    const city = sanitizeText(fields.city, 100);
    const pincode = sanitizeText(fields.pincode, 12);

    if (fullName.length < 2) return jsonResponse(400, { error: 'Full name must be at least 2 characters.' });
    if (!isValidEmail(email)) return jsonResponse(400, { error: 'Enter a valid email address.' });
    if (!/^\d{10,15}$/.test(mobile)) return jsonResponse(400, { error: 'Mobile number must contain 10 to 15 digits.' });
    const pwdError = validatePasswordStrength(password);
    if (pwdError) return jsonResponse(400, { error: pwdError });
    if (password !== confirmPassword) return jsonResponse(400, { error: 'Password and Confirm Password do not match.' });
    if (address.length < 5) return jsonResponse(400, { error: 'Please provide a complete residential address.' });
    if (city.length < 2) return jsonResponse(400, { error: 'Please enter your city.' });
    if (!/^\d{6}$/.test(pincode)) return jsonResponse(400, { error: 'PIN code must be a valid 6-digit number.' });

    if (db.users.some((u) => u.email === email)) {
      return jsonResponse(409, { error: 'An account with this email address already exists.' });
    }

    const userId = db.nextIds.user++;
    const newUser: StaticUser = {
      id: userId,
      fullName,
      email,
      mobile,
      passwordHash: hashPasswordStatic(password),
      role: 'CITIZEN',
      departmentId: null,
      address,
      city,
      pincode,
      active: true,
      blockReason: null,
      createdAt: nowTimestamp(),
    };
    db.users.push(newUser);
    addNotification(
      db,
      userId,
      'Welcome to CivicShield',
      'Your citizen account is active. You can track civic updates and manage your profile.',
      'SYSTEM',
      null
    );
    logActivity(db, userId, 'CITIZEN_REGISTERED', 'USER', userId, `Citizen registered: ${email}`);
    const sessionToken = createSessionToken(db, userId);
    saveDb(db);

    return jsonResponse(201, {
      user: serializeAuthUser(db, newUser),
      sessionToken,
      redirectTo: '/citizen/dashboard',
    });
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const { fields } = await parseRequestBody(init);
    const email = sanitizeText(fields.email, 191).toLowerCase();
    const password = typeof fields.password === 'string' ? fields.password : '';

    if (!isValidEmail(email) || !password) {
      return jsonResponse(400, { error: 'Please enter both a valid email address and password.' });
    }

    const user = db.users.find((u) => u.email === email);
    if (!user || !verifyPasswordStatic(password, user.passwordHash)) {
      return jsonResponse(401, { error: 'Invalid email or password.' });
    }
    if (!user.active) {
      return jsonResponse(403, {
        error: user.blockReason
          ? `Account suspended: ${user.blockReason}`
          : 'This account is deactivated. Please contact administration.',
      });
    }

    const sessionToken = createSessionToken(db, user.id);
    logActivity(db, user.id, 'USER_LOGIN', 'USER', user.id, `Authenticated login (${user.role})`);
    saveDb(db);

    const redirectTo =
      user.role === 'ADMIN'
        ? '/admin/dashboard'
        : user.role === 'OFFICER'
          ? '/officer/dashboard'
          : '/citizen/dashboard';

    return jsonResponse(200, {
      user: serializeAuthUser(db, user),
      sessionToken,
      redirectTo,
    });
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    const rawToken = extractBearer(init);
    if (rawToken) {
      const tokenHash = sha256Hex(rawToken);
      const sess = db.sessions.find((s) => s.tokenHash === tokenHash);
      if (sess) {
        sess.revoked = true;
        logActivity(db, sess.userId, 'USER_LOGOUT', 'USER', sess.userId, 'User signed out');
        saveDb(db);
      }
    }
    return jsonResponse(200, { success: true });
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    const auth = requireStaticAuth(db, init);
    if (auth.errorResponse) return auth.errorResponse;
    return jsonResponse(200, { user: serializeAuthUser(db, auth.user!) });
  }

  if (method === 'POST' && pathname === '/api/auth/forgot-password') {
    const { fields } = await parseRequestBody(init);
    const email = sanitizeText(fields.email, 191).toLowerCase();
    if (!isValidEmail(email)) {
      return jsonResponse(400, { error: 'Enter a valid registered email address.' });
    }
    const user = db.users.find((u) => u.email === email && u.active);
    if (user) {
      for (const rt of db.resetTokens) {
        if (rt.userId === user.id && !rt.used) rt.used = true;
      }
      const rawToken = randomHex(32);
      const expiryAt = new Date(Date.now() + 30 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
      db.resetTokens.push({
        id: db.nextIds.resetToken++,
        userId: user.id,
        tokenHash: sha256Hex(rawToken),
        expiryAt,
        used: false,
      });
      logActivity(db, user.id, 'PASSWORD_RESET_REQUESTED', 'USER', user.id, 'Issued 30-minute password reset token');
      saveDb(db);
    }
    return jsonResponse(200, {
      success: true,
      message:
        'If an active account matches that email address, a one-time password reset token has been generated (valid for 30 minutes).',
    });
  }

  if (method === 'POST' && pathname === '/api/auth/reset-password') {
    const { fields } = await parseRequestBody(init);
    const token = typeof fields.token === 'string' ? fields.token.trim() : '';
    const newPassword = typeof fields.newPassword === 'string' ? fields.newPassword : '';
    const confirmPassword = typeof fields.confirmPassword === 'string' ? fields.confirmPassword : '';

    if (token.length < 32) return jsonResponse(400, { error: 'Invalid or malformed reset token.' });
    const pwdErr = validatePasswordStrength(newPassword);
    if (pwdErr) return jsonResponse(400, { error: pwdErr });
    if (newPassword !== confirmPassword) return jsonResponse(400, { error: 'New password and confirmation do not match.' });

    const now = nowTimestamp();
    const tokenHash = sha256Hex(token);
    const resetRow = db.resetTokens.find((rt) => rt.tokenHash === tokenHash && !rt.used && rt.expiryAt > now);
    if (!resetRow) return jsonResponse(400, { error: 'Reset token is invalid or has expired.' });

    const user = db.users.find((u) => u.id === resetRow.userId);
    if (!user) return jsonResponse(400, { error: 'Reset token is invalid or has expired.' });

    user.passwordHash = hashPasswordStatic(newPassword);
    resetRow.used = true;
    revokeAllUserSessions(db, user.id);
    logActivity(db, user.id, 'PASSWORD_RESET_COMPLETED', 'USER', user.id, 'Password reset completed');
    saveDb(db);

    return jsonResponse(200, {
      success: true,
      message: 'Your password has been updated. Please sign in with your new credentials.',
    });
  }

  // --------------------------------------------------------------------------
  // PROTECTED ATTACHMENT DOWNLOAD
  // --------------------------------------------------------------------------
  const attMatch = pathname.match(/^\/api\/attachments\/(\d+)$/);
  if (method === 'GET' && attMatch) {
    const auth = requireStaticAuth(db, init);
    if (auth.errorResponse) return auth.errorResponse;
    const attachmentId = Number(attMatch[1]);
    const att = db.attachments.find((a) => a.id === attachmentId);
    if (!att) return jsonResponse(404, { error: 'Attachment not found.' });
    const complaint = db.complaints.find((c) => c.id === att.complaintId);
    if (!complaint) return jsonResponse(404, { error: 'Attachment not found.' });

    const u = auth.user!;
    let allowed = false;
    if (u.role === 'ADMIN') allowed = true;
    else if (u.role === 'CITIZEN' && complaint.citizenId === u.id) allowed = true;
    else if (u.role === 'OFFICER') {
      allowed = db.assignments.some((a) => a.complaintId === complaint.id && a.officerId === u.id && a.active);
    }
    if (!allowed) return jsonResponse(403, { error: 'Access denied to this attachment.' });

    const dataUrl = att.dataUrl || memoryAttachmentCache.get(att.id)?.dataUrl || '';
    if (!dataUrl) return jsonResponse(404, { error: 'File unavailable on disk.' });

    const blob = dataUrlToBlob(dataUrl, att.fileType);
    return new Response(blob, {
      status: 200,
      headers: {
        'Content-Type': att.fileType || 'application/octet-stream',
        'Content-Disposition': `inline; filename="${att.fileName.replace(/["\r\n]/g, '_')}"`,
      },
    });
  }

  // --------------------------------------------------------------------------
  // CITIZEN ROUTES
  // --------------------------------------------------------------------------
  if (pathname.startsWith('/api/citizen/')) {
    const auth = requireStaticAuth(db, init);
    if (auth.errorResponse) return auth.errorResponse;
    const user = auth.user!;
    if (user.role !== 'CITIZEN') {
      return jsonResponse(403, { error: 'Access denied. Required role: CITIZEN.' });
    }

    if (method === 'GET' && pathname === '/api/citizen/dashboard') {
      const mine = db.complaints.filter((c) => c.citizenId === user.id);
      const breakdownMap = new Map<ComplaintStatus, number>();
      for (const c of mine) {
        breakdownMap.set(c.status, (breakdownMap.get(c.status) || 0) + 1);
      }
      const userNotifs = db.notifications
        .filter((n) => n.userId === user.id)
        .sort((a, b) => b.id - a.id);

      return jsonResponse(200, {
        summary: {
          total: mine.length,
          pending: mine.filter((c) => ['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED'].includes(c.status)).length,
          inProgress: mine.filter((c) => ['ASSIGNED', 'IN_PROGRESS'].includes(c.status)).length,
          resolved: mine.filter((c) => ['RESOLVED', 'CLOSED'].includes(c.status)).length,
          reopened: mine.filter((c) => c.status === 'REOPENED').length,
          unreadNotifications: userNotifs.filter((n) => n.readStatus === 0).length,
        },
        statusBreakdown: Array.from(breakdownMap.entries())
          .map(([status, count]) => ({ status, count }))
          .sort((a, b) => b.count - a.count),
        recentComplaints: [...mine]
          .sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1))
          .slice(0, 6)
          .map((c) => ({
            id: c.id,
            complaintNumber: c.complaintNumber,
            title: c.title,
            category: c.category,
            priority: c.priority,
            status: c.status,
            location: c.location,
            submittedAt: c.submittedAt,
            departmentName: getDepartmentName(db, c.departmentId),
          })),
        notifications: userNotifs.slice(0, 6),
      });
    }

    if (method === 'GET' && pathname === '/api/citizen/complaints') {
      const search = sanitizeText(query.get('search'), 120).toLowerCase();
      const category = sanitizeText(query.get('category'), 80);
      const status = sanitizeText(query.get('status'), 32).toUpperCase();
      const priority = sanitizeText(query.get('priority'), 16).toUpperCase();
      const sort = sanitizeText(query.get('sort'), 20);

      let list = db.complaints.filter((c) => c.citizenId === user.id);
      if (search) {
        list = list.filter((c) =>
          `${c.complaintNumber} ${c.title} ${c.location} ${c.area || ''}`.toLowerCase().includes(search)
        );
      }
      if (category && category !== 'ALL') list = list.filter((c) => c.category === category);
      if (status && status !== 'ALL') list = list.filter((c) => c.status === status);
      if (priority && priority !== 'ALL') list = list.filter((c) => c.priority === priority);
      list = sortComplaintsList(list, sort);

      return jsonResponse(200, {
        complaints: list.map((c) => ({
          id: c.id,
          complaintNumber: c.complaintNumber,
          title: c.title,
          category: c.category,
          location: c.location,
          city: c.city,
          area: c.area,
          pincode: c.pincode,
          priority: c.priority,
          status: c.status,
          submittedAt: c.submittedAt,
          updatedAt: c.updatedAt,
          departmentName: getDepartmentName(db, c.departmentId),
        })),
      });
    }

    if (method === 'POST' && pathname === '/api/citizen/complaints') {
      const { fields, files } = await parseRequestBody(init);
      const title = sanitizeText(fields.title, 180);
      const category = sanitizeText(fields.category, 80);
      const description = sanitizeText(fields.description, 4000);
      const location = sanitizeText(fields.location, 255);
      const city = sanitizeText(fields.city, 100);
      const area = sanitizeText(fields.area, 120);
      const pincode = sanitizeText(fields.pincode, 12);
      const priorityRaw = sanitizeText(fields.priority, 16).toUpperCase() || 'MEDIUM';
      const priority = (VALID_PRIORITIES.has(priorityRaw) ? priorityRaw : 'MEDIUM') as ComplaintPriority;
      const contactInfo = sanitizeText(fields.contactInfo, 120) || user.mobile;

      const latRaw = fields.latitude !== undefined && fields.latitude !== '' ? Number(fields.latitude) : null;
      const lngRaw = fields.longitude !== undefined && fields.longitude !== '' ? Number(fields.longitude) : null;
      const latitude = latRaw !== null && Number.isFinite(latRaw) && latRaw >= -90 && latRaw <= 90 ? latRaw : null;
      const longitude = lngRaw !== null && Number.isFinite(lngRaw) && lngRaw >= -180 && lngRaw <= 180 ? lngRaw : null;

      if (title.length < 5) return jsonResponse(400, { error: 'Complaint title must be at least 5 characters.' });
      if (!VALID_CATEGORIES.has(category)) return jsonResponse(400, { error: 'Please select a valid complaint category.' });
      if (description.length < 15) return jsonResponse(400, { error: 'Please provide a detailed description (at least 15 characters).' });
      if (location.length < 4) return jsonResponse(400, { error: 'Please provide the street address or landmark.' });
      if (city.length < 2 || area.length < 2) return jsonResponse(400, { error: 'Please specify both city and area/locality.' });
      if (!/^\d{6}$/.test(pincode)) return jsonResponse(400, { error: 'PIN code must be a valid 6-digit number.' });

      const now = nowTimestamp();
      const complaintId = db.nextIds.complaint++;
      const complaintNumber = generateNextNumber(
        'CS',
        db.complaints.map((c) => c.complaintNumber)
      );

      db.complaints.push({
        id: complaintId,
        complaintNumber,
        citizenId: user.id,
        departmentId: null,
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
        priority,
        status: 'SUBMITTED',
        rejectionReason: null,
        isDemo: false,
        submittedAt: now,
        updatedAt: now,
      });

      db.updates.push({
        id: db.nextIds.update++,
        complaintId,
        updatedBy: user.id,
        oldStatus: null,
        newStatus: 'SUBMITTED',
        remarks: `Complaint submitted by citizen (${files.length} attachment${files.length === 1 ? '' : 's'}).`,
        createdAt: now,
      });

      for (const f of files) {
        const attId = db.nextIds.attachment++;
        const fileRole = f.fieldName === 'documents' ? 'DOCUMENT' : 'EVIDENCE';
        memoryAttachmentCache.set(attId, { fileType: f.fileType, dataUrl: f.dataUrl });
        db.attachments.push({
          id: attId,
          complaintId,
          uploadedBy: user.id,
          fileName: f.fileName,
          fileType: f.fileType,
          fileRole,
          dataUrl: f.dataUrl,
          uploadedAt: now,
        });
      }

      addNotification(
        db,
        user.id,
        `Complaint ${complaintNumber} Submitted`,
        `Your complaint "${title}" has been registered and queued for administrative review.`,
        'COMPLAINT_SUBMITTED',
        complaintId
      );
      notifyAllAdmins(
        db,
        `New Complaint ${complaintNumber}`,
        `${user.fullName} submitted "${title}" (${category}, Priority: ${priority}).`,
        'NEW_COMPLAINT',
        complaintId
      );
      logActivity(db, user.id, 'COMPLAINT_SUBMITTED', 'COMPLAINT', complaintId, `Submitted ${complaintNumber} (${category})`);
      saveDb(db);

      return jsonResponse(201, {
        success: true,
        complaintId,
        complaintNumber,
        status: 'SUBMITTED',
      });
    }

    const citCompMatch = pathname.match(/^\/api\/citizen\/complaints\/(\d+)$/);
    if (method === 'GET' && citCompMatch) {
      const complaintId = Number(citCompMatch[1]);
      const c = db.complaints.find((cmp) => cmp.id === complaintId && cmp.citizenId === user.id);
      if (!c) return jsonResponse(404, { error: 'Complaint not found or access denied.' });
      const activeAssign = getActiveAssignment(db, c.id);

      return jsonResponse(200, {
        complaint: {
          ...c,
          departmentName: getDepartmentName(db, c.departmentId),
          assignedOfficerName: activeAssign ? getUserName(db, activeAssign.officerId) : null,
        },
        timeline: db.updates
          .filter((u) => u.complaintId === c.id)
          .sort((a, b) => a.id - b.id)
          .map((u) => ({
            id: u.id,
            oldStatus: u.oldStatus,
            newStatus: u.newStatus,
            remarks: u.remarks,
            createdAt: u.createdAt,
            updatedByName: getUserName(db, u.updatedBy),
            updatedByRole: db.users.find((usr) => usr.id === u.updatedBy)?.role || 'CITIZEN',
          })),
        attachments: db.attachments
          .filter((a) => a.complaintId === c.id)
          .map((a) => ({
            id: a.id,
            fileName: a.fileName,
            fileType: a.fileType,
            fileRole: a.fileRole,
            uploadedAt: a.uploadedAt,
            uploadedByRole: db.users.find((usr) => usr.id === a.uploadedBy)?.role || 'CITIZEN',
          })),
        messages: db.messages
          .filter((m) => m.complaintId === c.id)
          .sort((a, b) => a.id - b.id)
          .map((m) => ({
            id: m.id,
            senderId: m.senderId,
            senderName: m.senderId ? getUserName(db, m.senderId) : m.senderName || 'Administration',
            senderRole: m.senderId ? db.users.find((usr) => usr.id === m.senderId)?.role || 'ADMIN' : 'ADMIN',
            subject: m.subject,
            message: m.message,
            messageType: m.messageType,
            createdAt: m.createdAt,
          })),
        feedback: db.feedback.find((f) => f.complaintId === c.id && f.citizenId === user.id) || null,
      });
    }

    const citMsgMatch = pathname.match(/^\/api\/citizen\/complaints\/(\d+)\/messages$/);
    if (method === 'POST' && citMsgMatch) {
      const complaintId = Number(citMsgMatch[1]);
      const { fields } = await parseRequestBody(init);
      const subject = sanitizeText(fields.subject, 180) || 'Citizen Follow-up';
      const message = sanitizeText(fields.message, 2500);
      const messageType = fields.messageType === 'ADDITIONAL_INFO' ? 'ADDITIONAL_INFO' : 'COMPLAINT_MESSAGE';
      if (message.length < 3) return jsonResponse(400, { error: 'Please enter a message before sending.' });
      const c = db.complaints.find((cmp) => cmp.id === complaintId && cmp.citizenId === user.id);
      if (!c) return jsonResponse(404, { error: 'Complaint not found or access denied.' });

      const msgId = db.nextIds.message++;
      db.messages.push({
        id: msgId,
        complaintId,
        senderId: user.id,
        receiverId: null,
        senderName: user.fullName,
        senderEmail: user.email,
        subject,
        message,
        messageType,
        readStatus: 0,
        archived: 0,
        createdAt: nowTimestamp(),
      });
      notifyAllAdmins(db, `Message on ${c.complaintNumber}`, `${user.fullName}: "${subject}".`, 'CITIZEN_MESSAGE', complaintId);
      logActivity(db, user.id, 'CITIZEN_MESSAGE_SENT', 'MESSAGE', msgId, `Sent ${messageType} on ${c.complaintNumber}`);
      saveDb(db);
      return jsonResponse(201, { success: true });
    }

    const citEvidenceMatch = pathname.match(/^\/api\/citizen\/complaints\/(\d+)\/evidence$/);
    if (method === 'POST' && citEvidenceMatch) {
      const complaintId = Number(citEvidenceMatch[1]);
      const { fields, files } = await parseRequestBody(init);
      const note = sanitizeText(fields.note, 500) || 'Uploaded additional supporting evidence.';
      if (files.length === 0) return jsonResponse(400, { error: 'Please select at least one image or document to upload.' });
      const c = db.complaints.find((cmp) => cmp.id === complaintId && cmp.citizenId === user.id);
      if (!c) return jsonResponse(404, { error: 'Complaint not found or access denied.' });

      const now = nowTimestamp();
      for (const f of files) {
        const attId = db.nextIds.attachment++;
        memoryAttachmentCache.set(attId, { fileType: f.fileType, dataUrl: f.dataUrl });
        db.attachments.push({
          id: attId,
          complaintId,
          uploadedBy: user.id,
          fileName: f.fileName,
          fileType: f.fileType,
          fileRole: f.fileType.startsWith('image/') ? 'EVIDENCE' : 'DOCUMENT',
          dataUrl: f.dataUrl,
          uploadedAt: now,
        });
      }
      db.messages.push({
        id: db.nextIds.message++,
        complaintId,
        senderId: user.id,
        receiverId: null,
        senderName: user.fullName,
        senderEmail: user.email,
        subject: `Additional Evidence (${files.length} file${files.length === 1 ? '' : 's'})`,
        message: note,
        messageType: 'ADDITIONAL_INFO',
        readStatus: 0,
        archived: 0,
        createdAt: now,
      });
      notifyAllAdmins(db, `Evidence Added to ${c.complaintNumber}`, `${user.fullName} uploaded ${files.length} file(s).`, 'ADDITIONAL_EVIDENCE', complaintId);
      logActivity(db, user.id, 'EVIDENCE_UPLOADED', 'COMPLAINT', complaintId, `Uploaded ${files.length} file(s) to ${c.complaintNumber}`);
      saveDb(db);
      return jsonResponse(201, { success: true, uploadedCount: files.length });
    }

    const citFbMatch = pathname.match(/^\/api\/citizen\/complaints\/(\d+)\/feedback$/);
    if (method === 'POST' && citFbMatch) {
      const complaintId = Number(citFbMatch[1]);
      const { fields } = await parseRequestBody(init);
      const rating = Number(fields.rating);
      const comments = sanitizeText(fields.comments, 1000);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return jsonResponse(400, { error: 'Rating must be between 1 and 5.' });
      }
      const c = db.complaints.find((cmp) => cmp.id === complaintId && cmp.citizenId === user.id);
      if (!c) return jsonResponse(404, { error: 'Complaint not found or access denied.' });
      if (c.status !== 'RESOLVED' && c.status !== 'CLOSED') {
        return jsonResponse(400, { error: 'Feedback can only be submitted after the complaint is resolved.' });
      }
      if (db.feedback.some((f) => f.complaintId === complaintId)) {
        return jsonResponse(409, { error: 'Feedback has already been recorded for this complaint.' });
      }
      db.feedback.push({
        id: db.nextIds.feedback++,
        complaintId,
        citizenId: user.id,
        rating,
        comments: comments || null,
        readStatus: 0,
        createdAt: nowTimestamp(),
      });
      notifyAllAdmins(db, `Feedback Received (${c.complaintNumber})`, `${user.fullName} rated resolution ${rating}/5.`, 'FEEDBACK', complaintId);
      logActivity(db, user.id, 'FEEDBACK_SUBMITTED', 'COMPLAINT', complaintId, `Rated ${c.complaintNumber}: ${rating}/5`);
      saveDb(db);
      return jsonResponse(201, { success: true });
    }

    const citCloseMatch = pathname.match(/^\/api\/citizen\/complaints\/(\d+)\/close$/);
    if (method === 'POST' && citCloseMatch) {
      const complaintId = Number(citCloseMatch[1]);
      const { fields } = await parseRequestBody(init);
      const remarks = sanitizeText(fields.remarks, 500) || 'Citizen confirmed resolution and closed ticket.';
      const c = db.complaints.find((cmp) => cmp.id === complaintId && cmp.citizenId === user.id);
      if (!c) return jsonResponse(404, { error: 'Complaint not found or access denied.' });
      if (c.status !== 'RESOLVED') return jsonResponse(400, { error: 'Only RESOLVED complaints can be closed by the citizen.' });

      const now = nowTimestamp();
      c.status = 'CLOSED';
      c.updatedAt = now;
      db.updates.push({
        id: db.nextIds.update++,
        complaintId,
        updatedBy: user.id,
        oldStatus: 'RESOLVED',
        newStatus: 'CLOSED',
        remarks,
        createdAt: now,
      });
      logActivity(db, user.id, 'COMPLAINT_CLOSED_BY_CITIZEN', 'COMPLAINT', complaintId, `Citizen closed ${c.complaintNumber}`);
      saveDb(db);
      return jsonResponse(200, { success: true, status: 'CLOSED' });
    }

    const citReopenMatch = pathname.match(/^\/api\/citizen\/complaints\/(\d+)\/reopen$/);
    if (method === 'POST' && citReopenMatch) {
      const complaintId = Number(citReopenMatch[1]);
      const { fields } = await parseRequestBody(init);
      const reason = sanitizeText(fields.reason, 1000);
      if (reason.length < 10) {
        return jsonResponse(400, { error: 'Please explain why this complaint needs reopening (at least 10 characters).' });
      }
      const c = db.complaints.find((cmp) => cmp.id === complaintId && cmp.citizenId === user.id);
      if (!c) return jsonResponse(404, { error: 'Complaint not found or access denied.' });
      if (c.status !== 'RESOLVED' && c.status !== 'CLOSED') {
        return jsonResponse(400, { error: 'Only RESOLVED or CLOSED complaints are eligible for reopening.' });
      }

      const oldStatus = c.status;
      const now = nowTimestamp();
      c.status = 'REOPENED';
      c.updatedAt = now;
      db.updates.push({
        id: db.nextIds.update++,
        complaintId,
        updatedBy: user.id,
        oldStatus,
        newStatus: 'REOPENED',
        remarks: `Citizen requested reopening: ${reason}`,
        createdAt: now,
      });
      db.messages.push({
        id: db.nextIds.message++,
        complaintId,
        senderId: user.id,
        receiverId: null,
        senderName: user.fullName,
        senderEmail: user.email,
        subject: `Reopening Request for ${c.complaintNumber}`,
        message: reason,
        messageType: 'REOPEN_REQUEST',
        readStatus: 0,
        archived: 0,
        createdAt: now,
      });
      notifyAllAdmins(db, `Reopening Requested: ${c.complaintNumber}`, `${user.fullName} reopened ${c.complaintNumber}`, 'REOPEN_REQUEST', complaintId);
      const assign = getActiveAssignment(db, complaintId);
      if (assign) {
        addNotification(db, assign.officerId, `Reopening Requested: ${c.complaintNumber}`, reason.slice(0, 100), 'REOPEN_REQUEST', complaintId);
      }
      logActivity(db, user.id, 'COMPLAINT_REOPENED', 'COMPLAINT', complaintId, `Reopened ${c.complaintNumber}`);
      saveDb(db);
      return jsonResponse(200, { success: true, status: 'REOPENED' });
    }

    if (method === 'GET' && pathname === '/api/citizen/messages') {
      const search = sanitizeText(query.get('search'), 120).toLowerCase();
      const messageType = sanitizeText(query.get('messageType'), 32).toUpperCase();

      let msgs = db.messages.filter((m) => {
        const linked = m.complaintId ? db.complaints.find((c) => c.id === m.complaintId) : undefined;
        return m.senderId === user.id || m.receiverId === user.id || linked?.citizenId === user.id;
      });
      if (messageType && messageType !== 'ALL') {
        msgs = msgs.filter((m) => m.messageType === messageType);
      }
      if (search) {
        msgs = msgs.filter((m) => {
          const cNum = m.complaintId ? db.complaints.find((c) => c.id === m.complaintId)?.complaintNumber || '' : '';
          return `${m.subject} ${m.message} ${cNum}`.toLowerCase().includes(search);
        });
      }
      msgs.sort((a, b) => b.id - a.id);

      return jsonResponse(200, {
        messages: msgs.map((m) => ({
          id: m.id,
          complaintId: m.complaintId,
          complaintNumber: m.complaintId
            ? db.complaints.find((c) => c.id === m.complaintId)?.complaintNumber || null
            : null,
          senderId: m.senderId,
          senderName: m.senderId ? getUserName(db, m.senderId) : m.senderName || 'Administration',
          senderRole: m.senderId ? db.users.find((u) => u.id === m.senderId)?.role || 'ADMIN' : 'ADMIN',
          subject: m.subject,
          message: m.message,
          messageType: m.messageType,
          readStatus: m.readStatus,
          createdAt: m.createdAt,
        })),
      });
    }

    if (method === 'POST' && pathname === '/api/citizen/messages') {
      const { fields } = await parseRequestBody(init);
      const subject = sanitizeText(fields.subject, 180);
      const message = sanitizeText(fields.message, 2500);
      const complaintId =
        fields.complaintId !== undefined && fields.complaintId !== null && fields.complaintId !== ''
          ? Number(fields.complaintId)
          : null;

      if (subject.length < 4) return jsonResponse(400, { error: 'Subject must be at least 4 characters.' });
      if (message.length < 10) return jsonResponse(400, { error: 'Message must be at least 10 characters.' });

      let linkedNumber: string | null = null;
      if (complaintId !== null) {
        const own = db.complaints.find((c) => c.id === complaintId && c.citizenId === user.id);
        if (!own) return jsonResponse(403, { error: 'Cannot link message to a complaint you do not own.' });
        linkedNumber = own.complaintNumber;
      }

      const msgId = db.nextIds.message++;
      db.messages.push({
        id: msgId,
        complaintId,
        senderId: user.id,
        receiverId: null,
        senderName: user.fullName,
        senderEmail: user.email,
        subject,
        message,
        messageType: complaintId ? 'COMPLAINT_MESSAGE' : 'GENERAL_QUERY',
        readStatus: 0,
        archived: 0,
        createdAt: nowTimestamp(),
      });
      notifyAllAdmins(
        db,
        linkedNumber ? `Citizen Message (${linkedNumber})` : 'New Citizen Inquiry',
        `${user.fullName}: ${subject}`,
        'CITIZEN_MESSAGE',
        complaintId
      );
      logActivity(db, user.id, 'CITIZEN_MESSAGE_SENT', 'MESSAGE', msgId, `Subject: ${subject}`);
      saveDb(db);
      return jsonResponse(201, { success: true });
    }

    if (method === 'GET' && pathname === '/api/citizen/notifications') {
      return jsonResponse(200, {
        notifications: db.notifications.filter((n) => n.userId === user.id).sort((a, b) => b.id - a.id),
      });
    }

    const citNotifReadMatch = pathname.match(/^\/api\/citizen\/notifications\/(\d+)\/read$/);
    if (method === 'PATCH' && citNotifReadMatch) {
      const id = Number(citNotifReadMatch[1]);
      const item = db.notifications.find((n) => n.id === id && n.userId === user.id);
      if (item) {
        item.readStatus = 1;
        saveDb(db);
      }
      return jsonResponse(200, { success: true });
    }

    if (method === 'POST' && pathname === '/api/citizen/notifications/read-all') {
      for (const n of db.notifications) {
        if (n.userId === user.id) n.readStatus = 1;
      }
      saveDb(db);
      return jsonResponse(200, { success: true });
    }

    if (method === 'PUT' && pathname === '/api/citizen/profile') {
      const { fields } = await parseRequestBody(init);
      const fullName = sanitizeText(fields.fullName, 120);
      const mobile = sanitizeText(fields.mobile, 20).replace(/\D/g, '');
      const address = sanitizeText(fields.address, 255);
      const city = sanitizeText(fields.city, 100);
      const pincode = sanitizeText(fields.pincode, 12);

      if (fullName.length < 2) return jsonResponse(400, { error: 'Full name must be at least 2 characters.' });
      if (!/^\d{10,15}$/.test(mobile)) return jsonResponse(400, { error: 'Mobile number must be 10 to 15 digits.' });
      if (address.length < 5 || city.length < 2 || !/^\d{6}$/.test(pincode)) {
        return jsonResponse(400, { error: 'Please provide a valid address, city, and 6-digit PIN code.' });
      }

      user.fullName = fullName;
      user.mobile = mobile;
      user.address = address;
      user.city = city;
      user.pincode = pincode;
      logActivity(db, user.id, 'PROFILE_UPDATED', 'USER', user.id, 'Citizen updated profile details');
      saveDb(db);
      return jsonResponse(200, { user: serializeAuthUser(db, user) });
    }

    if (method === 'POST' && pathname === '/api/citizen/change-password') {
      const { fields } = await parseRequestBody(init);
      const currentPassword = typeof fields.currentPassword === 'string' ? fields.currentPassword : '';
      const newPassword = typeof fields.newPassword === 'string' ? fields.newPassword : '';
      const confirmPassword = typeof fields.confirmPassword === 'string' ? fields.confirmPassword : '';

      if (!currentPassword || !newPassword) return jsonResponse(400, { error: 'Please enter your current and new passwords.' });
      const pwdErr = validatePasswordStrength(newPassword);
      if (pwdErr) return jsonResponse(400, { error: pwdErr });
      if (newPassword !== confirmPassword) return jsonResponse(400, { error: 'New password and confirmation do not match.' });
      if (!verifyPasswordStatic(currentPassword, user.passwordHash)) {
        return jsonResponse(401, { error: 'Current password is incorrect.' });
      }

      user.passwordHash = hashPasswordStatic(newPassword);
      revokeAllUserSessions(db, user.id);
      const sessionToken = createSessionToken(db, user.id);
      logActivity(db, user.id, 'PASSWORD_CHANGED', 'USER', user.id, 'Citizen changed password securely');
      saveDb(db);
      return jsonResponse(200, { success: true, sessionToken, message: 'Password updated successfully.' });
    }

    if (method === 'GET' && pathname === '/api/citizen/service-requests') {
      const search = sanitizeText(query.get('search'), 120).toLowerCase();
      const status = sanitizeText(query.get('status'), 24).toUpperCase();
      let list = db.serviceRequests.filter((sr) => sr.citizenId === user.id);
      if (status && status !== 'ALL') list = list.filter((sr) => sr.status === status);
      if (search) {
        list = list.filter((sr) =>
          `${sr.requestNumber} ${sr.serviceType} ${sr.description} ${sr.location}`.toLowerCase().includes(search)
        );
      }
      list.sort((a, b) => b.id - a.id);
      return jsonResponse(200, { serviceRequests: list });
    }

    if (method === 'POST' && pathname === '/api/citizen/service-requests') {
      const { fields } = await parseRequestBody(init);
      const serviceType = sanitizeText(fields.serviceType, 120);
      const location = sanitizeText(fields.location, 255);
      const description = sanitizeText(fields.description, 2000);
      if (serviceType.length < 3) return jsonResponse(400, { error: 'Please select or enter a valid municipal service type.' });
      if (location.length < 4) return jsonResponse(400, { error: 'Please provide the service location or street address (min 4 characters).' });
      if (description.length < 12) return jsonResponse(400, { error: 'Please describe your service request in detail (min 12 characters).' });

      const requestId = db.nextIds.serviceRequest++;
      const requestNumber = generateNextNumber(
        'SR',
        db.serviceRequests.map((s) => s.requestNumber)
      );
      db.serviceRequests.push({
        id: requestId,
        requestNumber,
        citizenId: user.id,
        serviceType,
        description,
        location,
        status: 'PENDING',
        readStatus: 0,
        createdAt: nowTimestamp(),
      });
      addNotification(
        db,
        user.id,
        `Service Request ${requestNumber} Received`,
        `Your request for "${serviceType}" has been queued for municipal review.`,
        'SERVICE_REQUEST',
        requestId
      );
      notifyAllAdmins(db, `New Service Request: ${requestNumber}`, `${user.fullName} requested ${serviceType} at ${location}.`, 'SERVICE_REQUEST', requestId);
      logActivity(db, user.id, 'SERVICE_REQUEST_SUBMITTED', 'SERVICE_REQUEST', requestId, `Submitted ${requestNumber}: ${serviceType}`);
      saveDb(db);
      return jsonResponse(201, { success: true, requestId, requestNumber, status: 'PENDING' });
    }
  }

  // --------------------------------------------------------------------------
  // OFFICER ROUTES
  // --------------------------------------------------------------------------
  if (pathname.startsWith('/api/officer/')) {
    const auth = requireStaticAuth(db, init);
    if (auth.errorResponse) return auth.errorResponse;
    const user = auth.user!;
    if (user.role !== 'OFFICER') {
      return jsonResponse(403, { error: 'Access denied. Required role: OFFICER.' });
    }

    const activeAssignments = db.assignments.filter((a) => a.officerId === user.id && a.active);
    const assignedPairs = activeAssignments
      .map((a) => ({ assign: a, c: db.complaints.find((cmp) => cmp.id === a.complaintId) }))
      .filter((p): p is { assign: StaticAssignment; c: StaticComplaint } => Boolean(p.c));

    if (method === 'GET' && pathname === '/api/officer/dashboard') {
      const rank: Record<string, number> = { ASSIGNED: 1, IN_PROGRESS: 2, REOPENED: 3 };
      const sorted = [...assignedPairs]
        .sort(
          (a, b) =>
            (rank[a.c.status] || 4) - (rank[b.c.status] || 4) ||
            (a.assign.assignedAt < b.assign.assignedAt ? 1 : -1)
        )
        .slice(0, 12);

      return jsonResponse(200, {
        summary: {
          totalAssigned: assignedPairs.length,
          newAssignments: assignedPairs.filter((p) => p.c.status === 'ASSIGNED').length,
          inProgress: assignedPairs.filter((p) => p.c.status === 'IN_PROGRESS').length,
          resolved: assignedPairs.filter((p) => p.c.status === 'RESOLVED' || p.c.status === 'CLOSED').length,
        },
        assignedComplaints: sorted.map(({ assign, c }) => ({
          id: c.id,
          complaintNumber: c.complaintNumber,
          title: c.title,
          category: c.category,
          location: c.location,
          city: c.city,
          area: c.area,
          priority: c.priority,
          status: c.status,
          submittedAt: c.submittedAt,
          assignedAt: assign.assignedAt,
          assignmentRemarks: assign.remarks,
        })),
        recentActivity: db.activityLogs.filter((al) => al.userId === user.id).sort((a, b) => b.id - a.id).slice(0, 8),
        notifications: db.notifications.filter((n) => n.userId === user.id).sort((a, b) => b.id - a.id).slice(0, 6),
      });
    }

    if (method === 'GET' && pathname === '/api/officer/complaints') {
      const search = sanitizeText(query.get('search'), 120).toLowerCase();
      const status = sanitizeText(query.get('status'), 32).toUpperCase();
      const priority = sanitizeText(query.get('priority'), 16).toUpperCase();
      const sort = sanitizeText(query.get('sort'), 20);

      let list = assignedPairs;
      if (search) {
        list = list.filter(({ c }) =>
          `${c.complaintNumber} ${c.title} ${c.location} ${c.area || ''}`.toLowerCase().includes(search)
        );
      }
      if (status && status !== 'ALL') list = list.filter(({ c }) => c.status === status);
      if (priority && priority !== 'ALL') list = list.filter(({ c }) => c.priority === priority);

      const rows = list.map(({ assign, c }) => ({
        id: c.id,
        complaintNumber: c.complaintNumber,
        title: c.title,
        category: c.category,
        location: c.location,
        city: c.city,
        area: c.area,
        pincode: c.pincode,
        priority: c.priority,
        status: c.status,
        submittedAt: c.submittedAt,
        updatedAt: c.updatedAt,
        assignedAt: assign.assignedAt,
        assignmentRemarks: assign.remarks,
        departmentName: getDepartmentName(db, c.departmentId),
        citizenName: getUserName(db, c.citizenId, 'Citizen'),
      }));

      const prioRank: Record<string, number> = { URGENT: 1, HIGH: 2, MEDIUM: 3, LOW: 4 };
      if (sort === 'oldest') {
        rows.sort((a, b) => (a.assignedAt > b.assignedAt ? 1 : -1));
      } else if (sort === 'priority') {
        rows.sort((a, b) => (prioRank[a.priority] || 5) - (prioRank[b.priority] || 5));
      } else {
        rows.sort((a, b) => (a.assignedAt < b.assignedAt ? 1 : -1));
      }

      return jsonResponse(200, { complaints: rows });
    }

    const offCompMatch = pathname.match(/^\/api\/officer\/complaints\/(\d+)$/);
    if (method === 'GET' && offCompMatch) {
      const complaintId = Number(offCompMatch[1]);
      const pair = assignedPairs.find((p) => p.c.id === complaintId);
      if (!pair) {
        return jsonResponse(403, { error: 'Access denied. This complaint is not actively assigned to your officer account.' });
      }
      const { assign, c } = pair;
      const citizen = db.users.find((u) => u.id === c.citizenId);

      return jsonResponse(200, {
        complaint: {
          ...c,
          departmentName: getDepartmentName(db, c.departmentId),
          assignedAt: assign.assignedAt,
          assignmentRemarks: assign.remarks,
          assignedByName: getUserName(db, assign.assignedBy, 'Admin'),
          citizenName: citizen?.fullName || 'Citizen',
          citizenMobile: citizen?.mobile || '',
          citizenEmail: citizen?.email || '',
        },
        attachments: db.attachments
          .filter((a) => a.complaintId === c.id)
          .map((a) => ({
            id: a.id,
            fileName: a.fileName,
            fileType: a.fileType,
            fileRole: a.fileRole,
            uploadedAt: a.uploadedAt,
            uploadedByName: getUserName(db, a.uploadedBy),
            uploadedByRole: db.users.find((u) => u.id === a.uploadedBy)?.role || 'CITIZEN',
          })),
        timeline: db.updates
          .filter((u) => u.complaintId === c.id)
          .map((u) => ({
            id: u.id,
            oldStatus: u.oldStatus,
            newStatus: u.newStatus,
            remarks: u.remarks,
            createdAt: u.createdAt,
            updatedByName: getUserName(db, u.updatedBy),
            updatedByRole: db.users.find((usr) => usr.id === u.updatedBy)?.role || 'ADMIN',
          })),
        citizenMessages: db.messages
          .filter((m) => m.complaintId === c.id)
          .map((m) => ({
            id: m.id,
            senderName: m.senderId ? getUserName(db, m.senderId) : m.senderName || 'Citizen',
            senderRole: m.senderId ? db.users.find((usr) => usr.id === m.senderId)?.role || 'CITIZEN' : 'CITIZEN',
            subject: m.subject,
            message: m.message,
            messageType: m.messageType,
            createdAt: m.createdAt,
          })),
      });
    }

    const offAcceptMatch = pathname.match(/^\/api\/officer\/complaints\/(\d+)\/accept$/);
    if (method === 'POST' && offAcceptMatch) {
      const complaintId = Number(offAcceptMatch[1]);
      const pair = assignedPairs.find((p) => p.c.id === complaintId);
      if (!pair) return jsonResponse(403, { error: 'Access denied. Complaint is not assigned to you.' });
      const { c } = pair;
      if (['RESOLVED', 'CLOSED', 'REJECTED'].includes(c.status)) {
        return jsonResponse(400, { error: 'Completed or rejected complaints cannot be accepted again.' });
      }
      const { fields } = await parseRequestBody(init);
      const remarks = sanitizeText(fields.remarks, 500) || `Assignment accepted by Officer ${user.fullName}. Field work initiated.`;

      const oldStatus = c.status;
      const now = nowTimestamp();
      c.status = 'IN_PROGRESS';
      c.updatedAt = now;
      db.updates.push({
        id: db.nextIds.update++,
        complaintId,
        updatedBy: user.id,
        oldStatus,
        newStatus: 'IN_PROGRESS',
        remarks,
        createdAt: now,
      });
      addNotification(db, c.citizenId, `Work Started on ${c.complaintNumber}`, `Officer ${user.fullName} started field work.`, 'STATUS_UPDATE', complaintId);
      notifyAllAdmins(db, `Officer Accepted ${c.complaintNumber}`, `Officer ${user.fullName} moved ${c.complaintNumber} to IN PROGRESS.`, 'OFFICER_UPDATE', complaintId);
      logActivity(db, user.id, 'OFFICER_ACCEPTED_ASSIGNMENT', 'COMPLAINT', complaintId, `Accepted ${c.complaintNumber}`);
      saveDb(db);
      return jsonResponse(200, { success: true, status: 'IN_PROGRESS' });
    }

    const offProgMatch = pathname.match(/^\/api\/officer\/complaints\/(\d+)\/progress$/);
    if (method === 'POST' && offProgMatch) {
      const complaintId = Number(offProgMatch[1]);
      const pair = assignedPairs.find((p) => p.c.id === complaintId);
      if (!pair) return jsonResponse(403, { error: 'Access denied. Complaint is not assigned to you.' });
      const { c } = pair;
      if (c.status === 'CLOSED' || c.status === 'REJECTED') {
        return jsonResponse(400, { error: 'Cannot add progress to a closed or rejected complaint.' });
      }
      const { fields } = await parseRequestBody(init);
      const remarks = sanitizeText(fields.remarks, 1200);
      if (remarks.length < 6) return jsonResponse(400, { error: 'Please enter progress remarks (minimum 6 characters).' });

      const oldStatus = c.status;
      const nextStatus: ComplaintStatus = oldStatus === 'ASSIGNED' ? 'IN_PROGRESS' : oldStatus;
      const now = nowTimestamp();
      c.status = nextStatus;
      c.updatedAt = now;
      db.updates.push({
        id: db.nextIds.update++,
        complaintId,
        updatedBy: user.id,
        oldStatus,
        newStatus: nextStatus,
        remarks,
        createdAt: now,
      });
      addNotification(db, c.citizenId, `Progress Update (${c.complaintNumber})`, `Officer update: ${remarks.slice(0, 140)}`, 'PROGRESS_UPDATE', complaintId);
      notifyAllAdmins(db, `Field Progress on ${c.complaintNumber}`, `Officer ${user.fullName}: ${remarks.slice(0, 120)}`, 'OFFICER_UPDATE', complaintId);
      logActivity(db, user.id, 'OFFICER_PROGRESS_UPDATED', 'COMPLAINT', complaintId, `Updated ${c.complaintNumber}: ${remarks}`);
      saveDb(db);
      return jsonResponse(200, { success: true, status: nextStatus });
    }

    const offAttMatch = pathname.match(/^\/api\/officer\/complaints\/(\d+)\/attachments$/);
    if (method === 'POST' && offAttMatch) {
      const complaintId = Number(offAttMatch[1]);
      const pair = assignedPairs.find((p) => p.c.id === complaintId);
      if (!pair) return jsonResponse(403, { error: 'Access denied. Complaint is not assigned to you.' });
      const { c } = pair;
      const { fields, files } = await parseRequestBody(init);
      if (files.length === 0) return jsonResponse(400, { error: 'Please select at least one photograph or proof document.' });
      const roleRaw = sanitizeText(fields.fileRole, 32).toUpperCase();
      const fileRole = ['BEFORE_PHOTO', 'AFTER_PHOTO', 'RESOLUTION_PROOF'].includes(roleRaw) ? roleRaw : 'BEFORE_PHOTO';
      const note = sanitizeText(fields.note, 400);

      const now = nowTimestamp();
      for (const f of files) {
        const attId = db.nextIds.attachment++;
        memoryAttachmentCache.set(attId, { fileType: f.fileType, dataUrl: f.dataUrl });
        db.attachments.push({
          id: attId,
          complaintId,
          uploadedBy: user.id,
          fileName: f.fileName,
          fileType: f.fileType,
          fileRole,
          dataUrl: f.dataUrl,
          uploadedAt: now,
        });
      }
      db.updates.push({
        id: db.nextIds.update++,
        complaintId,
        updatedBy: user.id,
        oldStatus: c.status,
        newStatus: c.status,
        remarks: note || `Officer uploaded ${files.length} ${fileRole.replace(/_/g, ' ').toLowerCase()} file(s).`,
        createdAt: now,
      });
      logActivity(db, user.id, 'OFFICER_MEDIA_UPLOADED', 'COMPLAINT', complaintId, `Uploaded ${files.length} ${fileRole} file(s) on ${c.complaintNumber}`);
      saveDb(db);
      return jsonResponse(201, { success: true, uploadedCount: files.length, fileRole });
    }

    const offResolveMatch = pathname.match(/^\/api\/officer\/complaints\/(\d+)\/resolve$/);
    if (method === 'POST' && offResolveMatch) {
      const complaintId = Number(offResolveMatch[1]);
      const pair = assignedPairs.find((p) => p.c.id === complaintId);
      if (!pair) return jsonResponse(403, { error: 'Access denied. Complaint is not assigned to you.' });
      const { c } = pair;
      if (c.status === 'CLOSED' || c.status === 'REJECTED') {
        return jsonResponse(400, { error: 'Closed or rejected complaints cannot be resolved.' });
      }
      const { fields, files } = await parseRequestBody(init);
      const resolutionDetails = sanitizeText(fields.resolutionDetails, 2000);
      if (resolutionDetails.length < 10) {
        return jsonResponse(400, { error: 'Please enter complete resolution details (minimum 10 characters).' });
      }

      const now = nowTimestamp();
      const oldStatus = c.status;
      for (const f of files) {
        const attId = db.nextIds.attachment++;
        memoryAttachmentCache.set(attId, { fileType: f.fileType, dataUrl: f.dataUrl });
        db.attachments.push({
          id: attId,
          complaintId,
          uploadedBy: user.id,
          fileName: f.fileName,
          fileType: f.fileType,
          fileRole: 'RESOLUTION_PROOF',
          dataUrl: f.dataUrl,
          uploadedAt: now,
        });
      }
      c.status = 'RESOLVED';
      c.updatedAt = now;
      db.updates.push({
        id: db.nextIds.update++,
        complaintId,
        updatedBy: user.id,
        oldStatus,
        newStatus: 'RESOLVED',
        remarks: resolutionDetails,
        createdAt: now,
      });
      addNotification(
        db,
        c.citizenId,
        `Complaint ${c.complaintNumber} Resolved`,
        `Field work completed by Officer ${user.fullName}: ${resolutionDetails.slice(0, 140)}`,
        'COMPLAINT_RESOLVED',
        complaintId
      );
      notifyAllAdmins(
        db,
        `Resolution Submitted: ${c.complaintNumber}`,
        `Officer ${user.fullName} marked ${c.complaintNumber} RESOLVED.`,
        'RESOLUTION_SUBMITTED',
        complaintId
      );
      logActivity(db, user.id, 'COMPLAINT_RESOLVED_BY_OFFICER', 'COMPLAINT', complaintId, `Resolved ${c.complaintNumber}`);
      saveDb(db);
      return jsonResponse(200, { success: true, status: 'RESOLVED' });
    }

    const offNotifMatch = pathname.match(/^\/api\/officer\/notifications\/(\d+)\/read$/);
    if (method === 'PATCH' && offNotifMatch) {
      const id = Number(offNotifMatch[1]);
      const n = db.notifications.find((item) => item.id === id && item.userId === user.id);
      if (n) {
        n.readStatus = 1;
        saveDb(db);
      }
      return jsonResponse(200, { success: true });
    }
  }

  // --------------------------------------------------------------------------
  // ADMIN ROUTES
  // --------------------------------------------------------------------------
  if (pathname.startsWith('/api/admin/')) {
    const auth = requireStaticAuth(db, init);
    if (auth.errorResponse) return auth.errorResponse;
    const admin = auth.user!;
    if (admin.role !== 'ADMIN') {
      return jsonResponse(403, { error: 'Access denied. Required role: ADMIN.' });
    }

    const getUnreadCommCount = () =>
      db.messages.filter((m) => m.readStatus === 0 && m.archived === 0 && m.messageType !== 'ADMIN_REPLY').length +
      db.feedback.filter((f) => f.readStatus === 0).length +
      db.serviceRequests.filter((sr) => sr.readStatus === 0).length;

    if (method === 'GET' && pathname === '/api/admin/dashboard') {
      const analytics = buildAdminAnalyticsPayload(db);
      return jsonResponse(200, {
        summary: {
          totalCitizens: db.users.filter((u) => u.role === 'CITIZEN').length,
          totalComplaints: db.complaints.length,
          newComplaints: db.complaints.filter((c) => c.status === 'SUBMITTED').length,
          pendingComplaints: db.complaints.filter((c) => ['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED'].includes(c.status)).length,
          inProgressComplaints: analytics.overview.inProgressCount,
          resolvedComplaints: analytics.overview.resolvedCount,
          rejectedComplaints: analytics.overview.rejectedCount,
          reopenedComplaints: db.complaints.filter((c) => c.status === 'REOPENED').length,
          urgentComplaints: db.complaints.filter((c) => c.priority === 'URGENT').length,
          unreadMessages: getUnreadCommCount(),
          unreadNotifications: db.notifications.filter((n) => n.userId === admin.id && n.readStatus === 0).length,
          totalOfficers: db.users.filter((u) => u.role === 'OFFICER' && u.active).length,
          totalDepartments: db.departments.filter((d) => d.active).length,
        },
        charts: analytics.charts,
        recentComplaints: [...db.complaints]
          .sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1))
          .slice(0, 8)
          .map((c) => ({
            id: c.id,
            complaintNumber: c.complaintNumber,
            title: c.title,
            category: c.category,
            priority: c.priority,
            status: c.status,
            submittedAt: c.submittedAt,
            citizenName: getUserName(db, c.citizenId, 'Citizen'),
            departmentName: getDepartmentName(db, c.departmentId),
          })),
        recentActivity: [...db.activityLogs]
          .sort((a, b) => b.id - a.id)
          .slice(0, 10)
          .map((al) => ({
            id: al.id,
            action: al.action,
            entityType: al.entityType,
            details: al.details,
            createdAt: al.createdAt,
            actorEmail: al.userId ? db.users.find((u) => u.id === al.userId)?.email || null : null,
          })),
      });
    }

    if (method === 'GET' && pathname === '/api/admin/lookups') {
      return jsonResponse(200, {
        departments: db.departments
          .filter((d) => d.active)
          .sort((a, b) => a.departmentName.localeCompare(b.departmentName))
          .map((d) => ({
            id: d.id,
            departmentName: d.departmentName,
            contactEmail: d.contactEmail,
          })),
        officers: db.users
          .filter((u) => u.role === 'OFFICER' && u.active)
          .sort((a, b) => a.fullName.localeCompare(b.fullName))
          .map((u) => ({
            id: u.id,
            fullName: u.fullName,
            email: u.email,
            departmentId: u.departmentId,
            departmentName: getDepartmentName(db, u.departmentId),
          })),
      });
    }

    if (method === 'GET' && pathname === '/api/admin/complaints') {
      const search = sanitizeText(query.get('search'), 120).toLowerCase();
      const status = sanitizeText(query.get('status'), 32).toUpperCase();
      const category = sanitizeText(query.get('category'), 80);
      const priority = sanitizeText(query.get('priority'), 16).toUpperCase();
      const departmentIdRaw = sanitizeText(query.get('departmentId'), 16);
      const sort = sanitizeText(query.get('sort'), 20);
      const page = Math.max(1, Number(query.get('page')) || 1);
      const pageSize = Math.min(50, Math.max(5, Number(query.get('pageSize')) || 10));

      let list = [...db.complaints];
      if (search) {
        list = list.filter((c) => {
          const cit = db.users.find((u) => u.id === c.citizenId);
          return `${c.complaintNumber} ${c.title} ${c.location} ${c.area || ''} ${cit?.fullName || ''} ${cit?.email || ''} ${cit?.mobile || ''}`
            .toLowerCase()
            .includes(search);
        });
      }
      if (status && status !== 'ALL') list = list.filter((c) => c.status === status);
      if (category && category !== 'ALL') list = list.filter((c) => c.category === category);
      if (priority && priority !== 'ALL') list = list.filter((c) => c.priority === priority);
      if (departmentIdRaw && departmentIdRaw !== 'ALL') {
        if (departmentIdRaw === 'UNASSIGNED') list = list.filter((c) => c.departmentId === null);
        else {
          const dId = Number(departmentIdRaw);
          if (Number.isInteger(dId) && dId > 0) list = list.filter((c) => c.departmentId === dId);
        }
      }
      list = sortComplaintsList(list, sort);

      const totalCount = list.length;
      const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
      const safePage = Math.min(page, totalPages);
      const sliced = list.slice((safePage - 1) * pageSize, safePage * pageSize);

      return jsonResponse(200, {
        complaints: sliced.map((c) => {
          const cit = db.users.find((u) => u.id === c.citizenId);
          const assign = getActiveAssignment(db, c.id);
          return {
            id: c.id,
            complaintNumber: c.complaintNumber,
            citizenId: c.citizenId,
            citizenName: cit?.fullName || 'Citizen',
            citizenEmail: cit?.email || '',
            citizenMobile: cit?.mobile || '',
            title: c.title,
            category: c.category,
            location: c.location,
            city: c.city,
            area: c.area,
            pincode: c.pincode,
            submittedAt: c.submittedAt,
            updatedAt: c.updatedAt,
            priority: c.priority,
            departmentId: c.departmentId,
            departmentName: getDepartmentName(db, c.departmentId),
            assignedOfficerId: assign ? assign.officerId : null,
            assignedOfficerName: assign ? getUserName(db, assign.officerId) : null,
            status: c.status,
          };
        }),
        pagination: { page: safePage, pageSize, totalCount, totalPages },
      });
    }

    const admCompDetailMatch = pathname.match(/^\/api\/admin\/complaints\/(\d+)$/);
    if (method === 'GET' && admCompDetailMatch) {
      const complaintId = Number(admCompDetailMatch[1]);
      const c = db.complaints.find((cmp) => cmp.id === complaintId);
      if (!c) return jsonResponse(404, { error: 'Complaint record not found.' });

      const cit = db.users.find((u) => u.id === c.citizenId)!;
      const activeAssign = getActiveAssignment(db, c.id);
      const offUser = activeAssign ? db.users.find((u) => u.id === activeAssign.officerId) : undefined;

      return jsonResponse(200, {
        complaint: {
          ...c,
          departmentName: getDepartmentName(db, c.departmentId),
          assignedOfficerId: offUser ? offUser.id : null,
          assignedOfficerName: offUser ? offUser.fullName : null,
          assignedOfficerEmail: offUser ? offUser.email : null,
          assignedAt: activeAssign ? activeAssign.assignedAt : null,
          assignmentRemarks: activeAssign ? activeAssign.remarks : null,
        },
        citizen: {
          id: cit.id,
          fullName: cit.fullName,
          email: cit.email,
          mobile: cit.mobile,
          address: cit.address,
          city: cit.city,
          pincode: cit.pincode,
          active: cit.active,
          blockReason: cit.blockReason,
          createdAt: cit.createdAt,
        },
        attachments: db.attachments
          .filter((a) => a.complaintId === c.id)
          .map((a) => ({
            id: a.id,
            fileName: a.fileName,
            fileType: a.fileType,
            fileRole: a.fileRole,
            uploadedAt: a.uploadedAt,
            uploadedByName: getUserName(db, a.uploadedBy),
            uploadedByRole: db.users.find((u) => u.id === a.uploadedBy)?.role || 'CITIZEN',
          })),
        timeline: db.updates
          .filter((u) => u.complaintId === c.id)
          .map((u) => ({
            id: u.id,
            oldStatus: u.oldStatus,
            newStatus: u.newStatus,
            remarks: u.remarks,
            createdAt: u.createdAt,
            updatedByName: getUserName(db, u.updatedBy),
            updatedByRole: db.users.find((usr) => usr.id === u.updatedBy)?.role || 'ADMIN',
          })),
        messages: db.messages
          .filter((m) => m.complaintId === c.id)
          .map((m) => ({
            id: m.id,
            senderId: m.senderId,
            senderName: m.senderId ? getUserName(db, m.senderId) : m.senderName || 'Citizen',
            senderRole: m.senderId ? db.users.find((u) => u.id === m.senderId)?.role || 'CITIZEN' : 'CITIZEN',
            subject: m.subject,
            message: m.message,
            messageType: m.messageType,
            readStatus: m.readStatus,
            createdAt: m.createdAt,
          })),
        internalNotes: db.activityLogs
          .filter((al) => al.entityType === 'COMPLAINT' && al.entityId === c.id && al.action === 'ADMIN_INTERNAL_NOTE')
          .sort((a, b) => b.id - a.id)
          .map((al) => ({
            id: al.id,
            note: al.details || '',
            createdAt: al.createdAt,
            authorName: al.userId ? getUserName(db, al.userId, 'Administrator') : 'Administrator',
            authorEmail: al.userId ? db.users.find((u) => u.id === al.userId)?.email || null : null,
          })),
        assignmentHistory: db.assignments
          .filter((a) => a.complaintId === c.id)
          .sort((a, b) => b.id - a.id)
          .map((a) => {
            const off = db.users.find((u) => u.id === a.officerId);
            return {
              id: a.id,
              officerId: a.officerId,
              officerName: off?.fullName || 'Officer',
              officerEmail: off?.email || '',
              departmentName: off ? getDepartmentName(db, off.departmentId) : null,
              assignedByName: getUserName(db, a.assignedBy, 'Admin'),
              assignedAt: a.assignedAt,
              remarks: a.remarks,
              active: a.active,
            };
          }),
        complaintActivityLogs: db.activityLogs
          .filter((al) => al.entityType === 'COMPLAINT' && al.entityId === c.id)
          .sort((a, b) => b.id - a.id)
          .map((al) => ({
            id: al.id,
            action: al.action,
            details: al.details,
            createdAt: al.createdAt,
            actorName: al.userId ? getUserName(db, al.userId, 'System') : 'System',
            actorRole: al.userId ? db.users.find((u) => u.id === al.userId)?.role || null : null,
          })),
        feedback: db.feedback.find((f) => f.complaintId === c.id) || null,
      });
    }

    const admVerifyMatch = pathname.match(/^\/api\/admin\/complaints\/(\d+)\/verify$/);
    if (method === 'POST' && admVerifyMatch) {
      const complaintId = Number(admVerifyMatch[1]);
      const c = db.complaints.find((cmp) => cmp.id === complaintId);
      if (!c) return jsonResponse(404, { error: 'Complaint not found.' });
      const { fields } = await parseRequestBody(init);
      const remarks =
        sanitizeText(fields.remarks, 500) ||
        'Complaint verified by Municipal Administration and cleared for department dispatch.';
      const oldStatus = c.status;
      const now = nowTimestamp();
      c.status = 'VERIFIED';
      c.updatedAt = now;
      db.updates.push({ id: db.nextIds.update++, complaintId, updatedBy: admin.id, oldStatus, newStatus: 'VERIFIED', remarks, createdAt: now });
      addNotification(db, c.citizenId, `Complaint ${c.complaintNumber} Verified`, remarks, 'STATUS_UPDATE', complaintId);
      logActivity(db, admin.id, 'COMPLAINT_VERIFIED', 'COMPLAINT', complaintId, `Verified ${c.complaintNumber}`);
      saveDb(db);
      return jsonResponse(200, { success: true, status: 'VERIFIED' });
    }

    const admRejectMatch = pathname.match(/^\/api\/admin\/complaints\/(\d+)\/reject$/);
    if (method === 'POST' && admRejectMatch) {
      const complaintId = Number(admRejectMatch[1]);
      const { fields } = await parseRequestBody(init);
      const reason = sanitizeText(fields.reason, 1000);
      if (reason.length < 8) return jsonResponse(400, { error: 'A mandatory rejection reason (minimum 8 characters) is required.' });
      const c = db.complaints.find((cmp) => cmp.id === complaintId);
      if (!c) return jsonResponse(404, { error: 'Complaint not found.' });

      const oldStatus = c.status;
      const now = nowTimestamp();
      c.status = 'REJECTED';
      c.rejectionReason = reason;
      c.updatedAt = now;
      db.updates.push({ id: db.nextIds.update++, complaintId, updatedBy: admin.id, oldStatus, newStatus: 'REJECTED', remarks: `Rejected by Admin: ${reason}`, createdAt: now });
      addNotification(db, c.citizenId, `Complaint ${c.complaintNumber} Rejected`, `Reason: ${reason}`, 'COMPLAINT_REJECTED', complaintId);
      logActivity(db, admin.id, 'COMPLAINT_REJECTED', 'COMPLAINT', complaintId, `Rejected ${c.complaintNumber}: ${reason}`);
      saveDb(db);
      return jsonResponse(200, { success: true, status: 'REJECTED' });
    }

    const admPrioMatch = pathname.match(/^\/api\/admin\/complaints\/(\d+)\/priority$/);
    if (method === 'PATCH' && admPrioMatch) {
      const complaintId = Number(admPrioMatch[1]);
      const { fields } = await parseRequestBody(init);
      const priority = sanitizeText(fields.priority, 16).toUpperCase();
      if (!VALID_PRIORITIES.has(priority)) return jsonResponse(400, { error: 'Priority must be LOW, MEDIUM, HIGH, or URGENT.' });
      const c = db.complaints.find((cmp) => cmp.id === complaintId);
      if (!c) return jsonResponse(404, { error: 'Complaint not found.' });

      const oldPriority = c.priority;
      c.priority = priority as ComplaintPriority;
      c.updatedAt = nowTimestamp();
      db.updates.push({
        id: db.nextIds.update++,
        complaintId,
        updatedBy: admin.id,
        oldStatus: c.status,
        newStatus: c.status,
        remarks: `Priority adjusted from ${oldPriority} to ${priority} by Administration.`,
        createdAt: c.updatedAt,
      });
      logActivity(db, admin.id, 'PRIORITY_CHANGED', 'COMPLAINT', complaintId, `Changed priority on ${c.complaintNumber}: ${oldPriority} -> ${priority}`);
      saveDb(db);
      return jsonResponse(200, { success: true, priority });
    }

    const admDeptMatch = pathname.match(/^\/api\/admin\/complaints\/(\d+)\/department$/);
    if (method === 'PATCH' && admDeptMatch) {
      const complaintId = Number(admDeptMatch[1]);
      const { fields } = await parseRequestBody(init);
      const departmentId = Number(fields.departmentId);
      const dept = db.departments.find((d) => d.id === departmentId && d.active);
      if (!dept) return jsonResponse(400, { error: 'Selected department was not found.' });
      const c = db.complaints.find((cmp) => cmp.id === complaintId);
      if (!c) return jsonResponse(404, { error: 'Complaint not found.' });

      c.departmentId = dept.id;
      c.updatedAt = nowTimestamp();
      db.updates.push({
        id: db.nextIds.update++,
        complaintId,
        updatedBy: admin.id,
        oldStatus: c.status,
        newStatus: c.status,
        remarks: `Routed to ${dept.departmentName}.`,
        createdAt: c.updatedAt,
      });
      addNotification(db, c.citizenId, `Department Updated (${c.complaintNumber})`, `Your complaint has been routed to ${dept.departmentName}.`, 'DEPARTMENT_ASSIGNED', complaintId);
      logActivity(db, admin.id, 'DEPARTMENT_CHANGED', 'COMPLAINT', complaintId, `Assigned ${c.complaintNumber} to ${dept.departmentName}`);
      saveDb(db);
      return jsonResponse(200, { success: true, departmentId: dept.id, departmentName: dept.departmentName });
    }

    const admAssignMatch = pathname.match(/^\/api\/admin\/complaints\/(\d+)\/assign-officer$/);
    if (method === 'POST' && admAssignMatch) {
      const complaintId = Number(admAssignMatch[1]);
      const { fields } = await parseRequestBody(init);
      const officerId = Number(fields.officerId);
      const remarks = sanitizeText(fields.remarks, 500) || 'Assigned to field officer for inspection and action.';
      const officer = db.users.find((u) => u.id === officerId && u.role === 'OFFICER' && u.active);
      if (!officer) return jsonResponse(400, { error: 'Please select an active field officer.' });
      const c = db.complaints.find((cmp) => cmp.id === complaintId);
      if (!c) return jsonResponse(404, { error: 'Complaint not found.' });

      for (const a of db.assignments) {
        if (a.complaintId === complaintId && a.active) a.active = false;
      }
      const now = nowTimestamp();
      db.assignments.push({
        id: db.nextIds.assignment++,
        complaintId,
        officerId: officer.id,
        assignedBy: admin.id,
        assignedAt: now,
        remarks,
        active: true,
      });
      const oldStatus = c.status;
      const nextStatus: ComplaintStatus = oldStatus === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'ASSIGNED';
      c.departmentId = c.departmentId || officer.departmentId;
      c.status = nextStatus;
      c.updatedAt = now;
      db.updates.push({
        id: db.nextIds.update++,
        complaintId,
        updatedBy: admin.id,
        oldStatus,
        newStatus: nextStatus,
        remarks: `Assigned to Officer ${officer.fullName}. ${remarks}`,
        createdAt: now,
      });
      addNotification(db, c.citizenId, `Officer Assigned (${c.complaintNumber})`, `${officer.fullName} has been assigned to resolve your complaint.`, 'ASSIGNMENT', complaintId);
      addNotification(db, officer.id, `New Assignment: ${c.complaintNumber}`, `Admin assigned ${c.complaintNumber} to you.`, 'OFFICER_ASSIGNMENT', complaintId);
      logActivity(db, admin.id, 'OFFICER_ASSIGNED', 'COMPLAINT', complaintId, `Assigned Officer ${officer.fullName} to ${c.complaintNumber}`);
      saveDb(db);
      return jsonResponse(200, { success: true, status: nextStatus, assignedOfficerName: officer.fullName });
    }

    const admStatusMatch = pathname.match(/^\/api\/admin\/complaints\/(\d+)\/status$/);
    if (method === 'PATCH' && admStatusMatch) {
      const complaintId = Number(admStatusMatch[1]);
      const { fields } = await parseRequestBody(init);
      const status = sanitizeText(fields.status, 32).toUpperCase();
      const remarks = sanitizeText(fields.remarks, 1000);
      if (!VALID_STATUSES.has(status)) return jsonResponse(400, { error: 'Invalid complaint status.' });
      if (status === 'REJECTED' && remarks.length < 8) {
        return jsonResponse(400, { error: 'Rejecting a complaint requires a clear reason (8+ characters).' });
      }
      const c = db.complaints.find((cmp) => cmp.id === complaintId);
      if (!c) return jsonResponse(404, { error: 'Complaint not found.' });

      const oldStatus = c.status;
      const now = nowTimestamp();
      c.status = status as ComplaintStatus;
      if (status === 'REJECTED') c.rejectionReason = remarks;
      c.updatedAt = now;
      const updateRemark = remarks || `Status updated from ${oldStatus} to ${status} by Administration.`;
      db.updates.push({ id: db.nextIds.update++, complaintId, updatedBy: admin.id, oldStatus, newStatus: c.status, remarks: updateRemark, createdAt: now });
      addNotification(db, c.citizenId, `Status Updated (${c.complaintNumber})`, `Status is now ${status.replace(/_/g, ' ')}.`, 'STATUS_UPDATE', complaintId);
      const activeAssign = getActiveAssignment(db, complaintId);
      if (activeAssign) {
        addNotification(db, activeAssign.officerId, `Status Updated (${c.complaintNumber})`, `Admin updated status to ${status.replace(/_/g, ' ')}.`, 'STATUS_UPDATE', complaintId);
      }
      logActivity(db, admin.id, 'STATUS_CHANGED', 'COMPLAINT', complaintId, `Changed ${c.complaintNumber} status: ${oldStatus} -> ${status}`);
      saveDb(db);
      return jsonResponse(200, { success: true, status });
    }

    const admNotesMatch = pathname.match(/^\/api\/admin\/complaints\/(\d+)\/notes$/);
    if (method === 'POST' && admNotesMatch) {
      const complaintId = Number(admNotesMatch[1]);
      const { fields } = await parseRequestBody(init);
      const note = sanitizeText(fields.note, 1500);
      if (note.length < 4) return jsonResponse(400, { error: 'Internal note must be at least 4 characters.' });
      const c = db.complaints.find((cmp) => cmp.id === complaintId);
      if (!c) return jsonResponse(404, { error: 'Complaint not found.' });
      logActivity(db, admin.id, 'ADMIN_INTERNAL_NOTE', 'COMPLAINT', complaintId, note);
      saveDb(db);
      return jsonResponse(201, { success: true });
    }

    const admCompMsgMatch = pathname.match(/^\/api\/admin\/complaints\/(\d+)\/message$/);
    if (method === 'POST' && admCompMsgMatch) {
      const complaintId = Number(admCompMsgMatch[1]);
      const { fields } = await parseRequestBody(init);
      const subject = sanitizeText(fields.subject, 180) || 'Administrative Update';
      const message = sanitizeText(fields.message, 2500);
      if (message.length < 3) return jsonResponse(400, { error: 'Please write a message before sending.' });
      const c = db.complaints.find((cmp) => cmp.id === complaintId);
      if (!c) return jsonResponse(404, { error: 'Complaint not found.' });

      db.messages.push({
        id: db.nextIds.message++,
        complaintId,
        senderId: admin.id,
        receiverId: c.citizenId,
        senderName: admin.fullName,
        senderEmail: admin.email,
        subject,
        message,
        messageType: 'ADMIN_REPLY',
        readStatus: 1,
        archived: 0,
        createdAt: nowTimestamp(),
      });
      addNotification(db, c.citizenId, `Message from Administration (${c.complaintNumber})`, `${subject}: ${message.slice(0, 140)}`, 'ADMIN_MESSAGE', complaintId);
      logActivity(db, admin.id, 'ADMIN_MESSAGE_SENT', 'COMPLAINT', complaintId, `Sent message on ${c.complaintNumber}: ${subject}`);
      saveDb(db);
      return jsonResponse(201, { success: true });
    }

    const admCloseMatch = pathname.match(/^\/api\/admin\/complaints\/(\d+)\/close$/);
    if (method === 'POST' && admCloseMatch) {
      const complaintId = Number(admCloseMatch[1]);
      const { fields } = await parseRequestBody(init);
      const remarks = sanitizeText(fields.remarks, 800) || 'Resolution proof reviewed and complaint officially closed by Administration.';
      const c = db.complaints.find((cmp) => cmp.id === complaintId);
      if (!c) return jsonResponse(404, { error: 'Complaint not found.' });

      const oldStatus = c.status;
      const now = nowTimestamp();
      c.status = 'CLOSED';
      c.updatedAt = now;
      db.updates.push({ id: db.nextIds.update++, complaintId, updatedBy: admin.id, oldStatus, newStatus: 'CLOSED', remarks, createdAt: now });
      addNotification(db, c.citizenId, `Complaint ${c.complaintNumber} Closed`, remarks, 'COMPLAINT_CLOSED', complaintId);
      logActivity(db, admin.id, 'COMPLAINT_CLOSED', 'COMPLAINT', complaintId, `Closed ${c.complaintNumber}: ${remarks}`);
      saveDb(db);
      return jsonResponse(200, { success: true, status: 'CLOSED' });
    }

    const admReopenMatch = pathname.match(/^\/api\/admin\/complaints\/(\d+)\/reopen-review$/);
    if (method === 'POST' && admReopenMatch) {
      const complaintId = Number(admReopenMatch[1]);
      const { fields } = await parseRequestBody(init);
      const decision = sanitizeText(fields.decision, 24).toUpperCase();
      const remarks = sanitizeText(fields.remarks, 800);
      if (decision !== 'APPROVE' && decision !== 'DECLINE') return jsonResponse(400, { error: 'Decision must be APPROVE or DECLINE.' });
      if (remarks.length < 6) return jsonResponse(400, { error: 'Please include review remarks (minimum 6 characters).' });
      const c = db.complaints.find((cmp) => cmp.id === complaintId);
      if (!c) return jsonResponse(404, { error: 'Complaint not found.' });

      const oldStatus = c.status;
      const nextStatus: ComplaintStatus = decision === 'APPROVE' ? 'UNDER_REVIEW' : 'CLOSED';
      const now = nowTimestamp();
      c.status = nextStatus;
      c.updatedAt = now;
      db.updates.push({
        id: db.nextIds.update++,
        complaintId,
        updatedBy: admin.id,
        oldStatus,
        newStatus: nextStatus,
        remarks: `Reopening Request ${decision === 'APPROVE' ? 'Approved' : 'Reviewed & Closed'}: ${remarks}`,
        createdAt: now,
      });
      addNotification(db, c.citizenId, `Reopening Request Reviewed (${c.complaintNumber})`, remarks, 'REOPEN_REVIEWED', complaintId);
      const assign = getActiveAssignment(db, complaintId);
      if (assign) {
        addNotification(db, assign.officerId, `Reopening Reviewed (${c.complaintNumber})`, `Admin decision: ${decision}. ${remarks}`, 'REOPEN_REVIEWED', complaintId);
      }
      logActivity(db, admin.id, 'REOPEN_REVIEWED', 'COMPLAINT', complaintId, `Reopening ${decision} on ${c.complaintNumber}`);
      saveDb(db);
      return jsonResponse(200, { success: true, status: nextStatus });
    }

    // Admin Communications
    if (method === 'GET' && pathname === '/api/admin/communications') {
      const filter = sanitizeText(query.get('filter'), 32).toUpperCase() || 'ALL';
      const search = sanitizeText(query.get('search'), 120).toLowerCase();

      const msgItems = db.messages
        .filter((m) => m.archived === 0 && m.messageType !== 'ADMIN_REPLY')
        .map((m) => {
          const sender = m.senderId ? db.users.find((u) => u.id === m.senderId) : undefined;
          const comp = m.complaintId ? db.complaints.find((c) => c.id === m.complaintId) : undefined;
          return {
            uid: `MESSAGE-${m.id}`,
            source: 'MESSAGE' as const,
            sourceId: m.id,
            itemType: m.messageType,
            complaintId: m.complaintId,
            complaintNumber: comp?.complaintNumber || null,
            senderId: m.senderId,
            senderName: sender?.fullName || m.senderName || 'Public Visitor',
            senderEmail: sender?.email || m.senderEmail,
            senderMobile: sender?.mobile || null,
            subject: m.subject,
            body: m.message,
            rating: null,
            serviceStatus: null,
            readStatus: m.readStatus,
            attachmentCount: m.complaintId ? db.attachments.filter((a) => a.complaintId === m.complaintId).length : 0,
            createdAt: m.createdAt,
          };
        });

      const fbItems = db.feedback.map((f) => {
        const sender = db.users.find((u) => u.id === f.citizenId);
        const comp = db.complaints.find((c) => c.id === f.complaintId);
        return {
          uid: `FEEDBACK-${f.id}`,
          source: 'FEEDBACK' as const,
          sourceId: f.id,
          itemType: 'FEEDBACK',
          complaintId: f.complaintId,
          complaintNumber: comp?.complaintNumber || null,
          senderId: f.citizenId,
          senderName: sender?.fullName || 'Citizen',
          senderEmail: sender?.email || null,
          senderMobile: sender?.mobile || null,
          subject: `Citizen Feedback (${f.rating}/5) · ${comp?.title || ''}`,
          body: f.comments || 'Citizen submitted star rating without written comments.',
          rating: f.rating,
          serviceStatus: null,
          readStatus: f.readStatus,
          attachmentCount: db.attachments.filter((a) => a.complaintId === f.complaintId).length,
          createdAt: f.createdAt,
        };
      });

      const srItems = db.serviceRequests.map((sr) => {
        const sender = db.users.find((u) => u.id === sr.citizenId);
        return {
          uid: `SERVICE_REQUEST-${sr.id}`,
          source: 'SERVICE_REQUEST' as const,
          sourceId: sr.id,
          itemType: 'SERVICE_REQUEST',
          complaintId: null,
          complaintNumber: sr.requestNumber,
          senderId: sr.citizenId,
          senderName: sender?.fullName || 'Citizen',
          senderEmail: sender?.email || null,
          senderMobile: sender?.mobile || null,
          subject: `Service Request ${sr.requestNumber}: ${sr.serviceType}`,
          body: `${sr.description} (Location: ${sr.location})`,
          rating: null,
          serviceStatus: sr.status,
          readStatus: sr.readStatus,
          attachmentCount: 0,
          createdAt: sr.createdAt,
        };
      });

      let combined = [...msgItems, ...fbItems, ...srItems].sort((a, b) =>
        a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.sourceId - b.sourceId
      );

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
        generalInquiries: combined.filter((i) => i.source === 'MESSAGE' && i.itemType === 'GENERAL_QUERY').length,
        feedback: combined.filter((i) => i.itemType === 'FEEDBACK').length,
        serviceRequests: combined.filter((i) => i.itemType === 'SERVICE_REQUEST').length,
        reopeningRequests: combined.filter((i) => i.itemType === 'REOPEN_REQUEST').length,
      };

      if (filter === 'UNREAD') combined = combined.filter((i) => i.readStatus === 0);
      else if (filter === 'COMPLAINT_RELATED')
        combined = combined.filter(
          (i) =>
            i.itemType === 'COMPLAINT_MESSAGE' ||
            i.itemType === 'ADDITIONAL_INFO' ||
            i.itemType === 'CANCEL_REQUEST' ||
            (i.source === 'MESSAGE' && i.complaintId !== null)
        );
      else if (filter === 'GENERAL_INQUIRIES') combined = combined.filter((i) => i.itemType === 'GENERAL_QUERY');
      else if (filter === 'FEEDBACK') combined = combined.filter((i) => i.itemType === 'FEEDBACK');
      else if (filter === 'SERVICE_REQUESTS') combined = combined.filter((i) => i.itemType === 'SERVICE_REQUEST');
      else if (filter === 'REOPENING_REQUESTS') combined = combined.filter((i) => i.itemType === 'REOPEN_REQUEST');

      if (search) {
        combined = combined.filter((i) =>
          `${i.subject} ${i.body} ${i.senderName} ${i.senderEmail || ''} ${i.complaintNumber || ''}`
            .toLowerCase()
            .includes(search)
        );
      }

      return jsonResponse(200, { items: combined, counts });
    }

    const commDetailMatch = pathname.match(/^\/api\/admin\/communications\/([^/]+)\/(\d+)$/);
    if (method === 'GET' && commDetailMatch) {
      const source = commDetailMatch[1].toUpperCase();
      const id = Number(commDetailMatch[2]);
      let senderId: number | null = null;
      let senderEmail: string | null = null;
      let senderName = 'Citizen';
      let complaintId: number | null = null;
      let item: Record<string, unknown> | null = null;

      if (source === 'MESSAGE') {
        const m = db.messages.find((row) => row.id === id);
        if (!m) return jsonResponse(404, { error: 'Message not found.' });
        senderId = m.senderId;
        senderEmail = m.senderEmail;
        senderName = m.senderName || 'Visitor';
        complaintId = m.complaintId;
        item = { ...m, body: m.message, itemType: m.messageType, source: 'MESSAGE', sourceId: id };
      } else if (source === 'FEEDBACK') {
        const f = db.feedback.find((row) => row.id === id);
        if (!f) return jsonResponse(404, { error: 'Feedback record not found.' });
        const c = db.complaints.find((cmp) => cmp.id === f.complaintId);
        senderId = f.citizenId;
        complaintId = f.complaintId;
        item = {
          ...f,
          body: f.comments || '',
          source: 'FEEDBACK',
          sourceId: id,
          itemType: 'FEEDBACK',
          subject: `Resolution Rating ${f.rating}/5 · ${c?.title || ''}`,
        };
      } else if (source === 'SERVICE_REQUEST') {
        const sr = db.serviceRequests.find((row) => row.id === id);
        if (!sr) return jsonResponse(404, { error: 'Service request not found.' });
        senderId = sr.citizenId;
        item = {
          ...sr,
          body: sr.description,
          serviceStatus: sr.status,
          source: 'SERVICE_REQUEST',
          sourceId: id,
          itemType: 'SERVICE_REQUEST',
          subject: `Service Request ${sr.requestNumber}: ${sr.serviceType}`,
        };
      } else {
        return jsonResponse(400, { error: 'Unsupported communication source.' });
      }

      const senderProfile = senderId ? db.users.find((u) => u.id === senderId) || null : null;
      if (senderProfile) {
        senderName = senderProfile.fullName;
        senderEmail = senderProfile.email;
      }

      const relComp = complaintId ? db.complaints.find((c) => c.id === complaintId) || null : null;
      const historyMsgs = db.messages.filter((m) =>
        complaintId
          ? m.complaintId === complaintId
          : senderId
            ? m.senderId === senderId || m.receiverId === senderId
            : senderEmail
              ? (m.senderEmail || '').toLowerCase() === senderEmail.toLowerCase()
              : false
      );

      return jsonResponse(200, {
        item,
        sender: {
          id: senderId,
          fullName: senderName,
          email: senderEmail,
          mobile: senderProfile?.mobile || null,
          profile: senderProfile
            ? {
                id: senderProfile.id,
                fullName: senderProfile.fullName,
                email: senderProfile.email,
                mobile: senderProfile.mobile,
                address: senderProfile.address,
                city: senderProfile.city,
                pincode: senderProfile.pincode,
                active: senderProfile.active,
                createdAt: senderProfile.createdAt,
              }
            : null,
        },
        relatedComplaint: relComp
          ? {
              id: relComp.id,
              complaintNumber: relComp.complaintNumber,
              title: relComp.title,
              category: relComp.category,
              status: relComp.status,
              priority: relComp.priority,
              location: relComp.location,
              submittedAt: relComp.submittedAt,
              departmentName: getDepartmentName(db, relComp.departmentId),
            }
          : null,
        attachments: complaintId
          ? db.attachments
              .filter((a) => a.complaintId === complaintId)
              .map((a) => ({
                id: a.id,
                fileName: a.fileName,
                fileType: a.fileType,
                fileRole: a.fileRole,
                uploadedAt: a.uploadedAt,
                uploadedByRole: db.users.find((u) => u.id === a.uploadedBy)?.role || 'CITIZEN',
              }))
          : [],
        conversationHistory: historyMsgs.map((m) => ({
          id: m.id,
          senderId: m.senderId,
          senderName: m.senderId ? getUserName(db, m.senderId) : m.senderName || 'Visitor',
          senderRole: m.senderId
            ? db.users.find((u) => u.id === m.senderId)?.role || 'CITIZEN'
            : m.messageType === 'ADMIN_REPLY'
              ? 'ADMIN'
              : 'CITIZEN',
          subject: m.subject,
          message: m.message,
          messageType: m.messageType,
          createdAt: m.createdAt,
        })),
      });
    }

    const commReadMatch = pathname.match(/^\/api\/admin\/communications\/([^/]+)\/(\d+)\/read$/);
    if (method === 'PATCH' && commReadMatch) {
      const source = commReadMatch[1].toUpperCase();
      const id = Number(commReadMatch[2]);
      if (source === 'MESSAGE') {
        const m = db.messages.find((r) => r.id === id);
        if (m) m.readStatus = 1;
      } else if (source === 'FEEDBACK') {
        const f = db.feedback.find((r) => r.id === id);
        if (f) f.readStatus = 1;
      } else if (source === 'SERVICE_REQUEST') {
        const sr = db.serviceRequests.find((r) => r.id === id);
        if (sr) sr.readStatus = 1;
      } else {
        return jsonResponse(400, { error: 'Unsupported communication source.' });
      }
      saveDb(db);
      return jsonResponse(200, { success: true });
    }

    const commReplyMatch = pathname.match(/^\/api\/admin\/communications\/([^/]+)\/(\d+)\/reply$/);
    if (method === 'POST' && commReplyMatch) {
      const source = commReplyMatch[1].toUpperCase();
      const id = Number(commReplyMatch[2]);
      const { fields } = await parseRequestBody(init);
      const subjectInput = sanitizeText(fields.subject, 180);
      const replyText = sanitizeText(fields.message, 2500);
      if (replyText.length < 3) return jsonResponse(400, { error: 'Please write a reply message before sending.' });

      let receiverId: number | null = null;
      let complaintId: number | null = null;
      let targetEmail: string | null = null;
      let defaultSubject = 'Administration Reply';

      if (source === 'MESSAGE') {
        const m = db.messages.find((r) => r.id === id);
        if (!m) return jsonResponse(404, { error: 'Message not found.' });
        m.readStatus = 1;
        receiverId = m.senderId;
        complaintId = m.complaintId;
        targetEmail = m.senderEmail;
        defaultSubject = `Re: ${m.subject}`;
      } else if (source === 'FEEDBACK') {
        const f = db.feedback.find((r) => r.id === id);
        if (!f) return jsonResponse(404, { error: 'Feedback not found.' });
        f.readStatus = 1;
        receiverId = f.citizenId;
        complaintId = f.complaintId;
        defaultSubject = 'Re: Resolution Feedback';
      } else if (source === 'SERVICE_REQUEST') {
        const sr = db.serviceRequests.find((r) => r.id === id);
        if (!sr) return jsonResponse(404, { error: 'Service request not found.' });
        sr.readStatus = 1;
        receiverId = sr.citizenId;
        defaultSubject = `Re: Service Request ${sr.requestNumber}`;
      } else {
        return jsonResponse(400, { error: 'Unsupported communication source.' });
      }

      const finalSubject = subjectInput || defaultSubject;
      db.messages.push({
        id: db.nextIds.message++,
        complaintId,
        senderId: admin.id,
        receiverId,
        senderName: admin.fullName,
        senderEmail: targetEmail || admin.email,
        subject: finalSubject,
        message: replyText,
        messageType: 'ADMIN_REPLY',
        readStatus: 1,
        archived: 0,
        createdAt: nowTimestamp(),
      });
      if (receiverId) {
        addNotification(db, receiverId, finalSubject, replyText.slice(0, 160), 'ADMIN_REPLY', complaintId);
      }
      logActivity(db, admin.id, 'ADMIN_MESSAGE_SENT', source, id, `Replied (${finalSubject})`);
      saveDb(db);
      return jsonResponse(201, { success: true });
    }

    const admSrStatusMatch = pathname.match(/^\/api\/admin\/service-requests\/(\d+)\/status$/);
    if (method === 'PATCH' && admSrStatusMatch) {
      const id = Number(admSrStatusMatch[1]);
      const { fields } = await parseRequestBody(init);
      const status = sanitizeText(fields.status, 24).toUpperCase();
      if (!VALID_SERVICE_STATUSES.has(status)) return jsonResponse(400, { error: 'Invalid service request status.' });
      const sr = db.serviceRequests.find((r) => r.id === id);
      if (!sr) return jsonResponse(404, { error: 'Service request not found.' });
      sr.status = status as ServiceRequestStatus;
      sr.readStatus = 1;
      addNotification(db, sr.citizenId, `Service Request ${sr.requestNumber} Updated`, `Status is now ${status.replace(/_/g, ' ')}.`, 'SERVICE_REQUEST_UPDATE', id);
      logActivity(db, admin.id, 'SERVICE_REQUEST_UPDATED', 'SERVICE_REQUEST', id, `Updated ${sr.requestNumber} to ${status}`);
      saveDb(db);
      return jsonResponse(200, { success: true, status });
    }

    if (method === 'GET' && pathname === '/api/admin/service-requests') {
      const search = sanitizeText(query.get('search'), 120).toLowerCase();
      const status = sanitizeText(query.get('status'), 24).toUpperCase();
      const allRows = [...db.serviceRequests]
        .sort((a, b) => b.id - a.id)
        .map((sr) => {
          const cit = db.users.find((u) => u.id === sr.citizenId);
          return {
            id: sr.id,
            requestNumber: sr.requestNumber,
            citizenId: sr.citizenId,
            citizenName: cit?.fullName || 'Citizen',
            citizenEmail: cit?.email || '',
            citizenMobile: cit?.mobile || '',
            serviceType: sr.serviceType,
            description: sr.description,
            location: sr.location,
            status: sr.status,
            readStatus: sr.readStatus,
            createdAt: sr.createdAt,
          };
        });
      const counts = {
        all: allRows.length,
        pending: allRows.filter((r) => r.status === 'PENDING').length,
        inReview: allRows.filter((r) => r.status === 'IN_REVIEW').length,
        approved: allRows.filter((r) => r.status === 'APPROVED').length,
        completed: allRows.filter((r) => r.status === 'COMPLETED').length,
        rejected: allRows.filter((r) => r.status === 'REJECTED').length,
      };
      let filtered = allRows;
      if (status && status !== 'ALL') filtered = filtered.filter((r) => r.status === status);
      if (search) {
        filtered = filtered.filter((r) =>
          `${r.requestNumber} ${r.serviceType} ${r.description} ${r.location} ${r.citizenName} ${r.citizenEmail}`
            .toLowerCase()
            .includes(search)
        );
      }
      return jsonResponse(200, { serviceRequests: filtered, counts });
    }

    // Citizens Directory
    if (method === 'GET' && pathname === '/api/admin/citizens') {
      const search = sanitizeText(query.get('search'), 120).toLowerCase();
      const status = sanitizeText(query.get('status'), 16).toUpperCase();
      let list = db.users.filter((u) => u.role === 'CITIZEN');
      if (status === 'ACTIVE') list = list.filter((u) => u.active);
      else if (status === 'INACTIVE') list = list.filter((u) => !u.active);
      if (search) {
        list = list.filter((u) =>
          `${u.fullName} ${u.email} ${u.mobile} ${u.city || ''} ${u.pincode || ''}`.toLowerCase().includes(search)
        );
      }
      list.sort((a, b) => b.id - a.id);

      return jsonResponse(200, {
        citizens: list.map((u) => ({
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          mobile: u.mobile,
          city: u.city,
          pincode: u.pincode,
          active: u.active,
          blockReason: u.blockReason,
          createdAt: u.createdAt,
          totalComplaints: db.complaints.filter((c) => c.citizenId === u.id).length,
          activeComplaints: db.complaints.filter(
            (c) => c.citizenId === u.id && !['RESOLVED', 'CLOSED', 'REJECTED'].includes(c.status)
          ).length,
          messageCount: db.messages.filter((m) => m.senderId === u.id).length,
        })),
      });
    }

    const admCitDetailMatch = pathname.match(/^\/api\/admin\/citizens\/(\d+)$/);
    if (method === 'GET' && admCitDetailMatch) {
      const citizenId = Number(admCitDetailMatch[1]);
      const cit = db.users.find((u) => u.id === citizenId && u.role === 'CITIZEN');
      if (!cit) return jsonResponse(404, { error: 'Citizen account not found.' });
      return jsonResponse(200, {
        citizen: {
          id: cit.id,
          fullName: cit.fullName,
          email: cit.email,
          mobile: cit.mobile,
          address: cit.address,
          city: cit.city,
          pincode: cit.pincode,
          active: cit.active,
          blockReason: cit.blockReason,
          createdAt: cit.createdAt,
        },
        complaints: db.complaints
          .filter((c) => c.citizenId === citizenId)
          .sort((a, b) => b.id - a.id)
          .map((c) => ({
            id: c.id,
            complaintNumber: c.complaintNumber,
            title: c.title,
            category: c.category,
            priority: c.priority,
            status: c.status,
            submittedAt: c.submittedAt,
            departmentName: getDepartmentName(db, c.departmentId),
          })),
        messages: db.messages
          .filter((m) => m.senderId === citizenId || m.receiverId === citizenId)
          .sort((a, b) => b.id - a.id)
          .map((m) => ({
            id: m.id,
            complaintId: m.complaintId,
            complaintNumber: m.complaintId
              ? db.complaints.find((c) => c.id === m.complaintId)?.complaintNumber || null
              : null,
            subject: m.subject,
            message: m.message,
            messageType: m.messageType,
            createdAt: m.createdAt,
          })),
        feedback: db.feedback
          .filter((f) => f.citizenId === citizenId)
          .map((f) => ({
            id: f.id,
            complaintId: f.complaintId,
            complaintNumber: db.complaints.find((c) => c.id === f.complaintId)?.complaintNumber || '',
            rating: f.rating,
            comments: f.comments,
            createdAt: f.createdAt,
          })),
      });
    }

    const admCitStatusMatch = pathname.match(/^\/api\/admin\/citizens\/(\d+)\/status$/);
    if (method === 'PATCH' && admCitStatusMatch) {
      const citizenId = Number(admCitStatusMatch[1]);
      const { fields } = await parseRequestBody(init);
      const active = Boolean(fields.active);
      const reason = sanitizeText(fields.reason, 500);
      if (reason.length < 5) {
        return jsonResponse(400, { error: 'Please record a clear reason (minimum 5 characters) for this account action.' });
      }
      const cit = db.users.find((u) => u.id === citizenId && u.role === 'CITIZEN');
      if (!cit) return jsonResponse(404, { error: 'Citizen account not found.' });
      cit.active = active;
      cit.blockReason = active ? null : reason;
      if (!active) revokeAllUserSessions(db, citizenId);
      logActivity(db, admin.id, active ? 'CITIZEN_ACTIVATED' : 'CITIZEN_DEACTIVATED', 'USER', citizenId, `${active ? 'Activated' : 'Deactivated'} ${cit.email} (${reason})`);
      saveDb(db);
      return jsonResponse(200, { success: true, active });
    }

    // Activity Logs
    if (method === 'GET' && pathname === '/api/admin/activity-logs') {
      const search = sanitizeText(query.get('search'), 120).toLowerCase();
      const action = sanitizeText(query.get('action'), 80).toUpperCase();
      const entityType = sanitizeText(query.get('entityType'), 40).toUpperCase();
      const dateFrom = sanitizeText(query.get('dateFrom'), 20);
      const dateTo = sanitizeText(query.get('dateTo'), 20);
      const page = Math.max(1, Number(query.get('page')) || 1);
      const pageSize = Math.min(50, Math.max(10, Number(query.get('pageSize')) || 20));

      let logs = [...db.activityLogs].sort((a, b) => b.id - a.id);
      if (search) {
        logs = logs.filter((al) => {
          const u = al.userId ? db.users.find((usr) => usr.id === al.userId) : undefined;
          return `${al.action} ${al.details || ''} ${u?.email || ''} ${u?.fullName || ''}`.toLowerCase().includes(search);
        });
      }
      if (action && action !== 'ALL') logs = logs.filter((al) => al.action === action);
      if (entityType && entityType !== 'ALL') logs = logs.filter((al) => al.entityType === entityType);
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) logs = logs.filter((al) => al.createdAt.slice(0, 10) >= dateFrom);
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) logs = logs.filter((al) => al.createdAt.slice(0, 10) <= dateTo);

      const totalCount = logs.length;
      const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
      const safePage = Math.min(page, totalPages);
      const sliced = logs.slice((safePage - 1) * pageSize, safePage * pageSize);

      return jsonResponse(200, {
        logs: sliced.map((al) => {
          const u = al.userId ? db.users.find((usr) => usr.id === al.userId) : undefined;
          return {
            id: al.id,
            userId: al.userId,
            actorName: u?.fullName || 'System / Public',
            actorEmail: u?.email || null,
            actorRole: u?.role || null,
            action: al.action,
            entityType: al.entityType,
            entityId: al.entityId,
            details: al.details,
            createdAt: al.createdAt,
          };
        }),
        availableActions: Array.from(new Set(db.activityLogs.map((a) => a.action))).sort(),
        availableEntityTypes: Array.from(new Set(db.activityLogs.map((a) => a.entityType))).sort(),
        pagination: { page: safePage, pageSize, totalCount, totalPages },
      });
    }

    // Departments CRUD
    if (method === 'GET' && pathname === '/api/admin/departments') {
      const search = sanitizeText(query.get('search'), 120).toLowerCase();
      const status = sanitizeText(query.get('status'), 16).toUpperCase();
      let depts = [...db.departments];
      if (status === 'ACTIVE') depts = depts.filter((d) => d.active);
      else if (status === 'INACTIVE') depts = depts.filter((d) => !d.active);
      if (search) {
        depts = depts.filter((d) =>
          `${d.departmentName} ${d.contactEmail} ${d.description || ''}`.toLowerCase().includes(search)
        );
      }
      return jsonResponse(200, {
        departments: depts.map((d) => ({
          id: d.id,
          departmentName: d.departmentName,
          description: d.description,
          contactEmail: d.contactEmail,
          active: d.active,
          createdAt: d.createdAt,
          officerCount: db.users.filter((u) => u.departmentId === d.id && u.role === 'OFFICER' && u.active).length,
          totalComplaints: db.complaints.filter((c) => c.departmentId === d.id).length,
          openComplaints: db.complaints.filter(
            (c) => c.departmentId === d.id && !['RESOLVED', 'CLOSED', 'REJECTED'].includes(c.status)
          ).length,
          resolvedComplaints: db.complaints.filter(
            (c) => c.departmentId === d.id && ['RESOLVED', 'CLOSED'].includes(c.status)
          ).length,
        })),
      });
    }

    if (method === 'POST' && pathname === '/api/admin/departments') {
      const { fields } = await parseRequestBody(init);
      const departmentName = sanitizeText(fields.departmentName, 120);
      const description = sanitizeText(fields.description, 500);
      const contactEmail = sanitizeText(fields.contactEmail, 191).toLowerCase();
      if (departmentName.length < 3) return jsonResponse(400, { error: 'Department name must be at least 3 characters.' });
      if (!isValidEmail(contactEmail)) return jsonResponse(400, { error: 'Enter a valid department contact email.' });
      if (db.departments.some((d) => d.departmentName.toLowerCase() === departmentName.toLowerCase())) {
        return jsonResponse(409, { error: 'A department with this name already exists.' });
      }
      const id = db.nextIds.department++;
      db.departments.push({ id, departmentName, description: description || null, contactEmail, active: true, createdAt: nowTimestamp() });
      logActivity(db, admin.id, 'DEPARTMENT_CREATED', 'DEPARTMENT', id, `Created department ${departmentName}`);
      saveDb(db);
      return jsonResponse(201, { success: true, id });
    }

    const admDeptUpdateMatch = pathname.match(/^\/api\/admin\/departments\/(\d+)$/);
    if (method === 'PUT' && admDeptUpdateMatch) {
      const deptId = Number(admDeptUpdateMatch[1]);
      const { fields } = await parseRequestBody(init);
      const departmentName = sanitizeText(fields.departmentName, 120);
      const description = sanitizeText(fields.description, 500);
      const contactEmail = sanitizeText(fields.contactEmail, 191).toLowerCase();
      if (departmentName.length < 3) return jsonResponse(400, { error: 'Department name must be at least 3 characters.' });
      if (!isValidEmail(contactEmail)) return jsonResponse(400, { error: 'Enter a valid department contact email.' });
      const dept = db.departments.find((d) => d.id === deptId);
      if (!dept) return jsonResponse(404, { error: 'Department not found.' });
      if (db.departments.some((d) => d.id !== deptId && d.departmentName.toLowerCase() === departmentName.toLowerCase())) {
        return jsonResponse(409, { error: 'Another department already uses that name.' });
      }
      dept.departmentName = departmentName;
      dept.description = description || null;
      dept.contactEmail = contactEmail;
      logActivity(db, admin.id, 'DEPARTMENT_UPDATED', 'DEPARTMENT', deptId, `Updated department ${departmentName}`);
      saveDb(db);
      return jsonResponse(200, { success: true });
    }

    const admDeptStatusMatch = pathname.match(/^\/api\/admin\/departments\/(\d+)\/status$/);
    if (method === 'PATCH' && admDeptStatusMatch) {
      const deptId = Number(admDeptStatusMatch[1]);
      const { fields } = await parseRequestBody(init);
      const active = Boolean(fields.active);
      const dept = db.departments.find((d) => d.id === deptId);
      if (!dept) return jsonResponse(404, { error: 'Department not found.' });
      dept.active = active;
      logActivity(db, admin.id, active ? 'DEPARTMENT_ACTIVATED' : 'DEPARTMENT_DEACTIVATED', 'DEPARTMENT', deptId, `${active ? 'Activated' : 'Deactivated'} department ${dept.departmentName}`);
      saveDb(db);
      return jsonResponse(200, { success: true, active });
    }

    // Officers CRUD
    if (method === 'GET' && pathname === '/api/admin/officers') {
      const search = sanitizeText(query.get('search'), 120).toLowerCase();
      const departmentIdRaw = sanitizeText(query.get('departmentId'), 16);
      const status = sanitizeText(query.get('status'), 16).toUpperCase();
      let list = db.users.filter((u) => u.role === 'OFFICER');
      if (status === 'ACTIVE') list = list.filter((u) => u.active);
      else if (status === 'INACTIVE') list = list.filter((u) => !u.active);
      if (departmentIdRaw && departmentIdRaw !== 'ALL') {
        const deptId = Number(departmentIdRaw);
        if (Number.isInteger(deptId) && deptId > 0) list = list.filter((u) => u.departmentId === deptId);
      }
      if (search) {
        list = list.filter((u) => `${u.fullName} ${u.email} ${u.mobile}`.toLowerCase().includes(search));
      }
      list.sort((a, b) => b.id - a.id);

      return jsonResponse(200, {
        officers: list.map((u) => {
          const allAssign = db.assignments.filter((a) => a.officerId === u.id);
          const activeAssign = allAssign.filter((a) => a.active);
          return {
            id: u.id,
            fullName: u.fullName,
            email: u.email,
            mobile: u.mobile,
            departmentId: u.departmentId,
            departmentName: getDepartmentName(db, u.departmentId),
            address: u.address,
            city: u.city,
            pincode: u.pincode,
            active: u.active,
            blockReason: u.blockReason,
            createdAt: u.createdAt,
            activeAssignments: activeAssign.length,
            inProgressCount: activeAssign.filter((a) => db.complaints.find((c) => c.id === a.complaintId)?.status === 'IN_PROGRESS').length,
            resolvedCount: activeAssign.filter((a) => ['RESOLVED', 'CLOSED'].includes(db.complaints.find((c) => c.id === a.complaintId)?.status || '')).length,
            totalHistoricalAssignments: allAssign.length,
          };
        }),
      });
    }

    const admOffDetailMatch = pathname.match(/^\/api\/admin\/officers\/(\d+)$/);
    if (method === 'GET' && admOffDetailMatch) {
      const officerId = Number(admOffDetailMatch[1]);
      const off = db.users.find((u) => u.id === officerId && u.role === 'OFFICER');
      if (!off) return jsonResponse(404, { error: 'Officer account not found.' });
      return jsonResponse(200, {
        officer: {
          ...serializeAuthUser(db, off),
          blockReason: off.blockReason,
        },
        assignedComplaints: db.assignments
          .filter((a) => a.officerId === officerId)
          .sort((a, b) => Number(b.active) - Number(a.active) || b.id - a.id)
          .map((a) => {
            const c = db.complaints.find((cmp) => cmp.id === a.complaintId)!;
            return {
              id: c.id,
              complaintNumber: c.complaintNumber,
              title: c.title,
              category: c.category,
              priority: c.priority,
              status: c.status,
              location: c.location,
              assignedAt: a.assignedAt,
              assignmentRemarks: a.remarks,
              assignmentActive: a.active,
            };
          }),
      });
    }

    if (method === 'POST' && pathname === '/api/admin/officers') {
      const { fields } = await parseRequestBody(init);
      const fullName = sanitizeText(fields.fullName, 120);
      const email = sanitizeText(fields.email, 191).toLowerCase();
      const mobile = sanitizeText(fields.mobile, 20).replace(/\D/g, '');
      const password = typeof fields.password === 'string' ? fields.password : '';
      const departmentId = Number(fields.departmentId);
      const address = sanitizeText(fields.address, 255) || 'Municipal Field Office';
      const city = sanitizeText(fields.city, 100) || 'Pune';
      const pincode = sanitizeText(fields.pincode, 12) || '411001';

      if (fullName.length < 2) return jsonResponse(400, { error: 'Officer full name must be at least 2 characters.' });
      if (!isValidEmail(email)) return jsonResponse(400, { error: 'Enter a valid email address.' });
      if (!/^\d{10,15}$/.test(mobile)) return jsonResponse(400, { error: 'Mobile number must be 10 to 15 digits.' });
      const pwdErr = validatePasswordStrength(password);
      if (pwdErr) return jsonResponse(400, { error: pwdErr });
      const dept = db.departments.find((d) => d.id === departmentId);
      if (!dept) return jsonResponse(400, { error: 'Please assign the officer to a valid department.' });
      if (db.users.some((u) => u.email === email)) return jsonResponse(409, { error: 'An account with this email already exists.' });

      const officerId = db.nextIds.user++;
      db.users.push({
        id: officerId,
        fullName,
        email,
        mobile,
        passwordHash: hashPasswordStatic(password),
        role: 'OFFICER',
        departmentId: dept.id,
        address,
        city,
        pincode,
        active: true,
        blockReason: null,
        createdAt: nowTimestamp(),
      });
      addNotification(db, officerId, 'Officer Account Created', `Your CivicShield Officer account is active for ${dept.departmentName}.`, 'SYSTEM', null);
      logActivity(db, admin.id, 'OFFICER_CREATED', 'USER', officerId, `Created Officer ${fullName} (${email})`);
      saveDb(db);
      return jsonResponse(201, { success: true, id: officerId });
    }

    const admOffUpdateMatch = pathname.match(/^\/api\/admin\/officers\/(\d+)$/);
    if (method === 'PUT' && admOffUpdateMatch) {
      const officerId = Number(admOffUpdateMatch[1]);
      const { fields } = await parseRequestBody(init);
      const fullName = sanitizeText(fields.fullName, 120);
      const mobile = sanitizeText(fields.mobile, 20).replace(/\D/g, '');
      const departmentId = Number(fields.departmentId);
      const address = sanitizeText(fields.address, 255);
      const city = sanitizeText(fields.city, 100);
      const pincode = sanitizeText(fields.pincode, 12);

      const off = db.users.find((u) => u.id === officerId && u.role === 'OFFICER');
      if (!off) return jsonResponse(404, { error: 'Officer account not found.' });
      if (fullName.length < 2 || !/^\d{10,15}$/.test(mobile)) {
        return jsonResponse(400, { error: 'Provide a valid full name and 10-15 digit mobile number.' });
      }
      const dept = db.departments.find((d) => d.id === departmentId);
      if (!dept) return jsonResponse(400, { error: 'Select a valid department.' });

      off.fullName = fullName;
      off.mobile = mobile;
      off.departmentId = dept.id;
      off.address = address || null;
      off.city = city || null;
      off.pincode = pincode || null;
      logActivity(db, admin.id, 'OFFICER_UPDATED', 'USER', officerId, `Updated Officer ${fullName}`);
      saveDb(db);
      return jsonResponse(200, { success: true });
    }

    const admOffStatusMatch = pathname.match(/^\/api\/admin\/officers\/(\d+)\/status$/);
    if (method === 'PATCH' && admOffStatusMatch) {
      const officerId = Number(admOffStatusMatch[1]);
      const { fields } = await parseRequestBody(init);
      const active = Boolean(fields.active);
      const reason = sanitizeText(fields.reason, 500);
      if (reason.length < 5) {
        return jsonResponse(400, { error: 'Record a reason (minimum 5 characters) for this officer status change.' });
      }
      const off = db.users.find((u) => u.id === officerId && u.role === 'OFFICER');
      if (!off) return jsonResponse(404, { error: 'Officer account not found.' });
      off.active = active;
      off.blockReason = active ? null : reason;
      if (!active) revokeAllUserSessions(db, officerId);
      logActivity(db, admin.id, active ? 'OFFICER_ACTIVATED' : 'OFFICER_DEACTIVATED', 'USER', officerId, `${active ? 'Activated' : 'Deactivated'} Officer ${off.email}`);
      saveDb(db);
      return jsonResponse(200, { success: true, active });
    }

    // Admin Notifications
    if (method === 'GET' && pathname === '/api/admin/notifications') {
      const unreadOnly = sanitizeText(query.get('unreadOnly'), 10).toLowerCase() === 'true';
      const allMine = db.notifications.filter((n) => n.userId === admin.id).sort((a, b) => b.id - a.id);
      return jsonResponse(200, {
        notifications: (unreadOnly ? allMine.filter((n) => n.readStatus === 0) : allMine).slice(0, 80),
        unreadCount: allMine.filter((n) => n.readStatus === 0).length,
      });
    }

    const admNotifReadMatch = pathname.match(/^\/api\/admin\/notifications\/(\d+)\/read$/);
    if (method === 'PATCH' && admNotifReadMatch) {
      const id = Number(admNotifReadMatch[1]);
      const n = db.notifications.find((item) => item.id === id && item.userId === admin.id);
      if (n) {
        n.readStatus = 1;
        saveDb(db);
      }
      return jsonResponse(200, { success: true });
    }

    if (method === 'POST' && pathname === '/api/admin/notifications/read-all') {
      for (const n of db.notifications) {
        if (n.userId === admin.id) n.readStatus = 1;
      }
      saveDb(db);
      return jsonResponse(200, { success: true });
    }

    // Feedback
    if (method === 'GET' && pathname === '/api/admin/feedback') {
      const search = sanitizeText(query.get('search'), 120).toLowerCase();
      const ratingFilter = sanitizeText(query.get('rating'), 8);
      const rows = [...db.feedback]
        .sort((a, b) => b.id - a.id)
        .map((f) => {
          const c = db.complaints.find((cmp) => cmp.id === f.complaintId);
          const u = db.users.find((usr) => usr.id === f.citizenId);
          const assign = c ? getActiveAssignment(db, c.id) : undefined;
          return {
            id: f.id,
            complaintId: f.complaintId,
            complaintNumber: c?.complaintNumber || '',
            complaintTitle: c?.title || '',
            category: c?.category || '',
            departmentName: (c ? getDepartmentName(db, c.departmentId) : null) || 'Unassigned',
            officerName: assign ? getUserName(db, assign.officerId) : null,
            citizenName: u?.fullName || 'Citizen',
            citizenEmail: u?.email || '',
            rating: f.rating,
            comments: f.comments,
            createdAt: f.createdAt,
          };
        });

      const totalCount = rows.length;
      const sum = rows.reduce((a, b) => a + b.rating, 0);
      const averageRating = totalCount > 0 ? Number((sum / totalCount).toFixed(2)) : 0;
      const distribution = [5, 4, 3, 2, 1].map((rating) => ({
        rating,
        count: rows.filter((r) => r.rating === rating).length,
      }));
      const deptMap = new Map<string, { sum: number; count: number }>();
      for (const r of rows) {
        const e = deptMap.get(r.departmentName) || { sum: 0, count: 0 };
        e.sum += r.rating;
        e.count += 1;
        deptMap.set(r.departmentName, e);
      }

      let items = rows;
      if (ratingFilter && ratingFilter !== 'ALL') {
        const tr = Number(ratingFilter);
        if (Number.isInteger(tr) && tr >= 1 && tr <= 5) items = items.filter((r) => r.rating === tr);
      }
      if (search) {
        items = items.filter((r) =>
          `${r.complaintNumber} ${r.complaintTitle} ${r.citizenName} ${r.departmentName} ${r.comments || ''}`
            .toLowerCase()
            .includes(search)
        );
      }

      return jsonResponse(200, {
        summary: { averageRating, totalCount, distribution },
        byDepartment: Array.from(deptMap.entries())
          .map(([departmentName, v]) => ({
            departmentName,
            avgRating: Number((v.sum / v.count).toFixed(2)),
            count: v.count,
          }))
          .sort((a, b) => b.avgRating - a.avgRating),
        items,
      });
    }

    // Analytics
    if (method === 'GET' && pathname === '/api/admin/analytics') {
      return jsonResponse(200, buildAdminAnalyticsPayload(db));
    }

    // Reports Data & Audit
    if (method === 'GET' && pathname === '/api/admin/reports/data') {
      const dateFrom = sanitizeText(query.get('dateFrom'), 20);
      const dateTo = sanitizeText(query.get('dateTo'), 20);
      const status = sanitizeText(query.get('status'), 32).toUpperCase();
      const category = sanitizeText(query.get('category'), 80);
      const departmentIdRaw = sanitizeText(query.get('departmentId'), 16);

      let list = [...db.complaints];
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) list = list.filter((c) => c.submittedAt.slice(0, 10) >= dateFrom);
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) list = list.filter((c) => c.submittedAt.slice(0, 10) <= dateTo);
      if (status && status !== 'ALL') list = list.filter((c) => c.status === status);
      if (category && category !== 'ALL') list = list.filter((c) => c.category === category);
      if (departmentIdRaw && departmentIdRaw !== 'ALL') {
        if (departmentIdRaw === 'UNASSIGNED') list = list.filter((c) => c.departmentId === null);
        else {
          const dId = Number(departmentIdRaw);
          if (Number.isInteger(dId) && dId > 0) list = list.filter((c) => c.departmentId === dId);
        }
      }
      list.sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1));

      const complaints = list.map((c) => {
        const cit = db.users.find((u) => u.id === c.citizenId);
        const assign = getActiveAssignment(db, c.id);
        const fb = db.feedback.find((f) => f.complaintId === c.id);
        let resolutionHours: number | null = null;
        if (c.status === 'RESOLVED' || c.status === 'CLOSED') {
          const relUpdates = db.updates.filter(
            (up) => up.complaintId === c.id && (up.newStatus === 'RESOLVED' || up.newStatus === 'CLOSED')
          );
          const endAt = relUpdates.length > 0 ? relUpdates[relUpdates.length - 1].createdAt : c.updatedAt;
          resolutionHours = Number(hoursBetween(c.submittedAt, endAt).toFixed(1));
        }
        return {
          id: c.id,
          complaintNumber: c.complaintNumber,
          title: c.title,
          category: c.category,
          priority: c.priority,
          status: c.status,
          location: c.location,
          city: c.city,
          area: c.area,
          submittedAt: c.submittedAt,
          updatedAt: c.updatedAt,
          citizenName: cit?.fullName || 'Citizen',
          citizenEmail: cit?.email || '',
          departmentName: getDepartmentName(db, c.departmentId) || 'Unassigned',
          officerName: assign ? getUserName(db, assign.officerId) : 'Unassigned',
          feedbackRating: fb ? fb.rating : null,
          resolutionHours,
        };
      });

      const resolved = complaints.filter((c) => c.status === 'RESOLVED' || c.status === 'CLOSED').length;
      const inProgress = complaints.filter((c) => c.status === 'ASSIGNED' || c.status === 'IN_PROGRESS').length;
      const rejected = complaints.filter((c) => c.status === 'REJECTED').length;
      const pending = complaints.length - resolved - inProgress - rejected;
      const resHours = complaints.map((c) => c.resolutionHours).filter((h): h is number => h !== null);
      const ratings = complaints.map((c) => c.feedbackRating).filter((r): r is number => r !== null);

      const deptAgg = new Map<string, { total: number; resolved: number; open: number }>();
      const offAgg = new Map<string, { assigned: number; resolved: number }>();
      for (const c of complaints) {
        const dEntry = deptAgg.get(c.departmentName) || { total: 0, resolved: 0, open: 0 };
        dEntry.total += 1;
        if (c.status === 'RESOLVED' || c.status === 'CLOSED') dEntry.resolved += 1;
        else if (c.status !== 'REJECTED') dEntry.open += 1;
        deptAgg.set(c.departmentName, dEntry);

        if (c.officerName !== 'Unassigned') {
          const oEntry = offAgg.get(c.officerName) || { assigned: 0, resolved: 0 };
          oEntry.assigned += 1;
          if (c.status === 'RESOLVED' || c.status === 'CLOSED') oEntry.resolved += 1;
          offAgg.set(c.officerName, oEntry);
        }
      }

      return jsonResponse(200, {
        generatedAt: new Date().toISOString(),
        filters: {
          dateFrom: dateFrom || null,
          dateTo: dateTo || null,
          status: status || 'ALL',
          category: category || 'ALL',
          departmentId: departmentIdRaw || 'ALL',
        },
        summary: {
          total: complaints.length,
          resolved,
          inProgress,
          pending,
          rejected,
          avgResolutionHours:
            resHours.length > 0 ? Number((resHours.reduce((a, b) => a + b, 0) / resHours.length).toFixed(1)) : 0,
          avgRating:
            ratings.length > 0 ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2)) : 0,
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
    }

    if (method === 'POST' && pathname === '/api/admin/reports/audit') {
      const { fields } = await parseRequestBody(init);
      const format = sanitizeText(fields.format, 16).toUpperCase();
      const recordCount = Number(fields.recordCount) || 0;
      const filterSummary = sanitizeText(fields.filterSummary, 400);
      if (format !== 'PDF' && format !== 'EXCEL') {
        return jsonResponse(400, { error: 'Report format must be PDF or EXCEL.' });
      }
      logActivity(
        db,
        admin.id,
        'REPORT_EXPORTED',
        'REPORT',
        null,
        `Exported ${format} report (${recordCount} records)${filterSummary ? ` · ${filterSummary}` : ''}`
      );
      saveDb(db);
      return jsonResponse(201, { success: true });
    }
  }

  return jsonResponse(404, { error: 'API endpoint not found.' });
}
