import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

function requireProcessorOrExec(role: string | null): boolean {
  return role === "processor" || role === "executive" || role === "admin";
}

export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin.from("users").select("role").eq("id", user.id).maybeSingle();
  if (!requireProcessorOrExec(profile?.role ?? null)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";

  if (!q) return NextResponse.json({ loans: [] });

  const { data: loans } = await admin
    .from("loans")
    .select(
      "id,borrower_first_name,borrower_last_name,loan_type,documentation_type," +
      "credit_score_mid,ltv_bps,dti_bps,loan_amount_cents,property_value_cents," +
      "occupancy_type,loan_purpose,is_veteran,is_self_employed,property_state," +
      "current_stage,assigned_loan_officer_name,lendingpad_loan_number"
    )
    .or(
      `borrower_first_name.ilike.%${q}%,borrower_last_name.ilike.%${q}%,lendingpad_loan_number.ilike.%${q}%`
    )
    .order("updated_at", { ascending: false })
    .limit(20);

  return NextResponse.json({ loans: loans ?? [] });
}
