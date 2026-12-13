"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

// Basitleştirilmiş dairesel yörüngeler: J2000 ortalama boylamı + yörünge periyodu.
// Gezegenlerin bugünkü konumları yaklaşık olarak doğrudur (birkaç derece hata payı).
const PLANETS = [
  { name: "Merkür", au: 0.387, period: 87.969, L0: 252.25, size: 0.38, color: 0xb1aea6, info: "Güneş'e en yakın gezegen. Bir yılı 88 gün." },
  { name: "Venüs", au: 0.723, period: 224.701, L0: 181.98, size: 0.95, color: 0xe6c27a, info: "En sıcak gezegen, yüzeyi yaklaşık 465 °C." },
  { name: "Dünya", au: 1.0, period: 365.256, L0: 100.46, size: 1.0, color: 0x4f8fe8, info: "Evimiz. Güneş'e uzaklığı 1 AB, yaklaşık 150 milyon km." },
  { name: "Mars", au: 1.524, period: 686.98, L0: 355.45, size: 0.53, color: 0xd2603a, info: "Kızıl gezegen. Güneş sisteminin en yüksek dağı Olympus Mons burada." },
  { name: "Jüpiter", au: 5.203, period: 4332.59, L0: 34.4, size: 2.6, color: 0xd9b38c, info: "En büyük gezegen; 1.300 Dünya sığar." },
  { name: "Satürn", au: 9.537, period: 10759.22, L0: 49.94, size: 2.2, color: 0xe8d49a, info: "Halkalarıyla ünlü gaz devi.", ring: true },
  { name: "Uranüs", au: 19.19, period: 30688.5, L0: 313.23, size: 1.6, color: 0x8fd8e0, info: "Yan yatmış dönen buz devi." },
  { name: "Neptün", au: 30.07, period: 60182, L0: 304.88, size: 1.55, color: 0x4b6fe0, info: "En uzak gezegen; bir yılı 165 Dünya yılı." },
];

const J2000 = Date.UTC(2000, 0, 1, 12);
const scaleDist = (au: number) => 14 * Math.sqrt(au) + 4; // görünürlük için sıkıştırılmış ölçek

export function SolarSystem() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [speed, setSpeed] = useState(0); // gün / saniye
  const speedRef = useRef(0);
  speedRef.current = speed;
  const [selected, setSelected] = useState<(typeof PLANETS)[number] | null>(null);
  const [simDate, setSimDate] = useState("");

  useEffect(() => {
    const mount = mountRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, mount.clientWidth / mount.clientHeight, 0.1, 5000);
    camera.position.set(0, 70, 110);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    // yıldızlar
    const starGeo = new THREE.BufferGeometry();
    const pts = new Float32Array(6000 * 3);
    for (let i = 0; i < pts.length; i++) pts[i] = (Math.random() - 0.5) * 3000;
    starGeo.setAttribute("position", new THREE.BufferAttribute(pts, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.2 })));

    // güneş
    const sun = new THREE.Mesh(new THREE.SphereGeometry(4, 48, 48), new THREE.MeshBasicMaterial({ color: 0xffc04d }));
    scene.add(sun);
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(6, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.18 }),
    );
    scene.add(glow);
    scene.add(new THREE.PointLight(0xffffff, 3, 0, 0));
    scene.add(new THREE.AmbientLight(0x404050, 0.6));

    const meshes: THREE.Mesh[] = [];
    for (const p of PLANETS) {
      const r = scaleDist(p.au);
      const orbit = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.05, r + 0.05, 256),
        new THREE.MeshBasicMaterial({ color: 0x4fd6e8, transparent: true, opacity: 0.25, side: THREE.DoubleSide }),
      );
      orbit.rotation.x = -Math.PI / 2;
      scene.add(orbit);
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(p.size * 1.4, 32, 32),
        new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.8 }),
      );
      m.userData = p;
      if (p.ring) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(p.size * 1.9, p.size * 3.1, 64),
          new THREE.MeshBasicMaterial({ color: 0xd9c38f, transparent: true, opacity: 0.6, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2.4;
        m.add(ring);
      }
      scene.add(m);
      meshes.push(m);
    }

    // tıklayınca gezegen bilgisi
    const ray = new THREE.Raycaster();
    const onClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(
        new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1),
        camera,
      );
      const hit = ray.intersectObjects(meshes, false)[0];
      if (hit) setSelected(hit.object.userData as (typeof PLANETS)[number]);
    };
    renderer.domElement.addEventListener("click", onClick);

    const onResize = () => {
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    window.addEventListener("resize", onResize);

    let simMs = Date.now();
    let last = performance.now();
    let lastLabel = 0;
    let raf = 0;
    const tick = () => {
      const now = performance.now();
      simMs += speedRef.current * 86400000 * ((now - last) / 1000);
      last = now;
      const days = (simMs - J2000) / 86400000;
      for (const m of meshes) {
        const p = m.userData as (typeof PLANETS)[number];
        const ang = THREE.MathUtils.degToRad(p.L0 + (360 / p.period) * days);
        const r = scaleDist(p.au);
        m.position.set(r * Math.cos(ang), 0, -r * Math.sin(ang));
        m.rotation.y += 0.01;
      }
      if (now - lastLabel > 250) {
        setSimDate(new Date(simMs).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }));
        lastLabel = now;
      }
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("click", onClick);
      controls.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className="space">
      <div ref={mountRef} className="space-canvas" />
      <div className="space-ui hud-card">
        <div className="hud-label">GÜNEŞ SİSTEMİ · {simDate}</div>
        <div className="date">Gezegenler bu tarihteki yaklaşık gerçek konumlarında. Döndürmek için sürükleyin, yakınlaşmak için kaydırın, bilgi için gezegene tıklayın.</div>
        <label className="date" style={{ display: "block", marginTop: 10 }}>
          Zaman hızı: {speed === 0 ? "durdu" : `saniyede ${speed} gün`}
          <input type="range" min={0} max={120} step={1} value={speed} onChange={(e) => setSpeed(+e.target.value)} style={{ width: "100%" }} />
        </label>
        {selected && (
          <div style={{ marginTop: 10 }}>
            <div className="hud-label">{selected.name.toLocaleUpperCase("tr-TR")}</div>
            <div className="date">
              {selected.info} Güneş'e uzaklık: {selected.au} AB · Yıl: {selected.period.toLocaleString("tr-TR")} gün
            </div>
          </div>
        )}
        <a className="chip" href="/" style={{ display: "inline-block", marginTop: 12, textDecoration: "none" }}>← Jarvis</a>
      </div>
    </div>
  );
}
