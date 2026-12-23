import { createHmac, timingSafeEqual } from 'node:crypto';
import { toIstBusinessDate } from '@milk/domain';

export function verifyJobSignature(payload: string, signatureHex: string, secret: string): boolean {
  const expected = createHmac('sha256', secret).update(payload).digest();
  const provided = Buffer.from(signatureHex, 'hex');
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

async function main() {
  const cmd = process.argv[2] ?? 'health';
  const serviceDate = toIstBusinessDate(new Date());
  console.log(JSON.stringify({ job: cmd, serviceDate, status: 'ready', phase: 'phase-1' }));
}

if (process.argv[1]?.endsWith('runner.ts')) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
