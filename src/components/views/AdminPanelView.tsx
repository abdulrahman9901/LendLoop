"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Activity, AlertTriangle, Award, Shield, Trash2 } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { formatRelativeTime, getErrorMessage } from "@/lib/format";

export function AdminPanelView() {
  const allLoans = useQuery(api.loans.listAllLoansForAdmin);
  const lenders = useQuery(api.users.listLendersForAdmin);
  const allTools = useQuery(api.tools.listAuthenticatedTools, {});
  const automationEvents = useQuery(
    api.automation.listRecentAutomationEventsForAdmin
  );

  const setTrustedLender = useMutation(api.users.setTrustedLender);
  const deleteTool = useMutation(api.tools.deleteTool);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  async function handleToggleTrusted(
    userId: Id<"users">,
    currentValue: boolean
  ) {
    setFeedback(null);
    try {
      await setTrustedLender({ userId, isTrustedLender: !currentValue });
      setFeedback({
        type: "success",
        message: !currentValue
          ? "Marked lender as Trusted Lender."
          : "Removed Trusted Lender badge.",
      });
    } catch (err) {
      setFeedback({ type: "error", message: getErrorMessage(err) });
    }
  }

  async function handleRemoveTool(toolId: Id<"tools">, name: string) {
    if (!window.confirm(`Admin action: remove tool listing "${name}"?`)) return;
    setFeedback(null);
    try {
      await deleteTool({ toolId });
      setFeedback({ type: "success", message: `Removed listing "${name}".` });
    } catch (err) {
      setFeedback({ type: "error", message: getErrorMessage(err) });
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-900">
        <Shield className="h-4 w-4 shrink-0 text-teal-700" />
        <span>
          <strong>Admin Console</strong> — All actions are enforced server-side
          in Convex via <code className="font-mono">requireAdmin(ctx)</code>.
        </span>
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

      {/* 1. Lenders & Trusted Lender Badges */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          Lenders &amp; Trusted Status
        </h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Listings</th>
                <th className="px-4 py-3 font-medium">Trusted Lender</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lenders === undefined ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-slate-400">
                    Loading lenders...
                  </td>
                </tr>
              ) : lenders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-slate-500">
                    No users found.
                  </td>
                </tr>
              ) : (
                lenders.map((u) => (
                  <tr key={u._id}>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {u.name}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{u.email}</td>
                    <td className="px-4 py-3 capitalize text-slate-600">
                      {u.role}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{u.toolCount}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleTrusted(u._id, u.isTrustedLender)
                        }
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                          u.isTrustedLender
                            ? "bg-teal-700 text-white hover:bg-teal-800"
                            : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <Award className="h-3.5 w-3.5" />
                        {u.isTrustedLender ? "Trusted" : "Mark Trusted"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. All Platform Loans */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          All Platform Loans
        </h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Tool</th>
                <th className="px-4 py-3 font-medium">Lender</th>
                <th className="px-4 py-3 font-medium">Borrower</th>
                <th className="px-4 py-3 font-medium">Window</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Automation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {allLoans === undefined ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-slate-400">
                    Loading loans...
                  </td>
                </tr>
              ) : allLoans.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-slate-500">
                    No loans recorded yet.
                  </td>
                </tr>
              ) : (
                allLoans.map((loan) => (
                  <tr key={loan._id}>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {loan.toolName}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {loan.ownerName}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {loan.borrowerName}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {loan.startDate} → {loan.endDate}
                    </td>
                    <td className="px-4 py-3">
                      <span className="capitalize text-slate-700">
                        {loan.status}
                      </span>
                      {loan.isOverdue && (
                        <span className="ml-2 inline-flex items-center gap-0.5 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                          <AlertTriangle className="h-3 w-3" />
                          Overdue
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {loan.lastReminderSentAt
                        ? `Reminder ${formatRelativeTime(loan.lastReminderSentAt)}`
                        : loan.lastAutomationSummary ?? "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Moderation: Remove Any Listing */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          All Tool Listings (Moderation)
        </h2>
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-xs">
          {allTools === undefined ? (
            <p className="p-4 text-xs text-slate-400">Loading listings...</p>
          ) : allTools.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">No tools listed.</p>
          ) : (
            allTools.map((tool) => (
              <div
                key={tool._id}
                className="flex items-center justify-between gap-4 px-4 py-3 text-xs"
              >
                <div>
                  <span className="font-medium text-slate-900">{tool.name}</span>
                  <span className="ml-2 text-slate-500">
                    by {tool.ownerName} · {tool.category} · {tool.availability}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveTool(tool._id, tool.name)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* 4. Automation & Error Audit Log */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <Activity className="h-4 w-4 text-teal-700" />
          Recent n8n Automation Events
        </h2>
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-xs">
          {automationEvents === undefined ? (
            <p className="p-4 text-xs text-slate-400">Loading events...</p>
          ) : automationEvents.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">
              No automation events logged yet.
            </p>
          ) : (
            automationEvents.map((ev) => (
              <div
                key={ev._id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      ev.status === "failed"
                        ? "bg-rose-50 text-rose-700"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {ev.eventType}
                  </span>
                  <span className="text-slate-700">{ev.summary}</span>
                </div>
                <span className="text-slate-400">
                  {formatRelativeTime(ev.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
