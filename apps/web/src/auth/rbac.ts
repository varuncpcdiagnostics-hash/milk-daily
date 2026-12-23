import { cookies } from 'next/headers';
import type { ActorRoleCode, AuthUser, PermissionCode } from '@milk/contracts';
import { prisma } from '@milk/db';
import { getServerEnv } from '@/env';
import { AppError } from '@/http/responses';
import { ACCESS_COOKIE_NAME } from './cookies';
import { verifyAccessToken } from './crypto';

export interface AuthContext {
  user: AuthUser;
  sessionId: string;
  viaCookie: boolean;
  roleHubPermissions: Array<{
    roleCode: ActorRoleCode;
    hubId: string | null;
    permissions: Set<PermissionCode>;
  }>;
}

function assertCsrfForCookieMutation(req: Request, viaCookie: boolean) {
  if (!viaCookie) return;
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;

  const origin = req.headers.get('origin');
  const appBase = getServerEnv().APP_BASE_URL;
  if (origin) {
    const expectedOrigin = new URL(appBase).origin;
    const forwardedHost = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
    const sameHostOrigin = forwardedHost ? `https://${forwardedHost}` : null;
    if (origin !== expectedOrigin && origin !== sameHostOrigin) {
      throw new AppError(403, 'CSRF_ORIGIN_MISMATCH', 'error.forbidden', 'Cross-origin cookie write blocked');
    }
  }
}

export async function getAuthContextOptional(req: Request): Promise<AuthContext | null> {
  let token: string | null = null;
  let viaCookie = false;

  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    try {
      const cookieStore = await cookies();
      token = cookieStore.get(ACCESS_COOKIE_NAME)?.value ?? null;
      if (token) viaCookie = true;
    } catch {
      // cookies() unavailable in non-Next unit invocation without header
      const rawCookie = req.headers.get('cookie') ?? '';
      const match = rawCookie.match(new RegExp(`(?:^|;\\s*)${ACCESS_COOKIE_NAME}=([^;]+)`));
      if (match?.[1]) {
        token = decodeURIComponent(match[1]);
        viaCookie = true;
      }
    }
  }

  if (!token) return null;

  assertCsrfForCookieMutation(req, viaCookie);

  const payload = verifyAccessToken(token);
  if (!payload) {
    throw new AppError(401, 'INVALID_TOKEN', 'error.unauthorized');
  }

  const session = await prisma.session.findUnique({
    where: { id: payload.sid },
    include: {
      user: {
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
      },
    },
  });

  if (!session || session.revokedAt || session.expiresAt <= new Date()) {
    throw new AppError(401, 'SESSION_EXPIRED', 'error.unauthorized');
  }

  if (session.user.status !== 'ACTIVE') {
    throw new AppError(403, 'ACCOUNT_INACTIVE', 'error.forbidden');
  }

  const permissionSet = new Set<PermissionCode>();
  const roleHubPermissions = session.user.userRoles.map((ur) => {
    const perms = new Set<PermissionCode>();
    for (const rp of ur.role.rolePermissions) {
      const code = rp.permission.code as PermissionCode;
      perms.add(code);
      permissionSet.add(code);
    }
    return {
      roleCode: ur.role.code as ActorRoleCode,
      hubId: ur.hubId,
      permissions: perms,
    };
  });

  return {
    sessionId: session.id,
    viaCookie,
    roleHubPermissions,
    user: {
      id: session.user.id,
      orgId: session.user.orgId,
      phoneE164: session.user.phoneE164,
      email: session.user.email,
      name: session.user.name,
      status: session.user.status,
      locale: session.user.locale,
      customerId: session.user.customer?.id ?? null,
      permissions: Array.from(permissionSet),
      roles: session.user.userRoles.map((ur) => ({
        roleCode: ur.role.code as ActorRoleCode,
        roleName: ur.role.name,
        hubId: ur.hubId,
        hubName: ur.hub?.name ?? null,
      })),
    },
  };
}

export async function requireAuth(req: Request): Promise<AuthContext> {
  const ctx = await getAuthContextOptional(req);
  if (!ctx) {
    throw new AppError(401, 'UNAUTHORIZED', 'error.unauthorized');
  }
  return ctx;
}

export function hasPermission(
  ctx: AuthContext,
  permission: PermissionCode,
  targetHubId?: string | null
): boolean {
  if (!targetHubId) {
    return ctx.user.permissions.includes(permission);
  }
  return ctx.roleHubPermissions.some(
    (entry) =>
      entry.permissions.has(permission) && (entry.hubId === null || entry.hubId === targetHubId)
  );
}

export function requirePermission(
  ctx: AuthContext,
  permission: PermissionCode,
  targetHubId?: string | null
): void {
  if (!hasPermission(ctx, permission, targetHubId)) {
    throw new AppError(403, 'FORBIDDEN', 'error.forbidden', undefined, {
      requiredPermission: permission,
      ...(targetHubId ? { hubId: targetHubId } : {}),
    });
  }
}

export function requireAnyRole(ctx: AuthContext, allowedRoles: ActorRoleCode[]): void {
  const hasRole = ctx.user.roles.some((r) => allowedRoles.includes(r.roleCode));
  if (!hasRole) {
    throw new AppError(403, 'FORBIDDEN_ROLE', 'error.forbidden');
  }
}
