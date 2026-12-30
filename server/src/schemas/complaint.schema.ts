import { z } from 'zod';
import { ComplaintCategory, ComplaintStatus, Priority } from '@prisma/client';

export const createComplaintSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, 'Title must be at least 5 characters')
    .max(120, 'Title cannot exceed 120 characters'),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(2000, 'Description cannot exceed 2000 characters'),
  category: z.nativeEnum(ComplaintCategory, {
    errorMap: () => ({ message: 'Select a valid complaint category' }),
  }),
  area: z
    .string()
    .trim()
    .min(2, 'Area / ward is required')
    .max(100, 'Area cannot exceed 100 characters'),
  address: z
    .string()
    .trim()
    .min(4, 'Address or landmark is required')
    .max(250, 'Address cannot exceed 250 characters'),
  latitude: z.coerce
    .number()
    .finite()
    .min(-90, 'Latitude must be between -90 and 90')
    .max(90, 'Latitude must be between -90 and 90'),
  longitude: z.coerce
    .number()
    .finite()
    .min(-180, 'Longitude must be between -180 and 180')
    .max(180, 'Longitude must be between -180 and 180'),
});

export const verifyComplaintSchema = z.object({
  priority: z.nativeEnum(Priority, {
    errorMap: () => ({ message: 'Priority must be HIGH, MEDIUM, or LOW' }),
  }),
  note: z.string().trim().max(500).optional(),
});

export const rejectComplaintSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Please provide a clear rejection reason (min 5 characters)')
    .max(500, 'Reason cannot exceed 500 characters'),
});

export const assignComplaintSchema = z.object({
  workerId: z.string().trim().min(1, 'Please select a worker'),
  note: z.string().trim().max(500).optional(),
});

export const workerStartSchema = z.object({
  note: z.string().trim().max(500).optional(),
});

export const workerResolveSchema = z.object({
  note: z.string().trim().max(500).optional(),
});

export const citizenCloseSchema = z.object({
  note: z.string().trim().max(500).optional(),
});

export const citizenReopenSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Please explain why you are reopening this complaint (min 5 characters)')
    .max(500, 'Reason cannot exceed 500 characters'),
});

export const listComplaintsQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.nativeEnum(ComplaintStatus).optional(),
  priority: z.nativeEnum(Priority).optional(),
  category: z.nativeEnum(ComplaintCategory).optional(),
  area: z.string().trim().optional(),
  assignedWorkerId: z.string().trim().optional(),
  overdue: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  sortBy: z.enum(['createdAt', 'dueAt', 'priority', 'updatedAt']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});

export const createWorkerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(100),
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72)
    .regex(/[A-Za-z]/, 'Password must include at least one letter')
    .regex(/[0-9]/, 'Password must include at least one number'),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid phone number')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  department: z.string().trim().min(2, 'Department is required').max(100),
  area: z.string().trim().min(2, 'Area / zone is required').max(100),
});

export const updateWorkerSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid phone number')
    .optional()
    .or(z.literal('').transform(() => null))
    .nullable(),
  department: z.string().trim().min(2).max(100).optional(),
  area: z.string().trim().min(2).max(100).optional(),
  isActive: z.boolean().optional(),
});
