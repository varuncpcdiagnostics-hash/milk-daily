import { describe, expect, it } from 'vitest';
import {
  computeLineTotalPaise,
  evaluateSubscriptionDay,
  getNextEligibleServiceDate,
  isServiceDateLocked,
  toIstBusinessDate,
} from '../src';

describe('domain time & cutoff rules', () => {
  it('converts UTC timestamp to Asia/Kolkata business date', () => {
    // 2026-12-23T19:00:00Z is 2026-12-24 00:30 IST
    const utc = new Date('2026-12-23T19:00:00Z');
    expect(toIstBusinessDate(utc)).toBe('2026-12-24');
  });

  it('locks service date at 21:00 IST on D-1', () => {
    // 21:00 IST on 2026-12-23 is 15:30 UTC on 2026-12-23
    const beforeCutoff = new Date('2026-12-23T15:29:59Z');
    const atCutoff = new Date('2026-12-23T15:30:00Z');

    expect(isServiceDateLocked('2026-12-24', '21:00', beforeCutoff)).toBe(false);
    expect(isServiceDateLocked('2026-12-24', '21:00', atCutoff)).toBe(true);
    expect(getNextEligibleServiceDate('21:00', beforeCutoff)).toBe('2026-12-24');
    expect(getNextEligibleServiceDate('21:00', atCutoff)).toBe('2026-12-25');
  });
});

describe('domain money & schedule rules', () => {
  it('computes integer paise totals without floats', () => {
    const res = computeLineTotalPaise({
      unitPricePaise: 3200n,
      quantity: 3,
      discountPaise: 100n,
      taxRateBps: 500,
    });
    expect(res.subtotalPaise).toBe(9600n);
    expect(res.taxPaise).toBe(475n); // 5% of 9500
    expect(res.totalPaise).toBe(9975n);
  });

  it('enforces precedence: paused -> override qty=0 -> active', () => {
    const base = {
      serviceDate: '2026-12-26',
      startDate: '2026-12-20',
      frequency: 'ALTERNATE' as const,
      anchorDate: '2026-12-20',
      baseQuantity: 2,
      isCancelledOrInvalid: false,
      isPaused: false,
      overrideQuantity: null,
    };

    expect(evaluateSubscriptionDay(base)).toEqual({
      eligible: true,
      effectiveQuantity: 2,
      reason: 'ACTIVE',
    });

    expect(evaluateSubscriptionDay({ ...base, isPaused: true, overrideQuantity: 3 }).reason).toBe('PAUSED');
    expect(evaluateSubscriptionDay({ ...base, overrideQuantity: 0 }).reason).toBe('SKIP_OVERRIDE');
  });
});
