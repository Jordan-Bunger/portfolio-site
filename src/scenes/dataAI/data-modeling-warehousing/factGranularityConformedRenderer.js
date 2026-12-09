/**
 * Bespoke 3D Topic Renderer: Fact Granularity & Conformed Dimensions
 * (`data-modeling-warehousing/fact-granularity-conformed`)
 *
 * Twin Fact Pillar stacks flanking a central Conformed Dimension Bridge:
 * visualizes crimson M:N fan-out cones & inflated semi-additive KPI towers vs
 * crisp emerald drill-across roll-up beams.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createFactGranularityRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { bridgeMesh: null, kpiTowers: [] };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'drill' };
    const phase = step.visualPhase || 'drill';
    const kpiTowers = [];

    // Central Conformed Dimension Bridge (dim_date / dim_customer)
    const bridgeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.34, 1.35),
      new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        emissive: 0x8b5cf6,
        emissiveIntensity: phase === 'join' || phase === 'drill' ? 0.72 : 0.36,
        roughness: 0.25,
      })
    );
    bridgeMesh.position.set(0, -0.35, 0);
    dynamicGroup.add(bridgeMesh);

    const bridgeLbl = createSubBloomLabelSprite('Conformed Dim Bridge', {
      subtext: 'dim_date · dim_customer',
      accent: '#a78bfa',
      scale: 0.56,
      maxWidth: 240,
    });
    bridgeLbl.position.set(0, -0.92, 0.5);
    dynamicGroup.add(bridgeLbl);

    // Left Stack: Order Header Fact (coarse grain: 5 rows)
    for (let i = 0; i < 5; i += 1) {
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(0.82, 0.16, 0.56),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.38,
          roughness: 0.3,
        })
      );
      slab.position.set(-1.95, -0.82 + i * 0.24, 0);
      dynamicGroup.add(slab);
    }
    const leftLbl = createSubBloomLabelSprite('fact_order_header', {
      subtext: 'Grain: 1 row / order',
      accent: '#38bdf8',
      scale: 0.52,
      maxWidth: 210,
    });
    leftLbl.position.set(-1.95, 0.58, 0);
    dynamicGroup.add(leftLbl);

    // Right Stack: Granular Fact (Lines or Daily Snapshots)
    const rightCount = Math.min(8, Math.max(3, sim.factType === 1 ? sim.snapshotDays : sim.linesPerOrder + 2));
    for (let i = 0; i < rightCount; i += 1) {
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(0.82, 0.11, 0.56),
        new THREE.MeshStandardMaterial({
          color: sim.factType === 1 ? 0x34d399 : 0xfbbf24,
          emissive: sim.factType === 1 ? 0x10b981 : 0xf59e0b,
          emissiveIntensity: 0.38,
          roughness: 0.3,
        })
      );
      slab.position.set(1.95, -0.85 + i * 0.17, 0);
      dynamicGroup.add(slab);
    }
    const rightTitle =
      sim.factType === 0
        ? `fact_order_line (${sim.linesPerOrder}x)`
        : sim.factType === 1
          ? `fact_daily_snap (${sim.snapshotDays}d)`
          : 'fact_fulfillment_acc';
    const rightLbl = createSubBloomLabelSprite(rightTitle, {
      subtext: sim.factType === 1 ? 'Semi-Additive Balance' : `Grain: ${sim.factTypeName}`,
      accent: sim.factType === 1 ? '#34d399' : '#fbbf24',
      scale: 0.52,
      maxWidth: 230,
    });
    rightLbl.position.set(1.95, 0.64, 0);
    dynamicGroup.add(rightLbl);

    // Connecting Join Beams: Fan-Out Chaos (red multi-ray web) vs Conformed Pre-Aggregate (clean emerald)
    if (sim.grainMatch === 0) {
      for (let i = 0; i < Math.min(5, sim.linesPerOrder); i += 1) {
        const fanLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(-1.5, -0.2, 0),
            new THREE.Vector3(1.5, -0.75 + i * 0.26, (i - 2) * 0.12),
          ]),
          new THREE.LineBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.9 })
        );
        dynamicGroup.add(fanLine);
      }
    } else {
      const leftCurve = new THREE.LineCurve3(new THREE.Vector3(-1.5, -0.35, 0), new THREE.Vector3(-0.58, -0.35, 0));
      const rightCurve = new THREE.LineCurve3(new THREE.Vector3(1.5, -0.35, 0), new THREE.Vector3(0.58, -0.35, 0));
      [leftCurve, rightCurve].forEach((curve) => {
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 6, 0.055, 8, false),
          new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.65 })
        );
        dynamicGroup.add(tube);
      });
    }

    // Floating KPI Comparison Towers above the Conformed Bridge (Revenue + Balance)
    const revH = Math.min(1.55, 0.42 * (sim.reportedRevenue / Math.max(1, sim.trueHeaderRevenue)));
    const balH = Math.min(1.55, 0.42 * (sim.reportedBalance / Math.max(1, sim.trueBalance)));
    const towers = [
      { x: -0.34, h: revH, bad: sim.revenueInflationPct > 0, label: `Rev $${sim.reportedRevenue}` },
      { x: 0.34, h: balH, bad: sim.balanceErrorPct > 0, label: `Bal $${sim.reportedBalance}` },
    ];
    towers.forEach((t) => {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.18, t.h, 14),
        new THREE.MeshStandardMaterial({
          color: t.bad ? 0xfb7185 : 0x34d399,
          emissive: t.bad ? 0xf43f5e : 0x10b981,
          emissiveIntensity: t.bad ? 0.8 : 0.45,
          roughness: 0.25,
        })
      );
      mesh.position.set(t.x, -0.15 + t.h * 0.5, 0);
      dynamicGroup.add(mesh);
      kpiTowers.push(mesh);
    });

    const header = createSubBloomLabelSprite(
      sim.drillAcrossValid ? `Conformed Drill-Across · SAFE` : `⚠ Chasm / Additivity Distortion (+${sim.totalMetricErrorPct}%)`,
      {
        subtext: `Fan-Out ${sim.fanOutFactor}x · Rev +${sim.revenueInflationPct}% · Bal +${sim.balanceErrorPct}%`,
        accent: sim.drillAcrossValid ? '#34d399' : '#fb7185',
        scale: 0.88,
        maxWidth: 440,
      }
    );
    header.position.set(0, 1.76, 0);
    dynamicGroup.add(header);

    state = { bridgeMesh, kpiTowers };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.24) * 0.16;
      if (state.bridgeMesh) {
        state.bridgeMesh.position.y = -0.35 + Math.sin(elapsed * 2.0) * 0.03;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
