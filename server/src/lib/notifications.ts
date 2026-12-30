import { NotificationType, Role } from '@prisma/client';
import { prisma } from './prisma.js';
import { emitNotificationToUser } from './socket.js';

interface CreateNotificationInput {
  userId: string;
  complaintId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
}

export async function createAndEmitNotification(input: CreateNotificationInput) {
  const notification = await prisma.notification.create({
    data: {
      userId: input.userId,
      complaintId: input.complaintId ?? null,
      type: input.type,
      title: input.title,
      message: input.message,
    },
    include: {
      complaint: {
        select: { id: true, trackingCode: true, title: true, status: true },
      },
    },
  });

  emitNotificationToUser(input.userId, notification);
  return notification;
}

export async function notifyAllAdmins(input: Omit<CreateNotificationInput, 'userId'>) {
  const admins = await prisma.user.findMany({
    where: { role: Role.ADMIN, isActive: true },
    select: { id: true },
  });

  const results = [];
  for (const admin of admins) {
    const created = await createAndEmitNotification({
      ...input,
      userId: admin.id,
    });
    results.push(created);
  }
  return results;
}
