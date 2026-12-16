import { mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import {
  assertCanCancelBorrowRequest,
  assertCanManageIncomingLoan,
  assertCanRequestBorrow,
  requireAdmin,
  requireUser,
} from "./lib/auth";
import {
  getTodayIsoUtc,
  hasOverlappingApprovedLoan,
  isLoanOverdue,
  validateDateRange,
} from "./lib/validation";

/**
 * Authenticated mutation: Request to borrow an available tool for a date range.
 * Validates date range, non-self borrowing, and no overlapping approved loan.
 */
export const createBorrowRequest = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
  },
  handler: async (ctx, args) => {
    const borrower = await requireUser(ctx);

    const dateCheck = validateDateRange(args.startDate, args.endDate);
    if (!dateCheck.ok) {
      throw new Error(dateCheck.error);
    }

    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool listing not found.");
    }

    assertCanRequestBorrow(borrower._id, tool);

    const existingLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
      .collect();

    if (
      hasOverlappingApprovedLoan(existingLoans, args.startDate, args.endDate)
    ) {
      throw new Error(
        "This tool already has an approved loan overlapping the requested dates."
      );
    }

    const now = Date.now();
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      ownerId: tool.ownerId,
      borrowerId: borrower._id,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });

    const owner = await ctx.db.get(tool.ownerId);
    if (owner) {
      await ctx.scheduler.runAfter(
        0,
        internal.automation.notifyRequestStatusChange,
        {
          eventId: `loan:${loanId}:pending:${now}`,
          eventType: "borrow_request_created",
          loanId,
          toolName: tool.name,
          status: "pending",
          startDate: args.startDate,
          endDate: args.endDate,
          recipientEmail: owner.email,
          recipientRole: "owner",
        }
      );
    }

    return { loanId };
  },
});

/**
 * Authenticated mutation: Tool owner approves a pending borrow request.
 */
export const approveLoan = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const owner = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new Error("Borrow request not found.");
    }

    assertCanManageIncomingLoan(owner._id, loan, "approved");

    const tool = await ctx.db.get(loan.toolId);
    if (!tool) {
      throw new Error("Associated tool listing no longer exists.");
    }

    const existingLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", loan.toolId))
      .collect();

    if (
      hasOverlappingApprovedLoan(
        existingLoans,
        loan.startDate,
        loan.endDate,
        loan._id
      )
    ) {
      throw new Error(
        "Cannot approve: another approved loan already overlaps these dates."
      );
    }

    const now = Date.now();
    await ctx.db.patch(loan._id, {
      status: "approved",
      updatedAt: now,
    });

    await ctx.db.patch(tool._id, {
      availability: "on_loan",
      updatedAt: now,
    });

    const borrower = await ctx.db.get(loan.borrowerId);
    if (borrower) {
      await ctx.scheduler.runAfter(
        0,
        internal.automation.notifyRequestStatusChange,
        {
          eventId: `loan:${loan._id}:approved:${now}`,
          eventType: "borrow_request_approved",
          loanId: loan._id,
          toolName: tool.name,
          status: "approved",
          startDate: loan.startDate,
          endDate: loan.endDate,
          recipientEmail: borrower.email,
          recipientRole: "borrower",
        }
      );
    }

    return { ok: true };
  },
});

/**
 * Authenticated mutation: Tool owner declines a pending borrow request.
 */
export const declineLoan = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const owner = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new Error("Borrow request not found.");
    }

    assertCanManageIncomingLoan(owner._id, loan, "declined");

    const now = Date.now();
    await ctx.db.patch(loan._id, {
      status: "declined",
      updatedAt: now,
    });

    const tool = await ctx.db.get(loan.toolId);
    const borrower = await ctx.db.get(loan.borrowerId);
    if (borrower) {
      await ctx.scheduler.runAfter(
        0,
        internal.automation.notifyRequestStatusChange,
        {
          eventId: `loan:${loan._id}:declined:${now}`,
          eventType: "borrow_request_declined",
          loanId: loan._id,
          toolName: tool?.name ?? "Tool",
          status: "declined",
          startDate: loan.startDate,
          endDate: loan.endDate,
          recipientEmail: borrower.email,
          recipientRole: "borrower",
        }
      );
    }

    return { ok: true };
  },
});

/**
 * Authenticated mutation: Tool owner marks an approved loan as returned.
 * Restores tool availability to "available" if no other approved loans remain.
 */
export const markLoanReturned = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const owner = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new Error("Loan not found.");
    }

    assertCanManageIncomingLoan(owner._id, loan, "returned");

    const now = Date.now();
    await ctx.db.patch(loan._id, {
      status: "returned",
      updatedAt: now,
    });

    const otherLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", loan.toolId))
      .collect();

    const stillOnLoan = otherLoans.some(
      (l) => l._id !== loan._id && l.status === "approved"
    );

    const tool = await ctx.db.get(loan.toolId);
    if (tool && !stillOnLoan) {
      await ctx.db.patch(tool._id, {
        availability: "available",
        updatedAt: now,
      });
    }

    const borrower = await ctx.db.get(loan.borrowerId);
    if (borrower) {
      await ctx.scheduler.runAfter(
        0,
        internal.automation.notifyRequestStatusChange,
        {
          eventId: `loan:${loan._id}:returned:${now}`,
          eventType: "borrow_loan_returned",
          loanId: loan._id,
          toolName: tool?.name ?? "Tool",
          status: "returned",
          startDate: loan.startDate,
          endDate: loan.endDate,
          recipientEmail: borrower.email,
          recipientRole: "borrower",
        }
      );
    }

    return { ok: true };
  },
});

/**
 * Authenticated mutation: Borrower cancels their own pending request.
 */
export const cancelBorrowRequest = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const borrower = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new Error("Borrow request not found.");
    }

    assertCanCancelBorrowRequest(borrower._id, loan);
    await ctx.db.delete(loan._id);
    return { ok: true };
  },
});

/**
 * Authenticated view: Borrow requests submitted by the current user,
 * including overdue indicator and automation activity.
 */
export const listMyRequests = query({
  args: {},
  handler: async (ctx) => {
    const borrower = await requireUser(ctx);
    const todayIso = getTodayIsoUtc();

    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", borrower._id))
      .collect();

    const enriched = await Promise.all(
      loans
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(async (loan) => {
          const [tool, owner] = await Promise.all([
            ctx.db.get(loan.toolId),
            ctx.db.get(loan.ownerId),
          ]);
          return {
            _id: loan._id,
            toolId: loan.toolId,
            toolName: tool?.name ?? "Removed Tool",
            toolCategory: tool?.category ?? "other",
            ownerName: owner?.name ?? "Neighbor",
            ownerIsTrustedLender: owner?.isTrustedLender ?? false,
            startDate: loan.startDate,
            endDate: loan.endDate,
            status: loan.status,
            isOverdue: isLoanOverdue(loan, todayIso),
            lastReminderSentAt: loan.lastReminderSentAt,
            lastNotificationSentAt: loan.lastNotificationSentAt,
            lastAutomationSummary: loan.lastAutomationSummary,
            createdAt: loan.createdAt,
          };
        })
    );

    return enriched;
  },
});

/**
 * Authenticated view: Incoming borrow requests on the current user's tools.
 */
export const listIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const owner = await requireUser(ctx);
    const todayIso = getTodayIsoUtc();

    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", owner._id))
      .collect();

    const enriched = await Promise.all(
      loans
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(async (loan) => {
          const [tool, borrower] = await Promise.all([
            ctx.db.get(loan.toolId),
            ctx.db.get(loan.borrowerId),
          ]);
          return {
            _id: loan._id,
            toolId: loan.toolId,
            toolName: tool?.name ?? "Removed Tool",
            toolCategory: tool?.category ?? "other",
            borrowerName: borrower?.name ?? "Neighbor",
            startDate: loan.startDate,
            endDate: loan.endDate,
            status: loan.status,
            isOverdue: isLoanOverdue(loan, todayIso),
            lastReminderSentAt: loan.lastReminderSentAt,
            lastNotificationSentAt: loan.lastNotificationSentAt,
            lastAutomationSummary: loan.lastAutomationSummary,
            createdAt: loan.createdAt,
          };
        })
    );

    return enriched;
  },
});

/**
 * Admin-only view: All loans across the entire platform.
 */
export const listAllLoansForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const todayIso = getTodayIsoUtc();

    const loans = await ctx.db.query("loans").collect();

    const enriched = await Promise.all(
      loans
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(async (loan) => {
          const [tool, owner, borrower] = await Promise.all([
            ctx.db.get(loan.toolId),
            ctx.db.get(loan.ownerId),
            ctx.db.get(loan.borrowerId),
          ]);
          return {
            _id: loan._id,
            toolId: loan.toolId,
            toolName: tool?.name ?? "Removed Tool",
            toolCategory: tool?.category ?? "other",
            ownerName: owner?.name ?? "Neighbor",
            ownerIsTrustedLender: owner?.isTrustedLender ?? false,
            borrowerName: borrower?.name ?? "Neighbor",
            startDate: loan.startDate,
            endDate: loan.endDate,
            status: loan.status,
            isOverdue: isLoanOverdue(loan, todayIso),
            lastReminderSentAt: loan.lastReminderSentAt,
            lastNotificationSentAt: loan.lastNotificationSentAt,
            lastAutomationSummary: loan.lastAutomationSummary,
            createdAt: loan.createdAt,
          };
        })
    );

    return enriched;
  },
});
