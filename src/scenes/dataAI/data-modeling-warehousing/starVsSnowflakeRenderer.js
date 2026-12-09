/**
 * Bespoke 3D Topic Renderer: Star vs. Snowflake Schemas
 * (`data-modeling-warehousing/star-vs-snowflake-schemas`)
 *
 * Central golden Fact Core with radial 1-hop Star beams vs cascading multi-hop
 * normalized 3NF Snowflake chains & animated key-hash probe pulses.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createStarVsSnowflakeRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { coreMesh: null, pulses: [] };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'probe' };
    const phase = step.visualPhase || 'probe';
    const pulses = [];

    // Central golden Fact Table Core (scales slightly with factMillions)
    const coreScale = 0.56 + ((sim.factMillions || 50) / 200) * 0.32;
    const coreGeo = new THREE.OctahedronGeometry(coreScale, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: phase === 'probe' || phase === 'emit' ? 0.85 : 0.42,
      roughness: 0.25,
      metalness: 0.35,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    const coreWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(coreGeo),
      new THREE.LineBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.75 })
    );
    coreMesh.add(coreWire);
    dynamicGroup.add(coreMesh);

    const factLbl = createSubBloomLabelSprite(`fact_sales (${sim.factMillions}M)`, {
      subtext: sim.useSurrogateKeys ? 'INT64 Surrogate Keys' : '⚠ Wide Natural Keys',
      accent: sim.useSurrogateKeys ? '#fbbf24' : '#fb7185',
      scale: 0.65,
      maxWidth: 260,
    });
    factLbl.position.set(0, coreScale + 0.42, 0);
    dynamicGroup.add(factLbl);

    // 4 Radial Dimension Branches (1-hop Star vs cascading 2–3 hop Snowflake chains)
    const branches = sim.branches || [];
    branches.forEach((br, idx) => {
      const angle = (idx / Math.max(1, branches.length)) * Math.PI * 2 + Math.PI * 0.25;
      const dirX = Math.cos(angle);
      const dirZ = Math.sin(angle);
      const colHex = parseInt(String(br.color || '#38bdf8').replace('#', ''), 16);

      let prevPos = new THREE.Vector3(0, 0, 0);
      const levels = Math.max(1, br.subLevels || 1);

      for (let lvl = 0; lvl < levels; lvl += 1) {
        const radius = 1.55 + lvl * 1.02;
        const yOff = lvl === 0 ? -0.05 : -0.25 - lvl * 0.16;
        const pos = new THREE.Vector3(dirX * radius, yOff, dirZ * radius);

        const size = lvl === 0 ? 0.36 : 0.24;
        const dimMesh = new THREE.Mesh(
          lvl === 0 ? new THREE.BoxGeometry(size * 1.25, size * 0.9, size * 1.25) : new THREE.DodecahedronGeometry(size, 0),
          new THREE.MeshStandardMaterial({
            color: colHex,
            emissive: colHex,
            emissiveIntensity: phase === 'filter' || phase === 'chains' ? 0.72 : 0.34,
            roughness: 0.3,
          })
        );
        dimMesh.position.copy(pos);
        dynamicGroup.add(dimMesh);

        // Join beam between previous node and this dimension/sub-dimension
        const beamPoints = [prevPos.clone(), pos.clone()];
        const beamCurve = new THREE.LineCurve3(prevPos.clone(), pos.clone());
        const tubeRadius = lvl === 0 ? (sim.useSurrogateKeys ? 0.045 : 0.025) : 0.022;
        const beam = new THREE.Mesh(
          new THREE.TubeGeometry(beamCurve, 6, tubeRadius, 8, false),
          new THREE.MeshStandardMaterial({
            color: lvl === 0 ? colHex : 0xfb7185,
            emissive: lvl === 0 ? colHex : 0xf43f5e,
            emissiveIntensity: phase === 'chains' || phase === 'keys' ? 0.8 : 0.3,
            transparent: true,
            opacity: 0.78,
          })
        );
        dynamicGroup.add(beam);

        // Traveling hash-probe pulse orb
        const pulse = new THREE.Mesh(
          new THREE.SphereGeometry(0.075, 10, 10),
          new THREE.MeshBasicMaterial({ color: sim.useSurrogateKeys ? 0x34d399 : 0xfb7185 })
        );
        dynamicGroup.add(pulse);
        pulses.push({ mesh: pulse, from: beamPoints[1], to: beamPoints[0], offset: idx * 0.25 + lvl * 0.4 });

        if (lvl === 0) {
          const lbl = createSubBloomLabelSprite(br.label, {
            accent: br.color,
            scale: 0.5,
            maxWidth: 190,
          });
          lbl.position.set(pos.x, pos.y + 0.42, pos.z);
          dynamicGroup.add(lbl);
        }
        prevPos = pos;
      }
    });

    const header = createSubBloomLabelSprite(`${sim.schemaName} · ${sim.joinHops} Joins`, {
      subtext: `${sim.queryMs} ms OLAP · BI Score ${sim.biUsability}/100`,
      accent: sim.queryMs > 120 ? '#fb7185' : '#38bdf8',
      scale: 0.9,
      maxWidth: 420,
    });
    header.position.set(0, 1.78, 0);
    dynamicGroup.add(header);

    state = { coreMesh, pulses };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.24;
      if (state.coreMesh) {
        state.coreMesh.rotation.y = elapsed * 0.55;
      }
      state.pulses.forEach((p) => {
        const t = (elapsed * 0.75 + p.offset) % 1;
        p.mesh.position.lerpVectors(p.from, p.to, t);
      });
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
