"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { AlertTriangle, Bell, Check, RotateCcw, X } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { formatRelativeTime, getErrorMessage } from "@/lib/format";

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800 ring-amber-200",
  approved: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  declined: "bg-slate-100 text-slate-600 ring-slate-200",
  returned: "bg-teal-50 text-teal-800 ring-teal-200",
};

export function IncomingRequestsView() {
  const requests = useQuery(api.loans.listIncomingRequests);
  const approveLoan = useMutation(api.loans.approveLoan);
  const declineLoan = useMutation(api.loans.declineLoan);
  const markLoanReturned = useMutation(api.loans.markLoanReturned);

  const [busyId, setBusyId] = useState<Id<"loans"> | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  async function runAction(
    loanId: Id<"loans">,
    fn: (args: { loanId: Id<"loans"> }) => Promise<unknown>,
    successMsg: string
  ) {
    setBusyId(loanId);
    setFeedback(null);
    try {
      await fn({ loanId });
      setFeedback({ type: "success", message: successMsg });
    } catch (err) {
      setFeedback({ type: "error", message: getErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">
          Incoming Requests
        </h2>
        <p className="text-xs text-slate-500">
          Approve or decline borrow requests for your tools, and mark active
          loans returned.
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {requests === undefined ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading incoming requests...
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            No incoming borrow requests yet.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs">
          {requests.map((req) => {
            const isBusy = busyId === req._id;

            return (
              <div
                key={req._id}
                className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-slate-900">
                      {req.toolName}
                    </h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${
                        STATUS_STYLES[req.status] ?? STATUS_STYLES.pending
                      }`}
                    >
                      {req.status}
                    </span>
                    {req.isOverdue && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-rose-200 ring-inset">
                        <AlertTriangle className="h-3 w-3" />
                        Overdue
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span>
                      Borrower:{" "}
                      <strong className="font-medium text-slate-700">
                        {req.borrowerName}
                      </strong>
                    </span>
                    <span>
                      Dates:{" "}
                      <strong className="font-medium text-slate-700">
                        {req.startDate} to {req.endDate}
                      </strong>
                    </span>
                  </div>

                  {(req.lastReminderSentAt || req.lastNotificationSentAt) && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Bell className="h-3.5 w-3.5 text-teal-700" />
                      {req.lastReminderSentAt ? (
                        <span>
                          Reminder sent{" "}
                          {formatRelativeTime(req.lastReminderSentAt)}
                        </span>
                      ) : (
                        <span>
                          {req.lastAutomationSummary ?? "Notification sent"}{" "}
                          {formatRelativeTime(req.lastNotificationSentAt!)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {req.status === "pending" && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runAction(
                            req._id,
                            approveLoan,
                            "Borrow request approved."
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runAction(
                            req._id,
                            declineLoan,
                            "Borrow request declined."
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        Decline
                      </button>
                    </>
                  )}
                  {req.status === "approved" && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        runAction(
                          req._id,
                          markLoanReturned,
                          "Loan marked as returned. Tool is available again."
                        )
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Mark Returned
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
