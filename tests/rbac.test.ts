import { describe, expect, it } from "vitest";
import {
  assertCanCancelBorrowRequest,
  assertCanEditOrDeleteTool,
  assertCanManageIncomingLoan,
  assertCanRequestBorrow,
  assertIsAdmin,
  isAdminEmail,
} from "../convex/lib/auth";

describe("Server-side RBAC authorization rules", () => {
  it("matches ADMIN_EMAILS case-insensitively with whitespace trimming", () => {
    const env = " admin@fluence.org , Ops@Example.com ";
    expect(isAdminEmail("ADMIN@FLUENCE.ORG", env)).toBe(true);
    expect(isAdminEmail("ops@example.com", env)).toBe(true);
    expect(isAdminEmail("member@example.com", env)).toBe(false);
    expect(isAdminEmail("admin@fluence.org", "")).toBe(false);
  });

  it("enforces admin-only checks", () => {
    expect(() => assertIsAdmin({ role: "admin" })).not.toThrow();
    expect(() => assertIsAdmin({ role: "user" })).toThrow(
      /Admin access required/
    );
  });

  it("enforces tool edit/delete ownership and admin moderation", () => {
    const owner = { _id: "u1", role: "user" as const };
    const otherUser = { _id: "u2", role: "user" as const };
    const admin = { _id: "u3", role: "admin" as const };
    const tool = { ownerId: "u1" };

    expect(() => assertCanEditOrDeleteTool(owner, tool, "edit")).not.toThrow();
    expect(() =>
      assertCanEditOrDeleteTool(owner, tool, "delete")
    ).not.toThrow();

    expect(() => assertCanEditOrDeleteTool(otherUser, tool, "edit")).toThrow(
      /Forbidden/
    );
    expect(() => assertCanEditOrDeleteTool(otherUser, tool, "delete")).toThrow(
      /Forbidden/
    );

    expect(() =>
      assertCanEditOrDeleteTool(admin, tool, "delete")
    ).not.toThrow();
    expect(() => assertCanEditOrDeleteTool(admin, tool, "edit")).toThrow(
      /Forbidden/
    );
  });

  it("prevents borrowing your own tool", () => {
    expect(() => assertCanRequestBorrow("u1", { ownerId: "u1" })).toThrow(
      /own tool/
    );
    expect(() =>
      assertCanRequestBorrow("u2", { ownerId: "u1" })
    ).not.toThrow();
  });

  it("enforces owner-only incoming loan actions and valid state transitions", () => {
    const pendingLoan = { ownerId: "u1", status: "pending" };
    const approvedLoan = { ownerId: "u1", status: "approved" };
    const returnedLoan = { ownerId: "u1", status: "returned" };

    expect(() =>
      assertCanManageIncomingLoan("u2", pendingLoan, "approved")
    ).toThrow(/Only the tool owner/);

    expect(() =>
      assertCanManageIncomingLoan("u1", pendingLoan, "approved")
    ).not.toThrow();
    expect(() =>
      assertCanManageIncomingLoan("u1", pendingLoan, "declined")
    ).not.toThrow();
    expect(() =>
      assertCanManageIncomingLoan("u1", approvedLoan, "returned")
    ).not.toThrow();

    expect(() =>
      assertCanManageIncomingLoan("u1", pendingLoan, "returned")
    ).toThrow(/Only approved\/active loans/);
    expect(() =>
      assertCanManageIncomingLoan("u1", returnedLoan, "approved")
    ).toThrow(/Cannot mark loan as approved/);
  });

  it("allows only the borrower to cancel a pending request", () => {
    expect(() =>
      assertCanCancelBorrowRequest("u2", {
        borrowerId: "u2",
        status: "pending",
      })
    ).not.toThrow();
    expect(() =>
      assertCanCancelBorrowRequest("u1", {
        borrowerId: "u2",
        status: "pending",
      })
    ).toThrow(/only cancel your own/);
    expect(() =>
      assertCanCancelBorrowRequest("u2", {
        borrowerId: "u2",
        status: "approved",
      })
    ).toThrow(/Only pending/);
  });
});
