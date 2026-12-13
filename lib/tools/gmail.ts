import { z } from "zod";
import { googleFetch } from "@/lib/google/auth";
import type { JarvisTool } from "./types";

const G = "https://gmail.googleapis.com/gmail/v1/users/me";

type Header = { name: string; value: string };
const h = (hs: Header[], n: string) => hs.find((x) => x.name.toLowerCase() === n)?.value ?? "";

const listSchema = z.object({ sorgu: z.string(), adet: z.number().int().min(1).max(20) }).strict();

export const gmailListTool: JarvisTool<typeof listSchema> = {
  schema: listSchema,
  definition: {
    name: "gmail_listele",
    description:
      "Gmail'deki e-postaları Gmail arama söz dizimiyle listeler (gönderen, konu, tarih, kısa önizleme). " +
      "Örnek sorgular: 'is:unread', 'from:ahmet@firma.com', 'subject:teklif newer_than:7d'. Boş sorgu gelen kutusunu verir.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["sorgu", "adet"],
      properties: {
        sorgu: { type: "string", description: "Gmail arama sorgusu" },
        adet: { type: "integer", description: "Kaç e-posta (1-20)" },
      },
    },
  },
  async run({ sorgu, adet }) {
    const list = await googleFetch(`${G}/messages?${new URLSearchParams({ q: sorgu || "in:inbox", maxResults: String(adet) })}`);
    const ids: { id: string }[] = list.messages ?? [];
    if (!ids.length) return "E-posta bulunamadı.";
    const msgs = await Promise.all(
      ids.map((m) =>
        googleFetch(`${G}/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`),
      ),
    );
    return msgs
      .map((m, i) => {
        const hs = m.payload?.headers ?? [];
        return `${i + 1}. [id:${m.id}] ${h(hs, "from")} | ${h(hs, "subject")} | ${h(hs, "date")}\n   ${m.snippet ?? ""}`;
      })
      .join("\n");
  },
};

const readSchema = z.object({ id: z.string().min(1) }).strict();

function bodyText(part: { mimeType?: string; body?: { data?: string }; parts?: unknown[] }): string {
  if (part.mimeType === "text/plain" && part.body?.data) return Buffer.from(part.body.data, "base64url").toString("utf8");
  for (const p of (part.parts ?? []) as (typeof part)[]) {
    const t = bodyText(p);
    if (t) return t;
  }
  return "";
}

export const gmailReadTool: JarvisTool<typeof readSchema> = {
  schema: readSchema,
  definition: {
    name: "gmail_oku",
    description: "gmail_listele ile bulunan bir e-postanın tam metnini okur.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["id"],
      properties: { id: { type: "string", description: "E-posta id" } },
    },
  },
  async run({ id }) {
    const m = await googleFetch(`${G}/messages/${encodeURIComponent(id)}?format=full`);
    const hs = m.payload?.headers ?? [];
    const text = bodyText(m.payload ?? {}) || m.snippet || "";
    return `Kimden: ${h(hs, "from")}\nKonu: ${h(hs, "subject")}\nTarih: ${h(hs, "date")}\n\n${text.slice(0, 8000)}`;
  },
};

const draftSchema = z.object({ kime: z.string().min(3), konu: z.string(), metin: z.string().min(1) }).strict();

const encodeHeader = (s: string) => (/^[\x00-\x7F]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString("base64")}?=`);

export const gmailDraftTool: JarvisTool<typeof draftSchema> = {
  schema: draftSchema,
  definition: {
    name: "gmail_taslak",
    description:
      "Gmail'de bir e-posta TASLAĞI oluşturur. E-postayı göndermez; kullanıcı Gmail'den kontrol edip kendisi gönderir.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["kime", "konu", "metin"],
      properties: {
        kime: { type: "string", description: "Alıcı e-posta adresi" },
        konu: { type: "string" },
        metin: { type: "string", description: "E-posta gövdesi (düz metin)" },
      },
    },
  },
  async run({ kime, konu, metin }) {
    const raw = [
      `To: ${kime}`,
      `Subject: ${encodeHeader(konu)}`,
      "MIME-Version: 1.0",
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      Buffer.from(metin).toString("base64"),
    ].join("\r\n");
    await googleFetch(`${G}/drafts`, {
      method: "POST",
      body: JSON.stringify({ message: { raw: Buffer.from(raw).toString("base64url") } }),
    });
    return `Taslak oluşturuldu (alıcı: ${kime}, konu: ${konu}). Gmail > Taslaklar'dan kontrol edip gönderebilirsiniz.`;
  },
};
