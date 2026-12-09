/**
 * Bespoke 3D Renderer: Cross-Encoder Reranking & Compression (`cross-encoder-reranking`)
 * Left Stage-1 Pool -> Center Joint-Attention Prism -> Right Edges-First U-Shaped Prompt Arc
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createCrossEncoderRerankingRenderer() {
  const group = new THREE.Group();

  // Left: Stage-1 candidate stack (10 cards)
  const candCards = [];
  for (let i = 0; i < 10; i += 1) {
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.14, 0.56),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0c4a6e, emissiveIntensity: 0.4 })
    );
    card.position.set(-2.1, -0.85 + i * 0.19, (i % 2 === 0 ? 1 : -1) * 0.15);
    group.add(card);
    candCards.push(card);
  }

  // Center: Cross-Encoder Joint Attention Prism
  const prism = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.55, 0),
    new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0x9d174d,
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.3,
    })
  );
  prism.position.set(-0.2, 0.05, 0);
  group.add(prism);

  // Right: 5 output prompt slots arranged in a U-curve (showing Edges-First vs Lost-in-Middle!)
  const outSlots = [];
  for (let i = 0; i < 5; i += 1) {
    const slot = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.55, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x065f46, emissiveIntensity: 0.65 })
    );
    const uLift = Math.abs(i - 2) * 0.22; // Edges high, middle low!
    slot.position.set(1.15 + i * 0.38, -0.35 + uLift, 0);
    group.add(slot);
    outSlots.push({ mesh: slot, idx: i });
  }

  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    const activeCands = Math.max(2, Math.min(10, Math.round(sim.candPoolN / 20)));
    candCards.forEach((c, i) => {
      c.visible = i < activeCands;
      c.material.color.setHex(sim.rerankMs > 80 ? 0xfb7185 : 0x38bdf8);
    });

    prism.visible = sim.rerankStage === 1;
    prism.material.color.setHex(sim.rerankMs > 80 ? 0xfb7185 : 0xf472b6);

    outSlots.forEach(({ mesh, idx }) => {
      const isMiddle = idx === 2 || idx === 1 || idx === 3;
      if (sim.reorderCtx === 1) {
        // Edges-First: rank #1 and #2 glow emerald at outer edges!
        mesh.material.color.setHex(idx === 0 || idx === 4 ? 0x34d399 : 0x38bdf8);
        mesh.scale.y = idx === 0 || idx === 4 ? 1.2 : 0.75;
      } else {
        // Lost-in-the-Middle: dim crimson dip in the middle
        mesh.material.color.setHex(isMiddle ? 0xfb7185 : 0xfbbf24);
        mesh.scale.y = isMiddle ? 0.52 : 1.05;
      }
    });

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · MRR ${sim.mrr}`, {
      subtext: `Lat ${sim.rerankMs} ms · ${sim.promptTokens} tok · LLM Acc ${sim.llmAnswerAccPct}%`,
      accent: sim.statusLabel === 'RERANK OPTIMAL' ? '#34d399' : sim.rerankMs > 80 || !sim.reorderCtx ? '#fb7185' : '#f472b6',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.48, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.25) * 0.14 * amp;
    prism.rotation.y = elapsed * 0.9 * amp;
    prism.rotation.x = Math.sin(elapsed * 0.7) * 0.25 * amp;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
