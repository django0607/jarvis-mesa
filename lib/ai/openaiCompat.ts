// Gemini, Groq ve Ollama aynı "OpenAI uyumlu" sohbet arayüzünü sunar; üçü de bu dosyadan çalışır.
import { SYSTEM_PROMPT } from "@/lib/systemPrompt";
import { getTools, runTool } from "@/lib/tools";
import type { ClientAction } from "@/lib/tools/types";
import { imageBase64, MAX_TOOL_ROUNDS, ProviderError, type ChatResult, type ChatTurn } from "./types";

type Msg = Record<string, unknown>;

export type CompatConfig = {
  baseUrl: string;
  apiKey?: string;
  model: string;
  vision: boolean;
  /** Düşünme seviyesi (ör. "minimal"); düşük değer = daha hızlı cevap. */
  reasoningEffort?: string;
};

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

type ToolCall = { id: string; type?: string; function: { name: string; arguments: string }; [k: string]: unknown };

/** SSE akışını okur; metin parçalarını onDelta ile iletir, araç çağrılarını birleştirir. */
async function readStream(res: Response, onDelta: (t: string) => void) {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let text = "";
  const calls: ToolCall[] = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      let chunk;
      try {
        chunk = JSON.parse(payload);
      } catch {
        continue;
      }
      const delta = chunk.choices?.[0]?.delta ?? {};
      if (typeof delta.content === "string" && delta.content) {
        text += delta.content;
        onDelta(delta.content);
      }
      for (const tc of (delta.tool_calls ?? []) as (Partial<ToolCall> & { index?: number })[]) {
        const i = tc.index ?? calls.length;
        const { index: _i, function: fn, ...rest } = tc;
        if (!calls[i]) {
          calls[i] = { ...rest, id: tc.id ?? `call_${i}`, function: { name: fn?.name ?? "", arguments: fn?.arguments ?? "" } } as ToolCall;
        } else {
          Object.assign(calls[i], rest);
          if (fn?.name) calls[i].function.name = fn.name;
          if (fn?.arguments) calls[i].function.arguments += fn.arguments;
        }
      }
    }
  }
  return { text, calls: calls.filter(Boolean) };
}

export async function chatCompat(
  cfg: CompatConfig,
  history: ChatTurn[],
  onDelta: (t: string) => void = () => {},
): Promise<ChatResult> {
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
  let full = "";
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const res = await fetch(`${cfg.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        tools,
        tool_choice: "auto",
        stream: true,
        ...(cfg.reasoningEffort ? { reasoning_effort: cfg.reasoningEffort } : {}),
      }),
      signal: AbortSignal.timeout(90000),
    });
    if (res.status === 401 || res.status === 403) throw new ProviderError("API anahtarı geçersiz veya eksik.", 500);
    if (res.status === 429) throw new ProviderError("Ücretsiz kullanım sınırına ulaşıldı, biraz sonra tekrar deneyin.", 429);
    if (!res.ok) throw new ProviderError(`Yapay zekâ hatası (${res.status}): ${(await res.text()).slice(0, 300)}`);

    const { text, calls } = await readStream(res, onDelta);
    full += text;
    if (!calls.length) return { reply: full.trim() || "...", actions };

    messages.push({ role: "assistant", content: text || null, tool_calls: calls });
    const results = await Promise.all(
      calls.map(async (c) => {
        let args: unknown;
        try {
          args = JSON.parse(c.function.arguments || "{}");
        } catch {
          return { id: c.id, content: "Geçersiz JSON girdi." };
        }
        const r = await runTool(c.function.name, args);
        if (r.action) actions.push(r.action);
        return { id: c.id, content: r.content };
      }),
    );
    for (const r of results) messages.push({ role: "tool", tool_call_id: r.id, content: r.content });
  }
  return { reply: "İşlem çok uzun sürdü, lütfen isteği sadeleştirin.", actions };
}
