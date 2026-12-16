"use client";

import { useState } from "react";
import { UserButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { Award, Inbox, Package, Send, Shield, Wrench } from "lucide-react";
import { api } from "@convex/_generated/api";
import { AllToolsView } from "./views/AllToolsView";
import { MyListingsView } from "./views/MyListingsView";
import { MyRequestsView } from "./views/MyRequestsView";
import { IncomingRequestsView } from "./views/IncomingRequestsView";
import { AdminPanelView } from "./views/AdminPanelView";

type TabId = "all-tools" | "my-listings" | "my-requests" | "incoming" | "admin";

export function AuthenticatedDashboard() {
  const currentUser = useQuery(api.users.getCurrentUser);
  const [activeTab, setActiveTab] = useState<TabId>("all-tools");

  const isAdmin = currentUser?.role === "admin";

  const tabs: Array<{
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    adminOnly?: boolean;
  }> = [
    { id: "all-tools", label: "All Tools", icon: Wrench },
    { id: "my-listings", label: "My Listings", icon: Package },
    { id: "my-requests", label: "My Requests", icon: Send },
    { id: "incoming", label: "Incoming Requests", icon: Inbox },
    { id: "admin", label: "Admin Panel", icon: Shield, adminOnly: true },
  ];

  const visibleTabs = tabs.filter((t) => !t.adminOnly || isAdmin);
  const resolvedTab: TabId =
    activeTab === "admin" && !isAdmin ? "all-tools" : activeTab;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-slate-900">
                LendLoop
              </span>
              <p className="text-[11px] text-slate-500">
                Borrow what you need. Lend what you don&apos;t.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {currentUser?.isTrustedLender && (
              <span className="hidden items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800 ring-1 ring-teal-200 ring-inset sm:inline-flex">
                <Award className="h-3.5 w-3.5" />
                Trusted Lender
              </span>
            )}
            {isAdmin && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-xs font-medium text-white">
                <Shield className="h-3 w-3" />
                Admin
              </span>
            )}
            <UserButton />
          </div>
        </div>

        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-6">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const active = resolvedTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-medium transition ${
                  active
                    ? "border-teal-700 text-teal-800"
                    : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        {currentUser === undefined ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Syncing your account...
          </div>
        ) : currentUser === null ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Finishing sign-in setup...
          </div>
        ) : (
          <>
            {resolvedTab === "all-tools" && <AllToolsView />}
            {resolvedTab === "my-listings" && <MyListingsView />}
            {resolvedTab === "my-requests" && <MyRequestsView />}
            {resolvedTab === "incoming" && <IncomingRequestsView />}
            {resolvedTab === "admin" && isAdmin && <AdminPanelView />}
          </>
        )}
      </main>
    </div>
  );
}
