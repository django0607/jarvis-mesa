import { chatAnthropic } from "./anthropic";
import { chatCompat } from "./openaiCompat";
import { ProviderError, type ChatResult, type ChatTurn } from "./types";

/**
 * Jarvis'in beyni. AI_PROVIDER ile seçilir:
 *  gemini (varsayılan, ücretsiz) · groq (ücretsiz) · ollama (bilgisayarda, ücretsiz, çevrimdışı) · anthropic (isteğe bağlı)
 */
export async function chat(history: ChatTurn[], onDelta: (t: string) => void = () => {}): Promise<ChatResult> {
  const provider = (process.env.AI_PROVIDER || "gemini").toLowerCase();
  const model = process.env.AI_MODEL;
  switch (provider) {
    case "gemini":
      if (!process.env.GEMINI_API_KEY) throw new ProviderError("GEMINI_API_KEY ayarlanmamış.", 500);
      return chatCompat(
        {
          baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
          apiKey: process.env.GEMINI_API_KEY,
          model: model || "gemini-flash-latest",
          vision: true,
          reasoningEffort: process.env.AI_REASONING || "minimal",
        },
        history,
        onDelta,
      );
    case "groq":
      if (!process.env.GROQ_API_KEY) throw new ProviderError("GROQ_API_KEY ayarlanmamış.", 500);
      return chatCompat(
        {
          baseUrl: "https://api.groq.com/openai/v1",
          apiKey: process.env.GROQ_API_KEY,
          model: model || "llama-3.3-70b-versatile",
          vision: process.env.AI_VISION === "1",
          reasoningEffort: process.env.AI_REASONING || undefined,
        },
        history,
        onDelta,
      );
    case "ollama":
      return chatCompat(
        {
          baseUrl: `${process.env.OLLAMA_URL || "http://localhost:11434"}/v1`,
          model: model || "qwen3:8b",
          vision: process.env.AI_VISION === "1",
          reasoningEffort: process.env.AI_REASONING || undefined,
        },
        history,
        onDelta,
      );
    case "anthropic": {
      const r = await chatAnthropic(history);
      onDelta(r.reply);
      return r;
    }
    default:
      throw new ProviderError(`Bilinmeyen AI_PROVIDER: ${provider}`, 500);
  }
}

export { ProviderError };
export type { ChatTurn };
