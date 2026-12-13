import type { ClientAction, JarvisTool } from "./types";
import { screenTool } from "./screen";
import { fairQuoteTool } from "./fairQuote";
import { timeTool } from "./time";
import { webSearchTool } from "./webSearch";
import { gmailDraftTool, gmailListTool, gmailReadTool } from "./gmail";
import { calendarAddTool, calendarListTool } from "./calendar";
import { googleConfigured } from "@/lib/google/auth";

// Yeni yetenekler buraya eklenir (e-posta, takvim, CRM, WhatsApp ...).
function activeTools(): JarvisTool[] {
  const list: JarvisTool[] = [fairQuoteTool, timeTool, screenTool] as JarvisTool[];
  if (process.env.GEMINI_API_KEY) list.push(webSearchTool as JarvisTool);
  if (googleConfigured()) {
    list.push(
      ...([gmailListTool, gmailReadTool, gmailDraftTool, calendarListTool, calendarAddTool] as JarvisTool[]),
    );
  }
  return list;
}

export const getTools = activeTools;

export async function runTool(
  name: string,
  input: unknown,
): Promise<{ content: string; isError: boolean; action?: ClientAction }> {
  const tool = activeTools().find((t) => t.definition.name === name);
  if (!tool) return { content: `Bilinmeyen araç: ${name}`, isError: true };
  const parsed = tool.schema.safeParse(input);
  if (!parsed.success) return { content: `Geçersiz girdi: ${parsed.error.message}`, isError: true };
  try {
    const out = await tool.run(parsed.data);
    return typeof out === "string" ? { content: out, isError: false } : { ...out, isError: false };
  } catch (e) {
    return { content: `Araç hatası: ${(e as Error).message}`, isError: true };
  }
}
