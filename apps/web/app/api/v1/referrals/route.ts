import { z } from 'zod';
import { prisma } from '@milk/db';
import { requireAuth } from '@/auth/rbac';
import { AppError, getRequestId, handleApiError, ok } from '@/http/responses';

const applyReferralSchema = z.object({
  code: z.string().trim().min(3).max(40),
});

export async function GET(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) return ok({ referralCode: null, referrals: [] }, { requestId });

    const customer = await prisma.customer.findUniqueOrThrow({ where: { id: ctx.user.customerId } });
    const referrals = await prisma.referral.findMany({ where: { referrerId: customer.id } });
    return ok(
      {
        referralCode: customer.customerNo,
        referrals: referrals.map((r) => ({
          id: r.id,
          status: r.status,
          rewardPaise: r.rewardPaise.toString(10),
        })),
      },
      { requestId }
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = getRequestId(req);
  try {
    const ctx = await requireAuth(req);
    if (!ctx.user.customerId) throw new AppError(403, 'CUSTOMER_REQUIRED', 'error.forbidden');
    const body = applyReferralSchema.parse(await req.json());

    const referrer = await prisma.customer.findUnique({
      where: { orgId_customerNo: { orgId: ctx.user.orgId, customerNo: body.code.toUpperCase() } },
    });
    if (!referrer) throw new AppError(404, 'REFERRAL_CODE_INVALID', 'error.notFound');
    if (referrer.id === ctx.user.customerId) {
      throw new AppError(422, 'SELF_REFERRAL_BLOCKED', 'error.validation');
    }

    const referral = await prisma.referral.create({
      data: {
        orgId: ctx.user.orgId,
        referrerId: referrer.id,
        referredId: ctx.user.customerId,
        code: body.code.toUpperCase(),
        status: 'APPLIED',
        rewardPaise: 5000n,
      },
    });

    return ok({ id: referral.id, status: referral.status }, { status: 201, requestId });
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
