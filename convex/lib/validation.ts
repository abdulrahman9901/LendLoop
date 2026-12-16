const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Validates that a string is a real calendar date formatted as YYYY-MM-DD.
 */
export function isValidIsoDate(dateStr: string): boolean {
  const match = ISO_DATE_RE.exec(dateStr);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * Returns today's date in UTC formatted as YYYY-MM-DD.
 */
export function getTodayIsoUtc(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/**
 * Validates borrow request date range: both dates must be valid YYYY-MM-DD
 * calendar dates and endDate must be on or after startDate.
 */
export function validateDateRange(
  startDate: string,
  endDate: string
): { ok: true } | { ok: false; error: string } {
  if (!isValidIsoDate(startDate)) {
    return { ok: false, error: "Start date must be a valid YYYY-MM-DD date." };
  }
  if (!isValidIsoDate(endDate)) {
    return { ok: false, error: "End date must be a valid YYYY-MM-DD date." };
  }
  if (endDate < startDate) {
    return { ok: false, error: "End date must be on or after the start date." };
  }
  return { ok: true };
}

/**
 * Inclusive date-range overlap check for YYYY-MM-DD strings.
 */
export function datesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export interface LoanDateWindow {
  _id?: string;
  status: string;
  startDate: string;
  endDate: string;
}

/**
 * Returns true if any approved (active) loan overlaps the requested date window.
 */
export function hasOverlappingApprovedLoan(
  existingLoans: LoanDateWindow[],
  startDate: string,
  endDate: string,
  excludeLoanId?: string
): boolean {
  return existingLoans.some((loan) => {
    if (excludeLoanId && loan._id === excludeLoanId) return false;
    if (loan.status !== "approved") return false;
    return datesOverlap(loan.startDate, loan.endDate, startDate, endDate);
  });
}

/**
 * A loan is overdue if it is currently approved (active) and its endDate is strictly before today (UTC).
 */
export function isLoanOverdue(
  loan: { status: string; endDate: string },
  todayIso: string = getTodayIsoUtc()
): boolean {
  return loan.status === "approved" && loan.endDate < todayIso;
}

/**
 * Validates non-empty trimmed text fields within length bounds.
 */
export function sanitizeRequiredText(
  value: string,
  fieldLabel: string,
  maxLength: number
): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${fieldLabel} is required.`);
  }
  if (trimmed.length > maxLength) {
    throw new Error(`${fieldLabel} must be ${maxLength} characters or fewer.`);
  }
  return trimmed;
}
