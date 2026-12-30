import type http from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { Role } from '@prisma/client';
import { env } from '../config/env.js';
import { AUTH_COOKIE_NAME, verifyAuthToken } from './auth.js';
import { prisma } from './prisma.js';
import { canUserAccessComplaint } from './workflow.js';

interface SocketUser {
  id: string;
  role: Role;
  email: string;
  name: string;
}

interface AuthedSocket extends Socket {
  data: {
    user: SocketUser;
  };
}

let io: SocketIOServer | null = null;

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function initSocket(server: http.Server): SocketIOServer {
  io = new SocketIOServer(server, {
    cors: {
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const token = cookies[AUTH_COOKIE_NAME];
      if (!token) {
        next(new Error('Unauthorized'));
        return;
      }

      const payload = verifyAuthToken(token);
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, role: true, email: true, name: true, isActive: true },
      });

      if (!user || !user.isActive) {
        next(new Error('Unauthorized'));
        return;
      }

      (socket as AuthedSocket).data.user = {
        id: user.id,
        role: user.role,
        email: user.email,
        name: user.name,
      };
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const authed = socket as AuthedSocket;
    const user = authed.data.user;

    // Personal room and role room (only admins get broadcast admin channel)
    socket.join(`user:${user.id}`);
    if (user.role === Role.ADMIN) {
      socket.join('role:ADMIN');
    }

    socket.on('complaint:join', async (complaintId: unknown) => {
      if (typeof complaintId !== 'string' || !complaintId) return;
      try {
        const complaint = await prisma.complaint.findUnique({
          where: { id: complaintId },
          select: { id: true, citizenId: true, assignedWorkerId: true },
        });
        if (!complaint) return;
        if (canUserAccessComplaint(user, complaint)) {
          socket.join(`complaint:${complaint.id}`);
        }
      } catch {
        // Ignore lookup error
      }
    });

    socket.on('complaint:leave', (complaintId: unknown) => {
      if (typeof complaintId === 'string' && complaintId) {
        socket.leave(`complaint:${complaintId}`);
      }
    });
  });

  return io;
}

export function getIO(): SocketIOServer | null {
  return io;
}

export function emitNotificationToUser(userId: string, notification: unknown): void {
  if (!io) return;
  io.to(`user:${userId}`).emit('notification:new', notification);
}

export function emitComplaintUpdate(
  complaint: {
    id: string;
    trackingCode: string;
    status: string;
    citizenId: string;
    assignedWorkerId: string | null;
    previousWorkerId?: string | null;
  },
  eventType: 'created' | 'status_changed' | 'assigned' | 'evidence_added' | 'overdue'
): void {
  if (!io) return;
  const payload = {
    complaintId: complaint.id,
    trackingCode: complaint.trackingCode,
    status: complaint.status,
    eventType,
    timestamp: new Date().toISOString(),
  };

  // Emit ONLY to authorized parties: admins, owning citizen, assigned worker (and previous worker on reassignment)
  const rooms = new Set<string>(['role:ADMIN', `user:${complaint.citizenId}`, `complaint:${complaint.id}`]);
  if (complaint.assignedWorkerId) {
    rooms.add(`user:${complaint.assignedWorkerId}`);
  }
  if (complaint.previousWorkerId) {
    rooms.add(`user:${complaint.previousWorkerId}`);
  }

  for (const room of rooms) {
    io.to(room).emit('complaint:updated', payload);
  }
}
