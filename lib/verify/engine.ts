import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { assembleLoanContext } from "@/lib/loans/context";
import { runAllProgramsMatrix } from "./matrix";
import { runVerificationSynthesis } from "@/lib/openai/verify";
import { embedText } from "@/lib/openai/embeddings";
import type { VerificationReport, LoanOverrideFields, LoanVerificationContext } from "./types";

async function retrieveGuidelineChunks(query: string, topK = 16) {
  const admin = createSupabaseAdminClient();
  const queryVec = await embedText(query);

  const { data, error } = await admin.rpc("match_guideline_chunks_verification", {
    query_embedding: queryVec,
    match_count: topK,
    filter_programs: null,
  });

  if (error) {
    console.warn("[engine] RAG retrieval failed:", error.message);
    return [];
  }

  return (data ?? []) as Array<{
    program: string;
    section: string | null;
    page: number | null;
    content: string;
  }>;
}

/**
 * Merge LO-supplied override fields back into the loan context.
 * Overrides are in display units (percentages as %, dollars as $).
 */
function applyOverrides(
  ctx: LoanVerificationContext,
  overrides: LoanOverrideFields
): LoanVerificationContext {
  const loan = { ...ctx.loan };
  const rich = ctx.rich ? { ...ctx.rich } : {
    front_dti: null,
    back_dti: null,
    ltv_ratio_percent: null,
    combined_ltv_ratio_percent: null,
    note_rate: null,
    processing_checklist_json: null,
  };

  if (overrides.credit_score_mid != null) loan.credit_score_mid = overrides.credit_score_mid;
  if (overrides.ltv != null) {
    loan.ltv_bps = Math.round(overrides.ltv * 100);
    rich.ltv_ratio_percent = overrides.ltv;
  }
  if (overrides.loan_amount != null) loan.loan_amount_cents = Math.round(overrides.loan_amount * 100);
  if (overrides.property_value != null) loan.property_value_cents = Math.round(overrides.property_value * 100);
  if (overrides.occupancy_type != null) loan.occupancy_type = overrides.occupancy_type;
  if (overrides.loan_purpose != null) loan.loan_purpose = overrides.loan_purpose;
  if (overrides.documentation_type != null) loan.documentation_type = overrides.documentation_type;
  if (overrides.loan_type != null) loan.loan_type = overrides.loan_type;
  if (overrides.is_veteran != null) loan.is_veteran = overrides.is_veteran;
  if (overrides.is_self_employed != null) loan.is_self_employed = overrides.is_self_employed;
  if (overrides.property_state != null) loan.property_state = overrides.property_state;
  if (overrides.front_dti != null) rich.front_dti = overrides.front_dti;
  if (overrides.back_dti != null) {
    rich.back_dti = overrides.back_dti;
    // Also set dti_bps so matrix gets it even if rich is null later
    loan.dti_bps = Math.round(overrides.back_dti * 100);
  }

  // Recalculate data gaps after overrides
  const gaps: string[] = [];
  if (!loan.credit_score_mid) gaps.push("FICO/credit score");
  if (!rich.back_dti && !loan.dti_bps) gaps.push("back-end DTI");
  if (!loan.ltv_bps) gaps.push("LTV");
  if (!loan.loan_amount_cents) gaps.push("loan amount");
  if (!loan.occupancy_type) gaps.push("occupancy type");
  if (!loan.loan_purpose) gaps.push("loan purpose");
  if (!loan.documentation_type) gaps.push("documentation type");

  return { ...ctx, loan, rich, dataGaps: gaps };
}

export async function runVerification(
  loanId: string,
  jobId: string,
  runBy: string,
  overrides?: LoanOverrideFields
): Promise<VerificationReport> {
  const admin = createSupabaseAdminClient();

  async function updateStep(step: string) {
    await admin.from("verification_jobs_verification").update({ step }).eq("id", jobId);
  }

  await updateStep("Pulling loan context from Supabase…");
  let ctx = await assembleLoanContext(loanId);

  // Merge LO-supplied fields
  if (overrides && Object.keys(overrides).length > 0) {
    ctx = applyOverrides(ctx, overrides);
  }

  await updateStep("Running matrix checks for all programs…");
  const allMatrixChecks = runAllProgramsMatrix(ctx);

  // Build a comprehensive RAG query covering all programs
  const borrower = [ctx.loan.borrower_first_name, ctx.loan.borrower_last_name].filter(Boolean).join(" ");
  const ltv = ctx.loan.ltv_bps ? (ctx.loan.ltv_bps / 100).toFixed(1) : "";
  const dtiBack = ctx.rich?.back_dti ?? (ctx.loan.dti_bps ? ctx.loan.dti_bps / 100 : "");
  const ragQuery = [
    "mortgage eligibility",
    ctx.loan.loan_type ?? "",
    ctx.loan.documentation_type ?? "",
    `FICO ${ctx.loan.credit_score_mid ?? ""}`,
    ltv ? `LTV ${ltv}%` : "",
    dtiBack ? `DTI ${dtiBack}%` : "",
    ctx.loan.occupancy_type ?? "",
    ctx.loan.loan_purpose ?? "",
    ctx.loan.is_veteran ? "veteran VA" : "",
    ctx.loan.is_self_employed ? "self-employed bank statement" : "",
    "conforming FHA VA USDA jumbo non-QM DSCR",
  ]
    .filter(Boolean)
    .join(", ");

  await updateStep("Retrieving guideline passages for all programs (RAG)…");
  const chunks = await retrieveGuidelineChunks(ragQuery);

  await updateStep("Running AI multi-program eligibility analysis (GPT-4o)…");
  const synthesis = await runVerificationSynthesis(ctx, allMatrixChecks, chunks);

  const report: VerificationReport = {
    ...synthesis,
    loanId,
    runAt: new Date().toISOString(),
  };

  await admin
    .from("verification_jobs_verification")
    .update({
      status: "complete",
      step: "Done",
      report_json: report,
      completed_at: new Date().toISOString(),
    })
    .eq("id", jobId);

  await admin.from("verification_reports_verification").insert({
    loan_id: loanId,
    run_by: runBy,
    verdict: report.verdict,
    program_key: report.programKey,
    report_json: report,
    created_at: new Date().toISOString(),
  });

  return report;
}
