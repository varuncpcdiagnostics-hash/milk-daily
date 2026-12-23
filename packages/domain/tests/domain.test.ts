import { describe, expect, it } from 'vitest';
import {
  addBusinessDays,
  computeLineTotalPaise,
  diffBusinessDays,
  evaluateSubscriptionDay,
  getIstWeekday,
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

  it('handles month, year, and leap-day boundaries in IST business calendar', () => {
    expect(addBusinessDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addBusinessDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addBusinessDays('2028-02-29', 1)).toBe('2028-03-01');
    expect(diffBusinessDays('2028-02-28', '2028-03-02')).toBe(3);
  });

  it('locks service date at 21:00 IST on D-1 including month rollover', () => {
    // 21:00 IST on 2026-12-31 is 15:30 UTC on 2026-12-31
    const beforeCutoff = new Date('2026-12-31T15:29:59Z');
    const atCutoff = new Date('2026-12-31T15:30:00Z');

    expect(isServiceDateLocked('2027-01-01', '21:00', beforeCutoff)).toBe(false);
    expect(isServiceDateLocked('2027-01-01', '21:00', atCutoff)).toBe(true);
    expect(getNextEligibleServiceDate('21:00', beforeCutoff)).toBe('2027-01-01');
    expect(getNextEligibleServiceDate('21:00', atCutoff)).toBe('2027-01-02');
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

  it('enforces precedence: cancelled -> out of range -> frequency -> paused -> override qty=0 -> active', () => {
    const base = {
      serviceDate: '2026-12-26',
      startDate: '2026-12-20',
      endDate: '2027-01-05',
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

    expect(evaluateSubscriptionDay({ ...base, isCancelledOrInvalid: true }).reason).toBe('CANCELLED_OR_INVALID');
    expect(evaluateSubscriptionDay({ ...base, serviceDate: '2027-01-06' }).reason).toBe('OUT_OF_RANGE');
    expect(evaluateSubscriptionDay({ ...base, serviceDate: '2026-12-25' }).reason).toBe('FREQUENCY_MISMATCH');
    expect(evaluateSubscriptionDay({ ...base, isPaused: true, overrideQuantity: 3 }).reason).toBe('PAUSED');
    expect(evaluateSubscriptionDay({ ...base, overrideQuantity: 0 }).reason).toBe('SKIP_OVERRIDE');
    expect(evaluateSubscriptionDay({ ...base, overrideQuantity: 4 })).toEqual({
      eligible: true,
      effectiveQuantity: 4,
      reason: 'ACTIVE',
    });
  });

  it('evaluates SELECTED_DAYS weekday schedules accurately across DST-free IST dates', () => {
    // 2026-12-28 is Monday (1), 2026-12-30 is Wednesday (3)
    expect(getIstWeekday('2026-12-28')).toBe(1);
    expect(getIstWeekday('2026-12-30')).toBe(3);

    const monWedFri = {
      startDate: '2026-12-20',
      frequency: 'SELECTED_DAYS' as const,
      anchorDate: '2026-12-20',
      weekdays: [1, 3, 5],
      baseQuantity: 1,
      isCancelledOrInvalid: false,
      isPaused: false,
      overrideQuantity: null,
    };

    expect(evaluateSubscriptionDay({ ...monWedFri, serviceDate: '2026-12-28' }).eligible).toBe(true);
    expect(evaluateSubscriptionDay({ ...monWedFri, serviceDate: '2026-12-29' }).reason).toBe('FREQUENCY_MISMATCH');
    expect(evaluateSubscriptionDay({ ...monWedFri, serviceDate: '2026-12-30' }).eligible).toBe(true);
  });
});
