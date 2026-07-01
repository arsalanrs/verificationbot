export type Verdict = "eligible" | "ineligible" | "needs_review";

export type CheckStatus = "pass" | "fail" | "warn" | "skip";

export interface EligibilityCheck {
  id: string;
  label: string;
  status: CheckStatus;
  actual: string | number | null;
  required: string | number | null;
  citation: string | null;
  note: string | null;
}

export interface CreditFlag {
  type: "collection" | "charge_off" | "late_payment" | "bankruptcy" | "foreclosure" | "au_tradeline" | "inquiry" | "other";
  description: string;
  severity: "high" | "medium" | "low";
  seasoningNote: string | null;
}

export interface Citation {
  source: string;
  program: string;
  page: number | null;
  section: string | null;
  excerpt: string;
}

/** Per-program verdict with clear reasons — used in the multi-program matrix */
export interface ProgramResult {
  key: string;
  label: string;
  verdict: Verdict;
  /** 1–2 sentence plain-English summary */
  summary: string;
  /** Bullet points: why eligible / why not / what's borderline */
  reasons: string[];
  /** Deterministic matrix checks for this program */
  checks: EligibilityCheck[];
  /** Key program limits for display */
  minFICO: number | null;
  maxLTV: number | null;
  maxDTI: number | null;
  maxLoanAmount: string | null;
  minDownPayment: string | null;
}

export interface VerificationReport {
  verdict: Verdict;
  /** Best-fit program key (e.g. "fha") */
  programKey: string;
  /** Best-fit program label (e.g. "FHA") */
  recommendedProgram: string | null;
  /** Per-program results for ALL programs evaluated */
  programs: ProgramResult[];
  /** Combined checks for the top program */
  checks: EligibilityCheck[];
  creditFlags: CreditFlag[];
  missingDocuments: string[];
  missingData: string[];
  summary: string;
  citations: Citation[];
  loanId: string;
  runAt: string;
}

/**
 * Fields the LO manually supplies when they're not available from LP/Supabase.
 * All in display-friendly units (percentages as numbers like 41.2, dollars as numbers).
 */
export interface LoanOverrideFields {
  credit_score_mid?: number | null;
  front_dti?: number | null;       // percentage, e.g. 28.5
  back_dti?: number | null;        // percentage, e.g. 41.2
  ltv?: number | null;             // percentage, e.g. 80.0
  loan_amount?: number | null;     // dollars, e.g. 425000
  property_value?: number | null;  // dollars, e.g. 531250
  occupancy_type?: string | null;  // "Primary Residence" | "Second Home" | "Investment"
  loan_purpose?: string | null;    // "Purchase" | "Rate/Term Refinance" | "Cash-Out Refinance"
  documentation_type?: string | null; // "Full Doc" | "Bank Statement" | "DSCR" | ...
  loan_type?: string | null;       // "Conventional" | "FHA" | "VA" | "USDA" | "Jumbo" | "Non-QM"
  is_veteran?: boolean | null;
  is_self_employed?: boolean | null;
  property_type?: string | null;   // "Single Family" | "Condo" | "2-Unit" | ...
  num_units?: number | null;
  property_state?: string | null;
}

export interface CreditReportData {
  extractedForBorrowerName: string | null;
  scores: { equifax: number | null; experian: number | null; transunion: number | null };
  collections: { count: number; totalBalance: number; accounts: Array<{ creditor: string; balance: number; dateOpened: string }> };
  chargeOffs: { count: number; totalBalance: number; accounts: Array<{ creditor: string; balance: number }> };
  latePayments: string;
  utilization: { overall: number; revolving: Array<{ creditor: string; limit: number; balance: number; utilization: number }> };
  authorizedUserTradelines: Array<{ creditor: string; ageYears: number; limit: number; utilization: number; lateHistory: string }>;
  publicRecords: string;
  totalOpenAccounts: number;
  totalDebt: number;
  inquiries: { count: number; last12Months: number };
  housingStatus: "Owns" | "Renting" | "Unknown";
  suggestedRepairGoals: string[];
}

export interface LoanVerificationContext {
  loan: {
    id: string;
    shape_record_id: number | null;
    lendingpad_loan_uuid: string | null;
    lendingpad_loan_number: string | null;
    borrower_first_name: string | null;
    borrower_last_name: string | null;
    loan_type: string | null;
    loan_purpose: string | null;
    documentation_type: string | null;
    credit_score_mid: number | null;
    ltv_bps: number | null;
    cltv_bps: number | null;
    dti_bps: number | null;
    loan_amount_cents: number | null;
    property_value_cents: number | null;
    occupancy_type: string | null;
    property_state: string | null;
    is_self_employed: boolean | null;
    is_veteran: boolean | null;
    current_stage: string | null;
    assigned_loan_officer_name: string | null;
    note_rate_bps: number | null;
    is_restructure_hold: boolean;
    lock_expiration_date: string | null;
    closing_date: string | null;
  };
  rich: {
    front_dti: number | null;
    back_dti: number | null;
    ltv_ratio_percent: number | null;
    combined_ltv_ratio_percent: number | null;
    note_rate: number | null;
    processing_checklist_json: Record<string, unknown> | null;
  } | null;
  openConditionsCount: number;
  presentDocTypes: string[];
  creditReport: CreditReportData | null;
  dataGaps: string[];
}

export interface VerificationJob {
  id: string;
  loan_id: string;
  status: "pending" | "running" | "complete" | "failed";
  step: string | null;
  report_json: VerificationReport | null;
  error: string | null;
  run_by: string;
  created_at: string;
  completed_at: string | null;
}
