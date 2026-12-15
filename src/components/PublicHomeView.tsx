"use client";

import { SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { ArrowRight, ShieldCheck, Wrench } from "lucide-react";
import { api } from "@convex/_generated/api";
import {
  TOOL_CATEGORY_LABELS,
  type ToolCategory,
} from "@convex/lib/constants";

export function PublicHomeView() {
  const availableTools = useQuery(api.tools.listPublicAvailableTools);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Wrench className="h-5 w-5" />
            </div>
            <span className="text-lg font-semibold tracking-tight text-slate-900">
              LendLoop
            </span>
          </div>

          <SignInButton mode="modal">
            <button
              type="button"
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-teal-800"
            >
              Sign in to lend or borrow
              <ArrowRight className="h-4 w-4" />
            </button>
          </SignInButton>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-12">
        <section className="mb-10 rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              LendLoop
            </h1>
            <p className="mt-2 text-lg text-slate-600">
              Borrow what you need. Lend what you don&apos;t.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-slate-500">
              A privacy-first neighborhood tool library. Browse available tools
              below, then sign in to request a borrow window or share tools with
              your community.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <SignInButton mode="modal">
                <button
                  type="button"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-teal-800"
                >
                  Sign in to lend or borrow
                  <ArrowRight className="h-4 w-4" />
                </button>
              </SignInButton>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-teal-700" />
                Owner details are never exposed publicly
              </span>
            </div>
          </div>
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Available Tools
            </h2>
            <span className="text-xs text-slate-500">
              Read-only public catalog
            </span>
          </div>

          {availableTools === undefined ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
                />
              ))}
            </div>
          ) : availableTools.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                No available tools listed yet.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Sign in to be the first neighbor to list a tool.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {availableTools.map((tool) => (
                <article
                  key={tool.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-medium text-slate-900">{tool.name}</h3>
                    <span className="inline-flex shrink-0 items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200 ring-inset">
                      Available
                    </span>
                  </div>
                  <p className="mt-3 text-xs font-medium text-slate-500">
                    {TOOL_CATEGORY_LABELS[tool.category as ToolCategory] ??
                      tool.category}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
