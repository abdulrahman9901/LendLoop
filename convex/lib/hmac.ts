export const HMAC_SIGNATURE_HEADER = "x-lendloop-signature";
export const HMAC_TIMESTAMP_HEADER = "x-lendloop-timestamp";
export const DEFAULT_MAX_SKEW_SECONDS = 300; // 5 minutes

const encoder = new TextEncoder();

function bytesToHex(bytes: Uint8Array): string {
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Canonical signing payload binds timestamp to the raw body to prevent replay
 * and tampering attacks.
 */
export function buildSigningPayload(timestamp: string, rawBody: string): string {
  return `${timestamp}.${rawBody}`;
}

/**
 * Computes HMAC-SHA256 hex digest using Web Crypto (works in Convex V8 and Node 22).
 */
export async function signHmacSha256(
  secret: string,
  timestamp: string,
  rawBody: string
): Promise<string> {
  if (!secret) {
    throw new Error("HMAC signing secret is not configured.");
  }

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const payload = buildSigningPayload(timestamp, rawBody);
  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payload)
  );

  return bytesToHex(new Uint8Array(signatureBuffer));
}

/**
 * Constant-time string comparison to mitigate timing side-channels.
 */
export function timingSafeEqualHex(a: string, b: string): boolean {
  const aBytes = encoder.encode(a.toLowerCase());
  const bBytes = encoder.encode(b.toLowerCase());

  if (aBytes.length !== bBytes.length) {
    let dummy = 1;
    for (let i = 0; i < aBytes.length; i++) {
      dummy |= aBytes[i] ^ aBytes[i];
    }
    return dummy === 0;
  }

  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

export interface VerifyHmacInput {
  secret: string | undefined;
  signature: string | null | undefined;
  timestamp: string | null | undefined;
  rawBody: string;
  nowMs?: number;
  maxSkewSeconds?: number;
}

export type VerifyHmacResult =
  | { ok: true }
  | { ok: false; reason: string; status: number };

/**
 * Verifies an incoming HMAC-SHA256 signed HTTP request with replay protection.
 */
export async function verifyHmacRequest({
  secret,
  signature,
  timestamp,
  rawBody,
  nowMs = Date.now(),
  maxSkewSeconds = DEFAULT_MAX_SKEW_SECONDS,
}: VerifyHmacInput): Promise<VerifyHmacResult> {
  if (!secret) {
    return {
      ok: false,
      reason: "Server webhook signing secret is not configured.",
      status: 500,
    };
  }

  if (!signature || !timestamp) {
    return {
      ok: false,
      reason: "Missing required HMAC signature or timestamp headers.",
      status: 401,
    };
  }

  const parsedTs = Number(timestamp);
  if (!Number.isFinite(parsedTs) || !Number.isInteger(parsedTs) || parsedTs <= 0) {
    return {
      ok: false,
      reason: "Invalid timestamp header format.",
      status: 401,
    };
  }

  const nowSeconds = Math.floor(nowMs / 1000);
  const ageSeconds = Math.abs(nowSeconds - parsedTs);
  if (ageSeconds > maxSkewSeconds) {
    return {
      ok: false,
      reason: `Request timestamp outside allowed ${maxSkewSeconds}s window.`,
      status: 401,
    };
  }

  const normalizedSig = signature.startsWith("sha256=")
    ? signature.slice("sha256=".length)
    : signature;

  if (!/^[a-fA-F0-9]{64}$/.test(normalizedSig)) {
    return {
      ok: false,
      reason: "Malformed HMAC signature.",
      status: 401,
    };
  }

  const expected = await signHmacSha256(secret, timestamp, rawBody);
  if (!timingSafeEqualHex(expected, normalizedSig)) {
    return {
      ok: false,
      reason: "Invalid HMAC signature.",
      status: 401,
    };
  }

  return { ok: true };
}
