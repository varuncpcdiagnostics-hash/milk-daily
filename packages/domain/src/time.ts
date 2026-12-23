const IST_OFFSET_MS = 330 * 60 * 1000;

/**
 * Returns YYYY-MM-DD business date in Asia/Kolkata for a UTC Date.
 */
export function toIstBusinessDate(utcNow: Date = new Date()): string {
  const ist = new Date(utcNow.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const day = String(ist.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addBusinessDays(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  const year = parts[0] ?? 2026;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function diffBusinessDays(fromIsoDate: string, toIsoDate: string): number {
  const [fy = 2026, fm = 1, fd = 1] = fromIsoDate.split('-').map(Number);
  const [ty = 2026, tm = 1, td = 1] = toIsoDate.split('-').map(Number);
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

/**
 * Checks whether a target business service date D (YYYY-MM-DD) is locked
 * based on cutoff HH:MM (Asia/Kolkata) on day D-1.
 */
export function isServiceDateLocked(
  serviceDate: string,
  cutoffLocal: string,
  utcNow: Date = new Date()
): boolean {
  const [hoursStr = '21', minutesStr = '00'] = cutoffLocal.split(':');
  const cutoffHour = Number(hoursStr);
  const cutoffMinute = Number(minutesStr);

  const dayBefore = addBusinessDays(serviceDate, -1);
  const [y = 2026, m = 1, d = 1] = dayBefore.split('-').map(Number);
  // Construct UTC instant corresponding to dayBefore cutoffHour:cutoffMinute in IST (+05:30)
  const cutoffUtcMs = Date.UTC(y, m - 1, d, cutoffHour, cutoffMinute, 0) - IST_OFFSET_MS;
  return utcNow.getTime() >= cutoffUtcMs;
}

/**
 * Returns the earliest unlocked service date (YYYY-MM-DD) in Asia/Kolkata.
 */
export function getNextEligibleServiceDate(
  cutoffLocal: string = '21:00',
  utcNow: Date = new Date()
): string {
  const todayIst = toIstBusinessDate(utcNow);
  const tomorrowIst = addBusinessDays(todayIst, 1);
  if (!isServiceDateLocked(tomorrowIst, cutoffLocal, utcNow)) {
    return tomorrowIst;
  }
  return addBusinessDays(todayIst, 2);
}

export function getIstWeekday(isoDate: string): number {
  const [y = 2026, m = 1, d = 1] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
}
