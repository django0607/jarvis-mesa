// İsteğe bağlı sağlayıcı: Claude (ücretli API). AI_PROVIDER=anthropic ile açılır.
import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT } from "@/lib/systemPrompt";
import { getTools, runTool } from "@/lib/tools";
import type { ClientAction } from "@/lib/tools/types";
import { imageBase64, MAX_TOOL_ROUNDS, ProviderError, type ChatResult, type ChatTurn } from "./types";

export async function chatAnthropic(history: ChatTurn[]): Promise<ChatResult> {
  const client = new Anthropic();
  const messages: Anthropic.Beta.BetaMessageParam[] = history.map((t, i) => {
    const img = imageBase64(t, i === history.length - 1);
    if (img) {
      return {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: img } },
          { type: "text", text: t.text },
        ],
      };
    }
    return { role: t.role, content: t.text };
  });
  const tools = getTools()
    .map((t) => t.definition)
    .filter((d) => d.name !== "web_ara");

  const actions: ClientAction[] = [];
  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await client.beta.messages.create({
        model: process.env.AI_MODEL || "claude-opus-5-5",
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        cache_control: { type: "ephemeral" },
        system: SYSTEM_PROMPT,
        tools: [...tools, { type: "web_search_20260318", name: "web_search", max_uses: 5 }],
        messages,
      });
      if (response.stop_reason === "refusal") return { reply: "Bu isteğe yardımcı olamıyorum.", actions };
      messages.push({ role: "assistant", content: response.content });
      if (response.stop_reason === "pause_turn") continue;
      if (response.stop_reason !== "tool_use") {
        const reply = response.content
          .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
          .map((b) => b.text)
          .join("\n")
          .trim();
        return { reply: reply || "...", actions };
      }
      const toolResults: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const block of response.content) {
        if (block.type !== "tool_use") continue;
        const r = await runTool(block.name, block.input);
        if (r.action) actions.push(r.action);
        toolResults.push({ type: "tool_result", tool_use_id: block.id, content: r.content, is_error: r.isError });
      }
      messages.push({ role: "user", content: toolResults });
    }
    return { reply: "İşlem çok uzun sürdü, lütfen isteği sadeleştirin.", actions };
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new ProviderError("API anahtarı geçersiz veya eksik.", 500);
    if (e instanceof Anthropic.RateLimitError) throw new ProviderError("Çok fazla istek, biraz sonra tekrar deneyin.", 429);
    if (e instanceof Anthropic.APIError) throw new ProviderError(`API hatası: ${e.message}`);
    throw e;
  }
}
