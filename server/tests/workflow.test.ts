import path from 'node:path';
import fs from 'node:fs';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { ComplaintCategory, ComplaintStatus, Priority, Role } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { hashPassword } from '../src/lib/auth.js';
import { runScheduledMaintenance } from '../src/lib/scheduler.js';
import { DAY_MS, HOUR_MS, SLA_HOURS } from '../src/lib/workflow.js';

const app = createApp();
const runId = Date.now();
const testPassword = 'TestPassword123!';

const emails = {
  admin: `wf.admin.${runId}@civicfix-test.local`,
  worker1: `wf.worker1.${runId}@civicfix-test.local`,
  worker2: `wf.worker2.${runId}@civicfix-test.local`,
  citizen1: `wf.citizen1.${runId}@civicfix-test.local`,
  citizen2: `wf.citizen2.${runId}@civicfix-test.local`,
};

const createdComplaintIds: string[] = [];
const uploadedFilesToClean: string[] = [];

// Minimal valid 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

let adminAgent: ReturnType<typeof request.agent>;
let worker1Agent: ReturnType<typeof request.agent>;
let worker2Agent: ReturnType<typeof request.agent>;
let citizen1Agent: ReturnType<typeof request.agent>;
let citizen2Agent: ReturnType<typeof request.agent>;

let worker1Id = '';
let worker2Id = '';

beforeAll(async () => {
  const passwordHash = await hashPassword(testPassword);

  await prisma.user.create({
    data: { name: 'WF Admin', email: emails.admin, passwordHash, role: Role.ADMIN },
  });
  const w1 = await prisma.user.create({
    data: {
      name: 'WF Worker 1',
      email: emails.worker1,
      passwordHash,
      role: Role.WORKER,
      department: 'Roads',
      area: 'Central',
    },
  });
  worker1Id = w1.id;

  const w2 = await prisma.user.create({
    data: {
      name: 'WF Worker 2',
      email: emails.worker2,
      passwordHash,
      role: Role.WORKER,
      department: 'Water',
      area: 'West',
    },
  });
  worker2Id = w2.id;

  await prisma.user.create({
    data: { name: 'WF Citizen 1', email: emails.citizen1, passwordHash, role: Role.CITIZEN },
  });
  await prisma.user.create({
    data: { name: 'WF Citizen 2', email: emails.citizen2, passwordHash, role: Role.CITIZEN },
  });

  adminAgent = request.agent(app);
  worker1Agent = request.agent(app);
  worker2Agent = request.agent(app);
  citizen1Agent = request.agent(app);
  citizen2Agent = request.agent(app);

  await adminAgent.post('/api/auth/login').send({ email: emails.admin, password: testPassword });
  await worker1Agent.post('/api/auth/login').send({ email: emails.worker1, password: testPassword });
  await worker2Agent.post('/api/auth/login').send({ email: emails.worker2, password: testPassword });
  await citizen1Agent.post('/api/auth/login').send({ email: emails.citizen1, password: testPassword });
  await citizen2Agent.post('/api/auth/login').send({ email: emails.citizen2, password: testPassword });
});

afterAll(async () => {
  if (createdComplaintIds.length > 0) {
    const attachments = await prisma.attachment.findMany({
      where: { complaintId: { in: createdComplaintIds } },
      select: { filePath: true },
    });
    for (const a of attachments) {
      uploadedFilesToClean.push(path.resolve(process.cwd(), 'uploads', a.filePath));
    }
    await prisma.complaint.deleteMany({ where: { id: { in: createdComplaintIds } } });
  }
  await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
  for (const fp of uploadedFilesToClean) {
    try {
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    } catch {
      // ignore
    }
  }
  await prisma.$disconnect();
});

describe('Phases 2-6: Full Status Flow, Permissions, Deadlines, Overdue Alerts & Auto-Close', () => {
  let complaintId = '';

  it('allows citizen1 to file a complaint with a BEFORE photo and blocks worker/admin from filing', async () => {
    const workerCreate = await worker1Agent.post('/api/complaints').send({
      title: 'Should fail',
      description: 'Worker should not create complaints.',
      category: ComplaintCategory.ROADS,
      area: 'Central',
      address: 'Main Road',
      latitude: 11.01,
      longitude: 76.96,
    });
    expect(workerCreate.status).toBe(403);

    const res = await citizen1Agent
      .post('/api/complaints')
      .field('title', 'Workflow Test Pothole')
      .field('description', 'Large pothole obstructing main residential lane entrance.')
      .field('category', ComplaintCategory.ROADS)
      .field('area', 'Test Ward')
      .field('address', '12 Test Street')
      .field('latitude', '11.0168')
      .field('longitude', '76.9674')
      .attach('photos', TINY_PNG, { filename: 'before.png', contentType: 'image/png' });

    expect(res.status).toBe(201);
    complaintId = res.body.complaint.id;
    createdComplaintIds.push(complaintId);

    expect(res.body.complaint.status).toBe(ComplaintStatus.SUBMITTED);
    expect(res.body.complaint.attachments).toHaveLength(1);
    expect(res.body.complaint.attachments[0].type).toBe('BEFORE');
    expect(res.body.complaint.statusHistory).toHaveLength(1);
  });

  it('isolates complaint access across citizens and unassigned workers', async () => {
    expect((await citizen2Agent.get(`/api/complaints/${complaintId}`)).status).toBe(403);
    expect((await worker1Agent.get(`/api/complaints/${complaintId}`)).status).toBe(403);
    expect((await citizen1Agent.get(`/api/complaints/${complaintId}`)).status).toBe(200);
    expect((await adminAgent.get(`/api/complaints/${complaintId}`)).status).toBe(200);
  });

  it('blocks illegal status jumps (assign/start/resolve/close before verification)', async () => {
    expect(
      (await adminAgent.post(`/api/complaints/${complaintId}/assign`).send({ workerId: worker1Id })).status
    ).toBe(409);
    expect((await worker1Agent.post(`/api/complaints/${complaintId}/start`).send({})).status).toBe(403);
    expect((await citizen1Agent.post(`/api/complaints/${complaintId}/close`).send({})).status).toBe(409);
    expect(
      (await citizen1Agent.post(`/api/complaints/${complaintId}/verify`).send({ priority: Priority.HIGH })).status
    ).toBe(403);
  });

  it('verifies SUBMITTED -> VERIFIED with HIGH priority and sets 24h SLA deadline', async () => {
    const res = await adminAgent
      .post(`/api/complaints/${complaintId}/verify`)
      .send({ priority: Priority.HIGH, note: 'Verified urgent road hazard.' });

    expect(res.status).toBe(200);
    expect(res.body.complaint.status).toBe(ComplaintStatus.VERIFIED);
    expect(res.body.complaint.priority).toBe(Priority.HIGH);

    const verifiedAt = new Date(res.body.complaint.verifiedAt).getTime();
    const dueAt = new Date(res.body.complaint.dueAt).getTime();
    expect(Math.round((dueAt - verifiedAt) / HOUR_MS)).toBe(SLA_HOURS.HIGH);
  });

  it('assigns VERIFIED -> ASSIGNED, supports reassignment, and isolates worker permissions', async () => {
    const assignRes = await adminAgent
      .post(`/api/complaints/${complaintId}/assign`)
      .send({ workerId: worker1Id });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.complaint.status).toBe(ComplaintStatus.ASSIGNED);
    expect(assignRes.body.complaint.assignedWorkerId).toBe(worker1Id);

    // Worker2 cannot view or start Worker1's task
    expect((await worker2Agent.get(`/api/complaints/${complaintId}`)).status).toBe(403);
    expect((await worker2Agent.post(`/api/complaints/${complaintId}/start`).send({})).status).toBe(403);

    // Reassign to worker2
    const reassignRes = await adminAgent
      .post(`/api/complaints/${complaintId}/assign`)
      .send({ workerId: worker2Id, note: 'Reassigned to closer crew.' });
    expect(reassignRes.status).toBe(200);
    expect(reassignRes.body.complaint.assignedWorkerId).toBe(worker2Id);

    // Reassign back to worker1 for rest of flow
    await adminAgent.post(`/api/complaints/${complaintId}/assign`).send({ workerId: worker1Id });
  });

  it('starts ASSIGNED -> IN_PROGRESS and blocks RESOLVED without AFTER photo', async () => {
    const startRes = await worker1Agent
      .post(`/api/complaints/${complaintId}/start`)
      .send({ note: 'Crew on site.' });
    expect(startRes.status).toBe(200);
    expect(startRes.body.complaint.status).toBe(ComplaintStatus.IN_PROGRESS);

    // Blocked without AFTER photo
    const resolveNoPhoto = await worker1Agent
      .post(`/api/complaints/${complaintId}/resolve`)
      .send({ note: 'Fixed.' });
    expect(resolveNoPhoto.status).toBe(400);
    expect(resolveNoPhoto.body.error.code).toBe('AFTER_PHOTO_REQUIRED');

    // Upload AFTER photo as assigned worker
    const uploadRes = await worker1Agent
      .post(`/api/complaints/${complaintId}/attachments`)
      .attach('photos', TINY_PNG, { filename: 'after.png', contentType: 'image/png' });
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.attachments[0].type).toBe('AFTER');

    // Now resolve succeeds
    const resolveRes = await worker1Agent
      .post(`/api/complaints/${complaintId}/resolve`)
      .send({ note: 'Pothole patched and compacted.' });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.complaint.status).toBe(ComplaintStatus.RESOLVED);
  });

  it('requires reason to reopen, resets SLA deadline, and closes cleanly after re-resolution', async () => {
    const missingReason = await citizen1Agent
      .post(`/api/complaints/${complaintId}/reopen`)
      .send({ reason: 'No' });
    expect(missingReason.status).toBe(400);

    // Other citizen cannot reopen
    const otherReopen = await citizen2Agent
      .post(`/api/complaints/${complaintId}/reopen`)
      .send({ reason: 'Not my complaint.' });
    expect(otherReopen.status).toBe(403);

    const reopenRes = await citizen1Agent
      .post(`/api/complaints/${complaintId}/reopen`)
      .send({ reason: 'Patch settled unevenly after rain.' });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.complaint.status).toBe(ComplaintStatus.REOPENED);
    expect(reopenRes.body.complaint.reopenCount).toBe(1);

    const reopenedAt = new Date(reopenRes.body.complaint.reopenedAt).getTime();
    const newDueAt = new Date(reopenRes.body.complaint.dueAt).getTime();
    expect(Math.round((newDueAt - reopenedAt) / HOUR_MS)).toBe(SLA_HOURS.HIGH);

    // Reassign -> start -> resolve -> close
    await adminAgent.post(`/api/complaints/${complaintId}/assign`).send({ workerId: worker1Id });
    await worker1Agent.post(`/api/complaints/${complaintId}/start`).send({});
    await worker1Agent.post(`/api/complaints/${complaintId}/resolve`).send({});
    const closeRes = await citizen1Agent
      .post(`/api/complaints/${complaintId}/close`)
      .send({ note: 'Verified repaired.' });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.complaint.status).toBe(ComplaintStatus.CLOSED);
  });

  it('requires reason on reject and blocks rejecting non-SUBMITTED/VERIFIED complaints', async () => {
    const rejectClosed = await adminAgent
      .post(`/api/complaints/${complaintId}/reject`)
      .send({ reason: 'Cannot reject closed complaint.' });
    expect(rejectClosed.status).toBe(409);

    const created = await citizen1Agent.post('/api/complaints').send({
      title: 'Test Reject Flow',
      description: 'Submitted solely to test admin rejection reason requirement.',
      category: ComplaintCategory.OTHER,
      area: 'Test Ward',
      address: '99 Test Road',
      latitude: 11.02,
      longitude: 76.97,
    });
    const rejectId = created.body.complaint.id;
    createdComplaintIds.push(rejectId);

    expect(
      (await adminAgent.post(`/api/complaints/${rejectId}/reject`).send({ reason: 'x' })).status
    ).toBe(400);

    const okReject = await adminAgent
      .post(`/api/complaints/${rejectId}/reject`)
      .send({ reason: 'Duplicate of existing open ticket.' });
    expect(okReject.status).toBe(200);
    expect(okReject.body.complaint.status).toBe(ComplaintStatus.REJECTED);
  });

  it('alerts admin ONCE for overdue open complaint and auto-closes RESOLVED complaints after 7 days', async () => {
    // Create an overdue open complaint
    const overdueRes = await citizen1Agent.post('/api/complaints').send({
      title: 'Overdue Scheduler Test',
      description: 'Testing single overdue alert emission per deadline cycle.',
      category: ComplaintCategory.WATER,
      area: 'Test Ward',
      address: '55 Test Ave',
      latitude: 11.01,
      longitude: 76.95,
    });
    const overdueId = overdueRes.body.complaint.id;
    createdComplaintIds.push(overdueId);

    await prisma.complaint.update({
      where: { id: overdueId },
      data: {
        status: ComplaintStatus.IN_PROGRESS,
        priority: Priority.HIGH,
        assignedWorkerId: worker1Id,
        verifiedAt: new Date(Date.now() - 30 * HOUR_MS),
        dueAt: new Date(Date.now() - 2 * HOUR_MS),
        overdueAlertSentAt: null,
      },
    });

    // Create a RESOLVED complaint older than 7 days
    const autoCloseRes = await citizen1Agent.post('/api/complaints').send({
      title: 'Auto Close Scheduler Test',
      description: 'Testing automatic closure 7 days after resolution.',
      category: ComplaintCategory.PARKS,
      area: 'Test Ward',
      address: '12 Park Lane',
      latitude: 11.02,
      longitude: 76.98,
    });
    const autoCloseId = autoCloseRes.body.complaint.id;
    createdComplaintIds.push(autoCloseId);

    await prisma.complaint.update({
      where: { id: autoCloseId },
      data: {
        status: ComplaintStatus.RESOLVED,
        priority: Priority.LOW,
        resolvedAt: new Date(Date.now() - 8 * DAY_MS),
      },
    });

    const firstRun = await runScheduledMaintenance();
    expect(firstRun.overdueAlertedCount).toBeGreaterThanOrEqual(1);
    expect(firstRun.autoClosedCount).toBeGreaterThanOrEqual(1);

    const overdueAfter = await prisma.complaint.findUnique({ where: { id: overdueId } });
    expect(overdueAfter?.overdueAlertSentAt).not.toBeNull();

    const autoClosedAfter = await prisma.complaint.findUnique({ where: { id: autoCloseId } });
    expect(autoClosedAfter?.status).toBe(ComplaintStatus.CLOSED);

    // Running again should NOT emit duplicate overdue alerts for the same complaint
    const secondRunOverdueAlerts = await prisma.notification.count({
      where: { complaintId: overdueId, type: 'OVERDUE' },
    });
    await runScheduledMaintenance();
    const afterSecondRun = await prisma.notification.count({
      where: { complaintId: overdueId, type: 'OVERDUE' },
    });
    expect(afterSecondRun).toBe(secondRunOverdueAlerts);
  });

  it('restricts analytics endpoint to ADMIN only', async () => {
    expect((await citizen1Agent.get('/api/analytics')).status).toBe(403);
    expect((await worker1Agent.get('/api/analytics')).status).toBe(403);
    const adminAnalytics = await adminAgent.get('/api/analytics');
    expect(adminAnalytics.status).toBe(200);
    expect(adminAnalytics.body.summary).toHaveProperty('onTimeRate');
    expect(adminAnalytics.body.summary).toHaveProperty('reopenRate');
    expect(adminAnalytics.body.summary).toHaveProperty('avgResolutionHours');
  });
});
