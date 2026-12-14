"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import { ArrowRight, Shield, Wrench } from "lucide-react";
import { api } from "@convex/_generated/api";

function SignedInShell() {
  const currentUser = useQuery(api.users.getCurrentUser);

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

          <div className="flex items-center gap-3">
            {currentUser?.role === "admin" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-xs font-medium text-white">
                <Shield className="h-3.5 w-3.5" />
                Admin
              </span>
            )}
            <UserButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome{currentUser ? `, ${currentUser.name}` : ""}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {currentUser
              ? `Signed in and synced to Convex as role: ${currentUser.role}.`
              : "Syncing your Clerk identity into Convex..."}
          </p>
        </section>
      </main>
    </div>
  );
}

function SignedOutShell() {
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
        <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xs">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            LendLoop
          </h1>
          <p className="mt-2 text-lg text-slate-600">
            Borrow what you need. Lend what you don&apos;t.
          </p>
          <div className="mt-6">
            <SignInButton mode="modal">
              <button
                type="button"
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-teal-800"
              >
                Sign in to lend or borrow
                <ArrowRight className="h-4 w-4" />
              </button>
            </SignInButton>
          </div>
        </section>
      </main>
    </div>
  );
}

export default function HomePage() {
  return (
    <>
      <AuthLoading>
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading LendLoop...</p>
        </div>
      </AuthLoading>
      <Unauthenticated>
        <SignedOutShell />
      </Unauthenticated>
      <Authenticated>
        <SignedInShell />
      </Authenticated>
    </>
  );
}
