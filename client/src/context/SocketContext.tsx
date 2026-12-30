import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { apiRequest } from '@/lib/api';
import { toast } from '@/components/ui/use-toast';
import type { NotificationItem } from '@/types/complaint';

export interface ComplaintUpdateEvent {
  complaintId: string;
  trackingCode: string;
  status: string;
  eventType: 'created' | 'status_changed' | 'assigned' | 'evidence_added' | 'overdue';
  timestamp: string;
}

interface SocketContextValue {
  connected: boolean;
  unreadCount: number;
  setUnreadCount: React.Dispatch<React.SetStateAction<number>>;
  refreshUnreadCount: () => Promise<void>;
  lastComplaintEvent: ComplaintUpdateEvent | null;
  lastNotification: NotificationItem | null;
  joinComplaintRoom: (complaintId: string) => void;
  leaveComplaintRoom: (complaintId: string) => void;
}

const SocketContext = createContext<SocketContextValue | undefined>(undefined);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [lastComplaintEvent, setLastComplaintEvent] = useState<ComplaintUpdateEvent | null>(null);
  const [lastNotification, setLastNotification] = useState<NotificationItem | null>(null);

  const refreshUnreadCount = useCallback(async () => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    try {
      const data = await apiRequest<{ unreadCount: number }>('/api/notifications/unread-count');
      setUnreadCount(data.unreadCount);
    } catch {
      // ignore transient errors
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setConnected(false);
      setUnreadCount(0);
      return;
    }

    void refreshUnreadCount();

    const apiBase = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
    const socket = io(apiBase || window.location.origin, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('notification:new', (notification: NotificationItem) => {
      setLastNotification(notification);
      setUnreadCount((prev) => prev + 1);
      toast({
        variant: notification.type === 'OVERDUE' ? 'destructive' : 'default',
        title: notification.title,
        description: notification.message,
      });
    });

    socket.on('complaint:updated', (event: ComplaintUpdateEvent) => {
      setLastComplaintEvent(event);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
    };
  }, [user, refreshUnreadCount]);

  const joinComplaintRoom = useCallback((complaintId: string) => {
    socketRef.current?.emit('complaint:join', complaintId);
  }, []);

  const leaveComplaintRoom = useCallback((complaintId: string) => {
    socketRef.current?.emit('complaint:leave', complaintId);
  }, []);

  return (
    <SocketContext.Provider
      value={{
        connected,
        unreadCount,
        setUnreadCount,
        refreshUnreadCount,
        lastComplaintEvent,
        lastNotification,
        joinComplaintRoom,
        leaveComplaintRoom,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket(): SocketContextValue {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return ctx;
}
