"use client";

import dynamic from "next/dynamic";

const SolarSystem = dynamic(() => import("@/components/SolarSystem").then((m) => m.SolarSystem), { ssr: false });

export default function Uzay() {
  return <SolarSystem />;
}
