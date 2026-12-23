import { describe, expect, it } from 'vitest';
import { formatInrPaise, getTranslationCompleteness, t } from '../src';

describe('i18n dictionaries', () => {
  it('has complete Tamil and Malayalam translations for all English keys', () => {
    const report = getTranslationCompleteness();
    expect(report.en.missing).toEqual([]);
    expect(report.ta.missing).toEqual([]);
    expect(report.ml.missing).toEqual([]);
  });

  it('interpolates cutoff parameters and formats INR', () => {
    const msg = t('en', 'error.cutoff', { date: '2026-12-24', nextDate: '2026-12-25' });
    expect(msg).toContain('2026-12-24');
    expect(msg).toContain('2026-12-25');
    expect(formatInrPaise(3200n, 'en')).toContain('32');
  });
});
