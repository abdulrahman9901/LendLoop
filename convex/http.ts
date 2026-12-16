import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  HMAC_SIGNATURE_HEADER,
  HMAC_TIMESTAMP_HEADER,
  verifyHmacRequest,
} from "./lib/hmac";
import { getTodayIsoUtc } from "./lib/validation";

const http = httpRouter();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

async function authorizeN8nRequest(
  request: Request,
  rawBody: string
): Promise<{ ok: true } | { ok: false; response: Response }> {
  const result = await verifyHmacRequest({
    secret: process.env.WEBHOOK_SIGNING_SECRET,
    signature: request.headers.get(HMAC_SIGNATURE_HEADER),
    timestamp: request.headers.get(HMAC_TIMESTAMP_HEADER),
    rawBody,
  });

  if (!result.ok) {
    return {
      ok: false,
      response: jsonResponse({ error: result.reason }, result.status),
    };
  }

  return { ok: true };
}

/**
 * GET /api/n8n/overdue-loans
 * Called by n8n Workflow 2 (Daily Overdue Reminders).
 * Authenticated via HMAC-SHA256 over `${timestamp}.` (empty body for GET).
 */
http.route({
  path: "/api/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const auth = await authorizeN8nRequest(request, "");
    if (!auth.ok) return auth.response;

    const todayIso = getTodayIsoUtc();
    const data = await ctx.runQuery(
      internal.automation.getOverdueLoansForAutomation,
      { todayIso }
    );

    return jsonResponse(data, 200);
  }),
});

/**
 * POST /api/n8n/reminder-status
 * Idempotent write-back called by n8n Workflow 2 after sending an overdue reminder.
 */
http.route({
  path: "/api/n8n/reminder-status",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const auth = await authorizeN8nRequest(request, rawBody);
    if (!auth.ok) return auth.response;

    let body: {
      idempotencyKey?: unknown;
      loanId?: unknown;
      summary?: unknown;
      reminderDate?: unknown;
    };

    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON payload." }, 400);
    }

    if (
      typeof body.idempotencyKey !== "string" ||
      !body.idempotencyKey.trim() ||
      typeof body.loanId !== "string" ||
      !body.loanId.trim()
    ) {
      return jsonResponse(
        { error: "Both idempotencyKey and loanId are required strings." },
        400
      );
    }

    const result = await ctx.runMutation(
      internal.automation.recordIdempotentAutomationEvent,
      {
        idempotencyKey: body.idempotencyKey.trim(),
        eventType: "overdue_reminder_sent",
        loanId: body.loanId.trim() as Id<"loans">,
        status: "processed",
        summary:
          typeof body.summary === "string" && body.summary.trim()
            ? body.summary.trim()
            : "Overdue reminder sent",
        reminderDate:
          typeof body.reminderDate === "string" && body.reminderDate.trim()
            ? body.reminderDate.trim()
            : getTodayIsoUtc(),
      }
    );

    return jsonResponse(result, 200);
  }),
});

/**
 * POST /api/n8n/automation-events
 * Idempotent write-back for Workflow 1 (request notifications) and Workflow 3 (error handler).
 */
http.route({
  path: "/api/n8n/automation-events",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    const auth = await authorizeN8nRequest(request, rawBody);
    if (!auth.ok) return auth.response;

    let body: {
      idempotencyKey?: unknown;
      eventType?: unknown;
      loanId?: unknown;
      status?: unknown;
      summary?: unknown;
      metadata?: {
        workflowName?: unknown;
        executionId?: unknown;
        failedNode?: unknown;
      };
    };

    try {
      body = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON payload." }, 400);
    }

    if (
      typeof body.idempotencyKey !== "string" ||
      !body.idempotencyKey.trim() ||
      typeof body.eventType !== "string" ||
      !body.eventType.trim() ||
      typeof body.summary !== "string" ||
      !body.summary.trim()
    ) {
      return jsonResponse(
        {
          error:
            "idempotencyKey, eventType, and summary are required strings.",
        },
        400
      );
    }

    const status = body.status === "failed" ? "failed" : "processed";
    const loanId =
      typeof body.loanId === "string" && body.loanId.trim()
        ? (body.loanId.trim() as Id<"loans">)
        : undefined;

    const metadata =
      body.metadata && typeof body.metadata === "object"
        ? {
            workflowName:
              typeof body.metadata.workflowName === "string"
                ? body.metadata.workflowName
                : undefined,
            executionId:
              typeof body.metadata.executionId === "string"
                ? body.metadata.executionId
                : undefined,
            failedNode:
              typeof body.metadata.failedNode === "string"
                ? body.metadata.failedNode
                : undefined,
          }
        : undefined;

    const result = await ctx.runMutation(
      internal.automation.recordIdempotentAutomationEvent,
      {
        idempotencyKey: body.idempotencyKey.trim(),
        eventType: body.eventType.trim(),
        loanId,
        status,
        summary: body.summary.trim(),
        metadata,
      }
    );

    return jsonResponse(result, 200);
  }),
});

export default http;
