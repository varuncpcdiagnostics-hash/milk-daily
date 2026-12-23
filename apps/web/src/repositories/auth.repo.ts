import { prisma, type Locale, type OtpPurpose } from '@milk/db';

export async function findActiveOrganization() {
  return prisma.organization.findFirst({
    where: { status: 'ACTIVE' },
    orderBy: { createdAt: 'asc' },
  });
}

export async function countRecentOtpChallenges(phoneE164: string, since: Date) {
  return prisma.otpChallenge.count({
    where: {
      phoneE164,
      createdAt: { gte: since },
    },
  });
}

export async function createOtpChallenge(data: {
  phoneE164: string;
  purpose: OtpPurpose;
  codeHash: string;
  expiresAt: Date;
}) {
  return prisma.otpChallenge.create({ data });
}

export async function findOtpChallengeById(id: string) {
  return prisma.otpChallenge.findUnique({ where: { id } });
}

export async function incrementOtpAttempt(id: string) {
  return prisma.otpChallenge.update({
    where: { id },
    data: { attemptCount: { increment: 1 } },
  });
}

export async function consumeOtpChallenge(id: string) {
  return prisma.otpChallenge.updateMany({
    where: { id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
}

export async function findUserWithRolesById(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    include: {
      customer: { select: { id: true } },
      userRoles: {
        include: {
          hub: { select: { id: true, name: true } },
          role: {
            include: {
              rolePermissions: {
                include: { permission: { select: { code: true } } },
              },
            },
          },
        },
      },
    },
  });
}

export async function findUserForStaffLogin(identifier: string) {
  const normalized = identifier.trim().toLowerCase();
  return prisma.user.findFirst({
    where: {
      OR: [
        { staffCode: normalized },
        { email: normalized },
        { phoneE164: identifier.trim() },
      ],
    },
    include: {
      customer: { select: { id: true } },
      userRoles: {
        include: {
          hub: { select: { id: true, name: true } },
          role: {
            include: {
              rolePermissions: {
                include: { permission: { select: { code: true } } },
              },
            },
          },
        },
      },
    },
  });
}

export async function findOrCreateCustomerByPhone(params: {
  orgId: string;
  phoneE164: string;
  name?: string;
  locale?: Locale;
}) {
  return prisma.$transaction(async (tx) => {
    let user = await tx.user.findUnique({ where: { phoneE164: params.phoneE164 } });
    if (!user) {
      user = await tx.user.create({
        data: {
          orgId: params.orgId,
          phoneE164: params.phoneE164,
          name: params.name ?? null,
          locale: params.locale ?? 'en',
          status: 'ACTIVE',
        },
      });
      await tx.preference.create({
        data: {
          userId: user.id,
          locale: params.locale ?? 'en',
          marketingOptIn: false,
          pushOptIn: true,
        },
      });
    }

    const customerRole = await tx.role.findUnique({
      where: { orgId_code: { orgId: params.orgId, code: 'CUSTOMER' } },
    });
    if (customerRole) {
      const existingRole = await tx.userRole.findFirst({
        where: { userId: user.id, roleId: customerRole.id, hubId: null },
      });
      if (!existingRole) {
        await tx.userRole.create({
          data: { userId: user.id, roleId: customerRole.id, hubId: null },
        });
      }
    }

    const existingCustomer = await tx.customer.findUnique({ where: { userId: user.id } });
    if (!existingCustomer) {
      const suffix = user.id.slice(0, 8).toUpperCase();
      await tx.customer.create({
        data: {
          orgId: params.orgId,
          userId: user.id,
          customerNo: `CUST-${suffix}`,
          name: params.name ?? params.phoneE164,
          billingMode: 'PREPAID',
          creditLimitPaise: 0n,
          status: 'ACTIVE',
        },
      });
    }

    return user.id;
  });
}

export async function createSessionRecord(data: {
  userId: string;
  refreshHash: string;
  expiresAt: Date;
  deviceId?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: data.userId },
      data: { lastLoginAt: new Date() },
    });
    return tx.session.create({
      data: {
        userId: data.userId,
        refreshHash: data.refreshHash,
        expiresAt: data.expiresAt,
        deviceId: data.deviceId ?? null,
      },
    });
  });
}

export async function rotateSessionRecord(oldRefreshHash: string, newRefreshHash: string, newExpiresAt: Date) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.session.findUnique({
      where: { refreshHash: oldRefreshHash },
    });
    if (!existing) return null;

    if (existing.revokedAt || existing.expiresAt <= new Date()) {
      // Refresh token reuse or expired: revoke all active sessions for safety
      if (existing.revokedAt) {
        await tx.session.updateMany({
          where: { userId: existing.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return null;
    }

    await tx.session.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    return tx.session.create({
      data: {
        userId: existing.userId,
        refreshHash: newRefreshHash,
        expiresAt: newExpiresAt,
        deviceId: existing.deviceId,
      },
    });
  });
}

export async function revokeSessionById(sessionId: string) {
  return prisma.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function updateUserProfile(
  userId: string,
  input: { name?: string; locale?: Locale; marketingOptIn?: boolean; pushOptIn?: boolean }
) {
  return prisma.$transaction(async (tx) => {
    if (input.name !== undefined || input.locale !== undefined) {
      await tx.user.update({
        where: { id: userId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.locale !== undefined ? { locale: input.locale } : {}),
        },
      });
    }
    if (input.locale !== undefined || input.marketingOptIn !== undefined || input.pushOptIn !== undefined) {
      await tx.preference.upsert({
        where: { userId },
        update: {
          ...(input.locale !== undefined ? { locale: input.locale } : {}),
          ...(input.marketingOptIn !== undefined ? { marketingOptIn: input.marketingOptIn } : {}),
          ...(input.pushOptIn !== undefined ? { pushOptIn: input.pushOptIn } : {}),
        },
        create: {
          userId,
          locale: input.locale ?? 'en',
          marketingOptIn: input.marketingOptIn ?? false,
          pushOptIn: input.pushOptIn ?? true,
        },
      });
    }
  });
}
