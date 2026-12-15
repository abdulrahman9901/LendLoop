export function getErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const cleaned = err.message.replace(/^\[CONVEX[^\]]*\]\s*/i, "");
    const serverMatch = /Uncaught Error:\s*(.+?)(?:\s+at\s+|$)/i.exec(cleaned);
    return serverMatch ? serverMatch[1].trim() : cleaned;
  }
  return "Something went wrong. Please try again.";
}
