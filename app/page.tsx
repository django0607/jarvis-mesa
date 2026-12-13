"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Clock, News, Orb, Weather, type OrbState } from "@/components/Hud";
import type { GestureAction } from "@/components/GestureControl";

const GestureControl = dynamic(() => import("@/components/GestureControl").then((m) => m.GestureControl), { ssr: false });

type Turn = { role: "user" | "assistant"; text: string; image?: string };

// Tarayıcının konuşma tanıma API'si (Chrome, Edge, Safari, Android).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Recognition = any;

function getRecognition(): Recognition | null {
  if (typeof window === "undefined") return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return null;
  const r = new Ctor();
  r.lang = "tr-TR";
  r.interimResults = true;
  r.continuous = false;
  return r;
}

/** Cümle cümle sesli okuma kuyruğu: cevap gelmeye devam ederken ilk cümle okunmaya başlar. */
function speakQueued(text: string, onStart: () => void, onEnd: () => void) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  const clean = text.replace(/[*#_`>|]+/g, " ").replace(/\s+/g, " ").trim();
  if (!clean) return;
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = "tr-TR";
  u.rate = 1.08;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith("tr"));
  if (voice) u.voice = voice;
  u.onstart = onStart;
  u.onend = () => {
    if (!window.speechSynthesis.pending && !window.speechSynthesis.speaking) onEnd();
  };
  u.onerror = onEnd;
  window.speechSynthesis.speak(u);
}

export default function Home() {
  const [password, setPassword] = useState<string | null>(null);
  const [pwInput, setPwInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceOut, setVoiceOut] = useState(true);
  const [micSupported, setMicSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [camera, setCamera] = useState(false);
  const [google, setGoogle] = useState<{ configured: boolean; connected: boolean } | null>(null);
  const recRef = useRef<Recognition | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPassword(localStorage.getItem("jarvis-password") ?? "");
    setTurns(JSON.parse(localStorage.getItem("jarvis-turns") ?? "[]"));
    setVoiceOut(localStorage.getItem("jarvis-voice") !== "off");
    setMicSupported(!!getRecognition());
    fetch("/api/google/login?status=1")
      .then((r) => r.json())
      .then(setGoogle)
      .catch(() => {});
  }, []);

  useEffect(() => {
    localStorage.setItem("jarvis-turns", JSON.stringify(turns.slice(-40).map(({ image: _i, ...t }) => t)));
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [turns, busy]);

  const send = useCallback(
    async (text: string, image?: string) => {
      const t = text.trim();
      if (!t || busy) return;
      const next: Turn[] = [...turns, { role: "user", text: t, image }];
      setTurns(next);
      setInput("");
      setError(null);
      setBusy(true);
      window.speechSynthesis?.cancel();
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json", "x-jarvis-password": password ?? "" },
          body: JSON.stringify({ history: next.slice(-30).map((x, i, a) => (i === a.length - 1 ? x : { role: x.role, text: x.text })) }),
        });
        if (!res.ok) {
          if (res.status === 401) {
            localStorage.removeItem("jarvis-password");
            setPassword("");
          }
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error ?? "Bir hata oluştu.");
        }

        // Akışı oku: metni ekrana yaz, tamamlanan her cümleyi hemen seslendir.
        const reader = res.body!.getReader();
        const dec = new TextDecoder();
        let buf = "";
        let reply = "";
        let spokenUpTo = 0;
        let done: { actions?: { type: string; to: string }[] } | null = null;
        const speakReady = (final: boolean) => {
          if (!voiceOut) return;
          const rest = reply.slice(spokenUpTo);
          const m = final ? rest.length : (rest.match(/^[\s\S]*[.!?…:](\s|$)/)?.[0].length ?? 0);
          if (m > 0) {
            speakQueued(rest.slice(0, m), () => setSpeaking(true), () => setSpeaking(false));
            spokenUpTo += m;
          }
        };
        for (;;) {
          const { value, done: end } = await reader.read();
          if (end) break;
          buf += dec.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, nl);
            buf = buf.slice(nl + 1);
            if (!line.trim()) continue;
            const ev = JSON.parse(line);
            if (ev.t === "delta") {
              reply += ev.text;
              setTurns([...next, { role: "assistant", text: reply }]);
              speakReady(false);
            } else if (ev.t === "done") {
              done = ev;
              if (!reply.trim()) reply = ev.reply;
            } else if (ev.t === "error") {
              throw new Error(ev.error);
            }
          }
        }
        setTurns([...next, { role: "assistant", text: reply }]);
        speakReady(true);
        const nav = done?.actions?.find((a) => a.type === "navigate");
        if (nav) setTimeout(() => (window.location.href = nav.to), voiceOut ? 1500 : 300);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [turns, busy, password, voiceOut],
  );

  const toggleMic = () => {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const r = getRecognition();
    if (!r) return;
    window.speechSynthesis?.cancel();
    let finalText = "";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.onresult = (ev: any) => {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const s = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) finalText += s;
        else interim += s;
      }
      setInput(finalText + interim);
    };
    r.onend = () => {
      setListening(false);
      if (finalText.trim()) send(finalText);
    };
    r.onerror = () => setListening(false);
    recRef.current = r;
    setListening(true);
    r.start();
  };

  if (password === null) return null;

  if (password === "" && !sessionStorage.getItem("jarvis-open")) {
    return (
      <main className="app">
        <form
          className="login"
          onSubmit={(e) => {
            e.preventDefault();
            localStorage.setItem("jarvis-password", pwInput);
            sessionStorage.setItem("jarvis-open", "1");
            setPassword(pwInput);
          }}
        >
          <div className="brand" style={{ textAlign: "center", fontSize: 32 }}>
            J<span>a</span>rvis
          </div>
          <input type="password" placeholder="Şifre" value={pwInput} onChange={(e) => setPwInput(e.target.value)} autoFocus />
          <button className="btn primary" type="submit">Giriş</button>
        </form>
      </main>
    );
  }

  const orbState: OrbState = listening ? "listening" : busy ? "thinking" : speaking ? "speaking" : "idle";
  const onOrb = () => {
    if (speaking) {
      window.speechSynthesis?.cancel();
      setSpeaking(false);
      return;
    }
    if (micSupported) toggleMic();
  };

  const onGesture = (a: GestureAction) => {
    if (a === "listen" && !listening && !busy) {
      window.speechSynthesis?.cancel();
      setSpeaking(false);
      if (micSupported) toggleMic();
    } else if (a === "stop") {
      window.speechSynthesis?.cancel();
      setSpeaking(false);
      if (listening) recRef.current?.stop();
    } else if (a === "news") {
      document.querySelector<HTMLButtonElement>(".news-item")?.click();
    } else {
      document.querySelector(".news")?.scrollBy({ top: a === "swipe-left" ? 220 : -220, behavior: "smooth" });
    }
  };

  return (
    <main className="hud">
      {camera && (
        <GestureControl
          onAction={onGesture}
          onClose={() => setCamera(false)}
          onSnapshot={(img) => send(input.trim() || "Kameraya gösterdiğim şey ne? Kitap, kartvizit veya belgeyse bilgilerini çıkar.", img)}
        />
      )}
      <header className="hud-top">
        <div className="brand">
          J<span>A</span>RVIS <small>· MESA EXPO</small>
        </div>
        <div className="toggles">
          <button
            className={`chip ${voiceOut ? "on" : ""}`}
            onClick={() => {
              const v = !voiceOut;
              setVoiceOut(v);
              localStorage.setItem("jarvis-voice", v ? "on" : "off");
              if (!v) window.speechSynthesis?.cancel();
            }}
          >
            {voiceOut ? "🔊 Sesli" : "🔇 Sessiz"}
          </button>
          <button className={`chip ${camera ? "on" : ""}`} onClick={() => setCamera(!camera)}>
            ✋ El kontrolü
          </button>
          <a className="chip" href="/uzay" style={{ textDecoration: "none" }}>🪐 Uzay</a>
          {google?.configured && !google.connected && (
            <a className="chip on" href="/api/google/login" style={{ textDecoration: "none" }}>✉️ Google'ı bağla</a>
          )}
          <button className="chip" onClick={() => { setTurns([]); window.speechSynthesis?.cancel(); }}>
            Yeni sohbet
          </button>
        </div>
      </header>

      <aside className="hud-left">
        <Clock />
        <Weather />
      </aside>

      <section className="hud-center">
        <Orb state={orbState} onClick={onOrb} />
        <div className="log" ref={logRef}>
          {turns.length === 0 && (
            <div className="empty">
              İyi günler efendim. Ortadaki çembere dokunup konuşabilir ya da aşağıya yazabilirsiniz.
            </div>
          )}
          {turns.map((t, i) => (
            <div key={i} className={`msg ${t.role}`}>
              {t.image && <img src={t.image} alt="" className="msg-img" />}
              {t.text}
            </div>
          ))}
          {error && <div className="msg error">{error}</div>}
        </div>
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <textarea
            rows={1}
            placeholder={listening ? "Dinliyorum…" : "Jarvis'e yazın…"}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
          />
          <button className="btn primary" type="submit" disabled={busy || !input.trim()}>Gönder</button>
        </form>
      </section>

      <aside className="hud-right">
        <News onAsk={send} />
      </aside>
    </main>
  );
}
