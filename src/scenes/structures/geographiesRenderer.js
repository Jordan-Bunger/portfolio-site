/**
 * P8.4 3D Renderer: Interactive 3D Geospatial Globe, Continent Contours,
 * Lat/Lon Graticule & Luminous Great-Circle Geodesic Arcs
 */

import * as THREE from 'three';
import {
  CONTINENT_CONTOURS,
  GEOGRAPHIES_PLUGIN_ID,
  latLonTo3D,
} from '../../math/structures/geographiesPlugin.js';

function createGeoLabel(text, { color = '#dbe7f5', scale = 0.145, track }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 76);
    ctx.font = '800 32px ui-monospace, SFMono-Regular, Menlo, Consolas, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(4, 8, 18, 0.94)';
    ctx.strokeText(String(text).slice(0, 15), 128, 38, 236);
    ctx.fillStyle = color;
    ctx.fillText(String(text).slice(0, 15), 128, 38, 236);
  }
  const tex = track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = track(
    new THREE.SpriteMaterial({
      map: tex,
      color: new THREE.Color(0.8, 0.82, 0.84),
      transparent: true,
      depthWrite: false,
    })
  );
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scale * 3.2, scale, 1);
  sp.raycast = () => {};
  return sp;
}

export const geographiesRenderer = {
  structureId: GEOGRAPHIES_PLUGIN_ID,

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
    if (!d || !Array.isArray(d.places)) return { group, hitTargets, updateVisuals() {}, dispose() {} };

    const R = 1.48;
    const proj = d.projection;

    // 1. Base Earth Sphere or 2D Equirectangular Plate
    if (proj === 'globe') {
      const globe = new THREE.Mesh(
        track(new THREE.SphereGeometry(R * 0.985, 42, 32)),
        track(
          new THREE.MeshPhysicalMaterial({
            color: 0x081529,
            emissive: 0x041225,
            emissiveIntensity: 0.45,
            roughness: 0.45,
            metalness: 0.15,
            transparent: true,
            opacity: 0.86,
          })
        )
      );
      globe.userData = { isStructureBody: true };
      group.add(globe);
      if (interactive) hitTargets.push(globe);
    } else {
      const plate = new THREE.Mesh(
        track(new THREE.PlaneGeometry(4.56, 2.42)),
        track(
          new THREE.MeshStandardMaterial({
            color: 0x081529,
            roughness: 0.5,
            metalness: 0.1,
            side: THREE.DoubleSide,
          })
        )
      );
      plate.userData = { isStructureBody: true };
      group.add(plate);
      if (interactive) hitTargets.push(plate);
    }

    // 2. Lat/Lon Graticule
    if (d.showGraticule) {
      const gratMat = track(new THREE.LineBasicMaterial({ color: 0x1e3a5f, transparent: true, opacity: 0.45 }));
      // Parallels (-60..60)
      for (let lat = -60; lat <= 60; lat += 30) {
        const pts = [];
        for (let lon = -180; lon <= 180; lon += 10) {
          pts.push(new THREE.Vector3(...latLonTo3D(lat, lon, { radius: R * 1.001, projection: proj })));
        }
        const l = new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(pts)), gratMat);
        l.raycast = () => {};
        group.add(l);
      }
      // Meridians (-180..180)
      for (let lon = -150; lon <= 180; lon += 30) {
        const pts = [];
        for (let lat = -85; lat <= 85; lat += 10) {
          pts.push(new THREE.Vector3(...latLonTo3D(lat, lon, { radius: R * 1.001, projection: proj })));
        }
        const l = new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(pts)), gratMat);
        l.raycast = () => {};
        group.add(l);
      }
    }

    // 3. Stylized Continent Contours
    if (d.showContinents) {
      const contMat = track(new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 }));
      for (const poly of CONTINENT_CONTOURS) {
        const pts = poly.map(([lat, lon]) => new THREE.Vector3(...latLonTo3D(lat, lon, { radius: R * 1.005, projection: proj })));
        const l = new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(pts)), contMat);
        l.raycast = () => {};
        group.add(l);
      }
    }

    // 4. Great-Circle Geodesic Arcs + animated signal pulses
    const pulseMeshes = [];
    const pulseGeo = track(new THREE.SphereGeometry(0.036, 10, 8));
    const pulseMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
      })
    );

    d.arcs.forEach((arc, idx) => {
      const pts = arc.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      const hue = 0.45 + (idx % 6) * 0.08;
      const arcCol = new THREE.Color().setHSL(hue, 0.85, 0.58);
      const line = new THREE.Line(
        track(new THREE.BufferGeometry().setFromPoints(pts)),
        track(new THREE.LineBasicMaterial({ color: arcCol, transparent: true, opacity: 0.85 }))
      );
      line.raycast = () => {};
      group.add(line);

      if (d.arcs.length <= 24 && pts.length > 2) {
        const pMesh = new THREE.Mesh(pulseGeo, pulseMat);
        pMesh.raycast = () => {};
        group.add(pMesh);
        pulseMeshes.push({ mesh: pMesh, pts, phase: idx * 0.23 });
      }
    });

    // 5. Geospatial Sites + Crisp Floating Labels
    const pinGeo = track(new THREE.OctahedronGeometry(d.places.length > 20 ? 0.045 : 0.068, 0));
    const showLabels = d.places.length <= 16;
    const pinRefs = [];

    for (const p of d.places) {
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x10b981,
          emissiveIntensity: 0.48,
          roughness: 0.2,
        })
      );
      const pin = new THREE.Mesh(pinGeo, mat);
      pin.position.set(p.pos[0], p.pos[1], p.pos[2]);
      pin.userData = { isStructureBody: true, placeId: p.id };
      group.add(pin);
      if (interactive) hitTargets.push(pin);
      pinRefs.push({ mesh: pin, mat, lonStep: Math.floor(((p.lon + 180) / 360) * 12) });

      if (showLabels) {
        const sp = createGeoLabel(p.label, { color: '#e2e8f0', scale: 0.14, track });
        if (sp) {
          const dir = new THREE.Vector3(...p.pos).normalize();
          if (proj === 'globe') {
            sp.position.copy(dir.multiplyScalar(R + 0.18));
          } else {
            sp.position.set(p.pos[0], p.pos[1] + 0.12, p.pos[2] + 0.06);
          }
          group.add(sp);
        }
      }
    }

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeStep = -1, reducedMotion = false } = {}) {
        if (!reducedMotion) {
          for (const pm of pulseMeshes) {
            const t = (elapsedTime * 0.28 + pm.phase) % 1;
            const idx = Math.min(pm.pts.length - 1, Math.floor(t * (pm.pts.length - 1)));
            pm.mesh.position.copy(pm.pts[idx]);
          }
        }
        for (const ref of pinRefs) {
          const lit = activeStep >= 0 && ref.lonStep === activeStep % 12;
          ref.mat.emissiveIntensity = lit ? 0.95 : 0.45;
          ref.mesh.scale.setScalar(lit ? 1.5 : 1.0);
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
