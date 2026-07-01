import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { LoanVerificationContext } from "@/lib/verify/types";

export async function assembleLoanContext(loanId: string): Promise<LoanVerificationContext> {
  const admin = createSupabaseAdminClient();

  const { data: loan, error: loanErr } = await admin
    .from("loans")
    .select(
      "id,shape_record_id,lendingpad_loan_uuid,lendingpad_loan_number," +
      "borrower_first_name,borrower_last_name," +
      "loan_type,loan_purpose,documentation_type," +
      "credit_score_mid,ltv_bps,cltv_bps,dti_bps," +
      "loan_amount_cents,property_value_cents," +
      "occupancy_type,property_state," +
      "is_self_employed,is_veteran," +
      "current_stage,assigned_loan_officer_name," +
      "note_rate_bps,is_restructure_hold," +
      "lock_expiration_date,closing_date"
    )
    .eq("id", loanId)
    .single();

  if (loanErr || !loan) throw new Error(`Loan not found: ${loanId}`);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const typedLoan = loan as any as LoanVerificationContext["loan"];

  const { data: rich } = await admin
    .from("rich_loan_data")
    .select("front_dti,back_dti,ltv_ratio_percent,combined_ltv_ratio_percent,note_rate,processing_checklist_json")
    .eq("loan_id", loanId)
    .maybeSingle();

  const { data: conditions } = await admin
    .from("conditions")
    .select("status")
    .eq("loan_id", loanId)
    .eq("status", "open");

  const { data: docs } = await admin
    .from("loan_documents")
    .select("name,document_type")
    .eq("loan_id", loanId);

  const openConditionsCount = conditions?.length ?? 0;
  const presentDocTypes = (docs ?? []).map((d) => d.document_type ?? d.name ?? "").filter(Boolean);

  // Identify data gaps
  const dataGaps: string[] = [];
  if (!typedLoan.credit_score_mid) dataGaps.push("credit_score_mid");
  if (!typedLoan.ltv_bps && !rich?.ltv_ratio_percent) dataGaps.push("LTV");
  if (!typedLoan.dti_bps && !rich?.back_dti) dataGaps.push("DTI");
  if (!typedLoan.loan_type) dataGaps.push("loan_type");
  if (!typedLoan.loan_amount_cents) dataGaps.push("loan_amount");

  return {
    loan: typedLoan,
    rich: rich
      ? {
          front_dti: rich.front_dti,
          back_dti: rich.back_dti,
          ltv_ratio_percent: rich.ltv_ratio_percent,
          combined_ltv_ratio_percent: rich.combined_ltv_ratio_percent,
          note_rate: rich.note_rate,
          processing_checklist_json: rich.processing_checklist_json as Record<string, unknown> | null,
        }
      : null,
    openConditionsCount,
    presentDocTypes,
    creditReport: null,
    dataGaps,
  };
}
