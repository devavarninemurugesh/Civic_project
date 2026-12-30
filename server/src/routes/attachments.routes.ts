import fs from 'node:fs';
import { Router } from 'express';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { resolveSafeUploadPath } from '../lib/upload.js';
import { canUserAccessComplaint } from '../lib/workflow.js';
import { requireAuth } from '../middleware/auth.js';

export const attachmentsRouter = Router();

/**
 * GET /api/attachments/:id/file
 * Serves complaint image files strictly to authorized users (Admin, owning Citizen, or assigned Worker).
 */
attachmentsRouter.get('/:id/file', requireAuth, async (req, res, next) => {
  try {
    const attachment = await prisma.attachment.findUnique({
      where: { id: req.params.id },
      include: {
        complaint: {
          select: {
            citizenId: true,
            assignedWorkerId: true,
          },
        },
      },
    });

    if (!attachment) {
      throw new AppError(404, 'Attachment not found', 'NOT_FOUND');
    }

    if (!canUserAccessComplaint(req.user!, attachment.complaint)) {
      throw new AppError(403, 'You do not have permission to view this attachment', 'FORBIDDEN');
    }

    const safePath = resolveSafeUploadPath(attachment.filePath);
    if (!safePath || !fs.existsSync(safePath)) {
      throw new AppError(404, 'File not found on server', 'FILE_NOT_FOUND');
    }

    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(safePath);
  } catch (err) {
    next(err);
  }
});
