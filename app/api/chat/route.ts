import { chat, ProviderError, type ChatTurn } from "@/lib/ai";

export const runtime = "nodejs";
export const maxDuration = 60;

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

  try {
    return Response.json(await chat(history));
  } catch (e) {
    if (e instanceof ProviderError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "Beklenmeyen bir hata oluştu." }, { status: 500 });
  }
}
