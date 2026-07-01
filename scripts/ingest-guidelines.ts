/**
 * One-time / on-update script: parses guideline PDFs → chunks → embeds → upserts into Supabase guideline_chunks.
 *
 * Usage:
 *   1. Copy PDFs to verificationbot/guidelines/
 *   2. Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY in .env.local
 *   3. npm run ingest
 */

import "dotenv/config";
import fs from "fs";
import path from "path";
import pdfParse from "pdf-parse";
import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";

const GUIDELINES_DIR = path.join(process.cwd(), "guidelines");
const CHUNK_SIZE = 3000;  // ~750 tokens
const CHUNK_OVERLAP = 300;
const EMBED_BATCH = 20;

const PROGRAM_MAP: Record<string, string> = {
  "Conforming_Guidelines.pdf": "conforming",
  "FHA_Underwriting_Guidelines.pdf": "fha",
  "VA_Guidelines.pdf": "va",
  "USDA_Guidelines.pdf": "usda",
  "Jumbo_Guidelines.pdf": "jumbo",
  "Flex NonQM and DSCR Underwriting Guidelines_02 13 2026 Rev 1.pdf": "flex_nqm_dscr",
  "TLS_Flex_NQM_Underwriting_Guidelines_5.28.2026.pdf": "tls_flex_nqm",
  "TLS_VA_IRRRL_Guidelines_6.01.2026.pdf": "va_irrrl",
  "NonQM and DSCR Matrices_05 15 2026v3.pdf": "nqm_dscr_matrix",
};

interface Chunk {
  program: string;
  section: string | null;
  page: number | null;
  content: string;
}

function chunkText(text: string, size: number, overlap: number): string[] {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    const end = Math.min(start + size, text.length);
    chunks.push(text.slice(start, end));
    if (end === text.length) break;
    start = end - overlap;
  }
  return chunks;
}

function extractSection(text: string): string | null {
  // Attempt to find a section heading near the start of the chunk
  const match = text.match(/^([A-Z][A-Z\s\/\-,]{4,60})\n/m);
  return match ? match[1].trim().slice(0, 120) : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function ingestFile(
  filePath: string,
  program: string,
  openai: OpenAI,
  supabase: any
): Promise<void> {
  console.log(`\n[ingest] ${path.basename(filePath)} → program=${program}`);

  const buffer = fs.readFileSync(filePath);
  const { text } = await pdfParse(buffer);

  const rawChunks = chunkText(text, CHUNK_SIZE, CHUNK_OVERLAP);
  const chunks: Chunk[] = rawChunks.map((c) => ({
    program,
    section: extractSection(c),
    page: null,
    content: c.trim(),
  }));

  console.log(`  ${chunks.length} chunks`);

  // Embed in batches
  for (let i = 0; i < chunks.length; i += EMBED_BATCH) {
    const batch = chunks.slice(i, i + EMBED_BATCH);
    console.log(`  embedding batch ${Math.floor(i / EMBED_BATCH) + 1}/${Math.ceil(chunks.length / EMBED_BATCH)}…`);

    const response = await openai.embeddings.create({
      model: process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small",
      input: batch.map((c) => c.content.slice(0, 8192)),
    });

    const rows = batch.map((c, j) => ({
      program: c.program,
      section: c.section,
      page: c.page,
      content: c.content,
      embedding: response.data[j].embedding,
    }));

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any).from("guideline_chunks_verification").insert(rows);
    if (error) throw new Error(`Supabase insert failed: ${error.message}`);
  }

  console.log(`  ✓ ${chunks.length} chunks ingested for ${program}`);
}

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const openaiKey = process.env.OPENAI_API_KEY ?? "";

  if (!supabaseUrl || !supabaseKey || !openaiKey) {
    console.error("Missing required env vars: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY");
    process.exit(1);
  }

  const openai = new OpenAI({ apiKey: openaiKey });
  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false },
  });

  if (!fs.existsSync(GUIDELINES_DIR)) {
    console.error(`guidelines/ directory not found at ${GUIDELINES_DIR}`);
    process.exit(1);
  }

  // Optionally clear existing chunks before re-ingesting
  const args = process.argv.slice(2);
  if (args.includes("--clear")) {
    console.log("[ingest] Clearing existing guideline_chunks…");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase as any).from("guideline_chunks_verification").delete().neq("id", "00000000-0000-0000-0000-000000000000");
  }

  let ingested = 0;
  for (const [filename, program] of Object.entries(PROGRAM_MAP)) {
    const filePath = path.join(GUIDELINES_DIR, filename);
    if (!fs.existsSync(filePath)) {
      console.warn(`  [skip] ${filename} not found in guidelines/ — copy PDF there to ingest`);
      continue;
    }
    await ingestFile(filePath, program, openai, supabase);
    ingested++;
  }

  console.log(`\n[ingest] Done — ${ingested} PDFs ingested.`);
}

main().catch((e) => {
  console.error("[ingest] Fatal:", e);
  process.exit(1);
});
