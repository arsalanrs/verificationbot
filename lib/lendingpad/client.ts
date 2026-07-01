import "server-only";

function lpBase(): string {
  return (process.env.LENDINGPAD_API_URL ?? "https://api.lendingpad.com").replace(/\/$/, "");
}

function lpAuth(): string {
  const u = process.env.LENDINGPAD_USERNAME ?? "";
  const p = process.env.LENDINGPAD_PASSWORD ?? "";
  return "Basic " + Buffer.from(`${u}:${p}`).toString("base64");
}

async function lpFetch(path: string, opts?: RequestInit) {
  const res = await fetch(`${lpBase()}${path}`, {
    ...opts,
    headers: {
      Authorization: lpAuth(),
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(opts?.headers ?? {}),
    },
  });
  if (!res.ok) throw new Error(`LP API ${res.status}: ${path}`);
  return res.json();
}

export async function getLpLoanDetail(loanUuid: string) {
  return lpFetch(`/integrations/loans/${loanUuid}`);
}

export async function getLpLoanDocuments(loanUuid: string) {
  return lpFetch(`/integrations/loans/${loanUuid}/documents`);
}

export async function downloadLpDocument(loanUuid: string, documentId: string): Promise<Buffer> {
  const base = lpBase();
  const res = await fetch(`${base}/integrations/loans/${loanUuid}/documents/${documentId}/file`, {
    headers: { Authorization: lpAuth() },
  });
  if (!res.ok) throw new Error(`LP doc download ${res.status}`);
  const buf = await res.arrayBuffer();
  return Buffer.from(buf);
}
