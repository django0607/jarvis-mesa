import { z } from "zod";
import type { JarvisTool } from "./types";

const schema = z
  .object({
    m2: z.number().positive(),
    currency: z.string().min(1),
    space_only_price_per_m2: z.number().nonnegative().nullish(),
    shell_scheme_price_per_m2: z.number().nonnegative().nullish(),
    corner_surcharge_percent: z.number().nonnegative().nullish(),
    corner_surcharge_fixed: z.number().nonnegative().nullish(),
    registration_fee: z.number().nonnegative().nullish(),
    insurance: z.number().nonnegative().nullish(),
    vat_percent: z.number().nonnegative().nullish(),
  })
  .strict();

type Input = z.infer<typeof schema>;

const fmt = (n: number, cur: string) =>
  `${n.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;

const round2 = (n: number) => Math.round(n * 100) / 100;

function option(label: string, pricePerM2: number, i: Input) {
  const lines: [string, number | null][] = [];
  const area = round2(i.m2 * pricePerM2);
  lines.push([`Alan bedeli (${i.m2} m² × ${fmt(pricePerM2, i.currency)})`, area]);

  let corner = 0;
  if (i.corner_surcharge_percent) corner += round2((area * i.corner_surcharge_percent) / 100);
  if (i.corner_surcharge_fixed) corner += i.corner_surcharge_fixed;
  if (corner) lines.push(["Köşe/cephe farkı", corner]);

  lines.push(["Kayıt ücreti", i.registration_fee ?? null]);
  lines.push(["Sigorta", i.insurance ?? null]);

  const subtotal = round2(area + corner + (i.registration_fee ?? 0) + (i.insurance ?? 0));
  lines.push(["Ara toplam", subtotal]);
  const vat = i.vat_percent == null ? null : round2((subtotal * i.vat_percent) / 100);
  lines.push([`KDV/VAT${i.vat_percent == null ? "" : ` (%${i.vat_percent}, tüm kalemlere uygulandı varsayımı)`}`, vat]);
  lines.push(["Genel toplam", vat == null ? null : round2(subtotal + vat)]);

  return (
    `${label}\n` +
    lines.map(([k, v]) => `- ${k}: ${v == null ? "[teyit edilecek]" : fmt(v, i.currency)}`).join("\n")
  );
}

export const fairQuoteTool: JarvisTool<typeof schema> = {
  schema,
  definition: {
    name: "fuar_teklifi_hesapla",
    description:
      "Mesa Expo yurt dışı fuar katılım teklifi için boş alan ve hazır stand seçeneklerinin tutarlarını kesin olarak hesaplar. " +
      "Fiyat içeren her teklif hesabında bu aracı kullan; tutarları kendin hesaplama. " +
      "Kullanıcının vermediği bir değeri uydurma, null gönder; araç onu [teyit edilecek] olarak işaretler.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: [
        "m2",
        "currency",
        "space_only_price_per_m2",
        "shell_scheme_price_per_m2",
        "corner_surcharge_percent",
        "corner_surcharge_fixed",
        "registration_fee",
        "insurance",
        "vat_percent",
      ],
      properties: {
        m2: { type: "number", description: "Stand alanı (m²)" },
        currency: { type: "string", description: "Para birimi, ör. EUR, USD, GBP" },
        space_only_price_per_m2: { type: ["number", "null"], description: "Boş alan m² fiyatı" },
        shell_scheme_price_per_m2: { type: ["number", "null"], description: "Hazır stand m² fiyatı" },
        corner_surcharge_percent: { type: ["number", "null"], description: "Köşe farkı, alan bedelinin yüzdesi" },
        corner_surcharge_fixed: { type: ["number", "null"], description: "Köşe farkı, sabit tutar" },
        registration_fee: { type: ["number", "null"], description: "Kayıt ücreti" },
        insurance: { type: ["number", "null"], description: "Zorunlu sigorta" },
        vat_percent: { type: ["number", "null"], description: "KDV/VAT oranı (%)" },
      },
    },
  },
  run(i) {
    const parts: string[] = [];
    if (i.space_only_price_per_m2 != null) parts.push(option("Seçenek A – Boş alan", i.space_only_price_per_m2, i));
    if (i.shell_scheme_price_per_m2 != null) parts.push(option("Seçenek B – Hazır stand", i.shell_scheme_price_per_m2, i));
    if (!parts.length) return "Hesaplanamadı: boş alan veya hazır stand m² fiyatı gerekli.";
    return parts.join("\n\n");
  },
};
