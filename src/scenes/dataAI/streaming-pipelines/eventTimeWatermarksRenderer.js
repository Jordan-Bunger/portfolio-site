/**
 * Bespoke 3D Topic Renderer: Event Time & Watermarks
 * (`streaming-pipelines/event-time-watermarks`)
 *
 * 3D Event-Time (X) vs Processing-Time Arrival (Y) plane with jittered event
 * orbs swept forward by a translucent glowing Watermark Glass Wall (turning
 * frozen amber when an idle partition stalls global watermark progress).
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createEventTimeWatermarksRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { wall: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    // Base grid platform (X = Event Time 10..26, Y = Arrival Delay)
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.08, 1.8),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x10b981,
        emissiveIntensity: 0.16,
      })
    );
    base.position.set(0, -0.95, 0);
    dynamicGroup.add(base);

    const xForTs = (ts) => ((ts - 10) / 16 - 0.5) * 4.4;

    // Render scattered event spheres
    (sim.processed || []).forEach((ev, idx) => {
      const x = xForTs(ev.eventTs);
      const y = -0.65 + Math.min(1.6, ev.actualDelay * 0.13);
      const z = ((idx % 3) - 1) * 0.42;
      const isBad = ev.status !== 'accurate';
      const col = isBad ? 0xfb7185 : 0x34d399;

      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 14, 14),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: isBad ? 0.85 : 0.48,
        })
      );
      orb.position.set(x, y, z);
      dynamicGroup.add(orb);

      // Vertical jitter stem down to true event_ts floor
      const stem = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(x, -0.9, z),
          new THREE.Vector3(x, y - 0.12, z),
        ]),
        new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.55 })
      );
      dynamicGroup.add(stem);
    });

    // Translucent Advancing Watermark Glass Wall at latestWatermark
    let wall = null;
    if (sim.clockMode === 1) {
      const wx = Math.max(-2.2, Math.min(2.2, xForTs(sim.latestWatermark)));
      const wallCol = sim.watermarkStalled ? 0xf59e0b : 0x22d3ee;
      const wallGeo = new THREE.BoxGeometry(0.08, 1.95, 1.85);
      const glass = new THREE.Mesh(
        wallGeo,
        new THREE.MeshPhysicalMaterial({
          color: wallCol,
          emissive: wallCol,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
        })
      );
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(wallGeo),
        new THREE.LineBasicMaterial({ color: wallCol, transparent: true, opacity: 0.92 })
      );
      wall = new THREE.Group();
      wall.add(glass, wire);
      wall.position.set(wx, 0.08, 0);
      dynamicGroup.add(wall);

      const wLbl = createSubBloomLabelSprite(
        sim.watermarkStalled ? '⚠ WATERMARK STALLED' : `W(t) = ${sim.latestWatermark}s`,
        {
          accent: sim.watermarkStalled ? '#fbbf24' : '#22d3ee',
          scale: 0.5,
          maxWidth: 230,
        }
      );
      wLbl.position.set(wx, 1.24, 0);
      dynamicGroup.add(wLbl);
    }

    const header = createSubBloomLabelSprite(
      `${sim.clockName} · Accuracy ${sim.accuracyPct}%`,
      {
        subtext: sim.watermarkStalled
          ? '⚠ Quiet Partition Froze Global Watermark!'
          : `Delay ${sim.watermarkDelaySec}s · Emit +${sim.emitLatencySec}s · Late/Wrong ${sim.droppedOrWrong}`,
        accent: sim.watermarkStalled || sim.accuracyPct < 90 ? '#fb7185' : '#34d399',
        scale: 0.86,
        maxWidth: 460,
      }
    );
    header.position.set(0, 1.82, 0);
    dynamicGroup.add(header);

    state = { wall };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      if (state.wall) {
        state.wall.position.y = 0.08 + Math.sin(elapsed * 2.0) * 0.04;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
