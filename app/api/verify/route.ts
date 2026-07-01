import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { runVerification } from "@/lib/verify/engine";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
export const runtime = "nodejs";

function requireProcessorOrExec(role: string | null): boolean {
  return role === "processor" || role === "executive" || role === "admin";
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin.from("users").select("role").eq("id", user.id).maybeSingle();
  if (!requireProcessorOrExec(profile?.role ?? null)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json() as { loanId?: string; overrideFields?: Record<string, unknown> };
  const loanId = body.loanId?.trim();
  if (!loanId) return NextResponse.json({ error: "loanId required" }, { status: 400 });

  const overrides = body.overrideFields ?? {};

  const { data: job, error: jobErr } = await admin
    .from("verification_jobs_verification")
    .insert({
      loan_id: loanId,
      status: "running",
      step: "Starting…",
      run_by: user.id,
      created_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (jobErr || !job) {
    return NextResponse.json({ error: "Failed to create job" }, { status: 500 });
  }

  // Run inline — Vercel maxDuration:300 handles this
  try {
    const report = await runVerification(loanId, job.id, user.id, overrides);
    return NextResponse.json({ jobId: job.id, status: "complete", report });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await admin
      .from("verification_jobs_verification")
      .update({ status: "failed", error: msg, completed_at: new Date().toISOString() })
      .eq("id", job.id);
    return NextResponse.json({ error: msg, jobId: job.id }, { status: 500 });
  }
}
