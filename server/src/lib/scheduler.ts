import { ComplaintStatus, NotificationType, Role } from '@prisma/client';
import { prisma } from './prisma.js';
import { createAndEmitNotification, notifyAllAdmins } from './notifications.js';
import { emitComplaintUpdate } from './socket.js';
import { DEADLINE_TRACKED_STATUSES, REOPEN_WINDOW_MS } from './workflow.js';

export interface MaintenanceResult {
  overdueAlertedCount: number;
  autoClosedCount: number;
}

/**
 * Checks for:
 * 1) Open complaints past their SLA deadline that haven't alerted admins yet -> alerts admins once.
 * 2) RESOLVED complaints older than 7 days -> automatically transitions to CLOSED & logs StatusHistory.
 */
export async function runScheduledMaintenance(now: Date = new Date()): Promise<MaintenanceResult> {
  let overdueAlertedCount = 0;
  let autoClosedCount = 0;

  // 1. Overdue alerts (alert admin ONCE per deadline cycle)
  const newlyOverdue = await prisma.complaint.findMany({
    where: {
      status: { in: DEADLINE_TRACKED_STATUSES },
      dueAt: { lt: now },
      overdueAlertSentAt: null,
    },
    select: {
      id: true,
      trackingCode: true,
      title: true,
      status: true,
      priority: true,
      area: true,
      dueAt: true,
      citizenId: true,
      assignedWorkerId: true,
    },
  });

  for (const complaint of newlyOverdue) {
    // Atomic conditional update ensures only one alert even if overlapping ticks occur
    const claimed = await prisma.complaint.updateMany({
      where: {
        id: complaint.id,
        overdueAlertSentAt: null,
      },
      data: {
        overdueAlertSentAt: now,
      },
    });

    if (claimed.count === 1) {
      overdueAlertedCount += 1;
      await notifyAllAdmins({
        complaintId: complaint.id,
        type: NotificationType.OVERDUE,
        title: `Overdue Complaint: ${complaint.trackingCode}`,
        message: `${complaint.title} (${complaint.area}, ${complaint.priority ?? 'Standard'}) has passed its SLA deadline.`,
      });

      emitComplaintUpdate(complaint, 'overdue');
    }
  }

  // 2. Auto-close RESOLVED complaints after 7 days
  const cutoff = new Date(now.getTime() - REOPEN_WINDOW_MS);
  const toAutoClose = await prisma.complaint.findMany({
    where: {
      status: ComplaintStatus.RESOLVED,
      resolvedAt: { lte: cutoff },
    },
    select: {
      id: true,
      trackingCode: true,
      title: true,
      citizenId: true,
      assignedWorkerId: true,
    },
  });

  if (toAutoClose.length > 0) {
    const systemActor = await prisma.user.findFirst({
      where: { role: Role.ADMIN, isActive: true },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });

    for (const complaint of toAutoClose) {
      const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.complaint.updateMany({
          where: {
            id: complaint.id,
            status: ComplaintStatus.RESOLVED,
            resolvedAt: { lte: cutoff },
          },
          data: {
            status: ComplaintStatus.CLOSED,
            closedAt: now,
          },
        });
        if (res.count === 0) return false;

        await tx.statusHistory.create({
          data: {
            complaintId: complaint.id,
            changedById: systemActor?.id ?? complaint.citizenId,
            fromStatus: ComplaintStatus.RESOLVED,
            toStatus: ComplaintStatus.CLOSED,
            note: 'Automatically closed 7 days after resolution with no citizen reopen request.',
          },
        });
        return true;
      });

      if (updated) {
        autoClosedCount += 1;
        await createAndEmitNotification({
          userId: complaint.citizenId,
          complaintId: complaint.id,
          type: NotificationType.STATUS_CHANGE,
          title: `Complaint Auto-Closed: ${complaint.trackingCode}`,
          message: `${complaint.title} was automatically closed 7 days after resolution.`,
        });
        await notifyAllAdmins({
          complaintId: complaint.id,
          type: NotificationType.STATUS_CHANGE,
          title: `Complaint Auto-Closed: ${complaint.trackingCode}`,
          message: `${complaint.title} passed the 7-day confirmation window and is now closed.`,
        });
        emitComplaintUpdate(
          {
            ...complaint,
            status: ComplaintStatus.CLOSED,
          },
          'status_changed'
        );
      }
    }
  }

  return { overdueAlertedCount, autoClosedCount };
}

let intervalHandle: NodeJS.Timeout | null = null;

export function startScheduler(intervalMs = 60_000): void {
  if (intervalHandle) return;
  // Initial check shortly after startup
  setTimeout(() => {
    void runScheduledMaintenance().catch((err) => {
      console.error('Scheduled maintenance error:', err);
    });
  }, 3_000);

  intervalHandle = setInterval(() => {
    void runScheduledMaintenance().catch((err) => {
      console.error('Scheduled maintenance error:', err);
    });
  }, intervalMs);
}

export function stopScheduler(): void {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
