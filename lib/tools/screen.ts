import { z } from "zod";
import type { JarvisTool } from "./types";

const SCREENS = { ana: "/", uzay: "/uzay" } as const;

const schema = z.object({ ekran: z.enum(["ana", "uzay"]) }).strict();

export const screenTool: JarvisTool<typeof schema> = {
  schema,
  definition: {
    name: "ekran_ac",
    description:
      "Kullanıcının cihazında bir Jarvis ekranını açar. 'uzay': 3D güneş sistemi gezgini (gezegenler, yörüngeler). 'ana': ana ekran.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["ekran"],
      properties: { ekran: { type: "string", enum: ["ana", "uzay"] } },
    },
  },
  run: ({ ekran }) => ({ content: `${ekran} ekranı açılıyor.`, action: { type: "navigate", to: SCREENS[ekran] } }),
};
