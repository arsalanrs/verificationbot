import "server-only";
import { getOpenAIClient, verifyModel } from "./client";
import type { CreditReportData } from "@/lib/verify/types";

const CREDIT_EXTRACT_PROMPT = `You are a credit report data extraction engine.
Given the raw text of a consumer credit report, extract ONLY the structured JSON below.
Return ONLY valid JSON, no markdown fences, no commentary.

{
  "extractedForBorrowerName": "<string: name as printed on the report for the consumer you extracted; null only if truly unknown>",
  "scores": {
    "equifax": <int or null>,
    "experian": <int or null>,
    "transunion": <int or null>
  },
  "collections": {
    "count": <int>,
    "totalBalance": <number>,
    "accounts": [{ "creditor": "<string>", "balance": <number>, "dateOpened": "<string>" }]
  },
  "chargeOffs": {
    "count": <int>,
    "totalBalance": <number>,
    "accounts": [{ "creditor": "<string>", "balance": <number> }]
  },
  "latePayments": "<summary string, e.g. 2x 30-day on auto loan>",
  "utilization": {
    "overall": <number 0-100>,
    "revolving": [{ "creditor": "<string>", "limit": <number>, "balance": <number>, "utilization": <number 0-100> }]
  },
  "authorizedUserTradelines": [
    { "creditor": "<string>", "ageYears": <number>, "limit": <number>, "utilization": <number 0-100>, "lateHistory": "<string>" }
  ],
  "publicRecords": "<summary or None>",
  "totalOpenAccounts": <int>,
  "totalDebt": <number>,
  "inquiries": { "count": <int>, "last12Months": <int> },
  "housingStatus": "<Owns | Renting | Unknown>",
  "suggestedRepairGoals": ["<Approval>", "<Better Pricing>", "<Max Loan Proceeds>"]
}

Rules:
- "housingStatus": if any mortgage tradeline exists → "Owns", otherwise → "Renting" or "Unknown".
- "suggestedRepairGoals": infer from derogatory severity and score gap.
- If a field cannot be determined, use null for numbers and "Unknown" for strings.
- Multiple consumers: NEVER mix two people's tradelines, scores, balances.
- If a TARGET CONSUMER name is given, extract ONLY that person's data.
- Return ONLY the JSON object.`;

export async function parseCreditReport(
  text: string,
  borrowerName?: string
): Promise<CreditReportData> {
  const scope =
    borrowerName?.trim()
      ? `\n\nTARGET CONSUMER (mandatory — do not blend with anyone else on this file):\n"${borrowerName.trim()}"\nExtract only this consumer's credit data.`
      : "\n\nNo named target was supplied. If multiple consumers appear, isolate one complete consumer only — never merge joint borrowers.";

  const client = getOpenAIClient();
  const truncated = text.slice(0, 80_000);

  const response = await client.chat.completions.create({
    model: verifyModel(),
    response_format: { type: "json_object" },
    temperature: 0,
    max_tokens: 3000,
    messages: [
      { role: "system", content: CREDIT_EXTRACT_PROMPT + scope },
      { role: "user", content: truncated },
    ],
  });

  const raw = response.choices[0]?.message?.content;
  if (!raw) throw new Error("Empty OpenAI response for credit parse");
  return JSON.parse(raw) as CreditReportData;
}
