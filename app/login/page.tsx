"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") || "/";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || `Sign-in failed (${res.status})`);
        return;
      }
      router.push(next.startsWith("/") ? next : "/");
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-4 py-12"
      style={{ background: "var(--cream-50)" }}
    >
      <div
        className="w-full max-w-md rounded-2xl p-8"
        style={{
          background: "#fff",
          border: "1.5px solid var(--border-soft)",
          boxShadow: "var(--shadow-md)",
        }}
      >
        {/* Brand */}
        <div className="flex items-center gap-3 mb-8">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-lg"
            style={{ background: "linear-gradient(135deg, #C9A24B, #B68F3C)", color: "#0E2B1E" }}
          >
            Q
          </div>
          <div>
            <div className="font-semibold text-sm" style={{ color: "var(--ink-900)" }}>
              QuestRock
            </div>
            <div className="text-xs" style={{ color: "var(--ink-500)" }}>
              Verification Bot
            </div>
          </div>
        </div>

        <h1 className="text-xl font-semibold mb-1" style={{ color: "var(--ink-900)" }}>
          Sign in
        </h1>
        <p className="text-sm mb-6" style={{ color: "var(--ink-500)" }}>
          Processor and executive access only
        </p>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--ink-500)" }}>
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl px-4 py-2.5 text-sm outline-none"
              style={{ border: "1.5px solid var(--border)", background: "var(--cream-50)" }}
              autoComplete="username"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--ink-500)" }}>
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl px-4 py-2.5 text-sm outline-none"
              style={{ border: "1.5px solid var(--border)", background: "var(--cream-50)" }}
              autoComplete="current-password"
              required
            />
          </div>

          {error && (
            <p className="text-sm px-3 py-2 rounded-lg" style={{ background: "#FCEEEC", color: "#A33B2E" }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-xl py-3 text-sm font-semibold transition-opacity disabled:opacity-60"
            style={{ background: "linear-gradient(135deg, var(--green-900), var(--green-950))", color: "#F4EFDD" }}
          >
            {pending ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm" style={{ color: "var(--ink-500)" }}>
          Loading…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
