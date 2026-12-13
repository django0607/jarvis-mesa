import { z } from "zod";
import { googleFetch } from "@/lib/google/auth";
import type { JarvisTool } from "./types";

const C = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const TZ = "Europe/Istanbul";

const listSchema = z.object({ gun: z.number().int().min(1).max(60) }).strict();

export const calendarListTool: JarvisTool<typeof listSchema> = {
  schema: listSchema,
  definition: {
    name: "takvim_listele",
    description: "Google Takvim'deki önümüzdeki etkinlikleri listeler.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["gun"],
      properties: { gun: { type: "integer", description: "Bugünden itibaren kaç gün (1-60)" } },
    },
  },
  async run({ gun }) {
    const now = new Date();
    const p = new URLSearchParams({
      timeMin: now.toISOString(),
      timeMax: new Date(now.getTime() + gun * 86400000).toISOString(),
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "50",
      timeZone: TZ,
    });
    const d = await googleFetch(`${C}?${p}`);
    const items: { summary?: string; location?: string; start: { dateTime?: string; date?: string } }[] = d.items ?? [];
    if (!items.length) return "Bu aralıkta etkinlik yok.";
    return items
      .map((e) => {
        const s = e.start.dateTime
          ? new Date(e.start.dateTime).toLocaleString("tr-TR", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" })
          : `${e.start.date} (tüm gün)`;
        return `- ${s}: ${e.summary ?? "(başlıksız)"}${e.location ? ` @ ${e.location}` : ""}`;
      })
      .join("\n");
  },
};

const addSchema = z
  .object({
    baslik: z.string().min(1),
    baslangic: z.string().min(10),
    bitis: z.string().min(10),
    tum_gun: z.boolean(),
    yer: z.string().nullish(),
    aciklama: z.string().nullish(),
  })
  .strict();

export const calendarAddTool: JarvisTool<typeof addSchema> = {
  schema: addSchema,
  definition: {
    name: "takvim_ekle",
    description:
      "Google Takvim'e etkinlik ekler (toplantı, fuar tarihleri, son ödeme günü vb.). Saatler Türkiye saatidir. " +
      "Tüm gün etkinliklerde tarihleri YYYY-MM-DD, diğerlerinde YYYY-MM-DDTHH:MM biçiminde ver. Tüm gün etkinlikte bitiş tarihi son günden bir sonraki gündür.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["baslik", "baslangic", "bitis", "tum_gun", "yer", "aciklama"],
      properties: {
        baslik: { type: "string" },
        baslangic: { type: "string" },
        bitis: { type: "string" },
        tum_gun: { type: "boolean" },
        yer: { type: ["string", "null"] },
        aciklama: { type: ["string", "null"] },
      },
    },
  },
  async run(e) {
    const when = (v: string) => (e.tum_gun ? { date: v.slice(0, 10) } : { dateTime: v.length === 16 ? `${v}:00` : v, timeZone: TZ });
    const created = await googleFetch(C, {
      method: "POST",
      body: JSON.stringify({
        summary: e.baslik,
        location: e.yer ?? undefined,
        description: e.aciklama ?? undefined,
        start: when(e.baslangic),
        end: when(e.bitis),
      }),
    });
    return `Takvime eklendi: ${e.baslik} (${e.baslangic} – ${e.bitis}). ${created.htmlLink ?? ""}`;
  },
};
