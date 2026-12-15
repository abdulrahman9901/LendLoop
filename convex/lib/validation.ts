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
