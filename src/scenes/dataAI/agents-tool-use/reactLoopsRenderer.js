/**
 * Bespoke 3D Renderer: ReAct Reasoning & Action Loops (`react-loops`)
 * 3D Thought -> Action -> Observation Orbit Ring + Stop-Guard Shield + Token Cost Pillar
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createReactLoopsRenderer() {
  const group = new THREE.Group();

  // Main ReAct cycle torus
  const cycleRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.35, 0.045, 12, 48),
    new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0x9f1239, emissiveIntensity: 0.65 })
  );
  cycleRing.rotation.x = Math.PI * 0.36;
  group.add(cycleRing);

  // 3 Triad station nodes: Thought (cyan), Action (rose), Observation (amber)
  const stationAngles = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
  const stationColors = [0x38bdf8, 0xfb7185, 0xfbbf24];
  const stations = stationAngles.map((a, idx) => {
    const m = new THREE.Mesh(
      idx === 1 ? new THREE.OctahedronGeometry(0.28, 0) : new THREE.BoxGeometry(0.38, 0.38, 0.38),
      new THREE.MeshStandardMaterial({ color: stationColors[idx], emissive: stationColors[idx], emissiveIntensity: 0.55 })
    );
    m.position.set(Math.cos(a) * 1.35, Math.sin(a) * 1.35 * Math.cos(Math.PI * 0.36), Math.sin(a) * 1.35 * Math.sin(Math.PI * 0.36));
    group.add(m);
    return m;
  });

  // Orbiting execution cursor orb
  const runnerOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 14, 14),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 1.0 })
  );
  group.add(runnerOrb);

  // Right-side Token Cost pillar
  const costBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 1.0, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.5 })
  );
  costBar.position.set(2.35, -0.5, 0);
  group.add(costBar);

  let state = { runawaySpin: false, loopMode: 2 };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { runawaySpin: sim.runawaySpin, loopMode: sim.loopMode };

    cycleRing.visible = sim.loopMode > 0;
    cycleRing.material.color.setHex(sim.runawaySpin ? 0xfb7185 : sim.statusLabel === 'REACT OPTIMAL' ? 0x34d399 : 0x38bdf8);
    stations[1].visible = sim.loopMode > 0;
    stations[2].visible = sim.loopMode > 0;

    const barH = Math.max(0.22, Math.min(2.2, (sim.tokenCostK / 20) * 1.4));
    costBar.scale.y = barH;
    costBar.position.y = -1.05 + barH * 0.5;
    costBar.material.color.setHex(sim.tokenCostK <= 10 ? 0x34d399 : sim.tokenCostK > 20 ? 0xfb7185 : 0xfbbf24);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.taskSuccessPct}%`, {
      subtext: `Steps ${sim.stepsUsed} · Tokens ${sim.tokenCostK}K`,
      accent: sim.runawaySpin || sim.loopMode === 0 ? '#fb7185' : sim.statusLabel === 'REACT OPTIMAL' ? '#34d399' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.24) * 0.16 * amp;
    const speed = (state.runawaySpin ? 5.2 : state.loopMode === 0 ? 0.2 : 1.4) * amp;
    const a = elapsed * speed;
    runnerOrb.position.set(
      Math.cos(a) * 1.35,
      Math.sin(a) * 1.35 * Math.cos(Math.PI * 0.36),
      Math.sin(a) * 1.35 * Math.sin(Math.PI * 0.36)
    );
    stations.forEach((s, idx) => {
      s.rotation.y = elapsed * 0.8 * amp + idx;
    });
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
