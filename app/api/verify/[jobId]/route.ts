import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> }
) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { jobId } = await params;
  const admin = createSupabaseAdminClient();

  const { data: job, error } = await admin
    .from("verification_jobs_verification")
    .select("id,loan_id,status,step,report_json,error,run_by,created_at,completed_at")
    .eq("id", jobId)
    .single();

  if (error || !job) return NextResponse.json({ error: "Job not found" }, { status: 404 });

  if (job.run_by !== user.id) {
    const { data: profile } = await admin.from("users").select("role").eq("id", user.id).maybeSingle();
    const role = profile?.role ?? "";
    if (role !== "executive" && role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  return NextResponse.json(job);
}
