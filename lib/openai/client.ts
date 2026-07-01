import "server-only";
import OpenAI from "openai";

let _client: OpenAI | null = null;

export function getOpenAIClient(): OpenAI {
  if (_client) return _client;
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set");
  _client = new OpenAI({ apiKey, timeout: 120_000, maxRetries: 2 });
  return _client;
}

export function verifyModel(): string {
  return process.env.OPENAI_VERIFY_MODEL?.trim() || "gpt-4o";
}

export function routingModel(): string {
  return process.env.OPENAI_ROUTING_MODEL?.trim() || "gpt-4o-mini";
}

export function embeddingModel(): string {
  return process.env.OPENAI_EMBEDDING_MODEL?.trim() || "text-embedding-3-small";
}

export function maxConcurrency(): number {
  const n = parseInt(process.env.OPENAI_VERIFY_MAX_CONCURRENCY ?? "2", 10);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 8) : 2;
}
