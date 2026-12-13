import { chat, ProviderError, type ChatTurn } from "@/lib/ai";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Cevap NDJSON olarak akış halinde döner, böylece Jarvis ilk cümleyi beklemeden konuşmaya başlar:
 *  {"t":"delta","text":"..."}  ·  {"t":"done","reply":"...","actions":[...]}  ·  {"t":"error","error":"..."}
 */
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

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      try {
        const r = await chat(history, (text) => send({ t: "delta", text }));
        send({ t: "done", ...r });
      } catch (e) {
        if (!(e instanceof ProviderError)) console.error(e);
        send({ t: "error", error: e instanceof ProviderError ? e.message : "Beklenmeyen bir hata oluştu." });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-cache" } });
}
