import type { ClientAction } from "@/lib/tools/types";

export type ChatTurn = { role: "user" | "assistant"; text: string; image?: string };
export type ChatResult = { reply: string; actions: ClientAction[] };

export class ProviderError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

export const MAX_TOOL_ROUNDS = 8;

/** Son kullanıcı mesajındaki kamera karesini (JPEG data URL) base64 olarak verir. */
export const imageBase64 = (t: ChatTurn, isLast: boolean) =>
  (isLast && t.role === "user" && t.image?.match(/^data:image\/jpeg;base64,(.+)$/)?.[1]) || null;
