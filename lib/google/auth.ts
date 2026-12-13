// Google (Gmail + Takvim) bağlantısı. Ücretsizdir: kendi Google Cloud projenizdeki OAuth istemcisiyle çalışır.
// Jeton (refresh token) yalnızca bu bilgisayarda, proje klasöründeki .google-token.json dosyasında saklanır.
import { promises as fs } from "node:fs";
import path from "node:path";

const TOKEN_FILE = path.join(process.cwd(), ".google-token.json");
export const SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.compose",
  "https://www.googleapis.com/auth/calendar.events",
];

export const redirectUri = (origin: string) => `${origin}/api/google/callback`;

export function googleConfigured() {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function authUrl(origin: string, state: string) {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

type Token = { access_token: string; refresh_token?: string; expires_at: number };

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      ...body,
    }),
  });
  if (!res.ok) throw new Error(`Google jeton hatası (${res.status})`);
  const d = await res.json();
  return { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Date.now() + (d.expires_in - 60) * 1000 };
}

export async function exchangeCode(code: string, origin: string) {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri(origin) });
  await fs.writeFile(TOKEN_FILE, JSON.stringify(t), { mode: 0o600 });
}

async function readToken(): Promise<Token | null> {
  try {
    return JSON.parse(await fs.readFile(TOKEN_FILE, "utf8"));
  } catch {
    return null;
  }
}

export async function isConnected() {
  return !!(await readToken())?.refresh_token;
}

/** Geçerli bir erişim jetonu döndürür; süresi dolduysa yeniler. */
export async function accessToken(): Promise<string> {
  const t = await readToken();
  if (!t?.refresh_token) throw new Error("Google hesabı bağlı değil. Ana ekrandaki 'Google'ı bağla' düğmesini kullanın.");
  if (Date.now() < t.expires_at) return t.access_token;
  const fresh = await tokenRequest({ refresh_token: t.refresh_token, grant_type: "refresh_token" });
  const merged = { ...fresh, refresh_token: fresh.refresh_token ?? t.refresh_token };
  await fs.writeFile(TOKEN_FILE, JSON.stringify(merged), { mode: 0o600 });
  return merged.access_token;
}

export async function googleFetch(url: string, init: RequestInit = {}) {
  const token = await accessToken();
  const res = await fetch(url, {
    ...init,
    headers: { ...(init.headers ?? {}), authorization: `Bearer ${token}`, "content-type": "application/json" },
  });
  if (!res.ok) throw new Error(`Google API hatası (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return res.json();
}
