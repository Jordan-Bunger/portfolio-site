/**
 * P8.4 3D Renderer: 2D Polygons, 3D Platonic Polyhedra & Live Rotating 4D/nD → 3D Polytopes
 * Dynamically updates 4D XW/YW stereographic projection every frame in `updateVisuals()`!
 */

import * as THREE from 'three';
import { POLYTOPES_PLUGIN_ID, projectNDTo3D } from '../../math/structures/polytopesPlugin.js';

export const polytopesRenderer = {
  structureId: POLYTOPES_PLUGIN_ID,

  buildModel(instance, { scale = 1.0, interactive = true } = {}) {
    const group = new THREE.Group();
    group.scale.setScalar(scale);
    const d = instance?.data;
    const disposables = [];
    const hitTargets = [];
    const track = (r) => {
      if (r && typeof r.dispose === 'function') disposables.push(r);
      return r;
    };
    if (!d || !Array.isArray(d.vertices)) return { group, hitTargets, updateVisuals() {}, dispose() {} };

    const numV = d.vertices.length;
    const numE = d.edges.length;
    const isHigherDim = d.dimension >= 4;

    // Vertex InstancedMesh (colored dynamically by 4th coordinate w!)
    const vGeo = track(new THREE.SphereGeometry(numV > 32 ? 0.055 : 0.088, 16, 14));
    const vMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.2,
        metalness: 0.25,
      })
    );
    const vInst = new THREE.InstancedMesh(vGeo, vMat, numV);
    vInst.userData = { isStructureBody: true };
    group.add(vInst);
    if (interactive) hitTargets.push(vInst);

    // Dynamic Edge LineSegments BufferGeometry (updated live during 4D XW/YW rotation!)
    const edgePos = new Float32Array(numE * 6);
    const edgeCol = new Float32Array(numE * 6);
    const edgeGeo = track(new THREE.BufferGeometry());
    const posAttr = new THREE.BufferAttribute(edgePos, 3);
    const colAttr = new THREE.BufferAttribute(edgeCol, 3);
    edgeGeo.setAttribute('position', posAttr);
    edgeGeo.setAttribute('color', colAttr);

    const edgeLines = new THREE.LineSegments(
      edgeGeo,
      track(
        new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.9,
        })
      )
    );
    edgeLines.userData = { isStructureBody: true };
    group.add(edgeLines);
    if (interactive) hitTargets.push(edgeLines);

    // Optional translucent core shell for 3D Platonic solids
    if (d.dimension === 3) {
      let shellGeo = null;
      if (d.schlafli === '{3,3}') shellGeo = new THREE.TetrahedronGeometry(1.33);
      else if (d.schlafli === '{4,3}') shellGeo = new THREE.BoxGeometry(1.52, 1.52, 1.52);
      else if (d.schlafli === '{3,4}') shellGeo = new THREE.OctahedronGeometry(1.36);
      else if (d.schlafli === '{5,3}') shellGeo = new THREE.DodecahedronGeometry(1.34);
      else if (d.schlafli === '{3,5}') shellGeo = new THREE.IcosahedronGeometry(1.34);
      if (shellGeo) {
        const shell = new THREE.Mesh(
          track(shellGeo),
          track(
            new THREE.MeshPhysicalMaterial({
              color: 0xec4899,
              emissive: 0x831843,
              emissiveIntensity: 0.22,
              roughness: 0.2,
              metalness: 0.1,
              transparent: true,
              opacity: 0.22,
              side: THREE.DoubleSide,
              depthWrite: false,
            })
          )
        );
        shell.raycast = () => {};
        group.add(shell);
      }
    }

    const dummy = new THREE.Object3D();
    const tmpC = new THREE.Color();
    const projectedCache = new Array(numV);

    const applyProjection = (aXW, aYW, aZW, wDist, activeStep = -1) => {
      for (let i = 0; i < numV; i += 1) {
        const p = projectNDTo3D(d.vertices[i], { angleXW: aXW, angleYW: aYW, angleZW: aZW, wDist });
        projectedCache[i] = p;
        const wNorm = Math.max(0, Math.min(1, (p[3] + 1.2) / 2.4));
        const lit = activeStep >= 0 && i === activeStep % Math.min(16, numV);
        const s = (0.78 + wNorm * 0.55) * (lit ? 1.55 : 1.0);
        dummy.position.set(p[0], p[1], p[2]);
        dummy.scale.setScalar(s);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        vInst.setMatrixAt(i, dummy.matrix);

        if (lit) {
          tmpC.setHex(0xfbbf24);
        } else {
          tmpC.setHSL(0.86 - wNorm * 0.36, 0.82, 0.52);
        }
        vInst.setColorAt(i, tmpC);
      }
      vInst.instanceMatrix.needsUpdate = true;
      if (vInst.instanceColor) vInst.instanceColor.needsUpdate = true;

      for (let e = 0; e < numE; e += 1) {
        const [u, v] = d.edges[e];
        const pu = projectedCache[u];
        const pv = projectedCache[v];
        if (!pu || !pv) continue;
        edgePos[e * 6] = pu[0];
        edgePos[e * 6 + 1] = pu[1];
        edgePos[e * 6 + 2] = pu[2];
        edgePos[e * 6 + 3] = pv[0];
        edgePos[e * 6 + 4] = pv[1];
        edgePos[e * 6 + 5] = pv[2];

        const wu = Math.max(0, Math.min(1, (pu[3] + 1.2) / 2.4));
        const wv = Math.max(0, Math.min(1, (pv[3] + 1.2) / 2.4));
        tmpC.setHSL(0.88 - wu * 0.38, 0.85, 0.58);
        edgeCol[e * 6] = tmpC.r;
        edgeCol[e * 6 + 1] = tmpC.g;
        edgeCol[e * 6 + 2] = tmpC.b;
        tmpC.setHSL(0.88 - wv * 0.38, 0.85, 0.58);
        edgeCol[e * 6 + 3] = tmpC.r;
        edgeCol[e * 6 + 4] = tmpC.g;
        edgeCol[e * 6 + 5] = tmpC.b;
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    };

    applyProjection(d.angleXW, d.angleYW, d.angleZW, d.wDist, -1);

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeStep = -1, reducedMotion = false } = {}) {
        if (isHigherDim && d.autoSpin4D && !reducedMotion) {
          applyProjection(
            d.angleXW + elapsedTime * 0.42,
            d.angleYW + elapsedTime * 0.27,
            d.angleZW + elapsedTime * 0.16,
            d.wDist,
            activeStep
          );
        } else if (activeStep >= 0) {
          applyProjection(d.angleXW, d.angleYW, d.angleZW, d.wDist, activeStep);
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
