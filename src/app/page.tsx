"use client";

import { Authenticated, AuthLoading, Unauthenticated } from "convex/react";
import { PublicHomeView } from "@/components/PublicHomeView";
import { AuthenticatedDashboard } from "@/components/AuthenticatedDashboard";

export default function HomePage() {
  return (
    <>
      <AuthLoading>
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Loading LendLoop...</p>
        </div>
      </AuthLoading>
      <Unauthenticated>
        <PublicHomeView />
      </Unauthenticated>
      <Authenticated>
        <AuthenticatedDashboard />
      </Authenticated>
    </>
  );
}
