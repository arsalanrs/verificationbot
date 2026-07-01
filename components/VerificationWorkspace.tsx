"use client";

import { useState, useCallback, useRef } from "react";
import type { VerificationReport, CreditReportData, LoanOverrideFields, ProgramResult } from "@/lib/verify/types";

type LoanRow = {
  id: string;
  borrower_first_name: string | null;
  borrower_last_name: string | null;
  loan_type: string | null;
  documentation_type: string | null;
  credit_score_mid: number | null;
  ltv_bps: number | null;
  dti_bps: number | null;
  loan_amount_cents: number | null;
  property_value_cents: number | null;
  occupancy_type: string | null;
  loan_purpose: string | null;
  is_veteran: boolean | null;
  is_self_employed: boolean | null;
  property_state: string | null;
  current_stage: string | null;
  assigned_loan_officer_name: string | null;
  lendingpad_loan_number: string | null;
};

const PROGRAM_LABELS: Record<string, string> = {
  conforming: "Conforming",
  fha: "FHA",
  va: "VA",
  usda: "USDA",
  jumbo: "Jumbo",
  flex_nqm: "Non-QM / Flex",
  dscr: "DSCR",
};

const PROGRAM_ORDER = ["conforming", "fha", "va", "usda", "jumbo", "flex_nqm", "dscr"];

const VERDICT_STYLE: Record<string, { bg: string; border: string; text: string; badge: string; icon: string }> = {
  eligible: {
    bg: "#EAF6EE",
    border: "#62BE85",
    text: "#1A6035",
    badge: "#1A6035",
    icon: "✓",
  },
  ineligible: {
    bg: "#FCEEEC",
    border: "#E37770",
    text: "#A33B2E",
    badge: "#A33B2E",
    icon: "✗",
  },
  needs_review: {
    bg: "#FCF3E3",
    border: "#E8B93A",
    text: "#96631A",
    badge: "#96631A",
    icon: "⚠",
  },
};

const CHECK_STYLE: Record<string, { bg: string; text: string }> = {
  pass: { bg: "#EAF6EE", text: "#1A6035" },
  fail: { bg: "#FCEEEC", text: "#A33B2E" },
  warn: { bg: "#FCF3E3", text: "#96631A" },
  skip: { bg: "#F4F0E8", text: "#7A6E5C" },
};

function bpsToPercent(bps: number | null): number | null {
  if (bps == null) return null;
  return Math.round((bps / 100) * 10) / 10;
}

function LabeledInput({
  label,
  required,
  value,
  onChange,
  type = "text",
  placeholder,
  prefix,
  suffix,
  options,
  hint,
}: {
  label: string;
  required?: boolean;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  prefix?: string;
  suffix?: string;
  options?: string[];
  hint?: string;
}) {
  const isEmpty = value === "" || value === null;
  const borderColor = required && isEmpty ? "#E37770" : "var(--border)";

  const inputStyle: React.CSSProperties = {
    flex: 1,
    padding: "7px 10px",
    borderRadius: options ? "0 8px 8px 0" : prefix ? "0 8px 8px 0" : "8px",
    fontSize: 13.5,
    border: `1.5px solid ${borderColor}`,
    borderLeft: prefix ? "none" : undefined,
    background: required && isEmpty ? "#FFF8F7" : "var(--cream-50)",
    outline: "none",
    color: "var(--ink-900)",
    minWidth: 0,
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: required && isEmpty ? "#A33B2E" : "var(--ink-500)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
          {label}
        </span>
        {required && isEmpty && (
          <span style={{ fontSize: 10, fontWeight: 700, color: "#A33B2E", background: "#FCEEEC", borderRadius: 4, padding: "1px 5px" }}>required</span>
        )}
      </div>
      <div style={{ display: "flex", alignItems: "stretch" }}>
        {prefix && (
          <span style={{ padding: "7px 8px", background: "#F0EDE4", border: `1.5px solid ${borderColor}`, borderRight: "none", borderRadius: "8px 0 0 8px", fontSize: 13, color: "var(--ink-600)", flexShrink: 0 }}>
            {prefix}
          </span>
        )}
        {options ? (
          <select value={value} onChange={(e) => onChange(e.target.value)} style={inputStyle}>
            <option value="">Select…</option>
            {options.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ) : (
          <input
            type={type}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            style={inputStyle}
          />
        )}
        {suffix && (
          <span style={{ padding: "7px 8px", background: "#F0EDE4", border: `1.5px solid ${borderColor}`, borderLeft: "none", borderRadius: "0 8px 8px 0", fontSize: 13, color: "var(--ink-600)", flexShrink: 0 }}>
            {suffix}
          </span>
        )}
      </div>
      {hint && <span style={{ fontSize: 11, color: "var(--ink-400)", lineHeight: 1.4 }}>{hint}</span>}
    </div>
  );
}

function ProgramCard({ prog }: { prog: ProgramResult }) {
  const [expanded, setExpanded] = useState(false);
  const style = VERDICT_STYLE[prog.verdict] ?? VERDICT_STYLE.needs_review;

  return (
    <div
      style={{
        borderRadius: 12,
        border: `1.5px solid ${style.border}`,
        background: style.bg,
        overflow: "hidden",
        transition: "box-shadow 0.15s",
      }}
    >
      {/* Header row */}
      <button
        onClick={() => setExpanded((e) => !e)}
        style={{
          width: "100%", display: "flex", alignItems: "center", gap: 12,
          padding: "12px 16px", background: "none", border: "none", cursor: "pointer",
          textAlign: "left",
        }}
      >
        <div
          style={{
            width: 28, height: 28, borderRadius: 7, flexShrink: 0,
            background: style.badge, color: "#fff",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontWeight: 700, fontSize: 14,
          }}
        >
          {style.icon}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontWeight: 700, fontSize: 14, color: style.text }}>{prog.label}</span>
            <span
              style={{
                fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em",
                padding: "2px 7px", borderRadius: 5, background: style.badge, color: "#fff",
              }}
            >
              {prog.verdict === "needs_review" ? "NEEDS REVIEW" : prog.verdict.toUpperCase()}
            </span>
          </div>
          <div style={{ fontSize: 12.5, color: style.text, marginTop: 2, opacity: 0.8 }}>
            {prog.summary}
          </div>
        </div>
        <div style={{ fontSize: 12, color: style.text, opacity: 0.6, flexShrink: 0 }}>
          {expanded ? "▲" : "▼"}
        </div>
      </button>

      {/* Expanded detail */}
      {expanded && (
        <div style={{ borderTop: `1px solid ${style.border}`, padding: "12px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
          {/* Reasons */}
          {prog.reasons.length > 0 && (
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: style.text, marginBottom: 6 }}>
                Key Factors
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 4 }}>
                {prog.reasons.map((r, i) => (
                  <li key={i} style={{ fontSize: 13, color: style.text, lineHeight: 1.5 }}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Program limits reference */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[
              prog.minFICO != null && ["Min FICO", prog.minFICO],
              prog.maxLTV != null && ["Max LTV", `${prog.maxLTV}%`],
              prog.maxDTI != null && ["Max DTI", `${prog.maxDTI}%`],
              prog.maxLoanAmount && ["Max Loan", prog.maxLoanAmount],
              prog.minDownPayment && ["Min Down", prog.minDownPayment],
            ].filter(Boolean).map((item, i) => {
              const [lbl, val] = item as [string, string | number];
              return (
                <div key={i} style={{ padding: "4px 10px", borderRadius: 6, background: "rgba(255,255,255,0.6)", border: `1px solid ${style.border}`, fontSize: 11.5 }}>
                  <span style={{ color: style.text, opacity: 0.7 }}>{lbl}: </span>
                  <span style={{ fontWeight: 700, color: style.text }}>{val}</span>
                </div>
              );
            })}
          </div>

          {/* Matrix checks */}
          {prog.checks.length > 0 && (
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: style.text, marginBottom: 6 }}>
                Eligibility Checks
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {prog.checks.map((c, i) => {
                  const cs = CHECK_STYLE[c.status] ?? CHECK_STYLE.skip;
                  return (
                    <div key={i} style={{ display: "flex", gap: 8, padding: "7px 10px", borderRadius: 7, background: cs.bg, alignItems: "flex-start" }}>
                      <span style={{ fontWeight: 800, fontSize: 9.5, textTransform: "uppercase", color: cs.text, minWidth: 30, paddingTop: 1 }}>{c.status}</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, color: cs.text }}>{c.label}</div>
                        <div style={{ fontSize: 11.5, color: cs.text, opacity: 0.8, marginTop: 1 }}>
                          Actual: {c.actual ?? "—"} · Required: {c.required ?? "—"}
                          {c.note && <span style={{ marginLeft: 6, fontStyle: "italic" }}>{c.note}</span>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function VerificationWorkspace({
  userName,
  userRole,
}: {
  userName: string;
  userRole: string;
}) {
  const [query, setQuery] = useState("");
  const [loans, setLoans] = useState<LoanRow[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedLoan, setSelectedLoan] = useState<LoanRow | null>(null);

  // LO override form
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [step, setStep] = useState<"search" | "form" | "result">("search");

  // Verification
  const [verifying, setVerifying] = useState(false);
  const [verifyStep, setVerifyStep] = useState("");
  const [report, setReport] = useState<VerificationReport | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Credit report
  const [creditFile, setCreditFile] = useState<File | null>(null);
  const [creditReport, setCreditReport] = useState<CreditReportData | null>(null);
  const [creditParsing, setCreditParsing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const searchLoans = useCallback(async () => {
    if (!query.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/loans/search?q=${encodeURIComponent(query)}`);
      const data = (await res.json()) as { loans?: LoanRow[] };
      setLoans(data.loans ?? []);
    } finally {
      setSearching(false);
    }
  }, [query]);

  const selectLoan = (loan: LoanRow) => {
    setSelectedLoan(loan);
    setReport(null);
    setVerifyError(null);
    // Pre-populate overrides from existing Supabase data
    const pre: Record<string, string> = {};
    if (loan.credit_score_mid != null) pre.credit_score_mid = String(loan.credit_score_mid);
    const dti = bpsToPercent(loan.dti_bps);
    if (dti != null) pre.back_dti = String(dti);
    const ltv = bpsToPercent(loan.ltv_bps);
    if (ltv != null) pre.ltv = String(ltv);
    if (loan.loan_amount_cents != null) pre.loan_amount = String(Math.round(loan.loan_amount_cents / 100));
    if (loan.property_value_cents != null) pre.property_value = String(Math.round(loan.property_value_cents / 100));
    if (loan.occupancy_type) pre.occupancy_type = loan.occupancy_type;
    if (loan.loan_purpose) pre.loan_purpose = loan.loan_purpose;
    if (loan.documentation_type) pre.documentation_type = loan.documentation_type;
    if (loan.loan_type) pre.loan_type = loan.loan_type;
    if (loan.is_veteran != null) pre.is_veteran = loan.is_veteran ? "Yes" : "No";
    if (loan.is_self_employed != null) pre.is_self_employed = loan.is_self_employed ? "Yes" : "No";
    if (loan.property_state) pre.property_state = loan.property_state;
    setOverrides(pre);
    setStep("form");
  };

  const set = (field: string) => (v: string) => setOverrides((o) => ({ ...o, [field]: v }));
  const get = (field: string) => overrides[field] ?? "";

  const handleCreditFile = async (file: File) => {
    setCreditFile(file);
    setCreditParsing(true);
    try {
      const form = new FormData();
      form.append("file", file);
      if (selectedLoan) {
        const name = [selectedLoan.borrower_first_name, selectedLoan.borrower_last_name].filter(Boolean).join(" ");
        form.append("borrowerName", name);
      }
      const res = await fetch("/api/credit/parse", { method: "POST", body: form });
      const data = (await res.json()) as { creditReport?: CreditReportData };
      if (data.creditReport) setCreditReport(data.creditReport);
    } finally {
      setCreditParsing(false);
    }
  };

  const runVerify = async () => {
    if (!selectedLoan) return;
    setVerifying(true);
    setVerifyError(null);
    setReport(null);

    const steps = [
      "Pulling loan data from Supabase…",
      "Running matrix checks for all programs…",
      "Retrieving guideline passages (RAG)…",
      "Running AI multi-program analysis (GPT-4o)…",
    ];
    let stepIdx = 0;
    setVerifyStep(steps[0]);
    const stepTimer = setInterval(() => {
      stepIdx = Math.min(stepIdx + 1, steps.length - 1);
      setVerifyStep(steps[stepIdx]);
    }, 14_000);

    // Build overrideFields from form
    const overrideFields: LoanOverrideFields = {};
    if (get("credit_score_mid")) overrideFields.credit_score_mid = Number(get("credit_score_mid"));
    if (get("front_dti")) overrideFields.front_dti = Number(get("front_dti"));
    if (get("back_dti")) overrideFields.back_dti = Number(get("back_dti"));
    if (get("ltv")) overrideFields.ltv = Number(get("ltv"));
    if (get("loan_amount")) overrideFields.loan_amount = Number(get("loan_amount"));
    if (get("property_value")) overrideFields.property_value = Number(get("property_value"));
    if (get("occupancy_type")) overrideFields.occupancy_type = get("occupancy_type");
    if (get("loan_purpose")) overrideFields.loan_purpose = get("loan_purpose");
    if (get("documentation_type")) overrideFields.documentation_type = get("documentation_type");
    if (get("loan_type")) overrideFields.loan_type = get("loan_type");
    if (get("is_veteran")) overrideFields.is_veteran = get("is_veteran") === "Yes";
    if (get("is_self_employed")) overrideFields.is_self_employed = get("is_self_employed") === "Yes";
    if (get("property_state")) overrideFields.property_state = get("property_state");

    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loanId: selectedLoan.id, overrideFields }),
      });
      const data = (await res.json()) as { report?: VerificationReport; error?: string };
      if (!res.ok || data.error) {
        setVerifyError(data.error ?? "Verification failed");
      } else {
        setReport(data.report ?? null);
        setStep("result");
      }
    } finally {
      clearInterval(stepTimer);
      setVerifying(false);
      setVerifyStep("");
    }
  };

  const borrowerName = selectedLoan
    ? [selectedLoan.borrower_first_name, selectedLoan.borrower_last_name].filter(Boolean).join(" ")
    : "";

  const requiredFields = ["credit_score_mid", "back_dti", "ltv", "loan_amount", "occupancy_type", "loan_purpose", "loan_type"];
  const missingRequired = requiredFields.filter((f) => !get(f));

  return (
    <div style={{ minHeight: "100vh", background: "var(--cream-50)" }}>
      {/* Top nav */}
      <nav
        style={{
          position: "sticky", top: 0, zIndex: 50,
          background: "linear-gradient(180deg, var(--green-900), var(--green-950))",
          borderBottom: "1px solid rgba(201,162,75,0.18)",
          boxShadow: "0 8px 24px rgba(14,43,30,0.18)",
        }}
      >
        <div style={{ maxWidth: 1300, margin: "0 auto", padding: "0 24px", display: "flex", alignItems: "center", height: 60, gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 30, height: 30, borderRadius: 8, background: "linear-gradient(135deg, #C9A24B, #B68F3C)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 14, color: "#0E2B1E" }}>
              Q
            </div>
            <div>
              <div style={{ color: "#F4EFDD", fontWeight: 700, fontSize: 13.5 }}>QuestRock</div>
              <div style={{ color: "rgba(244,239,221,0.55)", fontSize: 10.5, textTransform: "uppercase", letterSpacing: "0.04em" }}>Verification Bot</div>
            </div>
          </div>
          <div style={{ flex: 1 }} />
          {selectedLoan && step !== "search" && (
            <div style={{ display: "flex", gap: 8 }}>
              {(["search", "form", "result"] as const).map((s, i) => (
                <div key={s} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <div
                    style={{
                      width: 22, height: 22, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 11, fontWeight: 700,
                      background: step === s ? "#C9A24B" : i < ["search", "form", "result"].indexOf(step) ? "rgba(98,190,133,0.5)" : "rgba(244,239,221,0.15)",
                      color: step === s ? "#0E2B1E" : "rgba(244,239,221,0.65)",
                    }}
                  >
                    {i + 1}
                  </div>
                  <span style={{ fontSize: 11.5, color: step === s ? "#C9A24B" : "rgba(244,239,221,0.45)", fontWeight: step === s ? 600 : 400 }}>
                    {s === "search" ? "Select" : s === "form" ? "Confirm Data" : "Results"}
                  </span>
                  {i < 2 && <span style={{ color: "rgba(244,239,221,0.2)", fontSize: 11 }}>›</span>}
                </div>
              ))}
            </div>
          )}
          <div style={{ color: "rgba(244,239,221,0.65)", fontSize: 13 }}>{userName} · {userRole}</div>
        </div>
      </nav>

      <div style={{ maxWidth: 1300, margin: "0 auto", padding: "28px 24px 80px" }}>
        {/* Page head */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--green-700)", marginBottom: 6 }}>
            AI-powered · all programs
          </div>
          <h1 style={{ fontFamily: "Fraunces, serif", fontSize: 30, fontWeight: 600, margin: 0, color: "var(--ink-900)" }}>
            Loan Eligibility Verification
          </h1>
          <p style={{ color: "var(--ink-500)", fontSize: 14, marginTop: 4 }}>
            Search a borrower, confirm loan data, then run AI verification across all programs simultaneously.
          </p>
          <div style={{ marginTop: 12, padding: "8px 14px", borderRadius: 8, background: "#FCF3E3", border: "1px solid #F0D49A", fontSize: 12.5, color: "#96631A", display: "inline-block" }}>
            ⚠ AI-assisted pre-check — processor must confirm final eligibility with underwriting.
          </div>
        </div>

        {/* ── STEP 1: Search ── */}
        <section
          style={{
            background: "#fff", borderRadius: 18, border: "1px solid var(--border-soft)",
            boxShadow: "var(--shadow-sm)", overflow: "hidden", marginBottom: 20,
          }}
        >
          <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border-soft)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontWeight: 600, fontSize: 15 }}>
              {selectedLoan ? `Loan File — ${borrowerName}` : "Step 1 — Search Loan File"}
            </span>
            {selectedLoan && (
              <button
                onClick={() => { setSelectedLoan(null); setStep("search"); setReport(null); setLoans([]); setQuery(""); }}
                style={{ fontSize: 12, color: "var(--ink-500)", background: "none", border: "none", cursor: "pointer" }}
              >
                Change loan
              </button>
            )}
          </div>
          <div style={{ padding: 20 }}>
            {!selectedLoan ? (
              <>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && searchLoans()}
                    placeholder="Search by borrower name or LP loan number…"
                    style={{ flex: 1, padding: "9px 14px", borderRadius: 10, fontSize: 14, border: "1.5px solid var(--border)", background: "var(--cream-50)", outline: "none" }}
                  />
                  <button
                    onClick={searchLoans}
                    disabled={searching}
                    style={{ padding: "9px 20px", borderRadius: 10, fontSize: 13.5, fontWeight: 600, background: "linear-gradient(135deg, var(--green-700), var(--green-900))", color: "#F4EFDD", border: "none", cursor: "pointer", opacity: searching ? 0.6 : 1 }}
                  >
                    {searching ? "…" : "Search"}
                  </button>
                </div>
                {loans.length > 0 && (
                  <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6 }}>
                    {loans.map((loan) => {
                      const name = [loan.borrower_first_name, loan.borrower_last_name].filter(Boolean).join(" ") || "—";
                      return (
                        <button
                          key={loan.id}
                          onClick={() => selectLoan(loan)}
                          style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 10, textAlign: "left", background: "var(--cream-50)", border: "1.5px solid var(--border-soft)", cursor: "pointer" }}
                        >
                          <div style={{ width: 36, height: 36, borderRadius: 9, background: "#D1C9B5", color: "#4A463C", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: 12, flexShrink: 0 }}>
                            {name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()}
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontWeight: 600, fontSize: 13.5 }}>{name}</div>
                            <div style={{ fontSize: 12, color: "var(--ink-500)", marginTop: 2 }}>
                              {loan.loan_type ?? "—"} · {loan.loan_amount_cents ? "$" + Math.round(loan.loan_amount_cents / 100000) + "0k" : "—"} · FICO {loan.credit_score_mid ?? "—"} · {loan.lendingpad_loan_number ?? loan.id.slice(0, 8)}
                            </div>
                          </div>
                          <div style={{ fontSize: 12, color: "var(--ink-400)" }}>{loan.current_stage?.replace(/_/g, " ")}</div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px 20px" }}>
                {[
                  ["Borrower", borrowerName || "—"],
                  ["LP Loan #", selectedLoan.lendingpad_loan_number ?? "—"],
                  ["Stage", selectedLoan.current_stage?.replace(/_/g, " ") ?? "—"],
                  ["LO", selectedLoan.assigned_loan_officer_name ?? "—"],
                ].map(([lbl, val]) => (
                  <div key={String(lbl)}>
                    <div style={{ fontSize: 10.5, color: "var(--ink-400)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" }}>{lbl}</div>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--ink-900)", marginTop: 2 }}>{val}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ── STEP 2: Confirm Loan Data ── */}
        {step === "form" && selectedLoan && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 20 }}>
            {/* Left: required fields */}
            <section style={{ background: "#fff", borderRadius: 18, border: "1px solid var(--border-soft)", boxShadow: "var(--shadow-sm)", overflow: "hidden" }}>
              <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border-soft)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>Step 2 — Confirm Loan Data</div>
                  <div style={{ fontSize: 12, color: "var(--ink-500)", marginTop: 2 }}>Pre-filled from LendingPad · fill in any missing fields</div>
                </div>
                {missingRequired.length > 0 && (
                  <div style={{ fontSize: 11.5, color: "#A33B2E", background: "#FCEEEC", border: "1px solid #E37770", borderRadius: 7, padding: "4px 10px", fontWeight: 600 }}>
                    {missingRequired.length} required field{missingRequired.length > 1 ? "s" : ""} missing
                  </div>
                )}
              </div>
              <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--ink-500)", textTransform: "uppercase", letterSpacing: "0.04em" }}>Core Underwriting Fields</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <LabeledInput label="FICO (mid score)" required value={get("credit_score_mid")} onChange={set("credit_score_mid")} type="number" placeholder="e.g. 720" hint="Middle of 3 bureau scores" />
                  <LabeledInput label="Back-End DTI %" required value={get("back_dti")} onChange={set("back_dti")} type="number" placeholder="e.g. 41.2" suffix="%" hint="Total debt ÷ gross income" />
                  <LabeledInput label="LTV %" required value={get("ltv")} onChange={set("ltv")} type="number" placeholder="e.g. 80.0" suffix="%" hint="Loan ÷ appraised value" />
                  <LabeledInput label="Loan Amount" required value={get("loan_amount")} onChange={set("loan_amount")} type="number" placeholder="e.g. 425000" prefix="$" hint="Total loan amount in dollars" />
                  <LabeledInput label="Occupancy Type" required value={get("occupancy_type")} onChange={set("occupancy_type")} options={["Primary Residence", "Second Home", "Investment Property"]} />
                  <LabeledInput label="Loan Purpose" required value={get("loan_purpose")} onChange={set("loan_purpose")} options={["Purchase", "Rate/Term Refinance", "Cash-Out Refinance"]} />
                  <LabeledInput label="Loan Type" required value={get("loan_type")} onChange={set("loan_type")} options={["Conventional", "FHA", "VA", "USDA", "Non-QM", "Jumbo"]} />
                  <LabeledInput label="Documentation Type" value={get("documentation_type")} onChange={set("documentation_type")} options={["Full Doc", "Bank Statement 12 Month", "Bank Statement 24 Month", "DSCR", "Asset Depletion", "1099", "P&L Statement"]} />
                </div>

                <div style={{ height: 1, background: "var(--border-soft)", margin: "4px 0" }} />
                <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--ink-500)", textTransform: "uppercase", letterSpacing: "0.04em" }}>Additional Details</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <LabeledInput label="Front-End DTI %" value={get("front_dti")} onChange={set("front_dti")} type="number" placeholder="e.g. 28.5" suffix="%" hint="Housing payment ÷ gross income" />
                  <LabeledInput label="Property Value" value={get("property_value")} onChange={set("property_value")} type="number" placeholder="e.g. 531250" prefix="$" />
                  <LabeledInput label="Veteran?" value={get("is_veteran")} onChange={set("is_veteran")} options={["Yes", "No"]} hint="VA entitlement available" />
                  <LabeledInput label="Self-Employed?" value={get("is_self_employed")} onChange={set("is_self_employed")} options={["Yes", "No"]} />
                  <LabeledInput label="Property State" value={get("property_state")} onChange={set("property_state")} placeholder="e.g. TX" hint="2-letter state code" />
                </div>
              </div>
            </section>

            {/* Right: credit report + run */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Credit report */}
              <section style={{ background: "#fff", borderRadius: 18, border: "1px solid var(--border-soft)", boxShadow: "var(--shadow-sm)", overflow: "hidden" }}>
                <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border-soft)" }}>
                  <span style={{ fontWeight: 600, fontSize: 15 }}>Credit Report</span>
                  <span style={{ fontSize: 12, color: "var(--ink-500)", marginLeft: 8 }}>optional — GPT-4o extracts scores & derogs</span>
                </div>
                <div style={{ padding: 20 }}>
                  <input ref={fileRef} type="file" accept="application/pdf" style={{ display: "none" }}
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleCreditFile(f); }}
                  />
                  {!creditReport ? (
                    <button
                      onClick={() => fileRef.current?.click()}
                      disabled={creditParsing}
                      style={{ padding: "10px 18px", borderRadius: 10, fontSize: 13, fontWeight: 600, border: "1.5px dashed var(--border)", background: "var(--cream-50)", color: "var(--ink-700)", cursor: "pointer", width: "100%", opacity: creditParsing ? 0.6 : 1 }}
                    >
                      {creditParsing ? "Parsing credit report…" : creditFile ? `${creditFile.name} — click to re-upload` : "+ Upload credit report PDF"}
                    </button>
                  ) : (
                    <div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 10 }}>
                        {[["Equifax", creditReport.scores.equifax], ["Experian", creditReport.scores.experian], ["TransUnion", creditReport.scores.transunion]].map(([label, score]) => (
                          <div key={String(label)} style={{ textAlign: "center", padding: "8px 4px", borderRadius: 10, background: "var(--cream-50)", border: "1px solid var(--border-soft)" }}>
                            <div style={{ fontSize: 20, fontFamily: "Fraunces, serif", fontWeight: 600, color: "var(--green-700)" }}>{score ?? "—"}</div>
                            <div style={{ fontSize: 11, color: "var(--ink-500)" }}>{label}</div>
                          </div>
                        ))}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--ink-500)" }}>
                        Collections: {creditReport.collections.count} · Charge-offs: {creditReport.chargeOffs.count} · AU tradelines: {creditReport.authorizedUserTradelines.length}
                      </div>
                      <button onClick={() => { setCreditReport(null); setCreditFile(null); fileRef.current?.click(); }} style={{ marginTop: 8, fontSize: 12, color: "var(--ink-500)", background: "none", border: "none", cursor: "pointer" }}>
                        Replace
                      </button>
                    </div>
                  )}
                </div>
              </section>

              {/* Run verification */}
              <section style={{ background: "#fff", borderRadius: 18, border: "1px solid var(--border-soft)", boxShadow: "var(--shadow-sm)", padding: 24 }}>
                <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 8 }}>Step 3 — Run AI Analysis</div>
                <p style={{ fontSize: 13, color: "var(--ink-500)", marginBottom: 16, lineHeight: 1.6 }}>
                  GPT-4o will evaluate this loan against <strong>all 7 programs</strong> simultaneously — Conforming, FHA, VA, USDA, Jumbo, Non-QM/Flex, and DSCR — and explain exactly why it is eligible or not for each.
                </p>
                {verifyError && (
                  <div style={{ marginBottom: 12, padding: "10px 14px", borderRadius: 9, background: "#FCEEEC", color: "#A33B2E", fontSize: 13 }}>
                    {verifyError}
                  </div>
                )}
                {missingRequired.length > 0 && (
                  <div style={{ marginBottom: 12, padding: "10px 14px", borderRadius: 9, background: "#FCF3E3", color: "#96631A", fontSize: 13 }}>
                    <strong>Heads up:</strong> {missingRequired.length} required field{missingRequired.length > 1 ? "s" : ""} not filled in — analysis will include estimates where possible.
                  </div>
                )}
                <button
                  onClick={runVerify}
                  disabled={verifying}
                  style={{ width: "100%", padding: "13px 24px", borderRadius: 12, fontSize: 15, fontWeight: 700, background: "linear-gradient(135deg, var(--green-700), var(--green-900))", color: "#F4EFDD", border: "none", cursor: verifying ? "not-allowed" : "pointer", boxShadow: "0 4px 14px rgba(29,92,60,0.25)", opacity: verifying ? 0.7 : 1 }}
                >
                  {verifying ? verifyStep || "Analyzing…" : "Run AI Eligibility Analysis →"}
                </button>
              </section>
            </div>
          </div>
        )}

        {/* ── STEP 3: Results ── */}
        {step === "result" && report && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Top recommendation banner */}
            <div
              style={{
                borderRadius: 18, overflow: "hidden",
                background: "linear-gradient(135deg, var(--green-900), var(--green-950))",
                border: "1px solid rgba(201,162,75,0.3)",
                boxShadow: "0 8px 28px rgba(14,43,30,0.22)",
                padding: "24px 28px",
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 20 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "rgba(201,162,75,0.8)", marginBottom: 6 }}>
                    Top Recommendation
                  </div>
                  <div style={{ fontFamily: "Fraunces, serif", fontSize: 28, fontWeight: 600, color: "#F4EFDD", marginBottom: 8 }}>
                    {report.recommendedProgram ?? PROGRAM_LABELS[report.programKey] ?? report.programKey}
                  </div>
                  <p style={{ fontSize: 14, color: "rgba(244,239,221,0.8)", lineHeight: 1.7, margin: 0 }}>
                    {report.summary}
                  </p>
                </div>
                <div style={{ textAlign: "right", flexShrink: 0 }}>
                  <div style={{ fontSize: 11, color: "rgba(244,239,221,0.5)", marginBottom: 4 }}>Overall Verdict</div>
                  <div
                    style={{
                      padding: "6px 16px", borderRadius: 8, fontSize: 13, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em",
                      background: report.verdict === "eligible" ? "#62BE85" : report.verdict === "ineligible" ? "#E37770" : "#E8B93A",
                      color: report.verdict === "needs_review" ? "#0E2B1E" : "#fff",
                    }}
                  >
                    {report.verdict === "needs_review" ? "Needs Review" : report.verdict.charAt(0).toUpperCase() + report.verdict.slice(1)}
                  </div>
                  <button
                    onClick={() => { setStep("form"); setReport(null); }}
                    style={{ marginTop: 12, fontSize: 12, color: "rgba(244,239,221,0.5)", background: "none", border: "1px solid rgba(244,239,221,0.2)", borderRadius: 6, padding: "4px 12px", cursor: "pointer" }}
                  >
                    Edit data & re-run
                  </button>
                </div>
              </div>
            </div>

            {/* Program eligibility matrix */}
            <section style={{ background: "#fff", borderRadius: 18, border: "1px solid var(--border-soft)", overflow: "hidden" }}>
              <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border-soft)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>Program Eligibility Matrix</div>
                  <div style={{ fontSize: 12.5, color: "var(--ink-500)", marginTop: 2 }}>Click any program to expand checks and reasons</div>
                </div>
                <div style={{ display: "flex", gap: 10 }}>
                  {(["eligible", "needs_review", "ineligible"] as const).map((v) => {
                    const count = report.programs.filter((p) => p.verdict === v).length;
                    const s = VERDICT_STYLE[v];
                    return count > 0 ? (
                      <div key={v} style={{ padding: "4px 10px", borderRadius: 7, background: s.bg, border: `1px solid ${s.border}`, fontSize: 12, fontWeight: 600, color: s.text }}>
                        {count} {v === "needs_review" ? "review" : v}
                      </div>
                    ) : null;
                  })}
                </div>
              </div>
              <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
                {PROGRAM_ORDER.map((pk) => {
                  const prog = report.programs.find((p) => p.key === pk);
                  if (!prog) return null;
                  return <ProgramCard key={pk} prog={prog} />;
                })}
              </div>
            </section>

            {/* Credit flags */}
            {report.creditFlags.length > 0 && (
              <section style={{ background: "#fff", borderRadius: 18, border: "1px solid var(--border-soft)", overflow: "hidden" }}>
                <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border-soft)", fontWeight: 600, fontSize: 15 }}>Credit Flags</div>
                <div style={{ padding: "10px 16px", display: "flex", flexDirection: "column", gap: 6 }}>
                  {report.creditFlags.map((f, i) => (
                    <div key={i} style={{ padding: "9px 12px", borderRadius: 9, background: f.severity === "high" ? "#FCEEEC" : f.severity === "medium" ? "#FCF3E3" : "#F5EFE2", fontSize: 13 }}>
                      <span style={{ fontWeight: 700, color: f.severity === "high" ? "#A33B2E" : f.severity === "medium" ? "#96631A" : "#5C5240" }}>{f.description}</span>
                      {f.seasoningNote && <span style={{ marginLeft: 8, fontSize: 12, opacity: 0.8, color: "var(--ink-600)" }}>({f.seasoningNote})</span>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Missing items + citations in 2-col */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              {(report.missingDocuments.length > 0 || report.missingData.length > 0) && (
                <section style={{ background: "#fff", borderRadius: 18, border: "1px solid var(--border-soft)", overflow: "hidden" }}>
                  <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border-soft)", fontWeight: 600, fontSize: 15 }}>Missing Items</div>
                  <div style={{ padding: "12px 20px" }}>
                    {report.missingDocuments.length > 0 && (
                      <div style={{ marginBottom: 12 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--ink-500)", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 6 }}>Documents Needed</div>
                        <ul style={{ margin: 0, paddingLeft: 16, display: "flex", flexDirection: "column", gap: 4 }}>
                          {report.missingDocuments.map((d, i) => <li key={i} style={{ fontSize: 13, color: "var(--ink-700)" }}>{d}</li>)}
                        </ul>
                      </div>
                    )}
                    {report.missingData.length > 0 && (
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--ink-500)", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 6 }}>Data Fields Needed</div>
                        <ul style={{ margin: 0, paddingLeft: 16, display: "flex", flexDirection: "column", gap: 4 }}>
                          {report.missingData.map((d, i) => <li key={i} style={{ fontSize: 13, color: "var(--ink-700)" }}>{d}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {report.citations.length > 0 && (
                <section style={{ background: "#fff", borderRadius: 18, border: "1px solid var(--border-soft)", overflow: "hidden" }}>
                  <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border-soft)", fontWeight: 600, fontSize: 15 }}>Guideline Citations</div>
                  <div style={{ padding: "10px 16px", display: "flex", flexDirection: "column", gap: 6 }}>
                    {report.citations.map((c, i) => (
                      <div key={i} style={{ padding: "8px 12px", borderRadius: 9, background: "var(--cream-50)", fontSize: 12.5 }}>
                        <span style={{ fontWeight: 600, color: "var(--green-700)" }}>{c.program}</span>
                        {c.page && <span style={{ color: "var(--ink-500)", marginLeft: 6 }}>p.{c.page}</span>}
                        {c.section && <span style={{ color: "var(--ink-500)", marginLeft: 6 }}>— {c.section}</span>}
                        <div style={{ marginTop: 4, color: "var(--ink-700)", lineHeight: 1.5, fontStyle: "italic" }}>&ldquo;{c.excerpt}&rdquo;</div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <button
                onClick={() => { setStep("form"); setReport(null); }}
                style={{ padding: "10px 24px", borderRadius: 10, fontSize: 13, fontWeight: 600, background: "var(--cream-100)", border: "1.5px solid var(--border)", color: "var(--ink-700)", cursor: "pointer" }}
              >
                Edit data & re-run
              </button>
              <button
                onClick={() => { setSelectedLoan(null); setStep("search"); setReport(null); setLoans([]); setQuery(""); }}
                style={{ padding: "10px 24px", borderRadius: 10, fontSize: 13, fontWeight: 600, background: "var(--cream-100)", border: "1.5px solid var(--border)", color: "var(--ink-700)", cursor: "pointer" }}
              >
                New loan
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
