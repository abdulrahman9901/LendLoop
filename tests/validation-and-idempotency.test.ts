import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  datesOverlap,
  hasOverlappingApprovedLoan,
  isLoanOverdue,
  validateDateRange,
} from "../convex/lib/validation";
import { evaluateIdempotency } from "../convex/automation";

describe("Borrow date validation and overlap detection", () => {
  it("validates ISO date ranges and rejects invalid calendar dates", () => {
    expect(validateDateRange("2026-12-14", "2026-12-14")).toEqual({ ok: true });
    expect(validateDateRange("2026-12-14", "2026-12-20")).toEqual({ ok: true });

    const reversed = validateDateRange("2026-12-20", "2026-12-14");
    expect(reversed.ok).toBe(false);

    const badCalendar = validateDateRange("2026-02-30", "2026-03-02");
    expect(badCalendar.ok).toBe(false);

    const badFormat = validateDateRange("12/14/2026", "12/20/2026");
    expect(badFormat.ok).toBe(false);
  });

  it("detects overlapping approved loans while ignoring non-approved loans", () => {
    const loans = [
      {
        _id: "l1",
        status: "approved",
        startDate: "2026-12-15",
        endDate: "2026-12-18",
      },
      {
        _id: "l2",
        status: "pending",
        startDate: "2026-12-20",
        endDate: "2026-12-22",
      },
      {
        _id: "l3",
        status: "returned",
        startDate: "2026-12-01",
        endDate: "2026-12-05",
      },
    ];

    expect(
      datesOverlap("2026-12-15", "2026-12-18", "2026-12-18", "2026-12-19")
    ).toBe(true);
    expect(hasOverlappingApprovedLoan(loans, "2026-12-16", "2026-12-17")).toBe(
      true
    );
    expect(hasOverlappingApprovedLoan(loans, "2026-12-19", "2026-12-21")).toBe(
      false
    );
    expect(hasOverlappingApprovedLoan(loans, "2026-12-02", "2026-12-04")).toBe(
      false
    );
    expect(
      hasOverlappingApprovedLoan(loans, "2026-12-15", "2026-12-18", "l1")
    ).toBe(false);
  });

  it("identifies overdue loans strictly when approved and past endDate", () => {
    expect(
      isLoanOverdue({ status: "approved", endDate: "2026-12-12" }, "2026-12-13")
    ).toBe(true);
    expect(
      isLoanOverdue({ status: "approved", endDate: "2026-12-13" }, "2026-12-13")
    ).toBe(false);
    expect(
      isLoanOverdue({ status: "returned", endDate: "2026-12-10" }, "2026-12-13")
    ).toBe(false);
    expect(
      isLoanOverdue({ status: "pending", endDate: "2026-12-10" }, "2026-12-13")
    ).toBe(false);
  });
});

describe("Idempotent write-back logic", () => {
  it("flags existing idempotency keys as duplicates without reprocessing", () => {
    expect(evaluateIdempotency(null)).toEqual({ isDuplicate: false });
    expect(evaluateIdempotency("ev_123")).toEqual({ isDuplicate: true });
  });
});

describe("Exported n8n workflow JSON hygiene", () => {
  const workflowFiles = [
    "request-notification.json",
    "overdue-reminders.json",
    "error-handler.json",
  ];

  for (const file of workflowFiles) {
    it(`${file} is valid JSON, sanitized of secrets, and configures HTTP retries`, () => {
      const fullPath = path.resolve(process.cwd(), "n8n", "workflows", file);
      const raw = fs.readFileSync(fullPath, "utf8");
      const parsed = JSON.parse(raw) as {
        name: string;
        nodes: Array<{ type: string; retryOnFail?: boolean }>;
      };

      expect(parsed.name).toBeTruthy();
      expect(Array.isArray(parsed.nodes)).toBe(true);
      expect(raw).not.toMatch(/sk_test_|pk_test_|sk_live_|pk_live_/);

      const httpNodes = parsed.nodes.filter(
        (n) => n.type === "n8n-nodes-base.httpRequest"
      );
      expect(httpNodes.length).toBeGreaterThan(0);
      for (const node of httpNodes) {
        expect(node.retryOnFail).toBe(true);
      }
    });
  }
});
