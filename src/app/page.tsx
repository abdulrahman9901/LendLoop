import { Wrench } from "lucide-react";

export default function HomePage() {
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
          <span className="text-xs font-medium text-slate-500">
            Neighborhood Tool Library
          </span>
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
          <p className="mt-4 max-w-xl text-sm text-slate-500">
            Base Next.js + Tailwind scaffold is ready. Next up: wiring Clerk
            authentication and the Convex database.
          </p>
        </section>
      </main>
    </div>
  );
}
