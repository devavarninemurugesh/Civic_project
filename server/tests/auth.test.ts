import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import { Role } from '@prisma/client';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { AUTH_COOKIE_NAME } from '../src/lib/auth.js';

const app = createApp();
const runId = Date.now();
const testEmails = {
  citizen: `citizen.${runId}@civicfix-test.local`,
  escalate: `escalate.${runId}@civicfix-test.local`,
};
const testPassword = 'TestUser123!';

afterAll(async () => {
  await prisma.user.deleteMany({
    where: {
      email: {
        in: Object.values(testEmails),
      },
    },
  });
  await prisma.$disconnect();
});

describe('Phase 1: Health, Auth & Role-Based Access', () => {
  it('returns 200 on GET /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('rejects unauthenticated access to /api/auth/me and overview routes', async () => {
    const meRes = await request(app).get('/api/auth/me');
    expect(meRes.status).toBe(401);

    const adminRes = await request(app).get('/api/overview/admin');
    expect(adminRes.status).toBe(401);

    const workerRes = await request(app).get('/api/overview/worker');
    expect(workerRes.status).toBe(401);

    const citizenRes = await request(app).get('/api/overview/citizen');
    expect(citizenRes.status).toBe(401);
  });

  it('validates registration payload with Zod', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: 'short',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.fieldErrors).toHaveProperty('name');
    expect(res.body.error.details.fieldErrors).toHaveProperty('email');
    expect(res.body.error.details.fieldErrors).toHaveProperty('password');
  });

  it('registers a public user as CITIZEN even if role=ADMIN is supplied, sets httpOnly cookie, and hides passwordHash', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test Escalation Attempt',
      email: testEmails.escalate,
      password: testPassword,
      role: 'ADMIN',
    });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe(Role.CITIZEN);
    expect(res.body.user.passwordHash).toBeUndefined();

    const setCookieHeader = res.headers['set-cookie'];
    expect(setCookieHeader).toBeDefined();
    const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
    const authCookie = cookies.find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`));
    expect(authCookie).toBeDefined();
    expect(authCookie?.toLowerCase()).toContain('httponly');
  });

  it('prevents duplicate email registration', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Duplicate User',
      email: testEmails.escalate,
      password: testPassword,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('registers, logs out, logs in as citizen, and enforces RBAC on overview routes', async () => {
    const agent = request.agent(app);

    const registerRes = await agent.post('/api/auth/register').send({
      name: 'Test Citizen',
      email: testEmails.citizen,
      password: testPassword,
      phone: '+91 90000 00001',
    });
    expect(registerRes.status).toBe(201);

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe(testEmails.citizen);

    // Allowed: citizen overview
    const citizenOverview = await agent.get('/api/overview/citizen');
    expect(citizenOverview.status).toBe(200);
    expect(citizenOverview.body.role).toBe(Role.CITIZEN);

    // Forbidden: worker & admin overview
    const workerOverview = await agent.get('/api/overview/worker');
    expect(workerOverview.status).toBe(403);

    const adminOverview = await agent.get('/api/overview/admin');
    expect(adminOverview.status).toBe(403);

    // Logout clears session
    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);

    // Bad password fails
    const badLogin = await agent.post('/api/auth/login').send({
      email: testEmails.citizen,
      password: 'WrongPassword99',
    });
    expect(badLogin.status).toBe(401);

    // Good password succeeds
    const goodLogin = await agent.post('/api/auth/login').send({
      email: testEmails.citizen,
      password: testPassword,
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.user.email).toBe(testEmails.citizen);
  });
});
