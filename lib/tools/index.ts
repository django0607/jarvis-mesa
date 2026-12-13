import type Anthropic from "@anthropic-ai/sdk";
import type { JarvisTool } from "./types";
import { fairQuoteTool } from "./fairQuote";
import { timeTool } from "./time";

// Yeni yetenekler buraya eklenir (e-posta, takvim, CRM, WhatsApp ...).
const tools: JarvisTool[] = [fairQuoteTool, timeTool] as JarvisTool[];

export const toolDefinitions: Anthropic.Tool[] = tools.map((t) => t.definition);

export async function runTool(name: string, input: unknown): Promise<{ content: string; isError: boolean }> {
  const tool = tools.find((t) => t.definition.name === name);
  if (!tool) return { content: `Bilinmeyen araç: ${name}`, isError: true };
  const parsed = tool.schema.safeParse(input);
  if (!parsed.success) return { content: `Geçersiz girdi: ${parsed.error.message}`, isError: true };
  try {
    return { content: await tool.run(parsed.data), isError: false };
  } catch (e) {
    return { content: `Araç hatası: ${(e as Error).message}`, isError: true };
  }
}
