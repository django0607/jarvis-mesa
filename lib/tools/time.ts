import { z } from "zod";
import type { JarvisTool } from "./types";

const schema = z.object({}).strict();

export const timeTool: JarvisTool<typeof schema> = {
  schema,
  definition: {
    name: "simdiki_zaman",
    description: "Türkiye saatine göre bugünün tarihini, gününü ve saatini döndürür.",
    strict: true,
    input_schema: { type: "object", additionalProperties: false, properties: {}, required: [] },
  },
  run: () =>
    new Date().toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "full", timeStyle: "short" }),
};
