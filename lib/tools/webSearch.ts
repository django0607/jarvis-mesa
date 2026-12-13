import { z } from "zod";
import type { JarvisTool } from "./types";

// Ücretsiz internet araması: Gemini API'nin "Google Search ile temellendirme" özelliği.
// GEMINI_API_KEY yoksa bu araç Jarvis'e hiç verilmez.
const schema = z.object({ sorgu: z.string().min(1) }).strict();

export const webSearchTool: JarvisTool<typeof schema> = {
  schema,
  definition: {
    name: "web_ara",
    description:
      "İnternette güncel bilgi arar (haber, hava durumu, fuar tarihleri, firmalar, döviz vb.). Kısa bir özet ve kaynakları döndürür.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["sorgu"],
      properties: { sorgu: { type: "string", description: "Aranacak konu" } },
    },
  },
  async run({ sorgu }) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) return "İnternet araması için GEMINI_API_KEY gerekli.";
    const model = process.env.SEARCH_MODEL || process.env.AI_MODEL || "gemini-flash-latest";
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: `${sorgu}\n\nTürkçe, kısa ve kaynaklı özetle.` }] }],
          tools: [{ google_search: {} }],
        }),
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!res.ok) return `Arama başarısız (${res.status}): ${(await res.text()).slice(0, 300)}`;
    const data = await res.json();
    const cand = data.candidates?.[0];
    const text = (cand?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("").trim();
    const sources = (cand?.groundingMetadata?.groundingChunks ?? [])
      .map((c: { web?: { title?: string; uri?: string } }) => c.web?.title)
      .filter(Boolean)
      .slice(0, 5);
    return `${text || "Sonuç bulunamadı."}${sources.length ? `\n\nKaynaklar: ${sources.join(", ")}` : ""}`;
  },
};
