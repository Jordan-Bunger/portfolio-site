/**
 * Bespoke 3D Renderer: FlashAttention Tiling & SRAM (`flash-attention-sram`)
 * Lower HBM3 Slab (N×N Red Pressure vs O(N) Lean Strips) ↔ Elevated On-Chip SRAM Sweeping Tile
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createFlashAttentionRenderer() {
  const group = new THREE.Group();

  const hbmSlab = new THREE.Mesh(
    new THREE.BoxGeometry(5.0, 0.24, 3.2),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.35 })
  );
  hbmSlab.position.set(0, -0.95, 0);
  group.add(hbmSlab);

  const gridTiles = [];
  const G = 6;
  for (let r = 0; r < G; r += 1) {
    for (let c = 0; c < G; c += 1) {
      const upper = c > r;
      const tile = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.12, 0.34),
        new THREE.MeshStandardMaterial({
          color: upper ? 0x334155 : 0x38bdf8,
          emissive: 0x0c4a6e,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.85,
        })
      );
      tile.position.set(-1.35 + c * 0.54, -0.75, -0.95 + r * 0.38);
      group.add(tile);
      gridTiles.push({ mesh: tile, upper });
    }
  }

  const sramStage = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.2, 1.45),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0369a1,
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0.82,
    })
  );
  sramStage.position.set(0, 0.65, 0);
  group.add(sramStage);

  const activeTile = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.26, 0.48),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.95 })
  );
  activeTile.position.set(0, 0.88, 0);
  group.add(activeTile);

  const dmaPillars = [];
  for (let i = 0; i < 4; i += 1) {
    const p = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 1.55, 8),
      new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0x86198f, emissiveIntensity: 0.7 })
    );
    p.position.set(-0.9 + i * 0.6, -0.12, 0);
    group.add(p);
    dmaPillars.push(p);
  }

  let state = { kernelType: 1 };
  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    state = { kernelType: sim.kernelType };

    const isFlash = sim.kernelType === 1;
    sramStage.visible = isFlash;
    activeTile.visible = isFlash;
    dmaPillars.forEach((p) => { p.visible = isFlash; });

    const sScale = sim.tileSize === 0 ? 0.62 : sim.tileSize === 1 ? 1.0 : 1.55;
    activeTile.scale.set(sScale, 1, sScale);
    activeTile.material.color.setHex(sim.sramSpill ? 0xfb7185 : 0x34d399);
    activeTile.material.emissive.setHex(sim.sramSpill ? 0xbe123c : 0x059669);
    sramStage.material.color.setHex(sim.sramSpill ? 0xfb7185 : 0x38bdf8);

    gridTiles.forEach(({ mesh, upper }) => {
      if (!isFlash) {
        mesh.scale.y = sim.hbmOom ? 3.2 : 1.9;
        mesh.material.color.setHex(sim.hbmOom ? 0xfb7185 : 0xfbbf24);
        mesh.material.emissive.setHex(sim.hbmOom ? 0xbe123c : 0x92400e);
        mesh.material.opacity = 0.92;
      } else {
        mesh.scale.y = 0.6;
        const skipped = upper && sim.causalSkip === 1;
        mesh.material.color.setHex(skipped ? 0x1e293b : 0x38bdf8);
        mesh.material.emissive.setHex(skipped ? 0x000000 : 0x0369a1);
        mesh.material.opacity = skipped ? 0.18 : 0.68;
      }
    });

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.speedupX}×`, {
      subtext: `HBM ${sim.attnHbmGb} GB (${sim.memSavingsX}× leaner) · SRAM ${sim.sramKb} KB`,
      accent: sim.hbmOom || sim.sramSpill ? '#fb7185' : sim.statusLabel === 'FLASH-2 OPTIMAL' ? '#34d399' : '#38bdf8',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.55, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.25) * 0.16 * amp;
    if (state.kernelType === 1) {
      activeTile.position.x = Math.sin(elapsed * 2.1) * 0.62 * amp;
      activeTile.position.z = Math.cos(elapsed * 1.4) * 0.34 * amp;
      dmaPillars.forEach((p, idx) => {
        p.material.emissiveIntensity = 0.45 + 0.45 * Math.sin(elapsed * 5.0 + idx * 1.1) * amp;
      });
    }
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
