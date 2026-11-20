export type UserRole = 'CITIZEN' | 'OFFICER' | 'ADMIN';

export type ComplaintStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'VERIFIED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REJECTED'
  | 'REOPENED';

export type ComplaintPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface CategoryBreakdownItem {
  category: string;
  count: number;
}

export interface PublicStats {
  totalComplaints: number;
  resolvedComplaints: number;
  inProgressComplaints: number;
  pendingComplaints: number;
  activeDepartments: number;
  activeOfficers: number;
  resolutionRate: number;
  avgResolutionHours: number;
  categoryBreakdown: CategoryBreakdownItem[];
}

export interface DepartmentSummary {
  id: number;
  departmentName: string;
  description: string;
  contactEmail: string;
  totalCases: number;
  resolvedCases: number;
}

export interface ComplaintTimelineItem {
  id: number;
  oldStatus: ComplaintStatus | null;
  newStatus: ComplaintStatus;
  remarks: string;
  createdAt: string;
  updatedByRole: UserRole;
}

export interface TrackedComplaint {
  complaintNumber: string;
  title: string;
  category: string;
  area: string | null;
  city: string | null;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  departmentName: string;
  isDemo: boolean;
  submittedAt: string;
  updatedAt: string;
}

export interface TrackComplaintResponse {
  complaint: TrackedComplaint;
  timeline: ComplaintTimelineItem[];
}

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  mobile: string;
  role: UserRole;
  departmentId: number | null;
  departmentName: string | null;
  address: string | null;
  city: string | null;
  pincode: string | null;
  active: boolean;
  createdAt: string;
}

export type AppRoute =
  | '/'
  | '/login'
  | '/register'
  | '/forgot-password'
  | '/citizen/dashboard'
  | '/officer/dashboard'
  | '/admin/dashboard';

export interface CitizenDashboardData {
  summary: {
    total: number;
    pending: number;
    inProgress: number;
    resolved: number;
    reopened: number;
    unreadNotifications: number;
  };
  statusBreakdown: Array<{
    status: ComplaintStatus;
    count: number;
  }>;
  recentComplaints: Array<{
    id: number;
    complaintNumber: string;
    title: string;
    category: string;
    priority: ComplaintPriority;
    status: ComplaintStatus;
    location: string;
    submittedAt: string;
    departmentName: string | null;
  }>;
  notifications: CitizenNotificationItem[];
}

export interface CitizenNotificationItem {
  id: number;
  title: string;
  message: string;
  notificationType: string;
  referenceId: number | null;
  readStatus: number;
  createdAt: string;
}

export interface CitizenComplaintSummary {
  id: number;
  complaintNumber: string;
  title: string;
  category: string;
  location: string;
  city: string | null;
  area: string | null;
  pincode: string | null;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  submittedAt: string;
  updatedAt: string;
  departmentName: string | null;
}

export interface CitizenComplaintDetail {
  complaint: {
    id: number;
    complaintNumber: string;
    citizenId: number;
    departmentId: number | null;
    departmentName: string | null;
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
    submittedAt: string;
    updatedAt: string;
    assignedOfficerName: string | null;
  };
  timeline: Array<{
    id: number;
    oldStatus: ComplaintStatus | null;
    newStatus: ComplaintStatus;
    remarks: string;
    createdAt: string;
    updatedByName: string;
    updatedByRole: UserRole;
  }>;
  attachments: Array<{
    id: number;
    fileName: string;
    fileType: string;
    fileRole: string;
    uploadedAt: string;
    uploadedByRole: UserRole;
  }>;
  messages: Array<{
    id: number;
    senderId: number | null;
    senderName: string;
    senderRole: string;
    subject: string;
    message: string;
    messageType: string;
    createdAt: string;
  }>;
  feedback: {
    id: number;
    rating: number;
    comments: string | null;
    createdAt: string;
  } | null;
}

export interface CitizenMessageItem {
  id: number;
  complaintId: number | null;
  complaintNumber: string | null;
  senderId: number | null;
  senderName: string;
  senderRole: string;
  subject: string;
  message: string;
  messageType: string;
  readStatus: number;
  createdAt: string;
}

export interface OfficerDashboardData {
  summary: {
    totalAssigned: number;
    newAssignments: number;
    inProgress: number;
    resolved: number;
  };
  assignedComplaints: Array<{
    id: number;
    complaintNumber: string;
    title: string;
    category: string;
    location: string;
    city: string | null;
    area: string | null;
    priority: ComplaintPriority;
    status: ComplaintStatus;
    submittedAt: string;
    assignedAt: string;
    assignmentRemarks: string | null;
  }>;
  recentActivity: Array<{
    id: number;
    action: string;
    entityType: string;
    entityId: number | null;
    details: string | null;
    createdAt: string;
  }>;
  notifications: CitizenNotificationItem[];
}

export interface OfficerComplaintRow {
  id: number;
  complaintNumber: string;
  title: string;
  category: string;
  location: string;
  city: string | null;
  area: string | null;
  pincode: string | null;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  submittedAt: string;
  updatedAt: string;
  assignedAt: string;
  assignmentRemarks: string | null;
  departmentName: string | null;
  citizenName: string;
}

export interface OfficerComplaintDetail {
  complaint: {
    id: number;
    complaintNumber: string;
    citizenId: number;
    departmentId: number | null;
    departmentName: string | null;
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
    submittedAt: string;
    updatedAt: string;
    assignedAt: string;
    assignmentRemarks: string | null;
    assignedByName: string;
    citizenName: string;
    citizenMobile: string;
    citizenEmail: string;
  };
  attachments: Array<{
    id: number;
    fileName: string;
    fileType: string;
    fileRole: string;
    uploadedAt: string;
    uploadedByName: string;
    uploadedByRole: UserRole;
  }>;
  timeline: Array<{
    id: number;
    oldStatus: ComplaintStatus | null;
    newStatus: ComplaintStatus;
    remarks: string;
    createdAt: string;
    updatedByName: string;
    updatedByRole: UserRole;
  }>;
  citizenMessages: Array<{
    id: number;
    senderName: string;
    senderRole: string;
    subject: string;
    message: string;
    messageType: string;
    createdAt: string;
  }>;
}

export interface AdminDashboardData {
  summary: {
    totalCitizens: number;
    totalComplaints: number;
    newComplaints: number;
    pendingComplaints: number;
    inProgressComplaints: number;
    resolvedComplaints: number;
    rejectedComplaints: number;
    reopenedComplaints: number;
    urgentComplaints: number;
    unreadMessages: number;
    unreadNotifications?: number;
    totalOfficers: number;
    totalDepartments: number;
  };
  charts: {
    monthly: Array<{
      month: string;
      total: number;
      resolved: number;
    }>;
    byCategory: Array<{
      category: string;
      count: number;
    }>;
    byDepartment: Array<{
      departmentName: string;
      count: number;
    }>;
    resolvedVsPending: {
      resolved: number;
      inProgress: number;
      pending: number;
      rejected: number;
    };
  };
  recentComplaints: Array<{
    id: number;
    complaintNumber: string;
    title: string;
    category: string;
    priority: ComplaintPriority;
    status: ComplaintStatus;
    submittedAt: string;
    citizenName: string;
    departmentName: string | null;
  }>;
  recentActivity: Array<{
    id: number;
    action: string;
    entityType: string;
    details: string | null;
    createdAt: string;
    actorEmail: string | null;
  }>;
}

export interface AdminLookupData {
  departments: Array<{
    id: number;
    departmentName: string;
    contactEmail: string;
  }>;
  officers: Array<{
    id: number;
    fullName: string;
    email: string;
    departmentId: number | null;
    departmentName: string | null;
  }>;
}

export interface AdminComplaintRow {
  id: number;
  complaintNumber: string;
  citizenId: number;
  citizenName: string;
  citizenEmail: string;
  citizenMobile: string;
  title: string;
  category: string;
  location: string;
  city: string | null;
  area: string | null;
  pincode: string | null;
  submittedAt: string;
  updatedAt: string;
  priority: ComplaintPriority;
  departmentId: number | null;
  departmentName: string | null;
  assignedOfficerId: number | null;
  assignedOfficerName: string | null;
  status: ComplaintStatus;
}

export interface AdminComplaintDetail {
  complaint: {
    id: number;
    complaintNumber: string;
    citizenId: number;
    departmentId: number | null;
    departmentName: string | null;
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
    submittedAt: string;
    updatedAt: string;
    assignedOfficerId: number | null;
    assignedOfficerName: string | null;
    assignedOfficerEmail: string | null;
    assignedAt: string | null;
    assignmentRemarks: string | null;
  };
  citizen: {
    id: number;
    fullName: string;
    email: string;
    mobile: string;
    address: string | null;
    city: string | null;
    pincode: string | null;
    active: boolean;
    blockReason: string | null;
    createdAt: string;
  };
  attachments: Array<{
    id: number;
    fileName: string;
    fileType: string;
    fileRole: string;
    uploadedAt: string;
    uploadedByName: string;
    uploadedByRole: UserRole;
  }>;
  timeline: Array<{
    id: number;
    oldStatus: ComplaintStatus | null;
    newStatus: ComplaintStatus;
    remarks: string;
    createdAt: string;
    updatedByName: string;
    updatedByRole: UserRole;
  }>;
  messages: Array<{
    id: number;
    senderId: number | null;
    senderName: string;
    senderRole: string;
    subject: string;
    message: string;
    messageType: string;
    readStatus: number;
    createdAt: string;
  }>;
  internalNotes: Array<{
    id: number;
    note: string;
    createdAt: string;
    authorName: string;
    authorEmail: string | null;
  }>;
  assignmentHistory: Array<{
    id: number;
    officerId: number;
    officerName: string;
    officerEmail: string;
    departmentName: string | null;
    assignedByName: string;
    assignedAt: string;
    remarks: string | null;
    active: boolean;
  }>;
  complaintActivityLogs?: Array<{
    id: number;
    action: string;
    details: string | null;
    createdAt: string;
    actorName: string;
    actorRole: UserRole | null;
  }>;
  feedback: {
    id: number;
    rating: number;
    comments: string | null;
    createdAt: string;
  } | null;
}

export interface AdminCommunicationItem {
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

export interface AdminCommunicationDetail {
  item: {
    source: 'MESSAGE' | 'FEEDBACK' | 'SERVICE_REQUEST';
    sourceId: number;
    itemType: string;
    subject: string;
    body: string;
    readStatus: number;
    createdAt: string;
    rating?: number;
    serviceStatus?: string;
    requestNumber?: string;
    location?: string;
  };
  sender: {
    id: number | null;
    fullName: string;
    email: string | null;
    mobile: string | null;
    profile: {
      id: number;
      fullName: string;
      email: string;
      mobile: string;
      address: string | null;
      city: string | null;
      pincode: string | null;
      active: boolean;
      createdAt: string;
    } | null;
  };
  relatedComplaint: {
    id: number;
    complaintNumber: string;
    title: string;
    category: string;
    status: ComplaintStatus;
    priority: ComplaintPriority;
    location: string;
    submittedAt: string;
    departmentName: string | null;
  } | null;
  attachments: Array<{
    id: number;
    fileName: string;
    fileType: string;
    fileRole: string;
    uploadedAt: string;
    uploadedByRole: UserRole;
  }>;
  conversationHistory: Array<{
    id: number;
    senderId: number | null;
    senderName: string;
    senderRole: string;
    subject: string;
    message: string;
    messageType: string;
    createdAt: string;
  }>;
}

export interface AdminCitizenRow {
  id: number;
  fullName: string;
  email: string;
  mobile: string;
  city: string | null;
  pincode: string | null;
  active: boolean;
  blockReason: string | null;
  createdAt: string;
  totalComplaints: number;
  activeComplaints: number;
  messageCount: number;
}

export interface AdminCitizenDetail {
  citizen: {
    id: number;
    fullName: string;
    email: string;
    mobile: string;
    address: string | null;
    city: string | null;
    pincode: string | null;
    active: boolean;
    blockReason: string | null;
    createdAt: string;
  };
  complaints: Array<{
    id: number;
    complaintNumber: string;
    title: string;
    category: string;
    priority: ComplaintPriority;
    status: ComplaintStatus;
    submittedAt: string;
    departmentName: string | null;
  }>;
  messages: Array<{
    id: number;
    complaintId: number | null;
    complaintNumber: string | null;
    subject: string;
    message: string;
    messageType: string;
    createdAt: string;
  }>;
  feedback: Array<{
    id: number;
    complaintId: number;
    complaintNumber: string;
    rating: number;
    comments: string | null;
    createdAt: string;
  }>;
}

export interface AdminActivityLogRow {
  id: number;
  userId: number | null;
  actorName: string;
  actorEmail: string | null;
  actorRole: UserRole | null;
  action: string;
  entityType: string;
  entityId: number | null;
  details: string | null;
  createdAt: string;
}

export interface AdminDepartmentRow {
  id: number;
  departmentName: string;
  description: string | null;
  contactEmail: string;
  active: boolean;
  createdAt: string;
  officerCount: number;
  totalComplaints: number;
  openComplaints: number;
  resolvedComplaints: number;
}

export interface AdminOfficerRow {
  id: number;
  fullName: string;
  email: string;
  mobile: string;
  departmentId: number | null;
  departmentName: string | null;
  address: string | null;
  city: string | null;
  pincode: string | null;
  active: boolean;
  blockReason: string | null;
  createdAt: string;
  activeAssignments: number;
  inProgressCount: number;
  resolvedCount: number;
  totalHistoricalAssignments: number;
}

export interface AdminOfficerDetail {
  officer: {
    id: number;
    fullName: string;
    email: string;
    mobile: string;
    departmentId: number | null;
    departmentName: string | null;
    address: string | null;
    city: string | null;
    pincode: string | null;
    active: boolean;
    blockReason: string | null;
    createdAt: string;
  };
  assignedComplaints: Array<{
    id: number;
    complaintNumber: string;
    title: string;
    category: string;
    priority: ComplaintPriority;
    status: ComplaintStatus;
    location: string;
    assignedAt: string;
    assignmentRemarks: string | null;
    assignmentActive: boolean;
  }>;
}

export type ServiceRequestStatus =
  | 'PENDING'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'COMPLETED'
  | 'REJECTED';

export interface CitizenServiceRequest {
  id: number;
  requestNumber: string;
  serviceType: string;
  description: string;
  location: string;
  status: ServiceRequestStatus;
  createdAt: string;
}

export interface AdminServiceRequestRow {
  id: number;
  requestNumber: string;
  citizenId: number;
  citizenName: string;
  citizenEmail: string;
  citizenMobile: string;
  serviceType: string;
  description: string;
  location: string;
  status: ServiceRequestStatus;
  readStatus: number;
  createdAt: string;
}

export interface AdminServiceRequestsResponse {
  serviceRequests: AdminServiceRequestRow[];
  counts: {
    all: number;
    pending: number;
    inReview: number;
    approved: number;
    completed: number;
    rejected: number;
  };
}

export interface AdminFeedbackData {
  summary: {
    averageRating: number;
    totalCount: number;
    distribution: Array<{
      rating: number;
      count: number;
    }>;
  };
  byDepartment: Array<{
    departmentName: string;
    avgRating: number;
    count: number;
  }>;
  items: Array<{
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
}

export interface MapComplaintPoint {
  id: number;
  complaintNumber: string;
  title: string;
  category: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  location: string;
  area: string | null;
  city: string | null;
  latitude: number;
  longitude: number;
  submittedAt: string;
  departmentName: string | null;
}

export interface AdminAnalyticsData {
  overview: {
    totalComplaints: number;
    resolvedCount: number;
    inProgressCount: number;
    pendingCount: number;
    rejectedCount: number;
    resolutionRate: number;
    avgResolutionHours: number;
    avgFeedbackRating: number;
    totalFeedback: number;
  };
  charts: AdminDashboardData['charts'];
  departmentPerformance: Array<{
    departmentId: number;
    departmentName: string;
    total: number;
    resolved: number;
    pending: number;
    avgResolutionHours: number | null;
  }>;
  officerPerformance: Array<{
    officerId: number;
    fullName: string;
    departmentName: string;
    activeAssignments: number;
    inProgressCount: number;
    resolvedCount: number;
    totalHistorical: number;
    resolutionRate: number;
    avgResolutionHours: number | null;
  }>;
  mapComplaints: MapComplaintPoint[];
}

export interface AdminReportData {
  generatedAt: string;
  filters: {
    dateFrom: string | null;
    dateTo: string | null;
    status: string;
    category: string;
    departmentId: string;
  };
  summary: {
    total: number;
    resolved: number;
    inProgress: number;
    pending: number;
    rejected: number;
    avgResolutionHours: number;
    avgRating: number;
  };
  complaints: Array<{
    id: number;
    complaintNumber: string;
    title: string;
    category: string;
    priority: ComplaintPriority;
    status: ComplaintStatus;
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
  departmentBreakdown: Array<{
    departmentName: string;
    total: number;
    resolved: number;
    open: number;
  }>;
  officerBreakdown: Array<{
    officerName: string;
    assigned: number;
    resolved: number;
  }>;
}

export interface AdminNotificationData {
  notifications: CitizenNotificationItem[];
  unreadCount: number;
}
