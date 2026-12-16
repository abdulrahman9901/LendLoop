"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { Award, Calendar, CheckCircle2, Clock } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  TOOL_CATEGORIES,
  TOOL_CATEGORY_LABELS,
  TOOL_CONDITION_LABELS,
  type ToolCategory,
  type ToolCondition,
} from "@convex/lib/constants";
import { getErrorMessage, getTodayInputDate } from "@/lib/format";
import { useStableQuery } from "@/lib/useStableQuery";

export function AllToolsView() {
  const [selectedCategory, setSelectedCategory] = useState<
    ToolCategory | "all"
  >("all");
  const [borrowingToolId, setBorrowingToolId] = useState<Id<"tools"> | null>(
    null
  );
  const [startDate, setStartDate] = useState(getTodayInputDate());
  const [endDate, setEndDate] = useState(getTodayInputDate());
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const tools = useStableQuery(
    api.tools.listAuthenticatedTools,
    selectedCategory === "all" ? {} : { category: selectedCategory }
  );
  const createBorrowRequest = useMutation(api.loans.createBorrowRequest);

  async function handleBorrowSubmit(e: React.FormEvent, toolId: Id<"tools">) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await createBorrowRequest({ toolId, startDate, endDate });
      setBorrowingToolId(null);
      setFeedback({
        type: "success",
        message: "Borrow request sent to the lender.",
      });
    } catch (err) {
      setFeedback({ type: "error", message: getErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategory("all")}
          className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
            selectedCategory === "all"
              ? "bg-teal-700 text-white"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          All Categories
        </button>
        {TOOL_CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setSelectedCategory(category)}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              selectedCategory === category
                ? "bg-teal-700 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {TOOL_CATEGORY_LABELS[category]}
          </button>
        ))}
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

      {tools === undefined ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading tools...
        </div>
      ) : tools.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            {selectedCategory === "all"
              ? "No tools listed yet."
              : "No tools found in this category."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((tool) => {
            const isOpen = borrowingToolId === tool._id;
            const isAvailable = tool.availability === "available";

            return (
              <article
                key={tool._id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-slate-900">{tool.name}</h3>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                        isAvailable
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                          : "bg-amber-50 text-amber-700 ring-amber-200"
                      }`}
                    >
                      {isAvailable ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <Clock className="h-3 w-3" />
                      )}
                      {isAvailable ? "Available" : "On Loan"}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                      {TOOL_CATEGORY_LABELS[tool.category as ToolCategory]}
                    </span>
                    <span>
                      Condition:{" "}
                      {TOOL_CONDITION_LABELS[tool.condition as ToolCondition]}
                    </span>
                  </div>

                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    {tool.description}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <span>Listed by {tool.ownerName}</span>
                    {tool.ownerIsTrustedLender && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 font-medium text-teal-800 ring-1 ring-teal-200 ring-inset">
                        <Award className="h-3 w-3" />
                        Trusted Lender
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4">
                  {tool.isOwnTool ? (
                    <span className="block rounded-lg bg-slate-50 py-2 text-center text-xs font-medium text-slate-500">
                      Your listing
                    </span>
                  ) : isOpen ? (
                    <form
                      onSubmit={(e) => handleBorrowSubmit(e, tool._id)}
                      className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block text-xs font-medium text-slate-700">
                          Start date
                          <input
                            type="date"
                            required
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                          />
                        </label>
                        <label className="block text-xs font-medium text-slate-700">
                          End date
                          <input
                            type="date"
                            required
                            min={startDate}
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                          />
                        </label>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={submitting}
                          className="flex-1 cursor-pointer rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                          {submitting ? "Sending..." : "Submit Request"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setBorrowingToolId(null)}
                          className="cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => {
                        const today = getTodayInputDate();
                        setStartDate(today);
                        setEndDate(today);
                        setBorrowingToolId(tool._id);
                        setFeedback(null);
                      }}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-medium text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      {isAvailable ? "Request to Borrow" : "Currently On Loan"}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
