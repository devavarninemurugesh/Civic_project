import { ComplaintStatus, Priority, Role } from '@prisma/client';
import { prisma } from './prisma.js';

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;
export const REOPEN_WINDOW_MS = 7 * DAY_MS;

export const SLA_HOURS: Record<Priority, number> = {
  HIGH: 24,
  MEDIUM: 72,
  LOW: 7 * 24,
};

export const OPEN_STATUSES: ComplaintStatus[] = [
  ComplaintStatus.SUBMITTED,
  ComplaintStatus.VERIFIED,
  ComplaintStatus.ASSIGNED,
  ComplaintStatus.IN_PROGRESS,
  ComplaintStatus.REOPENED,
];

export const DEADLINE_TRACKED_STATUSES: ComplaintStatus[] = [
  ComplaintStatus.VERIFIED,
  ComplaintStatus.ASSIGNED,
  ComplaintStatus.IN_PROGRESS,
  ComplaintStatus.REOPENED,
];

export interface TransitionRule {
  from: ComplaintStatus[];
  to: ComplaintStatus;
  allowedRoles: Role[];
  requiresReason?: boolean;
  requiresPriority?: boolean;
  requiresWorker?: boolean;
  requiresAfterPhoto?: boolean;
}

export const TRANSITION_RULES: Record<ComplaintStatus, TransitionRule | null> = {
  [ComplaintStatus.SUBMITTED]: null,
  [ComplaintStatus.VERIFIED]: {
    from: [ComplaintStatus.SUBMITTED],
    to: ComplaintStatus.VERIFIED,
    allowedRoles: [Role.ADMIN],
    requiresPriority: true,
  },
  [ComplaintStatus.REJECTED]: {
    from: [ComplaintStatus.SUBMITTED, ComplaintStatus.VERIFIED],
    to: ComplaintStatus.REJECTED,
    allowedRoles: [Role.ADMIN],
    requiresReason: true,
  },
  [ComplaintStatus.ASSIGNED]: {
    from: [ComplaintStatus.VERIFIED, ComplaintStatus.REOPENED],
    to: ComplaintStatus.ASSIGNED,
    allowedRoles: [Role.ADMIN],
    requiresWorker: true,
  },
  [ComplaintStatus.IN_PROGRESS]: {
    from: [ComplaintStatus.ASSIGNED],
    to: ComplaintStatus.IN_PROGRESS,
    allowedRoles: [Role.WORKER],
  },
  [ComplaintStatus.RESOLVED]: {
    from: [ComplaintStatus.IN_PROGRESS],
    to: ComplaintStatus.RESOLVED,
    allowedRoles: [Role.WORKER],
    requiresAfterPhoto: true,
  },
  [ComplaintStatus.CLOSED]: {
    from: [ComplaintStatus.RESOLVED],
    to: ComplaintStatus.CLOSED,
    allowedRoles: [Role.CITIZEN],
  },
  [ComplaintStatus.REOPENED]: {
    from: [ComplaintStatus.RESOLVED],
    to: ComplaintStatus.REOPENED,
    allowedRoles: [Role.CITIZEN],
    requiresReason: true,
  },
};

export function calculateDueAt(priority: Priority, fromDate: Date = new Date()): Date {
  return new Date(fromDate.getTime() + SLA_HOURS[priority] * HOUR_MS);
}

export function isComplaintOverdue(
  complaint: { status: ComplaintStatus; dueAt: Date | null },
  now: Date = new Date()
): boolean {
  if (!complaint.dueAt) return false;
  if (!DEADLINE_TRACKED_STATUSES.includes(complaint.status)) return false;
  return complaint.dueAt.getTime() < now.getTime();
}

export function isWithinReopenWindow(
  resolvedAt: Date | null,
  now: Date = new Date()
): boolean {
  if (!resolvedAt) return false;
  return now.getTime() - resolvedAt.getTime() <= REOPEN_WINDOW_MS;
}

export function canUserAccessComplaint(
  user: { id: string; role: Role },
  complaint: { citizenId: string; assignedWorkerId: string | null }
): boolean {
  if (user.role === Role.ADMIN) return true;
  if (user.role === Role.CITIZEN) return complaint.citizenId === user.id;
  if (user.role === Role.WORKER) return complaint.assignedWorkerId === user.id;
  return false;
}

export function isTransitionAllowed(
  fromStatus: ComplaintStatus,
  toStatus: ComplaintStatus,
  role: Role
): boolean {
  const rule = TRANSITION_RULES[toStatus];
  if (!rule) return false;
  if (!rule.allowedRoles.includes(role)) return false;
  return rule.from.includes(fromStatus);
}

export async function generateTrackingCode(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `CF-${year}-`;
  const last = await prisma.complaint.findFirst({
    where: { trackingCode: { startsWith: prefix } },
    orderBy: { trackingCode: 'desc' },
    select: { trackingCode: true },
  });

  let nextNumber = 1;
  if (last) {
    const suffix = last.trackingCode.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed)) {
      nextNumber = parsed + 1;
    }
  }
  return `${prefix}${String(nextNumber).padStart(4, '0')}`;
}
