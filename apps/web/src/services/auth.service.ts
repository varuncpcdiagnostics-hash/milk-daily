import type {
  ActorRoleCode,
  AuthSessionResponse,
  AuthUser,
  OtpRequestInput,
  OtpRequestResponse,
  OtpVerifyInput,
  PermissionCode,
  StaffLoginInput,
  UpdateProfileInput,
} from '@milk/contracts';
import { AppError } from '@/http/responses';
import {
  generateOpaqueToken,
  sha256Hex,
  signAccessToken,
  verifyPassword,
} from '@/auth/crypto';
import { dispatchOtp } from '@/providers/otp';
import {
  consumeOtpChallenge,
  countRecentOtpChallenges,
  createOtpChallenge,
  createSessionRecord,
  findActiveOrganization,
  findOrCreateCustomerByPhone,
  findOtpChallengeById,
  findUserForStaffLogin,
  findUserWithRolesById,
  incrementOtpAttempt,
  revokeSessionById,
  rotateSessionRecord,
  updateUserProfile,
} from '@/repositories/auth.repo';

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RATE_WINDOW_MS = 10 * 60 * 1000;
const OTP_MAX_PER_WINDOW = 5;
const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function mapUserToAuthDto(user: NonNullable<Awaited<ReturnType<typeof findUserWithRolesById>>>): AuthUser {
  const permissionSet = new Set<PermissionCode>();
  for (const ur of user.userRoles) {
    for (const rp of ur.role.rolePermissions) {
      permissionSet.add(rp.permission.code as PermissionCode);
    }
  }

  return {
    id: user.id,
    orgId: user.orgId,
    phoneE164: user.phoneE164,
    email: user.email,
    name: user.name,
    status: user.status,
    locale: user.locale,
    customerId: user.customer?.id ?? null,
    permissions: Array.from(permissionSet),
    roles: user.userRoles.map((ur) => ({
      roleCode: ur.role.code as ActorRoleCode,
      roleName: ur.role.name,
      hubId: ur.hubId,
      hubName: ur.hub?.name ?? null,
    })),
  };
}

async function issueSessionForUser(userId: string, deviceId?: string): Promise<AuthSessionResponse & { refreshExpiresAt: Date }> {
  const userRecord = await findUserWithRolesById(userId);
  if (!userRecord) {
    throw new AppError(404, 'USER_NOT_FOUND', 'error.notFound');
  }
  if (userRecord.status !== 'ACTIVE') {
    throw new AppError(403, 'ACCOUNT_INACTIVE', 'error.forbidden');
  }

  const refreshToken = generateOpaqueToken(32);
  const refreshExpiresAt = new Date(Date.now() + REFRESH_TTL_MS);
  const session = await createSessionRecord({
    userId: userRecord.id,
    refreshHash: sha256Hex(refreshToken),
    expiresAt: refreshExpiresAt,
    deviceId: deviceId ?? null,
  });

  const { token: accessToken, expiresAt: accessExpiresAt } = signAccessToken(
    {
      sub: userRecord.id,
      orgId: userRecord.orgId,
      sid: session.id,
    },
    ACCESS_TTL_SECONDS
  );

  return {
    user: mapUserToAuthDto(userRecord),
    accessToken,
    refreshToken,
    expiresAt: accessExpiresAt.toISOString(),
    refreshExpiresAt,
  };
}

export async function requestCustomerOtp(input: OtpRequestInput): Promise<OtpRequestResponse> {
  const since = new Date(Date.now() - OTP_RATE_WINDOW_MS);
  const recentCount = await countRecentOtpChallenges(input.phone, since);
  if (recentCount >= OTP_MAX_PER_WINDOW) {
    throw new AppError(429, 'OTP_RATE_LIMITED', 'error.rateLimit');
  }

  const dispatched = await dispatchOtp({
    phoneE164: input.phone,
    purpose: input.purpose,
    locale: input.locale,
  });

  const expiresAt = new Date(Date.now() + OTP_TTL_MS);
  const challenge = await createOtpChallenge({
    phoneE164: input.phone,
    purpose: input.purpose,
    codeHash: sha256Hex(`${input.phone}:${input.purpose}:${dispatched.code}`),
    expiresAt,
  });

  return {
    challengeId: challenge.id,
    expiresAt: expiresAt.toISOString(),
    deliveryChannel: dispatched.channel,
    ...(dispatched.mockHint ? { mockHint: dispatched.mockHint } : {}),
  };
}

export async function verifyCustomerOtp(input: OtpVerifyInput) {
  const challenge = await findOtpChallengeById(input.challengeId);
  if (!challenge || challenge.consumedAt || challenge.expiresAt <= new Date()) {
    throw new AppError(400, 'OTP_INVALID_OR_EXPIRED', 'error.unauthorized');
  }

  if (challenge.attemptCount >= OTP_MAX_ATTEMPTS) {
    throw new AppError(429, 'OTP_ATTEMPTS_EXCEEDED', 'error.rateLimit');
  }

  const expectedHash = sha256Hex(`${challenge.phoneE164}:${challenge.purpose}:${input.code}`);
  if (expectedHash !== challenge.codeHash) {
    await incrementOtpAttempt(challenge.id);
    throw new AppError(401, 'OTP_CODE_MISMATCH', 'error.unauthorized');
  }

  const consumed = await consumeOtpChallenge(challenge.id);
  if (consumed.count !== 1) {
    throw new AppError(409, 'OTP_ALREADY_CONSUMED', 'error.conflict');
  }

  const org = await findActiveOrganization();
  if (!org) {
    throw new AppError(500, 'ORG_NOT_CONFIGURED', 'error.generic');
  }

  const userId = await findOrCreateCustomerByPhone({
    orgId: org.id,
    phoneE164: challenge.phoneE164,
    name: input.name,
    locale: input.locale,
  });

  return issueSessionForUser(userId, input.deviceId);
}

export async function loginStaff(input: StaffLoginInput) {
  const user = await findUserForStaffLogin(input.identifier);
  if (!user || !verifyPassword(input.password, user.passwordHash)) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'error.unauthorized');
  }

  const isStaff = user.userRoles.some((ur) => ur.role.code !== 'CUSTOMER');
  if (!isStaff) {
    throw new AppError(403, 'STAFF_ROLE_REQUIRED', 'error.forbidden');
  }

  if (user.status !== 'ACTIVE') {
    throw new AppError(403, 'ACCOUNT_INACTIVE', 'error.forbidden');
  }

  return issueSessionForUser(user.id, input.deviceId);
}

export async function refreshAuthSession(refreshToken: string) {
  const newRefreshToken = generateOpaqueToken(32);
  const newRefreshExpiresAt = new Date(Date.now() + REFRESH_TTL_MS);

  const rotated = await rotateSessionRecord(
    sha256Hex(refreshToken),
    sha256Hex(newRefreshToken),
    newRefreshExpiresAt
  );

  if (!rotated) {
    throw new AppError(401, 'REFRESH_TOKEN_INVALID', 'error.unauthorized');
  }

  const userRecord = await findUserWithRolesById(rotated.userId);
  if (!userRecord || userRecord.status !== 'ACTIVE') {
    throw new AppError(403, 'ACCOUNT_INACTIVE', 'error.forbidden');
  }

  const { token: accessToken, expiresAt: accessExpiresAt } = signAccessToken(
    {
      sub: userRecord.id,
      orgId: userRecord.orgId,
      sid: rotated.id,
    },
    ACCESS_TTL_SECONDS
  );

  return {
    user: mapUserToAuthDto(userRecord),
    accessToken,
    refreshToken: newRefreshToken,
    expiresAt: accessExpiresAt.toISOString(),
    refreshExpiresAt: newRefreshExpiresAt,
  };
}

export async function logoutSession(sessionId: string) {
  await revokeSessionById(sessionId);
  return { loggedOut: true };
}

export async function updateMyProfile(userId: string, input: UpdateProfileInput): Promise<AuthUser> {
  await updateUserProfile(userId, input);
  const updated = await findUserWithRolesById(userId);
  if (!updated) {
    throw new AppError(404, 'USER_NOT_FOUND', 'error.notFound');
  }
  return mapUserToAuthDto(updated);
}
