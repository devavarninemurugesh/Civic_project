import { Router } from 'express';
import { ComplaintStatus, Role } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { DEADLINE_TRACKED_STATUSES, HOUR_MS, OPEN_STATUSES } from '../lib/workflow.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth, requireRole(Role.ADMIN));

/**
 * GET /api/analytics
 * Real-time PostgreSQL analytics for administrators:
 * open, overdue, average resolution time, on-time rate, reopen rate, by category, by area, by status.
 */
analyticsRouter.get('/', async (_req, res, next) => {
  try {
    const now = new Date();
    const complaints = await prisma.complaint.findMany({
      select: {
        id: true,
        status: true,
        priority: true,
        category: true,
        area: true,
        createdAt: true,
        verifiedAt: true,
        dueAt: true,
        resolvedAt: true,
        reopenCount: true,
      },
    });

    const total = complaints.length;
    const open = complaints.filter((c) => OPEN_STATUSES.includes(c.status)).length;
    const overdue = complaints.filter(
      (c) => DEADLINE_TRACKED_STATUSES.includes(c.status) && c.dueAt && c.dueAt < now
    ).length;

    const resolvedOrClosed = complaints.filter(
      (c) => c.resolvedAt !== null && (c.status === ComplaintStatus.RESOLVED || c.status === ComplaintStatus.CLOSED)
    );

    let totalResolutionHours = 0;
    let onTimeCount = 0;
    let measurableDueCount = 0;

    for (const c of resolvedOrClosed) {
      const start = c.verifiedAt ?? c.createdAt;
      totalResolutionHours += Math.max(0, (c.resolvedAt!.getTime() - start.getTime()) / HOUR_MS);
      if (c.dueAt) {
        measurableDueCount += 1;
        if (c.resolvedAt!.getTime() <= c.dueAt.getTime()) {
          onTimeCount += 1;
        }
      }
    }

    const avgResolutionHours =
      resolvedOrClosed.length > 0
        ? Math.round((totalResolutionHours / resolvedOrClosed.length) * 10) / 10
        : 0;

    const onTimeRate =
      measurableDueCount > 0 ? Math.round((onTimeCount / measurableDueCount) * 1000) / 10 : 0;

    const everReopened = complaints.filter((c) => c.reopenCount > 0).length;
    const resolvedBase = complaints.filter(
      (c) =>
        c.resolvedAt !== null ||
        c.reopenCount > 0 ||
        c.status === ComplaintStatus.RESOLVED ||
        c.status === ComplaintStatus.CLOSED ||
        c.status === ComplaintStatus.REOPENED
    ).length;
    const reopenRate =
      resolvedBase > 0 ? Math.round((everReopened / resolvedBase) * 1000) / 10 : 0;

    // Breakdown by status
    const statusMap = new Map<string, number>();
    for (const status of Object.values(ComplaintStatus)) {
      statusMap.set(status, 0);
    }
    for (const c of complaints) {
      statusMap.set(c.status, (statusMap.get(c.status) ?? 0) + 1);
    }
    const byStatus = Array.from(statusMap.entries()).map(([status, count]) => ({
      status,
      count,
    }));

    // Breakdown by category
    const categoryMap = new Map<string, { total: number; open: number; overdue: number; resolved: number }>();
    for (const c of complaints) {
      const curr = categoryMap.get(c.category) ?? { total: 0, open: 0, overdue: 0, resolved: 0 };
      curr.total += 1;
      if (OPEN_STATUSES.includes(c.status)) curr.open += 1;
      if (DEADLINE_TRACKED_STATUSES.includes(c.status) && c.dueAt && c.dueAt < now) curr.overdue += 1;
      if (c.status === ComplaintStatus.RESOLVED || c.status === ComplaintStatus.CLOSED) curr.resolved += 1;
      categoryMap.set(c.category, curr);
    }
    const byCategory = Array.from(categoryMap.entries())
      .map(([category, stats]) => ({ category, ...stats }))
      .sort((a, b) => b.total - a.total);

    // Breakdown by area
    const areaMap = new Map<string, { total: number; open: number; overdue: number; resolved: number }>();
    for (const c of complaints) {
      const curr = areaMap.get(c.area) ?? { total: 0, open: 0, overdue: 0, resolved: 0 };
      curr.total += 1;
      if (OPEN_STATUSES.includes(c.status)) curr.open += 1;
      if (DEADLINE_TRACKED_STATUSES.includes(c.status) && c.dueAt && c.dueAt < now) curr.overdue += 1;
      if (c.status === ComplaintStatus.RESOLVED || c.status === ComplaintStatus.CLOSED) curr.resolved += 1;
      areaMap.set(c.area, curr);
    }
    const byArea = Array.from(areaMap.entries())
      .map(([area, stats]) => ({ area, ...stats }))
      .sort((a, b) => b.total - a.total);

    res.status(200).json({
      summary: {
        total,
        open,
        overdue,
        resolvedCount: resolvedOrClosed.length,
        avgResolutionHours,
        onTimeRate,
        reopenRate,
        reopenedCount: everReopened,
      },
      byStatus,
      byCategory,
      byArea,
    });
  } catch (err) {
    next(err);
  }
});
