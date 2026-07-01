export type ProgramKey =
  | "conforming"
  | "fha"
  | "va"
  | "va_irrrl"
  | "usda"
  | "jumbo"
  | "flex_nqm_dscr"
  | "tls_flex_nqm"
  | "nqm_dscr_matrix";

export interface ProgramDef {
  key: ProgramKey;
  label: string;
  pdfFile: string;
  loanTypes: string[];
  docTypes: string[];
  tags: string[];
}

export const PROGRAMS: ProgramDef[] = [
  {
    key: "conforming",
    label: "Conforming (Fannie/Freddie)",
    pdfFile: "Conforming_Guidelines.pdf",
    loanTypes: ["conventional", "conforming"],
    docTypes: ["full_doc", "w2"],
    tags: ["agency", "conventional"],
  },
  {
    key: "fha",
    label: "FHA",
    pdfFile: "FHA_Underwriting_Guidelines.pdf",
    loanTypes: ["fha"],
    docTypes: ["full_doc", "w2"],
    tags: ["agency", "government"],
  },
  {
    key: "va",
    label: "VA",
    pdfFile: "VA_Guidelines.pdf",
    loanTypes: ["va"],
    docTypes: ["full_doc", "w2"],
    tags: ["agency", "government", "veteran"],
  },
  {
    key: "va_irrrl",
    label: "VA IRRRL",
    pdfFile: "TLS_VA_IRRRL_Guidelines_6.01.2026.pdf",
    loanTypes: ["va"],
    docTypes: ["full_doc", "streamline"],
    tags: ["agency", "government", "veteran", "refinance", "irrrl"],
  },
  {
    key: "usda",
    label: "USDA",
    pdfFile: "USDA_Guidelines.pdf",
    loanTypes: ["usda", "rhs"],
    docTypes: ["full_doc"],
    tags: ["agency", "government", "rural"],
  },
  {
    key: "jumbo",
    label: "Jumbo",
    pdfFile: "Jumbo_Guidelines.pdf",
    loanTypes: ["jumbo", "conventional"],
    docTypes: ["full_doc", "w2"],
    tags: ["jumbo", "conventional"],
  },
  {
    key: "flex_nqm_dscr",
    label: "Flex Non-QM / DSCR",
    pdfFile: "Flex NonQM and DSCR Underwriting Guidelines_02 13 2026 Rev 1.pdf",
    loanTypes: ["non_qm", "dscr", "nonqm"],
    docTypes: ["dscr", "bank_statement", "p_and_l", "asset_depletion"],
    tags: ["non_qm", "dscr", "investment"],
  },
  {
    key: "tls_flex_nqm",
    label: "TLS Flex Non-QM",
    pdfFile: "TLS_Flex_NQM_Underwriting_Guidelines_5.28.2026.pdf",
    loanTypes: ["non_qm", "nonqm"],
    docTypes: ["bank_statement", "p_and_l", "asset_depletion", "1099"],
    tags: ["non_qm", "tls", "self_employed"],
  },
  {
    key: "nqm_dscr_matrix",
    label: "Non-QM / DSCR Matrices",
    pdfFile: "NonQM and DSCR Matrices_05 15 2026v3.pdf",
    loanTypes: ["non_qm", "dscr", "nonqm"],
    docTypes: ["dscr", "bank_statement"],
    tags: ["non_qm", "dscr", "matrix"],
  },
];

export function detectPrograms(
  loanType: string | null,
  docType: string | null,
  isVeteran: boolean | null
): ProgramKey[] {
  const lt = (loanType ?? "").toLowerCase().replace(/[\s-]/g, "_");
  const dt = (docType ?? "").toLowerCase().replace(/[\s-]/g, "_");
  const vet = isVeteran === true;

  if (lt.includes("fha")) return ["fha"];
  if (lt.includes("va") || vet) {
    if (dt.includes("irrrl") || dt.includes("streamline")) return ["va_irrrl", "va"];
    return ["va", "va_irrrl"];
  }
  if (lt.includes("usda") || lt.includes("rhs")) return ["usda"];
  if (lt.includes("dscr")) return ["flex_nqm_dscr", "nqm_dscr_matrix"];
  if (lt.includes("non_qm") || lt.includes("nonqm") || dt.includes("bank_statement") || dt.includes("p_and_l")) {
    return ["tls_flex_nqm", "flex_nqm_dscr", "nqm_dscr_matrix"];
  }
  if (lt.includes("jumbo")) return ["jumbo"];
  return ["conforming"];
}
