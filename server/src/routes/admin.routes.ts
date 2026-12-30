import { Router } from 'express';
import { ComplaintStatus, Role } from '@prisma/client';
import { hashPassword, safeUserSelect } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { runScheduledMaintenance } from '../lib/scheduler.js';
import { DEADLINE_TRACKED_STATUSES } from '../lib/workflow.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createWorkerSchema, updateWorkerSchema } from '../schemas/complaint.schema.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole(Role.ADMIN));

/**
 * GET /api/admin/workers
 * Lists all workers with real-time workload counts.
 */
adminRouter.get('/workers', async (_req, res, next) => {
  try {
    const now = new Date();
    const workers = await prisma.user.findMany({
      where: { role: Role.WORKER },
      select: safeUserSelect,
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });

    const stats = await Promise.all(
      workers.map(async (w) => {
        const [assigned, inProgress, overdue, resolved, closed] = await Promise.all([
          prisma.complaint.count({
            where: { assignedWorkerId: w.id, status: ComplaintStatus.ASSIGNED },
          }),
          prisma.complaint.count({
            where: { assignedWorkerId: w.id, status: ComplaintStatus.IN_PROGRESS },
          }),
          prisma.complaint.count({
            where: {
              assignedWorkerId: w.id,
              status: { in: [ComplaintStatus.ASSIGNED, ComplaintStatus.IN_PROGRESS] },
              dueAt: { lt: now },
            },
          }),
          prisma.complaint.count({
            where: { assignedWorkerId: w.id, status: ComplaintStatus.RESOLVED },
          }),
          prisma.complaint.count({
            where: { assignedWorkerId: w.id, status: ComplaintStatus.CLOSED },
          }),
        ]);
        return {
          ...w,
          workload: {
            assigned,
            inProgress,
            activeTotal: assigned + inProgress,
            overdue,
            completedTotal: resolved + closed,
          },
        };
      })
    );

    res.status(200).json({ workers: stats });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/workers
 * Admin creates a new field worker account.
 */
adminRouter.post('/workers', validateBody(createWorkerSchema), async (req, res, next) => {
  try {
    const { name, email, password, phone, department, area } = req.body as {
      name: string;
      email: string;
      password: string;
      phone?: string;
      department: string;
      area: string;
    };

    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw new AppError(409, 'A user with this email already exists', 'EMAIL_TAKEN');
    }

    const passwordHash = await hashPassword(password);
    const worker = await prisma.user.create({
      data: {
        name,
        email,
        phone: phone ?? null,
        passwordHash,
        role: Role.WORKER,
        department,
        area,
        isActive: true,
      },
      select: safeUserSelect,
    });

    res.status(201).json({
      worker: {
        ...worker,
        workload: { assigned: 0, inProgress: 0, activeTotal: 0, overdue: 0, completedTotal: 0 },
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/admin/workers/:id
 * Admin updates worker profile or activates/deactivates account.
 */
adminRouter.patch('/workers/:id', validateBody(updateWorkerSchema), async (req, res, next) => {
  try {
    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, role: true },
    });
    if (!target || target.role !== Role.WORKER) {
      throw new AppError(404, 'Worker account not found', 'NOT_FOUND');
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: req.body,
      select: safeUserSelect,
    });

    res.status(200).json({ worker: updated });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/overdue
 * All open overdue complaints ordered by oldest deadline first.
 */
adminRouter.get('/overdue', async (_req, res, next) => {
  try {
    const now = new Date();
    const items = await prisma.complaint.findMany({
      where: {
        status: { in: DEADLINE_TRACKED_STATUSES },
        dueAt: { lt: now },
      },
      include: {
        citizen: { select: { id: true, name: true, email: true } },
        assignedWorker: { select: { id: true, name: true, department: true, area: true } },
      },
      orderBy: { dueAt: 'asc' },
    });

    const enriched = items.map((c) => {
      const overdueHours = c.dueAt
        ? Math.max(1, Math.round((now.getTime() - c.dueAt.getTime()) / (60 * 60 * 1000)))
        : 0;
      return { ...c, isOverdue: true, overdueHours };
    });

    res.status(200).json({ items: enriched });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/admin/maintenance/run
 * Triggers overdue alert check & 7-day auto-close check on demand.
 */
adminRouter.post('/maintenance/run', async (_req, res, next) => {
  try {
    const result = await runScheduledMaintenance();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});
