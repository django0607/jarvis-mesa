// Gemini, Groq ve Ollama aynı "OpenAI uyumlu" sohbet arayüzünü sunar; üçü de bu dosyadan çalışır.
import { SYSTEM_PROMPT } from "@/lib/systemPrompt";
import { getTools, runTool } from "@/lib/tools";
import type { ClientAction } from "@/lib/tools/types";
import { imageBase64, MAX_TOOL_ROUNDS, ProviderError, type ChatResult, type ChatTurn } from "./types";

type Msg = Record<string, unknown>;

export type CompatConfig = { baseUrl: string; apiKey?: string; model: string; vision: boolean };

/** Araç şemasını sağlayıcıların ortak kabul ettiği sade JSON Schema'ya çevirir. */
function toParameters(schema: Record<string, unknown>) {
  const props = (schema.properties ?? {}) as Record<string, Record<string, unknown>>;
  const required: string[] = [];
  const properties: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) {
    const t = v.type;
    const nullable = Array.isArray(t) && t.includes("null");
    properties[k] = { ...v, type: Array.isArray(t) ? t.find((x) => x !== "null") : t };
    if (!nullable) required.push(k);
  }
  return { type: "object", properties, required };
}

export async function chatCompat(cfg: CompatConfig, history: ChatTurn[]): Promise<ChatResult> {
  const tools = getTools().map((t) => ({
    type: "function",
    function: {
      name: t.definition.name,
      description: t.definition.description,
      parameters: toParameters(t.definition.input_schema as Record<string, unknown>),
    },
  }));

  const messages: Msg[] = [{ role: "system", content: SYSTEM_PROMPT }];
  history.forEach((t, i) => {
    const img = imageBase64(t, i === history.length - 1);
    if (img && cfg.vision) {
      messages.push({
        role: "user",
        content: [
          { type: "text", text: t.text },
          { type: "image_url", image_url: { url: `data:image/jpeg;base64,${img}` } },
        ],
      });
    } else {
      messages.push({ role: t.role, content: img ? `${t.text}\n(Not: bu modelde görüntü okuma kapalı.)` : t.text });
    }
  });

  const actions: ClientAction[] = [];
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const res = await fetch(`${cfg.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      body: JSON.stringify({ model: cfg.model, messages, tools, tool_choice: "auto" }),
      signal: AbortSignal.timeout(90000),
    });
    if (res.status === 401 || res.status === 403) throw new ProviderError("API anahtarı geçersiz veya eksik.", 500);
    if (res.status === 429) throw new ProviderError("Ücretsiz kullanım sınırına ulaşıldı, biraz sonra tekrar deneyin.", 429);
    if (!res.ok) throw new ProviderError(`Yapay zekâ hatası (${res.status}): ${(await res.text()).slice(0, 300)}`);

    const data = await res.json();
    const msg = data.choices?.[0]?.message ?? {};
    const calls = (msg.tool_calls ?? []) as { id: string; function: { name: string; arguments: string } }[];
    if (!calls.length) return { reply: (msg.content ?? "").trim() || "...", actions };

    messages.push({ role: "assistant", content: msg.content ?? null, tool_calls: calls });
    for (const c of calls) {
      let args: unknown = {};
      try {
        args = JSON.parse(c.function.arguments || "{}");
      } catch {
        messages.push({ role: "tool", tool_call_id: c.id, content: "Geçersiz JSON girdi." });
        continue;
      }
      const r = await runTool(c.function.name, args);
      if (r.action) actions.push(r.action);
      messages.push({ role: "tool", tool_call_id: c.id, content: r.content });
    }
  }
  return { reply: "İşlem çok uzun sürdü, lütfen isteği sadeleştirin.", actions };
}
