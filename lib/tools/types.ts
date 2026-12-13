import type Anthropic from "@anthropic-ai/sdk";
import type { z } from "zod";

/**
 * Jarvis'e eklenen her yetenek bir JarvisTool'dur.
 * Yeni bir araç eklemek için: lib/tools/ altına dosya açın, bu tipi uygulayın
 * ve lib/tools/index.ts içindeki listeye ekleyin.
 */
export interface JarvisTool<S extends z.ZodType = z.ZodType> {
  definition: Anthropic.Tool;
  schema: S;
  run: (input: z.infer<S>) => Promise<string> | string;
}
