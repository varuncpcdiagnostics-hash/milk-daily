import { afterAll, describe, expect, it } from 'vitest';
import { prisma } from '@milk/db';
import { GET as healthGet } from '../../apps/web/app/api/v1/health/route';
import { POST as otpRequestPost } from '../../apps/web/app/api/v1/auth/otp/request/route';
import { POST as otpVerifyPost } from '../../apps/web/app/api/v1/auth/otp/verify/route';
import { POST as staffLoginPost } from '../../apps/web/app/api/v1/auth/staff/login/route';
import { POST as refreshPost } from '../../apps/web/app/api/v1/auth/refresh/route';
import { GET as meGet } from '../../apps/web/app/api/v1/me/route';
import { GET as serviceabilityGet } from '../../apps/web/app/api/v1/serviceability/route';
import { GET as productsGet } from '../../apps/web/app/api/v1/products/route';
import { GET as adminUsersGet, POST as adminUsersPost } from '../../apps/web/app/api/v1/admin/users/route';
import { GET as auditLogsGet } from '../../apps/web/app/api/v1/admin/audit-logs/route';
import { POST as serviceAreasPost } from '../../apps/web/app/api/v1/admin/service-areas/route';

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Phase 1 Postgres, Seed, Auth & RBAC integration', () => {
  it('verifies DB health and seeded Chennai service areas & localized catalogue', async () => {
    const healthRes = await healthGet(new Request('http://localhost:3000/api/v1/health'));
    expect(healthRes.status).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.data.database).toBe('connected');

    const svcRes = await serviceabilityGet(
      new Request('http://localhost:3000/api/v1/serviceability?pin=600024')
    );
    expect(svcRes.status).toBe(200);
    const svcJson = await svcRes.json();
    expect(svcJson.data.serviceable).toBe(true);
    expect(svcJson.data.serviceAreaName).toBe('Kodambakkam');

    const prodTa = await productsGet(new Request('http://localhost:3000/api/v1/products?locale=ta'));
    const prodMl = await productsGet(new Request('http://localhost:3000/api/v1/products?locale=ml'));
    const taJson = await prodTa.json();
    const mlJson = await prodMl.json();
    expect(taJson.data.length).toBe(10);
    expect(mlJson.data.length).toBe(10);
    expect(taJson.data[0].localeUsed).toBe('ta');
    expect(mlJson.data[0].localeUsed).toBe('ml');
  });

  it('authenticates customer via mock OTP and blocks customer from admin routes (403)', async () => {
    const reqOtp = await otpRequestPost(
      new Request('http://localhost:3000/api/v1/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '+919000000101', purpose: 'CUSTOMER_LOGIN', locale: 'en' }),
      })
    );
    expect(reqOtp.status).toBe(200);
    const otpBody = await reqOtp.json();
    expect(otpBody.data.mockHint).toBe('123456');

    const verifyRes = await otpVerifyPost(
      new Request('http://localhost:3000/api/v1/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: otpBody.data.challengeId, code: '123456' }),
      })
    );
    expect(verifyRes.status).toBe(200);
    const session = await verifyRes.json();
    const customerToken = session.data.accessToken as string;

    const meRes = await meGet(
      new Request('http://localhost:3000/api/v1/me', {
        headers: { Authorization: `Bearer ${customerToken}` },
      })
    );
    expect(meRes.status).toBe(200);

    const adminRes = await adminUsersGet(
      new Request('http://localhost:3000/api/v1/admin/users', {
        headers: { Authorization: `Bearer ${customerToken}` },
      })
    );
    expect(adminRes.status).toBe(403);
  });

  it('enforces RBAC: warehouse cannot read users or audit logs; owner can; refresh rotates token', async () => {
    // Unauthenticated request -> 401
    const unauth = await adminUsersGet(new Request('http://localhost:3000/api/v1/admin/users'));
    expect(unauth.status).toBe(401);

    // Warehouse staff login
    const whLogin = await staffLoginPost(
      new Request('http://localhost:3000/api/v1/auth/staff/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: 'warehouse@pilot.example', password: 'PilotDev!2026' }),
      })
    );
    expect(whLogin.status).toBe(200);
    const whSession = await whLogin.json();

    const whUsers = await adminUsersGet(
      new Request('http://localhost:3000/api/v1/admin/users', {
        headers: { Authorization: `Bearer ${whSession.data.accessToken}` },
      })
    );
    expect(whUsers.status).toBe(403);

    const whAudit = await auditLogsGet(
      new Request('http://localhost:3000/api/v1/admin/audit-logs', {
        headers: { Authorization: `Bearer ${whSession.data.accessToken}` },
      })
    );
    expect(whAudit.status).toBe(403);

    // Operations admin cannot read audit logs or create service area without owner audit permission
    const opsLogin = await staffLoginPost(
      new Request('http://localhost:3000/api/v1/auth/staff/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: 'ops@pilot.example', password: 'PilotDev!2026' }),
      })
    );
    const opsSession = await opsLogin.json();

    const opsAudit = await auditLogsGet(
      new Request('http://localhost:3000/api/v1/admin/audit-logs', {
        headers: { Authorization: `Bearer ${opsSession.data.accessToken}` },
      })
    );
    expect(opsAudit.status).toBe(403);

    // Ops admin cannot assign OWNER_SUPER_ADMIN
    const hubs = await prisma.warehouse.findFirstOrThrow();
    const escalateRes = await adminUsersPost(
      new Request('http://localhost:3000/api/v1/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${opsSession.data.accessToken}`,
        },
        body: JSON.stringify({
          phoneE164: '+919000000888',
          name: 'Blocked Escalation',
          roleCode: 'OWNER_SUPER_ADMIN',
          reason: 'Should fail RBAC',
        }),
      })
    );
    expect(escalateRes.status).toBe(403);

    // Owner can read users, audit logs, and rotate refresh token
    const ownerLogin = await staffLoginPost(
      new Request('http://localhost:3000/api/v1/auth/staff/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: 'owner@pilot.example', password: 'PilotDev!2026' }),
      })
    );
    expect(ownerLogin.status).toBe(200);
    const ownerSession = await ownerLogin.json();

    const ownerUsers = await adminUsersGet(
      new Request('http://localhost:3000/api/v1/admin/users', {
        headers: { Authorization: `Bearer ${ownerSession.data.accessToken}` },
      })
    );
    expect(ownerUsers.status).toBe(200);

    // Ops admin CAN create service area in valid hub, and owner sees audit log
    const createArea = await serviceAreasPost(
      new Request('http://localhost:3000/api/v1/admin/service-areas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${opsSession.data.accessToken}`,
        },
        body: JSON.stringify({
          hubId: hubs.id,
          name: 'Adyar Test Zone',
          pin: '600020',
          cutoffLocal: '21:00',
          deliveryWindow: '05:30-07:30',
          reason: 'Integration test zone',
        }),
      })
    );
    expect(createArea.status).toBe(201);
    const createdAreaJson = await createArea.json();
    await prisma.serviceArea.delete({ where: { id: createdAreaJson.data.id } });

    const ownerAudit = await auditLogsGet(
      new Request('http://localhost:3000/api/v1/admin/audit-logs', {
        headers: { Authorization: `Bearer ${ownerSession.data.accessToken}` },
      })
    );
    expect(ownerAudit.status).toBe(200);
    const auditJson = await ownerAudit.json();
    expect(auditJson.data.some((l: { action: string }) => l.action === 'service_area.created')).toBe(true);

    // Refresh token rotation
    const rotated = await refreshPost(
      new Request('http://localhost:3000/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: ownerSession.data.refreshToken }),
      })
    );
    expect(rotated.status).toBe(200);
    const rotatedJson = await rotated.json();
    expect(rotatedJson.data.refreshToken).not.toBe(ownerSession.data.refreshToken);

    // Reusing old refresh token must fail (401)
    const reused = await refreshPost(
      new Request('http://localhost:3000/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: ownerSession.data.refreshToken }),
      })
    );
    expect(reused.status).toBe(401);
  });
});
