/**
 * Bespoke 3D Renderer: Structured Outputs & Function Calling (`structured-outputs-tools`)
 * 3D Vocabulary Logit Bars filtered through a Grammar FSM Masking Gate into Clean JSON Output
 */
import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createStructuredOutputsRenderer() {
  const group = new THREE.Group();

  // 8 vocabulary candidate logit bars (even = schema-valid, odd = syntax-breaking)
  const logitBars = [];
  for (let i = 0; i < 8; i += 1) {
    const valid = i % 2 === 0;
    const h = 0.55 + ((i * 37) % 10) * 0.1;
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, h, 0.28),
      new THREE.MeshStandardMaterial({
        color: valid ? 0x34d399 : 0xfb7185,
        emissive: valid ? 0x065f46 : 0x9f1239,
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0.92,
      })
    );
    bar.position.set(-1.75 + i * 0.42, -0.9 + h * 0.5, 0.2);
    group.add(bar);
    logitBars.push({ mesh: bar, valid, baseH: h });
  }

  // Translucent FSM Grammar Gate plane slicing across logits
  const fsmGate = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.08, 1.25),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.55,
    })
  );
  fsmGate.position.set(-0.28, 0.15, 0.2);
  group.add(fsmGate);

  // Right-side Deterministic Tool Cube
  const toolCube = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.45, 0),
    new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.65 })
  );
  toolCube.position.set(2.15, 0.05, 0);
  group.add(toolCube);

  let statusSprite = null;

  function sync(sim) {
    if (!sim) return;
    const isFsm = sim.decodingMode === 2;
    fsmGate.visible = isFsm;

    logitBars.forEach(({ mesh, valid, baseH }) => {
      if (isFsm && !valid) {
        // Masked to -inf!
        mesh.scale.y = 0.08;
        mesh.position.y = -0.9 + baseH * 0.04;
        mesh.material.opacity = 0.2;
      } else {
        mesh.scale.y = 1.0;
        mesh.position.y = -0.9 + baseH * 0.5;
        mesh.material.opacity = 0.94;
      }
    });

    toolCube.material.color.setHex(
      sim.statusLabel === 'FSM GUARANTEED' ? 0x34d399 : sim.jsonValidPct < 90 || sim.toolCount > 20 ? 0xfb7185 : 0xfbbf24
    );

    if (statusSprite) {
      group.remove(statusSprite);
      disposeObject3D(statusSprite);
    }
    statusSprite = createSubBloomLabelSprite(`${sim.statusLabel} · ${sim.jsonValidPct}% JSON`, {
      subtext: `Tool Acc ${sim.toolSelectionAccPct}% · ${sim.toolCount} Tools · ${sim.retryLatencyX}×`,
      accent: sim.statusLabel === 'FSM GUARANTEED' ? '#34d399' : '#fb7185',
      scale: 0.78,
    });
    statusSprite.position.set(0, 1.48, 0);
    group.add(statusSprite);
  }

  function update(elapsed, reducedMotion = false) {
    const amp = reducedMotion ? 0.15 : 1.0;
    group.rotation.y = Math.sin(elapsed * 0.24) * 0.15 * amp;
    toolCube.rotation.y = elapsed * 0.9 * amp;
    toolCube.position.y = 0.05 + Math.sin(elapsed * 2.2) * 0.06 * amp;
  }

  function dispose() {
    disposeObject3D(group);
  }

  return { group, sync, update, dispose };
}
