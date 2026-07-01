import "server-only";
import { getOpenAIClient, embeddingModel } from "./client";

export async function embedText(text: string): Promise<number[]> {
  const client = getOpenAIClient();
  const response = await client.embeddings.create({
    model: embeddingModel(),
    input: text.slice(0, 8192),
  });
  return response.data[0].embedding;
}

export async function embedBatch(texts: string[]): Promise<number[][]> {
  const client = getOpenAIClient();
  const response = await client.embeddings.create({
    model: embeddingModel(),
    input: texts.map((t) => t.slice(0, 8192)),
  });
  return response.data.map((d) => d.embedding);
}
