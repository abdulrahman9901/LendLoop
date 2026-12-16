import { describe, expect, it } from "vitest";
import {
  signHmacSha256,
  timingSafeEqualHex,
  verifyHmacRequest,
} from "../convex/lib/hmac";

const TEST_SECRET = "a".repeat(64);
const NOW_MS = Date.UTC(2026, 11, 13, 12, 0, 0);
const NOW_SEC = Math.floor(NOW_MS / 1000);

describe("HMAC-SHA256 signing and verification", () => {
  it("accepts a valid signed POST request within the timestamp window", async () => {
    const rawBody = JSON.stringify({ loanId: "loan_123", status: "approved" });
    const ts = String(NOW_SEC);
    const sig = await signHmacSha256(TEST_SECRET, ts, rawBody);

    const result = await verifyHmacRequest({
      secret: TEST_SECRET,
      signature: sig,
      timestamp: ts,
      rawBody,
      nowMs: NOW_MS,
    });

    expect(result).toEqual({ ok: true });
  });

  it("accepts a valid signed GET request with an empty body", async () => {
    const ts = String(NOW_SEC - 30);
    const sig = await signHmacSha256(TEST_SECRET, ts, "");

    const result = await verifyHmacRequest({
      secret: TEST_SECRET,
      signature: `sha256=${sig}`,
      timestamp: ts,
      rawBody: "",
      nowMs: NOW_MS,
    });

    expect(result).toEqual({ ok: true });
  });

  it("rejects tampered payloads", async () => {
    const ts = String(NOW_SEC);
    const sig = await signHmacSha256(
      TEST_SECRET,
      ts,
      JSON.stringify({ status: "pending" })
    );

    const result = await verifyHmacRequest({
      secret: TEST_SECRET,
      signature: sig,
      timestamp: ts,
      rawBody: JSON.stringify({ status: "approved" }),
      nowMs: NOW_MS,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(401);
      expect(result.reason).toContain("Invalid HMAC signature");
    }
  });

  it("rejects stale timestamps older than 5 minutes (replay protection)", async () => {
    const rawBody = JSON.stringify({ ok: true });
    const staleTs = String(NOW_SEC - 301);
    const sig = await signHmacSha256(TEST_SECRET, staleTs, rawBody);

    const result = await verifyHmacRequest({
      secret: TEST_SECRET,
      signature: sig,
      timestamp: staleTs,
      rawBody,
      nowMs: NOW_MS,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(401);
      expect(result.reason).toContain("outside allowed 300s window");
    }
  });

  it("rejects future timestamps beyond 5 minutes", async () => {
    const rawBody = "";
    const futureTs = String(NOW_SEC + 600);
    const sig = await signHmacSha256(TEST_SECRET, futureTs, rawBody);

    const result = await verifyHmacRequest({
      secret: TEST_SECRET,
      signature: sig,
      timestamp: futureTs,
      rawBody,
      nowMs: NOW_MS,
    });

    expect(result.ok).toBe(false);
  });

  it("rejects missing headers and missing server secret", async () => {
    const missingHeaders = await verifyHmacRequest({
      secret: TEST_SECRET,
      signature: null,
      timestamp: null,
      rawBody: "",
      nowMs: NOW_MS,
    });
    expect(missingHeaders.ok).toBe(false);
    if (!missingHeaders.ok) expect(missingHeaders.status).toBe(401);

    const missingSecret = await verifyHmacRequest({
      secret: undefined,
      signature: "b".repeat(64),
      timestamp: String(NOW_SEC),
      rawBody: "",
      nowMs: NOW_MS,
    });
    expect(missingSecret.ok).toBe(false);
    if (!missingSecret.ok) expect(missingSecret.status).toBe(500);
  });

  it("compares hex strings in constant time", () => {
    expect(timingSafeEqualHex("abcdef", "ABCDEF")).toBe(true);
    expect(timingSafeEqualHex("abcdef", "abcdee")).toBe(false);
    expect(timingSafeEqualHex("abc", "abcd")).toBe(false);
  });
});
