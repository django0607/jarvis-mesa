import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT } from "@/lib/systemPrompt";
import { runTool, toolDefinitions } from "@/lib/tools";
import type { ClientAction } from "@/lib/tools/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const client = new Anthropic();
const MAX_TOOL_ROUNDS = 8;

type ChatTurn = { role: "user" | "assistant"; text: string; image?: string };

export async function POST(req: Request) {
  const password = process.env.JARVIS_PASSWORD;
  if (password && req.headers.get("x-jarvis-password") !== password) {
    return Response.json({ error: "Yetkisiz. Şifreyi kontrol edin." }, { status: 401 });
  }

  const body = (await req.json()) as { history?: ChatTurn[] };
  const history = (body.history ?? []).filter((t) => t.text?.trim());
  if (!history.length || history[history.length - 1].role !== "user") {
    return Response.json({ error: "Mesaj boş." }, { status: 400 });
  }

  // Görsel yalnızca son kullanıcı mesajında gönderilir (kamera karesi, JPEG data URL).
  const messages: Anthropic.Beta.BetaMessageParam[] = history.map((t, i) => {
    const img = i === history.length - 1 && t.image?.match(/^data:image\/jpeg;base64,(.+)$/)?.[1];
    if (t.role === "user" && img) {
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

  const actions: ClientAction[] = [];
  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await client.beta.messages.create({
        model: "claude-opus-5-5",
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        cache_control: { type: "ephemeral" },
        system: SYSTEM_PROMPT,
        tools: [...toolDefinitions, { type: "web_search_20260318", name: "web_search", max_uses: 5 }],
        messages,
      });

      if (response.stop_reason === "refusal") {
        return Response.json({ reply: "Bu isteğe yardımcı olamıyorum." });
      }

      messages.push({ role: "assistant", content: response.content });

      if (response.stop_reason === "pause_turn") continue;

      if (response.stop_reason !== "tool_use") {
        const reply = response.content
          .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
          .map((b) => b.text)
          .join("\n")
          .trim();
        return Response.json({ reply: reply || "...", actions });
      }

      const toolResults: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const block of response.content) {
        if (block.type !== "tool_use") continue;
        const result = await runTool(block.name, block.input);
        if (result.action) actions.push(result.action);
        toolResults.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: result.content,
          is_error: result.isError,
        });
      }
      messages.push({ role: "user", content: toolResults });
    }
    return Response.json({ reply: "İşlem çok uzun sürdü, lütfen isteği sadeleştirin." });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) {
      return Response.json({ error: "API anahtarı geçersiz veya eksik." }, { status: 500 });
    }
    if (e instanceof Anthropic.RateLimitError) {
      return Response.json({ error: "Çok fazla istek, biraz sonra tekrar deneyin." }, { status: 429 });
    }
    if (e instanceof Anthropic.APIError) {
      return Response.json({ error: `API hatası: ${e.message}` }, { status: 502 });
    }
    console.error(e);
    const msg = (e as Error).message ?? "";
    if (/authentication|credential/i.test(msg)) {
      return Response.json({ error: "ANTHROPIC_API_KEY ayarlanmamış." }, { status: 500 });
    }
    return Response.json({ error: "Beklenmeyen bir hata oluştu." }, { status: 500 });
  }
}
