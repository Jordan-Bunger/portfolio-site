/**
 * Bespoke 3D Renderer: Token Budgets, Caching & Cost Caps (`token-budgets-cost-guardrails`)
 * Bot-Flood Wave -> Layered Edge & Token-Budget Shield Rings -> Daily Spend Bar vs $25 Ceiling + Fallback Crystal
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createTokenBudgetsRenderer() {
  const group = new THREE.Group();

  // Incoming traffic / bot-flood orbs (left)
  const botOrbs = [];
  for (let i = 0; i < 6; i++) {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0x9f1239, emissiveIntensity: 0.75 })
    );
    orb.position.set(-1.85 + (i % 2) * 0.32, 0.55 - Math.floor(i / 2) * 0.52, (i % 3 - 1) * 0.28);
    group.add(orb);
    botOrbs.push(orb);
  }

  // Outer shield ring: Per-IP & Global Rate Limit
  const rateShield = new THREE.Mesh(
    new THREE.TorusGeometry(0.88, 0.055, 14, 42),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.85 })
  );
  rateShield.rotation.y = Math.PI / 2;
  rateShield.position.set(-0.65, 0, 0);
  group.add(rateShield);

  // Inner shield ring: Context Turn & Max Output Token Budget
  const budgetShield = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.045, 14, 36),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.8 })
  );
  budgetShield.rotation.y = Math.PI / 2;
  budgetShield.position.set(-0.2, 0, 0);
  group.add(budgetShield);

  // Daily Spend Bar (right)
  const spendBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 1.8, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.65 })
  );
  spendBar.position.set(1.05, -0.2, 0);
  group.add(spendBar);

  // $25 FinOps Ceiling Plane
  const capPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 1.1),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0x92400e,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
    })
  );
  capPlane.rotation.x = -Math.PI / 2;
  capPlane.position.set(1.05, 0.15, 0);
  group.add(capPlane);

  // Prefix Cache & Graceful Symbolic Fallback Crystal (far right)
  const fallbackCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.3, 0),
    new THREE.MeshStandardMaterial({ color: 0xa78bfa, emissive: 0x6d28d9, emissiveIntensity: 0.75 })
  );
  fallbackCrystal.position.set(1.95, -0.35, 0.35);
  group.add(fallbackCrystal);

  let statusSprite = null;
  let spikeSpeed = 2.0;

  function sync(sim) {
    if (!sim) return;

    spikeSpeed = 1.4 + Math.min(50, sim.attackSpikeX || 1) * 0.07;

    rateShield.material.color.setHex(sim.rateLimit ? 0x34d399 : 0xfb7185);
    rateShield.material.emissive.setHex(sim.rateLimit ? 0x065f46 : 0x9f1239);
    rateShield.scale.setScalar(sim.rateLimit ? 1.05 : 0.55);

    budgetShield.material.color.setHex(sim.tokenBudget ? 0x38bdf8 : 0x64748b);
    budgetShield.material.emissive.setHex(sim.tokenBudget ? 0x0284c7 : 0x1e293b);
    budgetShield.scale.setScalar(sim.tokenBudget ? 1.0 : 0.6);

    // Spend bar: $4.2 stays well below $25 cap plane; DoW shoots tall rose past cap
    const normSpend = Math.min(1.5, Math.max(0.18, sim.dailySpendUsd / 35));
    const h = normSpend * 1.45;
    spendBar.scale.y = h / 1.8;
    spendBar.position.y = -0.95 + h * 0.5;
    spendBar.material.color.setHex(sim.withinBudget ? 0x34d399 : 0xfb7185);
    spendBar.material.emissive.setHex(sim.withinBudget ? 0x065f46 : 0x9f1239);

    fallbackCrystal.material.color.setHex(sim.cacheFallback ? 0x34d399 : 0x475569);
    fallbackCrystal.material.emissive.setHex(sim.cacheFallback ? 0x065f46 : 0x1e293b);
    fallbackCrystal.scale.setScalar(sim.cacheFallback ? 1.12 : 0.7);

    botOrbs.forEach((orb) => {
      orb.material.color.setHex(sim.dowExposed ? 0xfb7185 : 0xfbbf24);
    });

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · $${sim.dailySpendUsd}/day`, {
      subtext: `Cap $${sim.budgetCapUsd} · Spike ${sim.attackSpikeX}× · Uptime ${sim.uptimePct}%`,
      accent: sim.statusLabel === 'FINOPS OPTIMAL' ? '#34d399' : sim.dowExposed || !sim.withinBudget ? '#fb7185' : '#fbbf24',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.5, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.22) * 0.18 * amp;
    rateShield.rotation.x = elapsed * 0.9 * amp;
    budgetShield.rotation.x = -elapsed * 1.2 * amp;
    fallbackCrystal.rotation.y = elapsed * 1.5 * amp;
    botOrbs.forEach((orb, idx) => {
      orb.position.x = -1.85 + (idx % 2) * 0.3 + Math.sin(elapsed * spikeSpeed + idx) * 0.18 * amp;
    });
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
