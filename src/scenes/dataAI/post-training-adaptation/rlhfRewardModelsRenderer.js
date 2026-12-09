/**
 * Bespoke 3D Renderer: RLHF & Reward Model Dynamics (`rlhf-reward-models`)
 * Frozen Reference π_ref Anchor + Elastic KL Tether + Policy Orb + Proxy vs Human Gold Pillars
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createRlhfRewardRenderer() {
  const group = new THREE.Group();

  // Frozen SFT Reference π_ref anchor sphere
  const refOrb = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.42, 1),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.65, wireframe: true })
  );
  refOrb.position.set(-1.55, 0, 0);
  group.add(refOrb);

  // Active PPO Policy sphere
  const policyOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 20, 20),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.75 })
  );
  policyOrb.position.set(-0.2, 0, 0);
  group.add(policyOrb);

  // KL Tether link cylinder
  const tether = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 1.0, 12),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.8 })
  );
  tether.rotation.z = Math.PI / 2;
  group.add(tether);

  // Proxy Reward Pillar vs True Human Gold Pillar
  const proxyBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 1.0, 0.38),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x92400e, emissiveIntensity: 0.55 })
  );
  proxyBar.position.set(1.45, -0.5, 0);
  group.add(proxyBar);

  const humanBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 1.0, 0.38),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.6 })
  );
  humanBar.position.set(2.05, -0.5, 0);
  group.add(humanBar);

  let state = { klDrift: 3.9, rewardHack: false, klBeta: 1 };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { klDrift: sim.klDrift, rewardHack: sim.rewardHack, klBeta: sim.klBeta };

    const dist = Math.min(2.1, Math.max(0.45, 0.55 + (sim.klDrift / 25) * 1.45));
    policyOrb.position.set(-1.55 + dist, sim.rewardHack ? 0.45 : 0, 0);
    policyOrb.material.color.setHex(sim.rewardHack ? 0xfb7185 : sim.statusLabel === 'RLHF OPTIMAL' ? 0x34d399 : 0xfbbf24);

    tether.visible = sim.klBeta > 0;
    tether.scale.y = dist;
    tether.position.set(-1.55 + dist * 0.5, 0, 0);
    tether.material.color.setHex(sim.klBeta === 1 ? 0x34d399 : 0xa78bfa);

    const pH = Math.max(0.25, Math.min(2.05, (sim.proxyReward / 4.5) * 1.95));
    const hH = Math.max(0.25, Math.min(2.05, (sim.trueHumanScorePct / 100) * 1.95));
    proxyBar.scale.y = pH;
    proxyBar.position.y = -1.0 + pH * 0.5;
    proxyBar.material.color.setHex(sim.rewardHack ? 0xfb7185 : 0xfbbf24);

    humanBar.scale.y = hH;
    humanBar.position.y = -1.0 + hH * 0.5;
    humanBar.material.color.setHex(sim.trueHumanScorePct >= 90 ? 0x34d399 : sim.rewardHack ? 0xfb7185 : 0x38bdf8);

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · Human ${sim.trueHumanScorePct}%`, {
      subtext: `Proxy +${sim.proxyReward} · KL ${sim.klDrift} nats`,
      accent: sim.statusLabel === 'RLHF OPTIMAL' ? '#34d399' : sim.rewardHack ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.24) * 0.18 * amp;
    refOrb.rotation.y = elapsed * 0.5 * amp;
    policyOrb.position.z = Math.sin(elapsed * (state.rewardHack ? 4.4 : 1.4)) * (state.rewardHack ? 0.35 : 0.12) * amp;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
