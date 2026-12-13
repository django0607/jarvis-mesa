"use client";

import { useEffect, useRef, useState } from "react";
import type { GestureRecognizer } from "@mediapipe/tasks-vision";

/**
 * Kamerayla el hareketi kontrolü (tamamen tarayıcıda çalışır, görüntü hiçbir yere gönderilmez).
 *
 * Hareketler:
 *  ✋ Açık avuç (yarım saniye tut)  → Jarvis dinlemeye başlar
 *  ✊ Yumruk                         → konuşmayı/dinlemeyi durdur
 *  ☝️ İşaret parmağı                 → ekranda imleç
 *  🤏 Başparmak + işaret birleştir   → imlecin altındakine tıkla
 *  ✌️ Zafer işareti                  → son dakika haberini oku
 *  👋 Eli sağa/sola hızlı savur      → haber listesini kaydır
 *  👍 Başparmak yukarı (tut)         → kameradaki nesneyi (kitap, kartvizit, belge) Jarvis'e göster
 *
 * Görüntü yalnızca "Göster" butonu ya da 👍 ile, o tek kare olarak Jarvis'e gönderilir.
 */

export type GestureAction = "listen" | "stop" | "news" | "swipe-left" | "swipe-right" | "snapshot";

// wasm dosyaları npm install sırasında public/mediapipe altına kopyalanır (scripts/copy-mediapipe.mjs)
const WASM = "/mediapipe";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task";

const LEGEND = [
  ["✋", "dinle"],
  ["✊", "dur"],
  ["☝️", "imleç"],
  ["🤏", "tıkla"],
  ["✌️", "haber"],
  ["👋", "kaydır"],
  ["👍", "göster"],
];

type Particle = { x: number; y: number; vx: number; vy: number; life: number; hue: number };

export function GestureControl({
  onAction,
  onClose,
  onSnapshot,
}: {
  onAction: (a: GestureAction) => void;
  onClose: () => void;
  onSnapshot: (jpegDataUrl: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const actionRef = useRef(onAction);
  actionRef.current = onAction;
  const snapRef = useRef(onSnapshot);
  snapRef.current = onSnapshot;

  const snapshot = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    const scale = Math.min(1, 1280 / v.videoWidth);
    c.width = v.videoWidth * scale;
    c.height = v.videoHeight * scale;
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    snapRef.current(c.toDataURL("image/jpeg", 0.85));
  };
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const [status, setStatus] = useState("Kamera açılıyor…");
  const [gesture, setGesture] = useState<string>("");

  useEffect(() => {
    let stopped = false;
    let raf = 0;
    let stream: MediaStream | null = null;
    let recognizer: GestureRecognizer | null = null;
    const particles: Particle[] = [];

    // durum
    let held = { name: "", since: 0, fired: false };
    let pinchDown = false;
    let lastSwipe = 0;
    const wristTrail: { x: number; t: number }[] = [];
    const cursor = { x: -1, y: -1 };

    const fire = (a: GestureAction) => (a === "snapshot" ? snapshotRef.current() : actionRef.current(a));

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720, facingMode: "user" } });
      } catch {
        setStatus("Kameraya erişilemedi. Tarayıcıdan izin verin.");
        return;
      }
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();
      setStatus("El tanıma modeli yükleniyor…");
      try {
        const { FilesetResolver, GestureRecognizer } = await import("@mediapipe/tasks-vision");
        const fileset = await FilesetResolver.forVisionTasks(WASM);
        recognizer = await GestureRecognizer.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL, delegate: "GPU" },
          runningMode: "VIDEO",
          numHands: 2,
        });
      } catch {
        setStatus("El tanıma modeli yüklenemedi. İnternet bağlantısını kontrol edin.");
        return;
      }
      if (stopped) return;
      setStatus("");
      loop();
    }

    function loop() {
      if (stopped || !recognizer) return;
      const video = videoRef.current!;
      const now = performance.now();
      const res = recognizer.recognizeForVideo(video, now);
      const W = window.innerWidth;
      const H = window.innerHeight;

      // önizleme (aynalı)
      const pv = previewRef.current!;
      const pctx = pv.getContext("2d")!;
      pctx.save();
      pctx.translate(pv.width, 0);
      pctx.scale(-1, 1);
      pctx.drawImage(video, 0, 0, pv.width, pv.height);
      pctx.restore();

      let top = "";
      res.landmarks.forEach((lm, i) => {
        // iskelet
        pctx.fillStyle = "#4fd6e8";
        for (const p of lm) pctx.fillRect((1 - p.x) * pv.width - 2, p.y * pv.height - 2, 4, 4);

        const name = res.gestures[i]?.[0]?.categoryName ?? "None";
        if (i === 0) top = name;

        // parçacıklar: parmak uçlarından kıvılcım
        for (const tip of [4, 8, 12, 16, 20]) {
          const x = (1 - lm[tip].x) * W;
          const y = lm[tip].y * H;
          for (let k = 0; k < 2; k++) {
            particles.push({
              x, y,
              vx: (Math.random() - 0.5) * 3,
              vy: (Math.random() - 0.5) * 3 - 0.5,
              life: 1,
              hue: name === "Open_Palm" ? 30 + Math.random() * 20 : 185 + Math.random() * 20,
            });
          }
        }

        if (i !== 0) return;

        // imleç ve çimdik tıklaması
        const ix = (1 - lm[8].x) * W;
        const iy = lm[8].y * H;
        cursor.x = ix;
        cursor.y = iy;
        const pinch = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y) < 0.05;
        if (pinch && !pinchDown) {
          const el = document.elementFromPoint(ix, iy) as HTMLElement | null;
          el?.closest<HTMLElement>("button, a, [data-gesture-click]")?.click();
        }
        pinchDown = pinch;

        // savurma
        wristTrail.push({ x: 1 - lm[0].x, t: now });
        while (wristTrail.length && now - wristTrail[0].t > 250) wristTrail.shift();
        if (wristTrail.length > 3 && now - lastSwipe > 900) {
          const dx = wristTrail[wristTrail.length - 1].x - wristTrail[0].x;
          if (Math.abs(dx) > 0.25) {
            fire(dx > 0 ? "swipe-right" : "swipe-left");
            lastSwipe = now;
            wristTrail.length = 0;
          }
        }
      });
      if (!res.landmarks.length) cursor.x = -1;

      // tutulan hareket
      if (top !== held.name) held = { name: top, since: now, fired: false };
      const heldFor = now - held.since;
      if (!held.fired) {
        if (top === "Open_Palm" && heldFor > 500) (fire("listen"), (held.fired = true));
        else if (top === "Closed_Fist" && heldFor > 300) (fire("stop"), (held.fired = true));
        else if (top === "Victory" && heldFor > 500) (fire("news"), (held.fired = true));
        else if (top === "Thumb_Up" && heldFor > 800) (fire("snapshot"), (held.fired = true));
      }
      setGesture(top);

      // efekt katmanı
      const fx = fxRef.current!;
      if (fx.width !== W || fx.height !== H) {
        fx.width = W;
        fx.height = H;
      }
      const ctx = fx.getContext("2d")!;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      for (let k = particles.length - 1; k >= 0; k--) {
        const p = particles[k];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.03;
        p.life -= 0.025;
        if (p.life <= 0) {
          particles.splice(k, 1);
          continue;
        }
        ctx.fillStyle = `hsla(${p.hue}, 95%, 60%, ${p.life})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.2 * p.life + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (particles.length > 1500) particles.splice(0, particles.length - 1500);
      ctx.globalCompositeOperation = "source-over";
      if (cursor.x >= 0 && top === "Pointing_Up") {
        ctx.strokeStyle = pinchDown ? "#e8a33d" : "#4fd6e8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cursor.x, cursor.y, 18, 0, Math.PI * 2);
        ctx.stroke();
      }

      raf = requestAnimationFrame(loop);
    }

    start();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      recognizer?.close();
    };
  }, []);

  const label: Record<string, string> = {
    Open_Palm: "✋ açık avuç",
    Closed_Fist: "✊ yumruk",
    Pointing_Up: "☝️ işaret",
    Victory: "✌️ zafer",
    Thumb_Up: "👍",
    Thumb_Down: "👎",
    ILoveYou: "🤟",
  };

  return (
    <>
      <canvas ref={fxRef} className="gesture-fx" />
      <div className="gesture-panel hud-card">
        <div className="hud-label" style={{ display: "flex", justifyContent: "space-between" }}>
          <span>EL KONTROLÜ {gesture && label[gesture] ? `· ${label[gesture]}` : ""}</span>
          <button className="gesture-close" onClick={onClose} aria-label="Kapat">✕</button>
        </div>
        <video ref={videoRef} playsInline muted style={{ display: "none" }} />
        <canvas ref={previewRef} width={240} height={180} className="gesture-preview" />
        {status && <div className="date">{status}</div>}
        <button className="btn primary snap-btn" onClick={snapshot}>📷 Jarvis'e göster</button>
        <div className="gesture-legend">
          {LEGEND.map(([e, t]) => (
            <span key={t}>
              {e} {t}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}
