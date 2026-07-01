import type { LoanVerificationContext, EligibilityCheck, CheckStatus } from "./types";

function bpsToPercent(bps: number | null): number | null {
  if (bps == null) return null;
  return Math.round((bps / 100) * 10) / 10;
}

function centsToK(cents: number | null): string | null {
  if (cents == null) return null;
  return `$${Math.round(cents / 1000)}k`;
}

function check(
  id: string,
  label: string,
  actual: number | string | null,
  required: number | string | null,
  status: CheckStatus,
  citation: string | null,
  note?: string
): EligibilityCheck {
  return { id, label, status, actual, required, citation, note: note ?? null };
}

/** Hard numeric gates per program from deterministic matrix data. */
export function runMatrixChecks(
  ctx: LoanVerificationContext,
  programKey: string
): EligibilityCheck[] {
  const { loan, rich } = ctx;
  const fico = loan.credit_score_mid;
  const ltv = bpsToPercent(loan.ltv_bps);
  const cltv = bpsToPercent(loan.cltv_bps);
  const dtiBack = rich?.back_dti ?? bpsToPercent(loan.dti_bps);
  const dtiFront = rich?.front_dti ?? null;
  const loanAmt = loan.loan_amount_cents ? loan.loan_amount_cents / 100 : null;
  const results: EligibilityCheck[] = [];

  if (programKey === "fha") {
    if (fico !== null) {
      if (fico >= 580) results.push(check("fico_min", "Minimum FICO (3.5% down)", fico, 580, "pass", "FHA Guide — Min FICO 580 for 3.5% down"));
      else if (fico >= 500) results.push(check("fico_min", "Minimum FICO (10% down required)", fico, 500, "warn", "FHA Guide — 500–579 FICO requires 10% down", "10% down required at this FICO"));
      else results.push(check("fico_min", "Minimum FICO", fico, 500, "fail", "FHA Guide — Min FICO 500"));
    } else {
      results.push(check("fico_min", "Minimum FICO", null, 580, "skip", null, "FICO not on file"));
    }
    if (dtiBack !== null) {
      const status: CheckStatus = dtiBack <= 43 ? "pass" : dtiBack <= 56.9 ? "warn" : "fail";
      results.push(check("dti_max", "Max Back-End DTI", `${dtiBack}%`, "56.9% (AUS approval)", status, "FHA Guide — Max DTI 56.9% with AUS approval", dtiBack > 43 && dtiBack <= 56.9 ? "AUS approval required above 43%" : undefined));
    } else {
      results.push(check("dti_max", "Max Back-End DTI", null, "43% / 56.9% AUS", "skip", null, "DTI not on file — required for FHA eligibility"));
    }
    if (ltv !== null) {
      const status: CheckStatus = ltv <= 96.5 ? "pass" : "fail";
      results.push(check("ltv_max", "Max LTV", `${ltv}%`, "96.5%", status, "FHA Guide — Max LTV 96.5%"));
    } else {
      results.push(check("ltv_max", "Max LTV", null, "96.5%", "skip", null, "LTV not on file"));
    }
    if (dtiFront !== null) {
      const status: CheckStatus = dtiFront <= 31 ? "pass" : dtiFront <= 46.9 ? "warn" : "fail";
      results.push(check("dti_front", "Front-End DTI", `${dtiFront}%`, "31% / 46.9% AUS", status, "FHA Guide — Front DTI 31% standard"));
    }
  }

  if (programKey === "conforming") {
    if (fico !== null) {
      const status: CheckStatus = fico >= 620 ? "pass" : "fail";
      results.push(check("fico_min", "Minimum FICO", fico, 620, status, "Conforming Guide — Min 620 FICO"));
    } else {
      results.push(check("fico_min", "Minimum FICO", null, 620, "skip", null, "FICO not on file"));
    }
    if (dtiBack !== null) {
      const status: CheckStatus = dtiBack <= 45 ? "pass" : dtiBack <= 50 ? "warn" : "fail";
      results.push(check("dti_max", "Max DTI", `${dtiBack}%`, "45% / 50% DU approval", status, "Conforming Guide — Fannie/Freddie max DTI"));
    } else {
      results.push(check("dti_max", "Max DTI", null, "45% / 50% DU", "skip", null, "DTI not on file"));
    }
    if (loanAmt !== null) {
      const limit2025 = 806_500;
      const status: CheckStatus = loanAmt <= limit2025 ? "pass" : "fail";
      results.push(check("loan_limit", "Conforming Loan Limit 2025", centsToK(loan.loan_amount_cents), "$806,500", status, "FHFA 2025 conforming limit"));
    }
    if (ltv !== null) {
      const status: CheckStatus = ltv <= 97 ? "pass" : "fail";
      results.push(check("ltv_max", "Max LTV (owner-occ)", `${ltv}%`, "97%", status, "Conforming Guide — Max LTV 97%"));
    }
  }

  if (programKey === "va" || programKey === "va_irrrl") {
    if (loan.is_veteran === false) {
      results.push(check("va_eligibility", "VA Eligibility", "Not marked veteran", "Required", "fail", "VA Guide — must have VA entitlement"));
    } else if (loan.is_veteran === true) {
      results.push(check("va_eligibility", "VA Eligibility", "Veteran — confirmed", "Required", "pass", "VA Guide"));
    } else {
      results.push(check("va_eligibility", "VA Eligibility", "Unknown", "Required", "skip", null, "Veteran status not confirmed — required for VA"));
    }
    if (fico !== null) {
      const status: CheckStatus = fico >= 580 ? "pass" : "warn";
      results.push(check("fico_min", "FICO (overlay guideline)", fico, 580, status, "VA Guide — no statutory min; common overlay 580"));
    } else {
      results.push(check("fico_min", "FICO (overlay)", null, "580 overlay", "skip", null, "FICO not on file"));
    }
    if (dtiBack !== null) {
      const status: CheckStatus = dtiBack <= 41 ? "pass" : dtiBack <= 60 ? "warn" : "fail";
      results.push(check("dti_max", "Max DTI", `${dtiBack}%`, "41% / 60% with residual", status, "VA Guide — 41% benchmark; compensating factors above"));
    } else {
      results.push(check("dti_max", "Max DTI", null, "41% / 60% residual", "skip", null, "DTI not on file"));
    }
  }

  if (programKey === "usda") {
    if (fico !== null) {
      const status: CheckStatus = fico >= 640 ? "pass" : fico >= 580 ? "warn" : "fail";
      results.push(check("fico_min", "Minimum FICO (GUS)", fico, 640, status, "USDA Guide — min 640 for GUS accept", fico < 640 && fico >= 580 ? "Manual underwrite possible 580+" : undefined));
    } else {
      results.push(check("fico_min", "Minimum FICO", null, 640, "skip", null, "FICO not on file"));
    }
    if (dtiBack !== null) {
      const status: CheckStatus = dtiBack <= 41 ? "pass" : dtiBack <= 44 ? "warn" : "fail";
      results.push(check("dti_max", "Max Back-End DTI", `${dtiBack}%`, "41% (44% w/ exception)", status, "USDA Guide"));
    } else {
      results.push(check("dti_max", "Max DTI", null, "41%", "skip", null, "DTI not on file"));
    }
    if (ltv !== null) {
      const status: CheckStatus = ltv <= 100 ? "pass" : "fail";
      results.push(check("ltv_max", "Max LTV (100% financing)", `${ltv}%`, "100%", status, "USDA Guide — 100% LTV + financed guarantee fee"));
    }
    // USDA income limits
    results.push(check("usda_rural", "Rural/eligible area", loan.property_state ?? "—", "USDA-eligible area", "skip", null, "Must verify property is in USDA-eligible rural area at eligibility.sc.egov.usda.gov"));
    results.push(check("usda_income", "Household income limit", "—", "≤115% area median income", "skip", null, "Income must be at or below 115% of area median — confirm with USDA tool"));
  }

  if (programKey === "jumbo") {
    if (fico !== null) {
      const status: CheckStatus = fico >= 700 ? "pass" : fico >= 680 ? "warn" : "fail";
      results.push(check("fico_min", "Minimum FICO", fico, 700, status, "Jumbo Guide — min 700 typical; 680 with restrictions"));
    } else {
      results.push(check("fico_min", "Minimum FICO", null, 700, "skip", null, "FICO not on file"));
    }
    if (dtiBack !== null) {
      const status: CheckStatus = dtiBack <= 43 ? "pass" : "fail";
      results.push(check("dti_max", "Max DTI", `${dtiBack}%`, "43%", status, "Jumbo Guide"));
    } else {
      results.push(check("dti_max", "Max DTI", null, "43%", "skip", null, "DTI not on file"));
    }
    if (ltv !== null) {
      const status: CheckStatus = ltv <= 80 ? "pass" : ltv <= 90 ? "warn" : "fail";
      results.push(check("ltv_max", "Max LTV", `${ltv}%`, "80% standard / 90% with MI", status, "Jumbo Guide"));
    }
    if (loanAmt !== null) {
      const conformingLimit = 806_500;
      const status: CheckStatus = loanAmt > conformingLimit ? "pass" : "warn";
      results.push(check("jumbo_min", "Loan > conforming limit", centsToK(loan.loan_amount_cents), `> $806,500`, status, "Jumbo Guide — required to exceed conforming", loanAmt <= conformingLimit ? "Loan amount is within conforming limits — Jumbo not needed" : undefined));
    }
    results.push(check("reserves", "Cash reserves (jumbo)", "—", "6–12 months PITI", "skip", null, "Jumbo typically requires 6–12 months reserves — verify with lender"));
  }

  if (programKey === "flex_nqm" || programKey === "flex_nqm_dscr" || programKey === "tls_flex_nqm") {
    if (fico !== null) {
      const status: CheckStatus = fico >= 660 ? "pass" : fico >= 620 ? "warn" : "fail";
      results.push(check("fico_min", "Minimum FICO", fico, 660, status, "Non-QM Guide — min 660 standard; 620 with LTV/reserves overlay"));
    } else {
      results.push(check("fico_min", "Minimum FICO", null, 660, "skip", null, "FICO not on file"));
    }
    if (ltv !== null) {
      const status: CheckStatus = ltv <= 80 ? "pass" : ltv <= 85 ? "warn" : "fail";
      results.push(check("ltv_max", "Max LTV (Non-QM)", `${ltv}%`, "80% standard / 85% w/ overlay", status, "Non-QM Guide"));
    }
    if (dtiBack !== null) {
      const status: CheckStatus = dtiBack <= 50 ? "pass" : dtiBack <= 55 ? "warn" : "fail";
      results.push(check("dti_max", "Max DTI (Non-QM)", `${dtiBack}%`, "50% / 55% w/ overlay", status, "Non-QM Guide — higher DTI allowed vs conforming"));
    }
    // Documentation check
    const isAltDoc = ["bank statement", "asset depletion", "1099", "p&l"].some(
      (d) => loan.documentation_type?.toLowerCase().includes(d)
    );
    results.push(check("alt_doc", "Alternative documentation", loan.documentation_type ?? "—", "Bank Stmt / Asset Depletion / 1099 / Full Doc", isAltDoc || loan.documentation_type ? "pass" : "skip", "Non-QM Guide — various alt-doc options available"));
  }

  if (programKey === "dscr") {
    if (fico !== null) {
      const status: CheckStatus = fico >= 660 ? "pass" : fico >= 620 ? "warn" : "fail";
      results.push(check("fico_min", "Minimum FICO", fico, 660, status, "DSCR Matrix — min 660"));
    } else {
      results.push(check("fico_min", "Minimum FICO", null, 660, "skip", null, "FICO not on file"));
    }
    const ltvForDscr = cltv ?? ltv;
    if (ltvForDscr !== null) {
      const status: CheckStatus = ltvForDscr <= 75 ? "pass" : ltvForDscr <= 80 ? "warn" : "fail";
      results.push(check("dscr_ltv", "Max LTV (DSCR)", `${ltvForDscr}%`, "75–80%", status, "DSCR Matrix — investment property LTV cap"));
    } else {
      results.push(check("dscr_ltv", "Max LTV (DSCR)", null, "75–80%", "skip", null, "LTV not on file"));
    }
    results.push(check("dscr_ratio", "DSCR ratio (NOI / PITIA)", "—", "≥ 1.0 (1.2+ preferred)", "skip", null, "DSCR = monthly rent ÷ monthly PITIA — provide rental income and expenses"));
    results.push(check("investment_only", "Investment property use", loan.occupancy_type ?? "—", "Investment / Non-Owner Occupied", loan.occupancy_type?.toLowerCase().includes("invest") ? "pass" : "warn", "DSCR is for investment / rental properties only"));
  }

  // Universal: missing credit score is always flagged if not already covered
  if (fico === null && results.every((r) => r.id !== "fico_min")) {
    results.push(check("fico_min", "Credit score", null, "Required", "skip", null, "No credit score on file — required for all programs"));
  }

  return results;
}

/** Run matrix checks for every supported program at once. */
export function runAllProgramsMatrix(
  ctx: LoanVerificationContext
): Record<string, EligibilityCheck[]> {
  const programs = ["conforming", "fha", "va", "usda", "jumbo", "flex_nqm", "dscr"];
  return Object.fromEntries(programs.map((pk) => [pk, runMatrixChecks(ctx, pk)]));
}
