import type { Role } from './auth';

export type ComplaintStatus =
  | 'SUBMITTED'
  | 'VERIFIED'
  | 'REJECTED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REOPENED';

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';

export type ComplaintCategory =
  | 'ROADS'
  | 'WATER'
  | 'ELECTRICITY'
  | 'SANITATION'
  | 'DRAINAGE'
  | 'PARKS'
  | 'PUBLIC_SAFETY'
  | 'OTHER';

export type AttachmentType = 'BEFORE' | 'AFTER';

export type NotificationType = 'STATUS_CHANGE' | 'ASSIGNMENT' | 'OVERDUE' | 'SYSTEM';

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  department: string | null;
  area: string | null;
}

export interface Attachment {
  id: string;
  complaintId?: string;
  type: AttachmentType;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  uploadedBy?: {
    id: string;
    name: string;
    role: Role;
  };
}

export interface StatusHistoryEntry {
  id: string;
  fromStatus: ComplaintStatus | null;
  toStatus: ComplaintStatus;
  note: string | null;
  createdAt: string;
  changedBy: {
    id: string;
    name: string;
    role: Role;
  };
  assignedTo: {
    id: string;
    name: string;
    department: string | null;
    area: string | null;
  } | null;
}

export interface Complaint {
  id: string;
  trackingCode: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  area: string;
  address: string;
  latitude: number;
  longitude: number;
  status: ComplaintStatus;
  priority: Priority | null;
  citizenId: string;
  assignedWorkerId: string | null;
  verifiedAt: string | null;
  dueAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  reopenedAt: string | null;
  reopenCount: number;
  rejectedReason: string | null;
  reopenReason: string | null;
  overdueAlertSentAt: string | null;
  createdAt: string;
  updatedAt: string;
  citizen: UserSummary;
  assignedWorker: UserSummary | null;
  attachments: Attachment[];
  statusHistory?: StatusHistoryEntry[];
  _count?: {
    attachments: number;
    statusHistory: number;
  };
  isOverdue: boolean;
  canReopen: boolean;
  overdueHours?: number;
}

export interface MapComplaint {
  id: string;
  trackingCode: string;
  title: string;
  category: ComplaintCategory;
  area: string;
  address: string;
  latitude: number;
  longitude: number;
  status: ComplaintStatus;
  priority: Priority | null;
  dueAt: string | null;
  createdAt: string;
  isOverdue: boolean;
  assignedWorker: { id: string; name: string } | null;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface NotificationItem {
  id: string;
  userId: string;
  complaintId: string | null;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  complaint?: {
    id: string;
    trackingCode: string;
    title: string;
    status: ComplaintStatus;
  } | null;
}

export interface WorkerWithWorkload {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  department: string | null;
  area: string | null;
  isActive: boolean;
  createdAt: string;
  workload: {
    assigned: number;
    inProgress: number;
    activeTotal: number;
    overdue: number;
    completedTotal: number;
  };
}

export interface AnalyticsData {
  summary: {
    total: number;
    open: number;
    overdue: number;
    resolvedCount: number;
    avgResolutionHours: number;
    onTimeRate: number;
    reopenRate: number;
    reopenedCount: number;
  };
  byStatus: Array<{ status: ComplaintStatus; count: number }>;
  byCategory: Array<{ category: ComplaintCategory; total: number; open: number; overdue: number; resolved: number }>;
  byArea: Array<{ area: string; total: number; open: number; overdue: number; resolved: number }>;
}

export const CATEGORY_OPTIONS: Array<{ value: ComplaintCategory; label: string }> = [
  { value: 'ROADS', label: 'Roads & Potholes' },
  { value: 'WATER', label: 'Water Supply' },
  { value: 'ELECTRICITY', label: 'Electricity & Streetlights' },
  { value: 'SANITATION', label: 'Sanitation & Waste' },
  { value: 'DRAINAGE', label: 'Drainage & Flooding' },
  { value: 'PARKS', label: 'Parks & Playgrounds' },
  { value: 'PUBLIC_SAFETY', label: 'Public Safety' },
  { value: 'OTHER', label: 'Other' },
];

export const STATUS_OPTIONS: Array<{ value: ComplaintStatus; label: string }> = [
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'VERIFIED', label: 'Verified' },
  { value: 'ASSIGNED', label: 'Assigned' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'REOPENED', label: 'Reopened' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'REJECTED', label: 'Rejected' },
];

export function formatCategory(category: ComplaintCategory): string {
  return CATEGORY_OPTIONS.find((c) => c.value === category)?.label ?? category;
}

export function formatStatus(status: ComplaintStatus): string {
  return STATUS_OPTIONS.find((s) => s.value === status)?.label ?? status.replace('_', ' ');
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(value: string): string {
  const diffMs = Date.now() - new Date(value).getTime();
  const abs = Math.abs(diffMs);
  const mins = Math.round(abs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return diffMs >= 0 ? `${mins}m ago` : `in ${mins}m`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return diffMs >= 0 ? `${hrs}h ago` : `in ${hrs}h`;
  const days = Math.round(hrs / 24);
  return diffMs >= 0 ? `${days}d ago` : `in ${days}d`;
}

export function formatDeadlineLabel(dueAt: string | null, isOverdue: boolean): string {
  if (!dueAt) return 'No SLA';
  const diffMs = new Date(dueAt).getTime() - Date.now();
  const hrs = Math.round(Math.abs(diffMs) / (60 * 60 * 1000));
  if (isOverdue || diffMs < 0) {
    return hrs >= 48 ? `${Math.round(hrs / 24)}d overdue` : `${Math.max(1, hrs)}h overdue`;
  }
  if (hrs < 1) {
    const mins = Math.max(1, Math.round(diffMs / 60000));
    return `Due in ${mins}m`;
  }
  return hrs >= 48 ? `Due in ${Math.round(hrs / 24)}d` : `Due in ${hrs}h`;
}

export function getAttachmentUrl(attachmentId: string): string {
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
  return `${base}/api/attachments/${attachmentId}/file`;
}

export function getDetailPath(role: Role, complaintId: string): string {
  if (role === 'ADMIN') return `/admin/complaints/${complaintId}`;
  if (role === 'WORKER') return `/worker/complaints/${complaintId}`;
  return `/citizen/complaints/${complaintId}`;
}
