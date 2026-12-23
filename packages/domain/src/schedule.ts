import type { SubscriptionFrequency } from '@milk/contracts';
import { diffBusinessDays, getIstWeekday } from './time';

export interface ScheduleEligibilityInput {
  serviceDate: string;
  startDate: string;
  endDate?: string | null;
  frequency: SubscriptionFrequency;
  anchorDate: string;
  weekdays?: number[];
  baseQuantity: number;
  isCancelledOrInvalid: boolean;
  isPaused: boolean;
  overrideQuantity?: number | null;
}

export function evaluateSubscriptionDay(input: ScheduleEligibilityInput): {
  eligible: boolean;
  effectiveQuantity: number;
  reason: 'CANCELLED_OR_INVALID' | 'OUT_OF_RANGE' | 'FREQUENCY_MISMATCH' | 'PAUSED' | 'SKIP_OVERRIDE' | 'ACTIVE';
} {
  if (input.isCancelledOrInvalid) {
    return { eligible: false, effectiveQuantity: 0, reason: 'CANCELLED_OR_INVALID' };
  }
  if (input.serviceDate < input.startDate || (input.endDate && input.serviceDate > input.endDate)) {
    return { eligible: false, effectiveQuantity: 0, reason: 'OUT_OF_RANGE' };
  }

  let matchesFrequency = false;
  switch (input.frequency) {
    case 'DAILY':
      matchesFrequency = true;
      break;
    case 'ALTERNATE': {
      const delta = diffBusinessDays(input.anchorDate, input.serviceDate);
      matchesFrequency = delta >= 0 && delta % 2 === 0;
      break;
    }
    case 'SELECTED_DAYS':
    case 'WEEKLY': {
      const weekday = getIstWeekday(input.serviceDate);
      matchesFrequency = (input.weekdays ?? []).includes(weekday);
      break;
    }
  }

  if (!matchesFrequency) {
    return { eligible: false, effectiveQuantity: 0, reason: 'FREQUENCY_MISMATCH' };
  }
  if (input.isPaused) {
    return { eligible: false, effectiveQuantity: 0, reason: 'PAUSED' };
  }

  const effectiveQuantity = input.overrideQuantity ?? input.baseQuantity;
  if (effectiveQuantity <= 0) {
    return { eligible: false, effectiveQuantity: 0, reason: 'SKIP_OVERRIDE' };
  }

  return { eligible: true, effectiveQuantity, reason: 'ACTIVE' };
}
