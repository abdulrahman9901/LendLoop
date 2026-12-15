"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { Award, CheckCircle2, Clock } from "lucide-react";
import { api } from "@convex/_generated/api";
import {
  TOOL_CATEGORIES,
  TOOL_CATEGORY_LABELS,
  TOOL_CONDITION_LABELS,
  type ToolCategory,
  type ToolCondition,
} from "@convex/lib/constants";

export function AllToolsView() {
  const [selectedCategory, setSelectedCategory] = useState<
    ToolCategory | "all"
  >("all");

  const tools = useQuery(
    api.tools.listAuthenticatedTools,
    selectedCategory === "all" ? {} : { category: selectedCategory }
  );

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

      {tools === undefined ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
      ) : tools.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">
            No tools found in this category.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((tool) => {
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
                  ) : (
                    <span className="block rounded-lg border border-slate-200 bg-slate-50 py-2 text-center text-xs text-slate-500">
                      Borrow requests coming in Milestone 4
                    </span>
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
