import {
  internalAction,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import { v } from "convex/values";
import {
  HMAC_SIGNATURE_HEADER,
  HMAC_TIMESTAMP_HEADER,
  signHmacSha256,
} from "./lib/hmac";
import { requireAdmin } from "./lib/auth";
import { getTodayIsoUtc } from "./lib/validation";

const MAX_WEBHOOK_ATTEMPTS = 3;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Internal action scheduled by loan mutations to notify n8n Workflow 1.
 * Sends ONLY the minimized fields required for the notification, signed with HMAC-SHA256.
 */
export const notifyRequestStatusChange = internalAction({
  args: {
    eventId: v.string(),
    eventType: v.string(),
    loanId: v.id("loans"),
    toolName: v.string(),
    status: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    recipientEmail: v.string(),
    recipientRole: v.union(v.literal("owner"), v.literal("borrower")),
  },
  handler: async (_ctx, args) => {
    const webhookUrl = process.env.N8N_REQUEST_WEBHOOK_URL?.trim();
    const signingSecret = process.env.WEBHOOK_SIGNING_SECRET?.trim();

    if (!webhookUrl) {
      console.warn(
        JSON.stringify({
          level: "warn",
          component: "automation.notifyRequestStatusChange",
          message:
            "N8N_REQUEST_WEBHOOK_URL not configured; skipping outbound webhook.",
          eventId: args.eventId,
          eventType: args.eventType,
        })
      );
      return { skipped: true };
    }

    if (!signingSecret) {
      throw new Error(
        "WEBHOOK_SIGNING_SECRET is required when N8N_REQUEST_WEBHOOK_URL is set."
      );
    }

    const payload = {
      eventId: args.eventId,
      eventType: args.eventType,
      loanId: args.loanId,
      toolName: args.toolName,
      status: args.status,
      startDate: args.startDate,
      endDate: args.endDate,
      recipientEmail: args.recipientEmail,
      recipientRole: args.recipientRole,
    };

    const rawBody = JSON.stringify(payload);
    let lastError: string | null = null;

    for (let attempt = 1; attempt <= MAX_WEBHOOK_ATTEMPTS; attempt++) {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = await signHmacSha256(signingSecret, timestamp, rawBody);

      try {
        const response = await fetch(webhookUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            [HMAC_SIGNATURE_HEADER]: signature,
            [HMAC_TIMESTAMP_HEADER]: timestamp,
          },
          body: rawBody,
        });

        if (response.ok) {
          return { delivered: true, attempt, status: response.status };
        }

        lastError = `HTTP ${response.status}`;
        // Do not retry 4xx client/signature errors
        if (response.status >= 400 && response.status < 500) {
          break;
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : "Network error";
      }

      if (attempt < MAX_WEBHOOK_ATTEMPTS) {
        await sleep(500 * Math.pow(2, attempt - 1));
      }
    }

    console.error(
      JSON.stringify({
        level: "error",
        component: "automation.notifyRequestStatusChange",
        message: "Failed to deliver webhook to n8n after retries.",
        eventId: args.eventId,
        eventType: args.eventType,
        error: lastError,
      })
    );

    return { delivered: false, error: lastError };
  },
});

/**
 * Internal query invoked by `GET /api/n8n/overdue-loans`.
 * Returns ONLY approved loans past `endDate` that have not already received
 * a reminder today, projected to minimal fields.
 */
export const getOverdueLoansForAutomation = internalQuery({
  args: {
    todayIso: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const todayIso = args.todayIso ?? getTodayIsoUtc();

    const overdueLoans = await ctx.db
      .query("loans")
      .withIndex("by_status_and_end_date", (q) =>
        q.eq("status", "approved").lt("endDate", todayIso)
      )
      .collect();

    const pendingReminders = overdueLoans.filter(
      (loan) => loan.lastReminderDate !== todayIso
    );

    const results = await Promise.all(
      pendingReminders.map(async (loan) => {
        const [tool, borrower] = await Promise.all([
          ctx.db.get(loan.toolId),
          ctx.db.get(loan.borrowerId),
        ]);

        return {
          loanId: loan._id,
          toolName: tool?.name ?? "Tool",
          startDate: loan.startDate,
          endDate: loan.endDate,
          recipientEmail: borrower?.email ?? "",
          idempotencyKey: `overdue:${loan._id}:${todayIso}`,
        };
      })
    );

    return {
      date: todayIso,
      count: results.length,
      loans: results,
    };
  },
});

/**
 * Pure idempotency decision helper (unit-tested independently).
 */
export function evaluateIdempotency(existingEventId: string | null): {
  isDuplicate: boolean;
} {
  return { isDuplicate: existingEventId !== null };
}

/**
 * Internal mutation invoked by HMAC-verified n8n write-back endpoints.
 * Guarantees idempotency via `automationEvents.by_idempotency_key`.
 */
export const recordIdempotentAutomationEvent = internalMutation({
  args: {
    idempotencyKey: v.string(),
    eventType: v.string(),
    loanId: v.optional(v.id("loans")),
    status: v.union(v.literal("processed"), v.literal("failed")),
    summary: v.string(),
    reminderDate: v.optional(v.string()),
    metadata: v.optional(
      v.object({
        workflowName: v.optional(v.string()),
        executionId: v.optional(v.string()),
        failedNode: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency_key", (q) =>
        q.eq("idempotencyKey", args.idempotencyKey)
      )
      .unique();

    const { isDuplicate } = evaluateIdempotency(existing ? existing._id : null);
    if (isDuplicate && existing) {
      return {
        ok: true,
        duplicate: true,
        eventId: existing._id,
      };
    }

    const now = Date.now();
    const eventId = await ctx.db.insert("automationEvents", {
      idempotencyKey: args.idempotencyKey,
      eventType: args.eventType,
      loanId: args.loanId,
      status: args.status,
      summary: args.summary.slice(0, 300),
      metadata: args.metadata,
      createdAt: now,
    });

    if (args.loanId && args.status === "processed") {
      const loan = await ctx.db.get(args.loanId);
      if (loan) {
        if (args.eventType === "overdue_reminder_sent") {
          await ctx.db.patch(loan._id, {
            lastReminderSentAt: now,
            lastReminderDate: args.reminderDate ?? getTodayIsoUtc(now),
            lastAutomationSummary: args.summary.slice(0, 120),
            updatedAt: now,
          });
        } else {
          await ctx.db.patch(loan._id, {
            lastNotificationSentAt: now,
            lastAutomationSummary: args.summary.slice(0, 120),
            updatedAt: now,
          });
        }
      }
    }

    return {
      ok: true,
      duplicate: false,
      eventId,
    };
  },
});

/**
 * Admin-only query: recent automation events & workflow error logs.
 */
export const listRecentAutomationEventsForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);

    const events = await ctx.db
      .query("automationEvents")
      .order("desc")
      .take(25);

    return events;
  },
});
