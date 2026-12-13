import { cookies } from "next/headers";
import { exchangeCode } from "@/lib/google/auth";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const state = (await cookies()).get("g_state")?.value;
  const code = url.searchParams.get("code");
  if (!code || !state || state !== url.searchParams.get("state")) {
    return new Response("Google bağlantısı doğrulanamadı, lütfen tekrar deneyin.", { status: 400 });
  }
  await exchangeCode(code, url.origin);
  return Response.redirect(`${url.origin}/?google=ok`);
}
