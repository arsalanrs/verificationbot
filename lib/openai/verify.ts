import "server-only";
import { getOpenAIClient, verifyModel } from "./client";
import type {
  LoanVerificationContext,
  EligibilityCheck,
  VerificationReport,
  ProgramResult,
  Citation,
  CreditFlag,
  Verdict,
} from "@/lib/verify/types";

interface GuidelineChunk {
  program: string;
  section: string | null;
  page: number | null;
  content: string;
}

function formatLoanContext(ctx: LoanVerificationContext): string {
  const { loan, rich } = ctx;
  const borrower = [loan.borrower_first_name, loan.borrower_last_name].filter(Boolean).join(" ") || "—";
  const ltv = loan.ltv_bps ? (loan.ltv_bps / 100).toFixed(1) + "%" : "—";
  const cltv = loan.cltv_bps ? (loan.cltv_bps / 100).toFixed(1) + "%" : "—";
  const dtiBack = rich?.back_dti ?? (loan.dti_bps ? (loan.dti_bps / 100).toFixed(1) : null);
  const dtiFront = rich?.front_dti ?? null;

  const lines = [
    `LOAN FILE SUMMARY`,
    `Borrower: ${borrower}`,
    `Loan Type: ${loan.loan_type ?? "—"} | Purpose: ${loan.loan_purpose ?? "—"}`,
    `Documentation Type: ${loan.documentation_type ?? "—"}`,
    `Loan Amount: ${loan.loan_amount_cents ? "$" + (loan.loan_amount_cents / 100).toLocaleString() : "—"}`,
    `Property Value: ${loan.property_value_cents ? "$" + (loan.property_value_cents / 100).toLocaleString() : "—"}`,
    `LTV: ${ltv} | CLTV: ${cltv}`,
    `FICO (mid): ${loan.credit_score_mid ?? "—"}`,
    `DTI (back): ${dtiBack ? dtiBack + "%" : "—"} | DTI (front): ${dtiFront != null ? dtiFront + "%" : "—"}`,
    `Note Rate: ${rich?.note_rate != null ? rich.note_rate + "%" : loan.note_rate_bps ? (loan.note_rate_bps / 100).toFixed(3) + "%" : "—"}`,
    `Occupancy: ${loan.occupancy_type ?? "—"} | State: ${loan.property_state ?? "—"}`,
    `Self-Employed: ${loan.is_self_employed ?? "unknown"} | Veteran: ${loan.is_veteran ?? "unknown"}`,
    `Stage: ${loan.current_stage ?? "—"}`,
    `Open Conditions: ${ctx.openConditionsCount}`,
    `Documents on file: ${ctx.presentDocTypes.join(", ") || "none listed"}`,
    `Data gaps (fields not available): ${ctx.dataGaps.join(", ") || "none"}`,
  ];

  if (ctx.creditReport) {
    const cr = ctx.creditReport;
    lines.push(
      ``,
      `CREDIT SUMMARY`,
      `Scores — EQ: ${cr.scores.equifax ?? "—"} EX: ${cr.scores.experian ?? "—"} TU: ${cr.scores.transunion ?? "—"}`,
      `Collections: ${cr.collections.count} (total $${cr.collections.totalBalance.toLocaleString()})`,
      `Charge-Offs: ${cr.chargeOffs.count} (total $${cr.chargeOffs.totalBalance.toLocaleString()})`,
      `Late Payments: ${cr.latePayments}`,
      `Public Records: ${cr.publicRecords}`,
      `Utilization: ${cr.utilization.overall}%`,
      `Inquiries (last 12 mo): ${cr.inquiries.last12Months}`,
      `AU Tradelines: ${cr.authorizedUserTradelines.length}`,
    );
  }

  return lines.join("\n");
}

function formatMatrixResults(allChecks: Record<string, EligibilityCheck[]>): string {
  return Object.entries(allChecks)
    .map(([prog, checks]) => {
      const lines = checks.map(
        (c) => `  [${c.status.toUpperCase()}] ${c.label}: actual=${c.actual ?? "—"}, required=${c.required ?? "—"}${c.note ? ` (${c.note})` : ""}`
      );
      return `${prog.toUpperCase()}:\n${lines.join("\n")}`;
    })
    .join("\n\n");
}

function formatChunks(chunks: GuidelineChunk[]): string {
  return chunks
    .map((c, i) => `[GUIDELINE ${i + 1} — ${c.program} p.${c.page ?? "?"}${c.section ? " — " + c.section : ""}]\n${c.content}`)
    .join("\n\n");
}

const VERIFY_SYSTEM = `You are a senior mortgage underwriting eligibility analyst for QuestRock.
You will receive:
1. A complete loan file summary with all available borrower and property data.
2. Pre-computed matrix checks for EVERY program (conforming, fha, va, usda, jumbo, flex_nqm, dscr).
3. Guideline passages retrieved from investor PDF documentation.

YOUR JOB: Produce a structured multi-program eligibility report that gives a Loan Officer clear, actionable answers.

RULES:
- Do NOT hallucinate numeric limits — use ONLY data from the guideline passages or matrix checks provided.
- Matrix check statuses are deterministic — do NOT change them. You may add supplemental checks.
- For each program, give 2–5 specific bullet-point reasons explaining eligibility or ineligibility.
- Be direct: "FICO 742 meets FHA minimum of 580" or "DTI 46% exceeds conforming 45% max — needs DU exception"
- For missing data (skip checks), note what the LO must provide.
- Determine the single best-fit program for this borrower and explain why.
- For the top program only, provide full detailed checks and citations.

VERDICT DEFINITIONS:
- "eligible": All required checks pass; loan is approvable under this program.
- "ineligible": One or more hard fails that cannot be overcome (e.g., non-veteran for VA, FICO below minimum).
- "needs_review": Borderline data, missing fields, or compensating factors needed.

Return ONLY valid JSON in this exact shape:
{
  "verdict": "eligible" | "ineligible" | "needs_review",
  "programKey": "<best-fit program key>",
  "recommendedProgram": "<best-fit program label>",
  "summary": "<3–5 sentence plain-language executive brief for the processor>",
  "programs": [
    {
      "key": "<program key: conforming|fha|va|usda|jumbo|flex_nqm|dscr>",
      "label": "<display name: Conforming|FHA|VA|USDA|Jumbo|Non-QM/Flex|DSCR>",
      "verdict": "eligible" | "ineligible" | "needs_review",
      "summary": "<1-2 sentence explanation>",
      "reasons": ["<specific reason 1>", "<specific reason 2>", "..."],
      "checks": [/* matrix checks for this program — include ALL from input */],
      "minFICO": <number or null>,
      "maxLTV": <number or null>,
      "maxDTI": <number or null>,
      "maxLoanAmount": "<string or null>",
      "minDownPayment": "<string or null>"
    }
  ],
  "checks": [/* detailed checks for the top/recommended program only */],
  "creditFlags": [
    { "type": "<type>", "description": "<string>", "severity": "high"|"medium"|"low", "seasoningNote": "<string or null>" }
  ],
  "missingDocuments": ["<document name>"],
  "missingData": ["<field name that is missing>"],
  "citations": [
    { "source": "<program key>", "program": "<label>", "page": <int or null>, "section": "<string or null>", "excerpt": "<short quote>" }
  ]
}`;

export async function runVerificationSynthesis(
  ctx: LoanVerificationContext,
  allMatrixChecks: Record<string, EligibilityCheck[]>,
  chunks: GuidelineChunk[],
): Promise<Omit<VerificationReport, "loanId" | "runAt">> {
  const client = getOpenAIClient();

  const userContent = [
    formatLoanContext(ctx),
    "",
    "MATRIX PRE-CHECKS BY PROGRAM (deterministic — do not change statuses):",
    formatMatrixResults(allMatrixChecks),
    "",
    "RETRIEVED GUIDELINE PASSAGES:",
    chunks.length > 0 ? formatChunks(chunks) : "(no matching guideline passages retrieved — base analysis on matrix checks and standard guideline knowledge)",
  ].join("\n");

  const response = await client.chat.completions.create({
    model: verifyModel(),
    response_format: { type: "json_object" },
    temperature: 0,
    max_tokens: 6000,
    messages: [
      { role: "system", content: VERIFY_SYSTEM },
      { role: "user", content: userContent },
    ],
  });

  const raw = response.choices[0]?.message?.content;
  if (!raw) throw new Error("Empty OpenAI response for verification synthesis");

  const parsed = JSON.parse(raw) as {
    verdict: Verdict;
    programKey: string;
    recommendedProgram: string | null;
    summary: string;
    programs: ProgramResult[];
    checks: EligibilityCheck[];
    creditFlags: CreditFlag[];
    missingDocuments: string[];
    missingData: string[];
    citations: Citation[];
  };

  return parsed;
}
