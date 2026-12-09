/**
 * Bespoke 3D Renderer: DPO & GRPO Alignment (`dpo-grpo-alignment`)
 * Critic-Free Rollout Group Starburst + Normalized Group-Advantage Bars A_i = (r_i - μ)/σ
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createDpoGrpoRenderer() {
  const group = new THREE.Group();

  // Central Prompt + Policy Core
  const core = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.4, 0),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.7 })
  );
  core.position.set(-0.9, 0, 0);
  group.add(core);

  // Up to 8 rollout advantage bars in a circular ring around the right plane
  const rolloutBars = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.8, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.55 })
    );
    m.userData.angle = angle;
    m.position.set(1.0 + Math.cos(angle) * 0.95, 0, Math.sin(angle) * 0.75);
    group.add(m);
    rolloutBars.push(m);
  }

  // Heavy Value Critic ghost cube (only visible in PPO 4-model mode)
  const criticBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.75, 0.75),
    new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0x9f1239, emissiveIntensity: 0.55, wireframe: true })
  );
  criticBlock.position.set(-0.9, -1.05, 0);
  group.add(criticBlock);

  let state = { algoMode: 2, groupSizeG: 8 };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { algoMode: sim.algoMode, groupSizeG: sim.groupSizeG };

    criticBlock.visible = sim.algoMode === 0;
    const activeCount = sim.algoMode === 1 ? 2 : Math.min(8, Math.max(2, Math.round(sim.groupSizeG / 2)));

    rolloutBars.forEach((m, i) => {
      m.visible = i < activeCount;
      if (!m.visible) return;
      const isWinner = i % 2 === 0;
      const mag = sim.verifierOn ? (isWinner ? 1.35 : 0.45) : 0.75;
      m.scale.y = mag;
      m.position.y = isWinner ? mag * 0.35 : -mag * 0.35;
      const hex = !sim.verifierOn || sim.betaTemp === 0 ? 0xfb7185 : isWinner ? 0x34d399 : 0x64748b;
      m.material.color.setHex(hex);
      m.material.emissive.setHex(isWinner && sim.verifierOn && sim.betaTemp !== 0 ? 0x065f46 : 0x1e293b);
    });

    core.material.color.setHex(
      sim.statusLabel === 'GRPO OPTIMAL' || sim.statusLabel === 'DPO OPTIMAL'
        ? 0x34d399
        : sim.betaTemp === 0 || !sim.verifierOn
        ? 0xfb7185
        : 0xfbbf24
    );

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.reasoningGainPct}%`, {
      subtext: `${sim.modelsInVram} VRAM Models · G = ${sim.groupSizeG}`,
      accent:
        sim.statusLabel === 'GRPO OPTIMAL' || sim.statusLabel === 'DPO OPTIMAL'
          ? '#34d399'
          : sim.betaTemp === 0 || !sim.verifierOn
          ? '#fb7185'
          : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.25) * 0.2 * amp;
    core.rotation.y = elapsed * 0.9 * amp;
    criticBlock.rotation.x = elapsed * 0.7 * amp;
    rolloutBars.forEach((m, i) => {
      if (!m.visible) return;
      const a = m.userData.angle + elapsed * 0.45 * amp;
      m.position.x = 1.0 + Math.cos(a) * 0.92;
      m.position.z = Math.sin(a) * 0.72;
    });
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
