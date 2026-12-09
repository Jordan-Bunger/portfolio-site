/**
 * Bespoke 3D Renderer: Sinusoidal, RoPE & ALiBi Encodings (`positional-rope-alibi`)
 * 3D Complex-Plane Rotary Phasor Clocks spinning by m·θᵢ along the token horizon + 4K OOB wall
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createPositionalRopeRenderer() {
  const group = new THREE.Group();

  // Central sequence axis rail
  const rail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 5.2, 12),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.5 })
  );
  rail.rotation.z = Math.PI / 2;
  group.add(rail);

  const NUM_POS = 10;
  const clocks = [];
  for (let m = 0; m < NUM_POS; m += 1) {
    const x = -2.25 + m * 0.5;
    const nodeGrp = new THREE.Group();
    nodeGrp.position.set(x, 0, 0);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.025, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.5, roughness: 0.3 })
    );
    ring.rotation.y = Math.PI / 2;
    nodeGrp.add(ring);

    const handPivot = new THREE.Group();
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.38, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0x86198f, emissiveIntensity: 0.75, roughness: 0.25 })
    );
    arm.position.y = 0.19;
    handPivot.add(arm);

    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.85 })
    );
    tip.position.y = 0.4;
    handPivot.add(tip);

    nodeGrp.add(handPivot);
    group.add(nodeGrp);
    clocks.push({ nodeGrp, ring, handPivot, arm, tip, index: m, baseAngle: 0 });
  }

  // Hard 4K OOB Crash Barrier
  const oobWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.75, 1.75),
    new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xbe123c,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.42,
    })
  );
  oobWall.position.set(-0.5, 0, 0);
  oobWall.visible = false;
  group.add(oobWall);

  let state = { posMethod: 2, ropeBaseK: 10, yarnOn: 0, phaseCollapse: false };
  let statusSprite = null;

  function sync(sim, stepIdx = 0) {
    if (!sim) return;
    state = {
      posMethod: sim.posMethod,
      ropeBaseK: sim.ropeBaseK,
      yarnOn: sim.yarnOn,
      phaseCollapse: sim.phaseCollapse,
    };

    oobWall.visible = sim.hardCrash;
    const freqScale =
      sim.posMethod === 2 ? Math.max(0.22, 1.15 - Math.log10(sim.ropeBaseK / 10 + 1) * 0.45) : 0.35;

    clocks.forEach((c) => {
      const { ring, handPivot, arm, tip, index } = c;
      const beyond4k = index >= 4;
      if (sim.posMethod === 0) {
        const crashed = sim.hardCrash && beyond4k;
        ring.material.color.setHex(crashed ? 0xfb7185 : 0xfbbf24);
        arm.material.color.setHex(crashed ? 0xfb7185 : 0xfbbf24);
        tip.material.color.setHex(crashed ? 0xef4444 : 0xfde68a);
        c.baseAngle = crashed ? index * 1.9 : 0.15 * index;
        handPivot.rotation.x = c.baseAngle;
        ring.scale.setScalar(crashed ? 0.65 : 1.0);
      } else if (sim.posMethod === 1) {
        const s = Math.max(0.45, 1.1 - index * 0.065);
        ring.scale.setScalar(s);
        ring.material.color.setHex(0x38bdf8);
        arm.material.color.setHex(0x38bdf8);
        tip.material.color.setHex(0x7dd3fc);
        c.baseAngle = 0;
        handPivot.rotation.x = 0;
      } else {
        ring.scale.setScalar(1.0);
        const col = sim.phaseCollapse ? 0xfb7185 : sim.yarnOn && sim.ropeBaseK >= 250 ? 0x34d399 : 0xe879f9;
        ring.material.color.setHex(sim.phaseCollapse ? 0xfb7185 : 0x38bdf8);
        arm.material.color.setHex(col);
        tip.material.color.setHex(sim.yarnOn ? 0x34d399 : 0xfbbf24);
        c.baseAngle = index * freqScale * (sim.phaseCollapse ? 2.4 : 0.72);
        handPivot.rotation.x = c.baseAngle;
      }
      ring.material.emissiveIntensity = stepIdx === 1 || stepIdx === 2 ? 0.85 : 0.35;
    });

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.ctxLenK}K`, {
      subtext: `PPL ${sim.hardCrash ? 'CRASH' : sim.ppl} · Needle Recall ${sim.needleRecallPct}%`,
      accent: sim.hardCrash || sim.phaseCollapse ? '#fb7185' : sim.ppl <= 6.8 ? '#34d399' : '#e879f9',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.38, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.26) * 0.18 * amp;
    if (state.posMethod === 2) {
      const spin = (state.phaseCollapse ? 2.4 : state.yarnOn ? 0.55 : 1.05) * amp;
      clocks.forEach((c) => {
        c.handPivot.rotation.x = c.baseAngle + elapsed * spin * (0.28 + c.index * 0.07);
      });
    }
    if (oobWall.visible) {
      oobWall.material.opacity = 0.32 + Math.sin(elapsed * 5.0) * 0.16 * amp;
    }
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
