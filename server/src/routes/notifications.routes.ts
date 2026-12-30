import { Router } from 'express';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

/**
 * GET /api/notifications
 * Returns current user's notifications and unread count.
 */
notificationsRouter.get('/', async (req, res, next) => {
  try {
    const userId = req.user!.id;
    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        include: {
          complaint: {
            select: { id: true, trackingCode: true, title: true, status: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    res.status(200).json({ items, unreadCount });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/notifications/unread-count
 */
notificationsRouter.get('/unread-count', async (req, res, next) => {
  try {
    const unreadCount = await prisma.notification.count({
      where: { userId: req.user!.id, isRead: false },
    });
    res.status(200).json({ unreadCount });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/notifications/:id/read
 */
notificationsRouter.patch('/:id/read', async (req, res, next) => {
  try {
    const existing = await prisma.notification.findUnique({
      where: { id: req.params.id },
      select: { id: true, userId: true },
    });
    if (!existing || existing.userId !== req.user!.id) {
      throw new AppError(404, 'Notification not found', 'NOT_FOUND');
    }

    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: { isRead: true },
    });

    res.status(200).json({ notification: updated });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/notifications/read-all
 */
notificationsRouter.post('/read-all', async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true },
    });
    res.status(200).json({ message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
});
