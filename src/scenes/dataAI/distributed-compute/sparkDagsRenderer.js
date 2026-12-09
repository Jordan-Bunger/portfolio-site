/**
 * Bespoke 3D Topic Renderer: Spark Logical → Physical DAGs
 * (`distributed-compute/spark-logical-physical-dags`)
 *
 * Floating multi-stage Spark DAG highway with Predicate Pushdown filter jump,
 * a translucent golden Whole-Stage CodeGen JIT capsule fusing stage operators,
 * and an amber Lineage Replay recovery arc when executor loss is simulated.
 */

import * as THREE from 'three';
import { createSubBloomLabelSprite, disposeObject3D } from '../sharedPrimitives.js';

export function createSparkDagsRenderer() {
  const root = new THREE.Group();
  let dynamicGroup = null;
  let state = { capsule: null, faultOrb: null };

  function rebuild(sim, stepIndex = 0) {
    if (dynamicGroup) {
      root.remove(dynamicGroup);
      disposeObject3D(dynamicGroup);
    }
    dynamicGroup = new THREE.Group();
    root.add(dynamicGroup);

    const step = sim?.steps?.[stepIndex] || sim?.steps?.[0] || { visualPhase: 'codegen' };
    const phase = step.visualPhase || 'codegen';

    // Operator nodes arranged left-to-right across physical stages
    const ops = [
      { id: 'scan', label: sim.predicatePushdown ? 'Scan+Filter' : 'Raw Scan', x: -2.4, y: 0, col: 0x38bdf8 },
      { id: 'proj', label: sim.predicatePushdown ? 'Pruned Proj' : 'Late Filter', x: -1.15, y: 0.22, col: 0x34d399 },
      { id: 'exch', label: `Exchange ×${sim.wideOps}`, x: 0.1, y: -0.18, col: 0xfb7185 },
      { id: 'agg', label: 'HashAgg', x: 1.35, y: 0.15, col: 0xa78bfa },
      { id: 'out', label: 'Action Sink', x: 2.5, y: 0, col: 0x06b6d4 },
    ];

    ops.forEach((op, idx) => {
      const geo =
        op.id === 'exch'
          ? new THREE.TorusGeometry(0.28, 0.08, 12, 24)
          : new THREE.BoxGeometry(0.56, 0.38, 0.42);
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshStandardMaterial({
          color: op.col,
          emissive: op.col,
          emissiveIntensity: phase === 'stages' || phase === 'optimize' ? 0.72 : 0.38,
          roughness: 0.28,
        })
      );
      mesh.position.set(op.x, op.y, 0);
      dynamicGroup.add(mesh);

      const lbl = createSubBloomLabelSprite(op.label, {
        accent: `#${op.col.toString(16).padStart(6, '0')}`,
        scale: 0.46,
        maxWidth: 160,
      });
      lbl.position.set(op.x, op.y + 0.46, 0);
      dynamicGroup.add(lbl);

      if (idx > 0) {
        const prev = ops[idx - 1];
        const radius = sim.predicatePushdown ? 0.032 : 0.068; // visibly thinner I/O stream after pushdown!
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(
            new THREE.LineCurve3(new THREE.Vector3(prev.x + 0.28, prev.y, 0), new THREE.Vector3(op.x - 0.28, op.y, 0)),
            6,
            radius,
            8,
            false
          ),
          new THREE.MeshStandardMaterial({
            color: op.id === 'exch' ? 0xfb7185 : 0x38bdf8,
            emissive: op.id === 'exch' ? 0xf43f5e : 0x0ea5e9,
            emissiveIntensity: 0.5,
          })
        );
        dynamicGroup.add(tube);
      }
    });

    // Translucent Golden Whole-Stage CodeGen Glass Capsule fusing Stage 1 ops
    let capsule = null;
    if (sim.wholeStageCodegen) {
      const capGeo = new THREE.BoxGeometry(2.15, 0.96, 0.86);
      const glass = new THREE.Mesh(
        capGeo,
        new THREE.MeshPhysicalMaterial({
          color: 0xfbbf24,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.25,
          transparent: true,
          opacity: 0.2,
          depthWrite: false,
        })
      );
      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(capGeo),
        new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92 })
      );
      capsule = new THREE.Group();
      capsule.add(glass, wire);
      capsule.position.set(-1.78, 0.1, 0);
      dynamicGroup.add(capsule);

      const cLbl = createSubBloomLabelSprite('*(1) Whole-Stage CodeGen JIT', {
        accent: '#fbbf24',
        scale: 0.48,
        maxWidth: 250,
      });
      cLbl.position.set(-1.78, -0.72, 0);
      dynamicGroup.add(cLbl);
    }

    // Lineage Recovery Replay Arc when Executor Loss is simulated
    let faultOrb = null;
    if (sim.executorLoss) {
      const arcCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-2.4, -0.3, 0),
        new THREE.Vector3(-0.5, -1.25, 0.4),
        new THREE.Vector3(1.35, -0.25, 0)
      );
      const arcPts = arcCurve.getPoints(24);
      const arcLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(arcPts),
        new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.9 })
      );
      dynamicGroup.add(arcLine);

      faultOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
      );
      dynamicGroup.add(faultOrb);
      faultOrb.userData.curve = arcCurve;

      const rLbl = createSubBloomLabelSprite(`Lineage Partition Replay (+${sim.recoverySec}s)`, {
        accent: '#fbbf24',
        scale: 0.46,
        maxWidth: 250,
      });
      rLbl.position.set(-0.5, -1.32, 0.4);
      dynamicGroup.add(rLbl);
    }

    const header = createSubBloomLabelSprite(
      `${sim.stages} Physical Stages · ${sim.bytesReadGb} GB Scanned`,
      {
        subtext: `${sim.wholeStageCodegen ? 'CodeGen Fused' : 'Volcano Iterator'} · Runtime ${sim.runtimeSec}s`,
        accent: sim.runtimeSec > 30 ? '#fb7185' : '#34d399',
        scale: 0.88,
        maxWidth: 440,
      }
    );
    header.position.set(0, 1.76, 0);
    dynamicGroup.add(header);

    state = { capsule, faultOrb };
  }

  return {
    group: root,
    sync(sim, stepIndex) {
      rebuild(sim, stepIndex);
    },
    update(elapsed, reducedMotion = false) {
      if (reducedMotion) return;
      root.rotation.y = Math.sin(elapsed * 0.22) * 0.16;
      if (state.capsule) {
        state.capsule.position.y = 0.1 + Math.sin(elapsed * 2.2) * 0.04;
      }
      if (state.faultOrb?.userData?.curve) {
        const pt = state.faultOrb.userData.curve.getPoint((elapsed * 0.55) % 1);
        state.faultOrb.position.copy(pt);
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
