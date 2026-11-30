"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Quiet vault chamber behind the mission UI — sealed core + soft scan rings.
 * Atmosphere only; gameplay stays in the HTML canvas.
 */
export function OpsVaultScene({ pulse = 0 }: { pulse?: number }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const pulseRef = useRef(pulse);
  pulseRef.current = pulse;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0a1018, 0.045);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
    camera.position.set(0, 1.1, 6.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);

    const amb = new THREE.AmbientLight(0x6a7f96, 0.55);
    scene.add(amb);
    const key = new THREE.DirectionalLight(0xffc56a, 0.85);
    key.position.set(3, 6, 4);
    scene.add(key);
    const rim = new THREE.PointLight(0x4ecdc4, 1.2, 18);
    rim.position.set(-2.5, 0.5, 2);
    scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(7, 64),
      new THREE.MeshStandardMaterial({ color: 0x121820, metalness: 0.4, roughness: 0.85 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.35;
    scene.add(floor);

    const vault = new THREE.Group();
    scene.add(vault);

    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.85, 1),
      new THREE.MeshStandardMaterial({
        color: 0x1a2430,
        metalness: 0.7,
        roughness: 0.35,
        emissive: 0x0c3a36,
        emissiveIntensity: 0.35,
      }),
    );
    vault.add(core);

    const seal = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.04, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0xd4a24c, metalness: 0.9, roughness: 0.25, emissive: 0x5a3a10, emissiveIntensity: 0.2 }),
    );
    seal.rotation.x = Math.PI / 2.4;
    vault.add(seal);

    const ringA = new THREE.Mesh(
      new THREE.TorusGeometry(1.7, 0.015, 8, 80),
      new THREE.MeshBasicMaterial({ color: 0x4ecdc4, transparent: true, opacity: 0.35 }),
    );
    ringA.rotation.x = Math.PI / 2;
    vault.add(ringA);

    const ringB = ringA.clone();
    ringB.scale.setScalar(1.25);
    ringB.material = (ringB.material as THREE.MeshBasicMaterial).clone();
    (ringB.material as THREE.MeshBasicMaterial).opacity = 0.18;
    vault.add(ringB);

    const particles = new THREE.BufferGeometry();
    const count = 120;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 2.2 + Math.random() * 3.5;
      const a = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 3.5;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(a) * r;
    }
    particles.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const dust = new THREE.Points(
      particles,
      new THREE.PointsMaterial({ color: 0x9eb6c8, size: 0.03, transparent: true, opacity: 0.55 }),
    );
    scene.add(dust);

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      const p = pulseRef.current;
      vault.rotation.y = t * 0.18;
      core.rotation.x = t * 0.22;
      core.rotation.z = t * 0.12;
      seal.rotation.z = -t * 0.35;
      ringA.rotation.z = t * 0.4;
      ringB.rotation.z = -t * 0.25;
      const breathe = 1 + Math.sin(t * 2) * 0.02 + p * 0.04;
      core.scale.setScalar(breathe);
      (core.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.3 + p * 0.5 + Math.sin(t * 3) * 0.05;
      dust.rotation.y = t * 0.05;
      camera.position.x = Math.sin(t * 0.15) * 0.35;
      camera.lookAt(0, 0.1, 0);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      host.removeChild(renderer.domElement);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose();
          const mat = obj.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
    };
  }, []);

  return <div className="ops-vault" ref={hostRef} aria-hidden />;
}
