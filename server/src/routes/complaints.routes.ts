import { Router } from 'express';
import {
  AttachmentType,
  ComplaintStatus,
  NotificationType,
  Prisma,
  Role,
} from '@prisma/client';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { deleteUploadedFiles, uploadImages } from '../lib/upload.js';
import { createAndEmitNotification, notifyAllAdmins } from '../lib/notifications.js';
import { emitComplaintUpdate } from '../lib/socket.js';
import {
  calculateDueAt,
  canUserAccessComplaint,
  DEADLINE_TRACKED_STATUSES,
  generateTrackingCode,
  isComplaintOverdue,
  isWithinReopenWindow,
} from '../lib/workflow.js';
import {
  assignComplaintSchema,
  citizenCloseSchema,
  citizenReopenSchema,
  createComplaintSchema,
  listComplaintsQuerySchema,
  rejectComplaintSchema,
  verifyComplaintSchema,
  workerResolveSchema,
  workerStartSchema,
} from '../schemas/complaint.schema.js';

export const complaintsRouter = Router();

const userSummarySelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  department: true,
  area: true,
} as const;

const complaintListInclude = {
  citizen: { select: userSummarySelect },
  assignedWorker: { select: userSummarySelect },
  attachments: {
    orderBy: { createdAt: 'asc' as const },
    select: {
      id: true,
      type: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
  },
  _count: {
    select: {
      attachments: true,
      statusHistory: true,
    },
  },
} as const;

const complaintDetailInclude = {
  citizen: { select: userSummarySelect },
  assignedWorker: { select: userSummarySelect },
  attachments: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      uploadedBy: { select: { id: true, name: true, role: true } },
    },
  },
  statusHistory: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      changedBy: { select: { id: true, name: true, role: true } },
      assignedTo: { select: { id: true, name: true, department: true, area: true } },
    },
  },
} as const;

function enrichComplaint<T extends { status: ComplaintStatus; dueAt: Date | null; resolvedAt?: Date | null }>(
  complaint: T
) {
  const now = new Date();
  const isOverdue = isComplaintOverdue(complaint, now);
  const canReopen =
    complaint.status === ComplaintStatus.RESOLVED &&
    isWithinReopenWindow(complaint.resolvedAt ?? null, now);
  return {
    ...complaint,
    isOverdue,
    canReopen,
  };
}

/**
 * GET /api/complaints
 * Role-scoped listing with search, filters, sorting, and pagination.
 * - CITIZEN: only own complaints
 * - WORKER: only assigned complaints
 * - ADMIN: all complaints
 */
complaintsRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const parsed = listComplaintsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(400, 'Invalid query parameters', 'VALIDATION_ERROR', {
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
    }

    const {
      search,
      status,
      priority,
      category,
      area,
      assignedWorkerId,
      overdue,
      sortBy,
      sortOrder,
      page,
      limit,
    } = parsed.data;

    const where: Prisma.ComplaintWhereInput = {};
    const user = req.user!;

    // Strict server-side role scoping
    if (user.role === Role.CITIZEN) {
      where.citizenId = user.id;
    } else if (user.role === Role.WORKER) {
      where.assignedWorkerId = user.id;
    } else if (assignedWorkerId) {
      if (assignedWorkerId === 'unassigned') {
        where.assignedWorkerId = null;
      } else {
        where.assignedWorkerId = assignedWorkerId;
      }
    }

    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (category) where.category = category;
    if (area) {
      where.area = { contains: area, mode: 'insensitive' };
    }
    if (overdue === true) {
      where.status = status
        ? status
        : { in: DEADLINE_TRACKED_STATUSES };
      where.dueAt = { lt: new Date() };
    }
    if (search) {
      where.OR = [
        { trackingCode: { contains: search, mode: 'insensitive' } },
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { area: { contains: search, mode: 'insensitive' } },
        { address: { contains: search, mode: 'insensitive' } },
      ];
    }

    const orderBy: Prisma.ComplaintOrderByWithRelationInput[] = [];
    if (sortBy === 'dueAt') {
      orderBy.push({ dueAt: { sort: sortOrder, nulls: 'last' } });
    } else if (sortBy === 'priority') {
      orderBy.push({ priority: { sort: sortOrder, nulls: 'last' } });
    } else {
      orderBy.push({ [sortBy]: sortOrder });
    }
    orderBy.push({ createdAt: 'desc' });

    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      prisma.complaint.findMany({
        where,
        include: complaintListInclude,
        orderBy,
        skip,
        take: limit,
      }),
      prisma.complaint.count({ where }),
    ]);

    res.status(200).json({
      items: items.map(enrichComplaint),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/complaints/areas
 * Distinct areas for filter dropdowns (role-scoped).
 */
complaintsRouter.get('/areas', requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    const where: Prisma.ComplaintWhereInput =
      user.role === Role.CITIZEN
        ? { citizenId: user.id }
        : user.role === Role.WORKER
          ? { assignedWorkerId: user.id }
          : {};

    const rows = await prisma.complaint.findMany({
      where,
      distinct: ['area'],
      select: { area: true },
      orderBy: { area: 'asc' },
    });

    res.status(200).json({ areas: rows.map((r) => r.area) });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/complaints/map
 * Geo-coordinates list for Leaflet map views (role-scoped).
 */
complaintsRouter.get('/map', requireAuth, async (req, res, next) => {
  try {
    const user = req.user!;
    const where: Prisma.ComplaintWhereInput = {};

    if (user.role === Role.CITIZEN) {
      where.citizenId = user.id;
    } else if (user.role === Role.WORKER) {
      where.assignedWorkerId = user.id;
    }

    const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined;
    if (statusParam && Object.values(ComplaintStatus).includes(statusParam as ComplaintStatus)) {
      where.status = statusParam as ComplaintStatus;
    }

    const items = await prisma.complaint.findMany({
      where,
      select: {
        id: true,
        trackingCode: true,
        title: true,
        category: true,
        area: true,
        address: true,
        latitude: true,
        longitude: true,
        status: true,
        priority: true,
        dueAt: true,
        createdAt: true,
        assignedWorker: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({ items: items.map(enrichComplaint) });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/complaints
 * Citizen files a new complaint (supports multipart/form-data with optional BEFORE photos).
 */
complaintsRouter.post(
  '/',
  requireAuth,
  requireRole(Role.CITIZEN),
  uploadImages.array('photos', 5),
  async (req, res, next) => {
    const files = req.files as Express.Multer.File[] | undefined;
    try {
      const parsed = createComplaintSchema.safeParse(req.body);
      if (!parsed.success) {
        deleteUploadedFiles(files);
        throw new AppError(400, 'Validation failed', 'VALIDATION_ERROR', {
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
      }

      const data = parsed.data;
      const trackingCode = await generateTrackingCode();
      const user = req.user!;

      const created = await prisma.complaint.create({
        data: {
          trackingCode,
          title: data.title,
          description: data.description,
          category: data.category,
          area: data.area,
          address: data.address,
          latitude: data.latitude,
          longitude: data.longitude,
          status: ComplaintStatus.SUBMITTED,
          citizenId: user.id,
          statusHistory: {
            create: {
              changedById: user.id,
              fromStatus: null,
              toStatus: ComplaintStatus.SUBMITTED,
              note: 'Complaint submitted by citizen.',
            },
          },
          ...(files && files.length > 0
            ? {
                attachments: {
                  create: files.map((file) => ({
                    uploadedById: user.id,
                    type: AttachmentType.BEFORE,
                    filePath: file.filename,
                    originalName: file.originalname,
                    mimeType: file.mimetype,
                    sizeBytes: file.size,
                  })),
                },
              }
            : {}),
        },
        include: complaintDetailInclude,
      });

      await notifyAllAdmins({
        complaintId: created.id,
        type: NotificationType.SYSTEM,
        title: `New Complaint: ${created.trackingCode}`,
        message: `${user.name} reported "${created.title}" in ${created.area}.`,
      });

      emitComplaintUpdate(created, 'created');

      res.status(201).json({ complaint: enrichComplaint(created) });
    } catch (err) {
      deleteUploadedFiles(files);
      next(err);
    }
  }
);

/**
 * GET /api/complaints/:id
 * Detailed complaint view with photos, map coordinates, assignment history, and full status timeline.
 */
complaintsRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const complaint = await prisma.complaint.findUnique({
      where: { id: req.params.id },
      include: complaintDetailInclude,
    });

    if (!complaint) {
      throw new AppError(404, 'Complaint not found', 'NOT_FOUND');
    }

    if (!canUserAccessComplaint(req.user!, complaint)) {
      throw new AppError(403, 'You do not have permission to view this complaint', 'FORBIDDEN');
    }

    res.status(200).json({ complaint: enrichComplaint(complaint) });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/complaints/:id/attachments
 * Upload BEFORE photos (owning citizen while SUBMITTED/REOPENED) or AFTER photos (assigned worker while IN_PROGRESS).
 */
complaintsRouter.post(
  '/:id/attachments',
  requireAuth,
  uploadImages.array('photos', 5),
  async (req, res, next) => {
    const files = req.files as Express.Multer.File[] | undefined;
    try {
      if (!files || files.length === 0) {
        throw new AppError(400, 'Please attach at least one image file', 'FILES_REQUIRED');
      }

      const complaint = await prisma.complaint.findUnique({
        where: { id: req.params.id },
        select: {
          id: true,
          trackingCode: true,
          status: true,
          citizenId: true,
          assignedWorkerId: true,
        },
      });

      if (!complaint) {
        deleteUploadedFiles(files);
        throw new AppError(404, 'Complaint not found', 'NOT_FOUND');
      }

      const user = req.user!;
      let attachmentType: AttachmentType;

      if (user.role === Role.WORKER) {
        if (complaint.assignedWorkerId !== user.id) {
          deleteUploadedFiles(files);
          throw new AppError(403, 'Only the assigned worker can upload evidence', 'FORBIDDEN');
        }
        if (complaint.status !== ComplaintStatus.IN_PROGRESS) {
          deleteUploadedFiles(files);
          throw new AppError(
            409,
            'After-work evidence can only be uploaded while the complaint is IN_PROGRESS',
            'INVALID_STATUS'
          );
        }
        attachmentType = AttachmentType.AFTER;
      } else if (user.role === Role.CITIZEN) {
        if (complaint.citizenId !== user.id) {
          deleteUploadedFiles(files);
          throw new AppError(403, 'You can only upload photos to your own complaints', 'FORBIDDEN');
        }
        if (
          complaint.status !== ComplaintStatus.SUBMITTED &&
          complaint.status !== ComplaintStatus.REOPENED
        ) {
          deleteUploadedFiles(files);
          throw new AppError(
            409,
            'Before photos can only be added when complaint is SUBMITTED or REOPENED',
            'INVALID_STATUS'
          );
        }
        attachmentType = AttachmentType.BEFORE;
      } else {
        deleteUploadedFiles(files);
        throw new AppError(403, 'Only citizens and assigned workers can upload evidence photos', 'FORBIDDEN');
      }

      const created = await prisma.$transaction(
        files.map((file) =>
          prisma.attachment.create({
            data: {
              complaintId: complaint.id,
              uploadedById: user.id,
              type: attachmentType,
              filePath: file.filename,
              originalName: file.originalname,
              mimeType: file.mimetype,
              sizeBytes: file.size,
            },
            include: {
              uploadedBy: { select: { id: true, name: true, role: true } },
            },
          })
        )
      );

      emitComplaintUpdate(complaint, 'evidence_added');

      res.status(201).json({ attachments: created });
    } catch (err) {
      deleteUploadedFiles(files);
      next(err);
    }
  }
);

/**
 * POST /api/complaints/:id/verify
 * SUBMITTED -> VERIFIED (Admin only, priority required, starts SLA deadline)
 */
complaintsRouter.post(
  '/:id/verify',
  requireAuth,
  requireRole(Role.ADMIN),
  validateBody(verifyComplaintSchema),
  async (req, res, next) => {
    try {
      const { priority, note } = req.body as { priority: 'LOW' | 'MEDIUM' | 'HIGH'; note?: string };
      const existing = await prisma.complaint.findUnique({ where: { id: req.params.id } });

      if (!existing) {
        throw new AppError(404, 'Complaint not found', 'NOT_FOUND');
      }
      if (existing.status !== ComplaintStatus.SUBMITTED) {
        throw new AppError(
          409,
          `Cannot verify complaint in status ${existing.status}. Only SUBMITTED complaints can be verified.`,
          'INVALID_TRANSITION'
        );
      }

      const now = new Date();
      const dueAt = calculateDueAt(priority, now);

      const updated = await prisma.complaint.update({
        where: { id: existing.id },
        data: {
          status: ComplaintStatus.VERIFIED,
          priority,
          verifiedAt: now,
          dueAt,
          overdueAlertSentAt: null,
          statusHistory: {
            create: {
              changedById: req.user!.id,
              fromStatus: ComplaintStatus.SUBMITTED,
              toStatus: ComplaintStatus.VERIFIED,
              note: note?.trim() || `Verified with ${priority} priority.`,
            },
          },
        },
        include: complaintDetailInclude,
      });

      await createAndEmitNotification({
        userId: updated.citizenId,
        complaintId: updated.id,
        type: NotificationType.STATUS_CHANGE,
        title: `Complaint Verified: ${updated.trackingCode}`,
        message: `Your report has been verified and set to ${priority} priority.`,
      });

      emitComplaintUpdate(updated, 'status_changed');

      res.status(200).json({ complaint: enrichComplaint(updated) });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/complaints/:id/reject
 * SUBMITTED or VERIFIED -> REJECTED (Admin only, reason required)
 */
complaintsRouter.post(
  '/:id/reject',
  requireAuth,
  requireRole(Role.ADMIN),
  validateBody(rejectComplaintSchema),
  async (req, res, next) => {
    try {
      const { reason } = req.body as { reason: string };
      const existing = await prisma.complaint.findUnique({ where: { id: req.params.id } });

      if (!existing) {
        throw new AppError(404, 'Complaint not found', 'NOT_FOUND');
      }
      if (
        existing.status !== ComplaintStatus.SUBMITTED &&
        existing.status !== ComplaintStatus.VERIFIED
      ) {
        throw new AppError(
          409,
          `Cannot reject complaint in status ${existing.status}. Only SUBMITTED or VERIFIED complaints can be rejected.`,
          'INVALID_TRANSITION'
        );
      }

      const updated = await prisma.complaint.update({
        where: { id: existing.id },
        data: {
          status: ComplaintStatus.REJECTED,
          rejectedReason: reason,
          dueAt: null,
          statusHistory: {
            create: {
              changedById: req.user!.id,
              fromStatus: existing.status,
              toStatus: ComplaintStatus.REJECTED,
              note: reason,
            },
          },
        },
        include: complaintDetailInclude,
      });

      await createAndEmitNotification({
        userId: updated.citizenId,
        complaintId: updated.id,
        type: NotificationType.STATUS_CHANGE,
        title: `Complaint Rejected: ${updated.trackingCode}`,
        message: `Reason: ${reason}`,
      });

      emitComplaintUpdate(updated, 'status_changed');

      res.status(200).json({ complaint: enrichComplaint(updated) });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/complaints/:id/assign
 * Admin assigns VERIFIED or REOPENED -> ASSIGNED, OR reassigns an already ASSIGNED / IN_PROGRESS complaint.
 */
complaintsRouter.post(
  '/:id/assign',
  requireAuth,
  requireRole(Role.ADMIN),
  validateBody(assignComplaintSchema),
  async (req, res, next) => {
    try {
      const { workerId, note } = req.body as { workerId: string; note?: string };
      const existing = await prisma.complaint.findUnique({ where: { id: req.params.id } });

      if (!existing) {
        throw new AppError(404, 'Complaint not found', 'NOT_FOUND');
      }

      const worker = await prisma.user.findUnique({
        where: { id: workerId },
        select: { id: true, name: true, role: true, isActive: true, department: true },
      });

      if (!worker || worker.role !== Role.WORKER || !worker.isActive) {
        throw new AppError(400, 'Selected user is not an active worker', 'INVALID_WORKER');
      }

      const isInitialAssign =
        existing.status === ComplaintStatus.VERIFIED ||
        existing.status === ComplaintStatus.REOPENED;
      const isReassign =
        existing.status === ComplaintStatus.ASSIGNED ||
        existing.status === ComplaintStatus.IN_PROGRESS;

      if (!isInitialAssign && !isReassign) {
        throw new AppError(
          409,
          `Cannot assign complaint in status ${existing.status}. Only VERIFIED, REOPENED, ASSIGNED, or IN_PROGRESS complaints can be assigned.`,
          'INVALID_TRANSITION'
        );
      }

      if (isReassign && existing.assignedWorkerId === worker.id) {
        throw new AppError(400, 'Complaint is already assigned to this worker', 'ALREADY_ASSIGNED');
      }

      const previousWorkerId = existing.assignedWorkerId;
      const nextStatus = isInitialAssign ? ComplaintStatus.ASSIGNED : existing.status;

      const updated = await prisma.complaint.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          assignedWorkerId: worker.id,
          statusHistory: {
            create: {
              changedById: req.user!.id,
              fromStatus: existing.status,
              toStatus: nextStatus,
              assignedToId: worker.id,
              note:
                note?.trim() ||
                (isReassign
                  ? `Reassigned to ${worker.name}.`
                  : `Assigned to ${worker.name}.`),
            },
          },
        },
        include: complaintDetailInclude,
      });

      await createAndEmitNotification({
        userId: worker.id,
        complaintId: updated.id,
        type: NotificationType.ASSIGNMENT,
        title: isReassign
          ? `Task Reassigned to You: ${updated.trackingCode}`
          : `New Task Assigned: ${updated.trackingCode}`,
        message: `${updated.title} (${updated.area}, ${updated.priority ?? 'Standard'} priority).`,
      });

      if (previousWorkerId && previousWorkerId !== worker.id) {
        await createAndEmitNotification({
          userId: previousWorkerId,
          complaintId: updated.id,
          type: NotificationType.ASSIGNMENT,
          title: `Task Reassigned: ${updated.trackingCode}`,
          message: `This complaint has been reassigned to ${worker.name}.`,
        });
      }

      await createAndEmitNotification({
        userId: updated.citizenId,
        complaintId: updated.id,
        type: NotificationType.STATUS_CHANGE,
        title: `Crew Assigned: ${updated.trackingCode}`,
        message: `Your complaint is assigned to ${worker.name}.`,
      });

      emitComplaintUpdate({ ...updated, previousWorkerId }, 'assigned');

      res.status(200).json({ complaint: enrichComplaint(updated) });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/complaints/:id/start
 * ASSIGNED -> IN_PROGRESS (assigned Worker only)
 */
complaintsRouter.post(
  '/:id/start',
  requireAuth,
  requireRole(Role.WORKER),
  validateBody(workerStartSchema),
  async (req, res, next) => {
    try {
      const { note } = req.body as { note?: string };
      const existing = await prisma.complaint.findUnique({ where: { id: req.params.id } });

      if (!existing) {
        throw new AppError(404, 'Complaint not found', 'NOT_FOUND');
      }
      if (existing.assignedWorkerId !== req.user!.id) {
        throw new AppError(403, 'Only the assigned worker can start this task', 'FORBIDDEN');
      }
      if (existing.status !== ComplaintStatus.ASSIGNED) {
        throw new AppError(
          409,
          `Cannot start work in status ${existing.status}. Complaint must be ASSIGNED.`,
          'INVALID_TRANSITION'
        );
      }

      const updated = await prisma.complaint.update({
        where: { id: existing.id },
        data: {
          status: ComplaintStatus.IN_PROGRESS,
          statusHistory: {
            create: {
              changedById: req.user!.id,
              fromStatus: ComplaintStatus.ASSIGNED,
              toStatus: ComplaintStatus.IN_PROGRESS,
              note: note?.trim() || 'Work started on site.',
            },
          },
        },
        include: complaintDetailInclude,
      });

      await createAndEmitNotification({
        userId: updated.citizenId,
        complaintId: updated.id,
        type: NotificationType.STATUS_CHANGE,
        title: `Work Started: ${updated.trackingCode}`,
        message: `${req.user!.name} has begun working on your complaint.`,
      });

      emitComplaintUpdate(updated, 'status_changed');

      res.status(200).json({ complaint: enrichComplaint(updated) });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/complaints/:id/resolve
 * IN_PROGRESS -> RESOLVED (assigned Worker only, AFTER photo required!)
 */
complaintsRouter.post(
  '/:id/resolve',
  requireAuth,
  requireRole(Role.WORKER),
  validateBody(workerResolveSchema),
  async (req, res, next) => {
    try {
      const { note } = req.body as { note?: string };
      const existing = await prisma.complaint.findUnique({
        where: { id: req.params.id },
        include: {
          attachments: {
            where: { type: AttachmentType.AFTER },
            select: { id: true },
          },
        },
      });

      if (!existing) {
        throw new AppError(404, 'Complaint not found', 'NOT_FOUND');
      }
      if (existing.assignedWorkerId !== req.user!.id) {
        throw new AppError(403, 'Only the assigned worker can resolve this task', 'FORBIDDEN');
      }
      if (existing.status !== ComplaintStatus.IN_PROGRESS) {
        throw new AppError(
          409,
          `Cannot resolve complaint in status ${existing.status}. Complaint must be IN_PROGRESS.`,
          'INVALID_TRANSITION'
        );
      }
      if (existing.attachments.length === 0) {
        throw new AppError(
          400,
          'At least one AFTER photo is required before marking this complaint resolved.',
          'AFTER_PHOTO_REQUIRED'
        );
      }

      const now = new Date();
      const updated = await prisma.complaint.update({
        where: { id: existing.id },
        data: {
          status: ComplaintStatus.RESOLVED,
          resolvedAt: now,
          statusHistory: {
            create: {
              changedById: req.user!.id,
              fromStatus: ComplaintStatus.IN_PROGRESS,
              toStatus: ComplaintStatus.RESOLVED,
              note: note?.trim() || 'Issue resolved with photographic evidence.',
            },
          },
        },
        include: complaintDetailInclude,
      });

      await createAndEmitNotification({
        userId: updated.citizenId,
        complaintId: updated.id,
        type: NotificationType.STATUS_CHANGE,
        title: `Issue Resolved: ${updated.trackingCode}`,
        message: 'Please review the resolution photo and confirm closure or reopen within 7 days.',
      });

      await notifyAllAdmins({
        complaintId: updated.id,
        type: NotificationType.STATUS_CHANGE,
        title: `Resolved by Worker: ${updated.trackingCode}`,
        message: `${req.user!.name} marked "${updated.title}" as resolved.`,
      });

      emitComplaintUpdate(updated, 'status_changed');

      res.status(200).json({ complaint: enrichComplaint(updated) });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/complaints/:id/close
 * RESOLVED -> CLOSED (owning Citizen only)
 */
complaintsRouter.post(
  '/:id/close',
  requireAuth,
  requireRole(Role.CITIZEN),
  validateBody(citizenCloseSchema),
  async (req, res, next) => {
    try {
      const { note } = req.body as { note?: string };
      const existing = await prisma.complaint.findUnique({ where: { id: req.params.id } });

      if (!existing) {
        throw new AppError(404, 'Complaint not found', 'NOT_FOUND');
      }
      if (existing.citizenId !== req.user!.id) {
        throw new AppError(403, 'Only the reporting citizen can confirm closure', 'FORBIDDEN');
      }
      if (existing.status !== ComplaintStatus.RESOLVED) {
        throw new AppError(
          409,
          `Cannot close complaint in status ${existing.status}. Only RESOLVED complaints can be closed.`,
          'INVALID_TRANSITION'
        );
      }

      const now = new Date();
      const updated = await prisma.complaint.update({
        where: { id: existing.id },
        data: {
          status: ComplaintStatus.CLOSED,
          closedAt: now,
          statusHistory: {
            create: {
              changedById: req.user!.id,
              fromStatus: ComplaintStatus.RESOLVED,
              toStatus: ComplaintStatus.CLOSED,
              note: note?.trim() || 'Citizen confirmed resolution.',
            },
          },
        },
        include: complaintDetailInclude,
      });

      await notifyAllAdmins({
        complaintId: updated.id,
        type: NotificationType.STATUS_CHANGE,
        title: `Complaint Closed: ${updated.trackingCode}`,
        message: `${req.user!.name} confirmed the fix and closed this complaint.`,
      });

      if (updated.assignedWorkerId) {
        await createAndEmitNotification({
          userId: updated.assignedWorkerId,
          complaintId: updated.id,
          type: NotificationType.STATUS_CHANGE,
          title: `Work Confirmed: ${updated.trackingCode}`,
          message: `The citizen confirmed your fix for "${updated.title}".`,
        });
      }

      emitComplaintUpdate(updated, 'status_changed');

      res.status(200).json({ complaint: enrichComplaint(updated) });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /api/complaints/:id/reopen
 * RESOLVED -> REOPENED (owning Citizen only, within 7 days, reason required, resets SLA deadline)
 */
complaintsRouter.post(
  '/:id/reopen',
  requireAuth,
  requireRole(Role.CITIZEN),
  validateBody(citizenReopenSchema),
  async (req, res, next) => {
    try {
      const { reason } = req.body as { reason: string };
      const existing = await prisma.complaint.findUnique({ where: { id: req.params.id } });

      if (!existing) {
        throw new AppError(404, 'Complaint not found', 'NOT_FOUND');
      }
      if (existing.citizenId !== req.user!.id) {
        throw new AppError(403, 'Only the reporting citizen can reopen this complaint', 'FORBIDDEN');
      }
      if (existing.status !== ComplaintStatus.RESOLVED) {
        throw new AppError(
          409,
          `Cannot reopen complaint in status ${existing.status}. Only RESOLVED complaints can be reopened.`,
          'INVALID_TRANSITION'
        );
      }

      const now = new Date();
      if (!isWithinReopenWindow(existing.resolvedAt, now)) {
        throw new AppError(
          409,
          'The 7-day window to reopen this complaint has expired.',
          'REOPEN_WINDOW_EXPIRED'
        );
      }

      const priority = existing.priority ?? 'MEDIUM';
      const newDueAt = calculateDueAt(priority, now);

      const updated = await prisma.complaint.update({
        where: { id: existing.id },
        data: {
          status: ComplaintStatus.REOPENED,
          reopenedAt: now,
          reopenCount: { increment: 1 },
          reopenReason: reason,
          dueAt: newDueAt,
          overdueAlertSentAt: null, // Reset overdue alert flag for new SLA window
          statusHistory: {
            create: {
              changedById: req.user!.id,
              fromStatus: ComplaintStatus.RESOLVED,
              toStatus: ComplaintStatus.REOPENED,
              note: reason,
            },
          },
        },
        include: complaintDetailInclude,
      });

      await notifyAllAdmins({
        complaintId: updated.id,
        type: NotificationType.STATUS_CHANGE,
        title: `Complaint Reopened: ${updated.trackingCode}`,
        message: `${req.user!.name} reopened "${updated.title}". Reason: ${reason}`,
      });

      if (updated.assignedWorkerId) {
        await createAndEmitNotification({
          userId: updated.assignedWorkerId,
          complaintId: updated.id,
          type: NotificationType.STATUS_CHANGE,
          title: `Complaint Reopened: ${updated.trackingCode}`,
          message: `The citizen reopened "${updated.title}". Admin will reassign shortly.`,
        });
      }

      emitComplaintUpdate(updated, 'status_changed');

      res.status(200).json({ complaint: enrichComplaint(updated) });
    } catch (err) {
      next(err);
    }
  }
);
