import { Router } from 'express';
import { ComplaintStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const overviewRouter = Router();

const OPEN_STATUSES: ComplaintStatus[] = [
  ComplaintStatus.SUBMITTED,
  ComplaintStatus.VERIFIED,
  ComplaintStatus.ASSIGNED,
  ComplaintStatus.IN_PROGRESS,
  ComplaintStatus.REOPENED,
];

/**
 * GET /api/overview/citizen
 * Role-restricted summary for the logged-in citizen.
 */
overviewRouter.get('/citizen', requireAuth, requireRole(Role.CITIZEN), async (req, res, next) => {
  try {
    const citizenId = req.user!.id;

    const [total, open, awaitingConfirmation, closed, rejected, unreadNotifications] =
      await Promise.all([
        prisma.complaint.count({ where: { citizenId } }),
        prisma.complaint.count({
          where: { citizenId, status: { in: OPEN_STATUSES } },
        }),
        prisma.complaint.count({
          where: { citizenId, status: ComplaintStatus.RESOLVED },
        }),
        prisma.complaint.count({
          where: { citizenId, status: ComplaintStatus.CLOSED },
        }),
        prisma.complaint.count({
          where: { citizenId, status: ComplaintStatus.REJECTED },
        }),
        prisma.notification.count({
          where: { userId: citizenId, isRead: false },
        }),
      ]);

    res.status(200).json({
      role: Role.CITIZEN,
      counts: {
        total,
        open,
        awaitingConfirmation,
        closed,
        rejected,
        unreadNotifications,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/overview/worker
 * Role-restricted summary for the logged-in field worker.
 */
overviewRouter.get('/worker', requireAuth, requireRole(Role.WORKER), async (req, res, next) => {
  try {
    const workerId = req.user!.id;
    const now = new Date();

    const [assigned, inProgress, resolved, overdue, unreadNotifications] = await Promise.all([
      prisma.complaint.count({
        where: { assignedWorkerId: workerId, status: ComplaintStatus.ASSIGNED },
      }),
      prisma.complaint.count({
        where: { assignedWorkerId: workerId, status: ComplaintStatus.IN_PROGRESS },
      }),
      prisma.complaint.count({
        where: { assignedWorkerId: workerId, status: ComplaintStatus.RESOLVED },
      }),
      prisma.complaint.count({
        where: {
          assignedWorkerId: workerId,
          status: { in: [ComplaintStatus.ASSIGNED, ComplaintStatus.IN_PROGRESS] },
          dueAt: { lt: now },
        },
      }),
      prisma.notification.count({
        where: { userId: workerId, isRead: false },
      }),
    ]);

    res.status(200).json({
      role: Role.WORKER,
      counts: {
        assigned,
        inProgress,
        resolved,
        overdue,
        unreadNotifications,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/overview/admin
 * Role-restricted system overview for administrators.
 */
overviewRouter.get('/admin', requireAuth, requireRole(Role.ADMIN), async (req, res, next) => {
  try {
    const now = new Date();

    const [
      totalComplaints,
      pendingVerification,
      openComplaints,
      overdueComplaints,
      resolvedComplaints,
      closedComplaints,
      reopenedComplaints,
      citizenCount,
      workerCount,
      unreadNotifications,
    ] = await Promise.all([
      prisma.complaint.count(),
      prisma.complaint.count({ where: { status: ComplaintStatus.SUBMITTED } }),
      prisma.complaint.count({ where: { status: { in: OPEN_STATUSES } } }),
      prisma.complaint.count({
        where: {
          status: { in: OPEN_STATUSES },
          dueAt: { lt: now },
        },
      }),
      prisma.complaint.count({ where: { status: ComplaintStatus.RESOLVED } }),
      prisma.complaint.count({ where: { status: ComplaintStatus.CLOSED } }),
      prisma.complaint.count({ where: { status: ComplaintStatus.REOPENED } }),
      prisma.user.count({ where: { role: Role.CITIZEN, isActive: true } }),
      prisma.user.count({ where: { role: Role.WORKER, isActive: true } }),
      prisma.notification.count({ where: { userId: req.user!.id, isRead: false } }),
    ]);

    res.status(200).json({
      role: Role.ADMIN,
      counts: {
        totalComplaints,
        pendingVerification,
        openComplaints,
        overdueComplaints,
        resolvedComplaints,
        closedComplaints,
        reopenedComplaints,
        citizenCount,
        workerCount,
        unreadNotifications,
      },
    });
  } catch (err) {
    next(err);
  }
});
