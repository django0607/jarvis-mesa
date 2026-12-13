import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { authUrl, googleConfigured, isConnected } from "@/lib/google/auth";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get("status") === "1") {
    return Response.json({ configured: googleConfigured(), connected: await isConnected() });
  }
  if (!googleConfigured()) {
    return new Response("GOOGLE_CLIENT_ID ve GOOGLE_CLIENT_SECRET .env.local içinde ayarlanmamış.", { status: 500 });
  }
  const state = randomBytes(16).toString("hex");
  (await cookies()).set("g_state", state, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
  return Response.redirect(authUrl(url.origin, state));
}
