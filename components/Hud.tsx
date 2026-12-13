"use client";

import { useEffect, useState } from "react";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";

const WEATHER: Record<number, string> = {
  0: "Açık", 1: "Az bulutlu", 2: "Parçalı bulutlu", 3: "Kapalı", 45: "Sisli", 48: "Sisli",
  51: "Çiseleme", 53: "Çiseleme", 55: "Çiseleme", 61: "Yağmurlu", 63: "Yağmurlu", 65: "Sağanak",
  71: "Karlı", 73: "Karlı", 75: "Yoğun kar", 80: "Sağanak", 81: "Sağanak", 82: "Şiddetli sağanak",
  95: "Gök gürültülü", 96: "Dolu", 99: "Dolu",
};

export function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  if (!now) return <div className="hud-card clock" />;
  return (
    <div className="hud-card clock">
      <div className="hud-label">SAAT</div>
      <div className="time">{now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</div>
      <div className="date">{now.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" })}</div>
    </div>
  );
}

export function Weather() {
  const [w, setW] = useState<{ temp: number; code: number; place: string } | null>(null);
  useEffect(() => {
    const load = (lat: number, lon: number, place: string) =>
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code`)
        .then((r) => r.json())
        .then((d) => setW({ temp: Math.round(d.current.temperature_2m), code: d.current.weather_code, place }))
        .catch(() => {});
    const fallback = () => load(41.01, 28.97, "İstanbul");
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((p) => load(p.coords.latitude, p.coords.longitude, "Konumunuz"), fallback, {
        timeout: 5000,
      });
    } else fallback();
  }, []);
  return (
    <div className="hud-card">
      <div className="hud-label">HAVA · {w?.place ?? "…"}</div>
      <div className="time">{w ? `${w.temp}°` : "–"}</div>
      <div className="date">{w ? WEATHER[w.code] ?? "" : "yükleniyor"}</div>
    </div>
  );
}

export function News({ onAsk }: { onAsk: (q: string) => void }) {
  const [items, setItems] = useState<{ title: string; link: string; source: string }[] | null>(null);
  useEffect(() => {
    const load = () =>
      fetch("/api/news")
        .then((r) => r.json())
        .then((d) => setItems(d.items ?? []))
        .catch(() => setItems([]));
    load();
    const id = setInterval(load, 10 * 60 * 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="hud-card news">
      <div className="hud-label">SON DAKİKA</div>
      {items === null && <div className="date">yükleniyor…</div>}
      {items?.length === 0 && <div className="date">Haber alınamadı.</div>}
      {items?.map((n, i) => (
        <button key={i} className="news-item" onClick={() => onAsk(`Şu haberi kısaca anlat: "${n.title}" (${n.source})`)}>
          <span className="news-src">{n.source}</span>
          {n.title}
        </button>
      ))}
    </div>
  );
}

export function Orb({ state, onClick }: { state: OrbState; onClick: () => void }) {
  const label = { idle: "dokun ve konuş", listening: "dinliyorum…", thinking: "düşünüyorum…", speaking: "konuşuyorum…" }[state];
  return (
    <button className={`orb ${state}`} onClick={onClick} aria-label={label}>
      <svg viewBox="0 0 200 200" className="orb-rings">
        <circle cx="100" cy="100" r="92" className="ring r1" />
        <circle cx="100" cy="100" r="76" className="ring r2" />
        <circle cx="100" cy="100" r="60" className="ring r3" />
      </svg>
      <span className="orb-core" />
      <span className="orb-label">{label}</span>
    </button>
  );
}
