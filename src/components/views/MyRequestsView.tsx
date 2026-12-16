"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { AlertTriangle, Award, Bell, XCircle } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { formatRelativeTime, getErrorMessage } from "@/lib/format";

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800 ring-amber-200",
  approved: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  declined: "bg-slate-100 text-slate-600 ring-slate-200",
  returned: "bg-teal-50 text-teal-800 ring-teal-200",
};

export function MyRequestsView() {
  const requests = useQuery(api.loans.listMyRequests);
  const cancelBorrowRequest = useMutation(api.loans.cancelBorrowRequest);
  const [error, setError] = useState<string | null>(null);

  async function handleCancel(loanId: Id<"loans">) {
    setError(null);
    try {
      await cancelBorrowRequest({ loanId });
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">
          My Borrow Requests
        </h2>
        <p className="text-xs text-slate-500">
          Track the status of your borrow requests and automated reminders.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {requests === undefined ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading your requests...
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            No borrow requests yet.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Browse &ldquo;All Tools&rdquo; to request a tool from a neighbor.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-xs">
          {requests.map((req) => (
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
                    Dates:{" "}
                    <strong className="font-medium text-slate-700">
                      {req.startDate} to {req.endDate}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    Lender: {req.ownerName}
                    {req.ownerIsTrustedLender && (
                      <Award
                        className="h-3.5 w-3.5 text-teal-700"
                        aria-label="Trusted Lender"
                      />
                    )}
                  </span>
                </div>

                {(req.lastReminderSentAt ||
                  req.lastNotificationSentAt ||
                  req.lastAutomationSummary) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-500">
                    <Bell className="h-3.5 w-3.5 text-teal-700" />
                    {req.lastReminderSentAt ? (
                      <span>
                        Reminder sent{" "}
                        {formatRelativeTime(req.lastReminderSentAt)}
                      </span>
                    ) : req.lastNotificationSentAt ? (
                      <span>
                        {req.lastAutomationSummary ?? "Notification sent"}{" "}
                        {formatRelativeTime(req.lastNotificationSentAt)}
                      </span>
                    ) : (
                      <span>{req.lastAutomationSummary}</span>
                    )}
                  </div>
                )}
              </div>

              {req.status === "pending" && (
                <button
                  type="button"
                  onClick={() => handleCancel(req._id)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Cancel Request
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
