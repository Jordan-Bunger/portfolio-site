/**
 * CaveGeometryBuilder — Procedural 3D Underwater Cave Network, Gates, Key Relics,
 * Cracked Secret Crystal Walls & Rhythmic Traps built from pure-JS `dungeonGraph.js`.
 *
 * Uses `THREE.BackSide` ribbed TubeGeometry & open-skylight/enclosed cavern domes with
 * stratified mineral-vein caustics shaders so players experience authentic winding
 * underwater caves with zero jagged wall-snagging and smooth 60 FPS performance.
 */

import * as THREE from 'three';
import { sampleTrapState } from '../data/dungeonGraph.js';
import { createUnderfluidCausticsMaterial } from '../shaders/underfluidShaders.js';

function distPointToSeg3D(px, py, pz, ax, ay, az, bx, by, bz) {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq));
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t), pz - (az + abz * t));
}

/**
 * Punches smooth circular cave doorway openings out of a chamber dome BufferGeometry
 * wherever any connected tunnel or external portal corridor intersects the chamber shell!
 */
function punchChamberOpenings(geo, ch, sx, sy, sz, punchSegments) {
  const index = geo.getIndex();
  const pos = geo.getAttribute('position');
  if (!index || !pos || !punchSegments.length) return geo;

  const [cx, cy, cz] = ch.center;
  const arr = index.array;
  const kept = [];

  for (let i = 0; i < arr.length; i += 3) {
    const i0 = arr[i];
    const i1 = arr[i + 1];
    const i2 = arr[i + 2];

    // Triangle centroid in world space
    const mx = cx + ((pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3) * sx;
    const my = cy + ((pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3) * sy;
    const mz = cz + ((pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3) * sz;

    let cut = false;
    for (const seg of punchSegments) {
      const d = distPointToSeg3D(
        mx,
        my,
        mz,
        seg.a[0],
        seg.a[1],
        seg.a[2],
        seg.b[0],
        seg.b[1],
        seg.b[2]
      );
      if (d < seg.radius) {
        cut = true;
        break;
      }
    }
    if (!cut) {
      kept.push(i0, i1, i2);
    }
  }

  geo.setIndex(kept);
  return geo;
}

const EXTRA_CHAMBER_PORTALS = Object.freeze({
  'l1-sanctuary-bowl': [{ a: [0, -1.2, 12.0], b: [0, -1.2, 34.0], radius: 7.4 }],
  'l1-cathedral': [{ a: [0, -1.5, -298.0], b: [0, -1.5, -326.0], radius: 9.2 }],
  'l2-chasm-entry': [{ a: [0, -1.5, -298.0], b: [0, -1.5, -326.0], radius: 9.2 }],
});

export class CaveNetwork3D {
  constructor(
    graph,
    {
      baseColor = 0x061622,
      causticColor = 0x38e8ff,
      veinColor = 0x2dd4bf,
      ribColor = 0x0b2234,
      ribEmissive = 0x0e7490,
      guideColor = 0x22d3ee,
      secretColor = 0xc084fc,
      fogColor = 0x04121d,
      fogDensity = 0.013,
    } = {}
  ) {
    this.graph = graph;
    this.group = new THREE.Group();
    this._theme = { ribColor, ribEmissive, guideColor, secretColor };

    this.caveWallMat = createUnderfluidCausticsMaterial({
      baseColor,
      causticColor,
      veinColor,
      veinIntensity: 0.36,
      fogColor,
      fogDensity,
    });
    this.caveWallMat.side = THREE.BackSide;

    this.floorMat = createUnderfluidCausticsMaterial({
      baseColor: baseColor + 0x020406,
      causticColor,
      veinColor,
      veinIntensity: 0.28,
      fogColor,
      fogDensity,
    });

    this.chamberGroups = new Map(); // chamberId -> THREE.Group (for 1-hop portal visibility culling!)
    this.tunnelEntries = []; // { def, group }
    this.gateObjects = new Map(); // id -> { def, group, disc, ring, unlocked }
    this.keyObjects = new Map(); // id -> { def, group, core, ringA, ringB, collected }
    this.pylonObjects = new Map(); // id -> { def, group, core, coreMat, ringA, ringB, beamMat, conduitMat, light, activated }
    this.secretWallObjects = new Map(); // id -> { def, group, farPlug, mesh, crackMat, hp, broken, hitFlash }
    this.trapObjects = []; // { def, group, warnMesh, activeMesh, activeMat, warnMat, lastHitCooldown }

    this._buildChambers();
    this._buildTunnels();
    this._buildGates();
    this._buildKeys();
    this._buildPylons();
    this._buildSecretWalls();
    this._buildTraps();
  }

  _buildChambers() {
    const skylightRimMat = new THREE.MeshBasicMaterial({
      color: 0x38e8ff,
      transparent: true,
      opacity: 0.28,
      toneMapped: false,
    });
    const rayMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.048,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const portalArchMat = new THREE.MeshBasicMaterial({
      color: this._theme.guideColor,
      transparent: true,
      opacity: 0.52,
      toneMapped: false,
    });
    const stalactiteGeo = new THREE.ConeGeometry(0.45, 2.8, 5);
    stalactiteGeo.rotateX(Math.PI);
    const stalactiteMat = new THREE.MeshStandardMaterial({
      color: this._theme.ribColor,
      emissive: this._theme.guideColor,
      emissiveIntensity: 0.36,
      roughness: 0.28,
      metalness: 0.52,
      flatShading: true,
    });

    const dummy = new THREE.Object3D();
    const quat = new THREE.Quaternion();

    for (const ch of this.graph.chambers) {
      const chGroup = new THREE.Group();
      const [cx, cy, cz] = ch.center;
      const floorY = ch.floorY ?? cy - ch.ry;
      const sx = ch.rx * 1.05;
      const sy = ch.ry * 1.08;
      const sz = ch.rz * 1.05;

      // Gather every tunnel segment connected to this chamber (+ Sanctuary/Rift Gate portals) to punch real cave doorways!
      const punchSegments = [...(EXTRA_CHAMBER_PORTALS[ch.id] || [])];
      const doorwayMarkers = [];
      for (const tun of this.graph.tunnels) {
        if (tun.from !== ch.id && tun.to !== ch.id) continue;
        const pts = tun.points;
        for (let i = 0; i < pts.length - 1; i += 1) {
          punchSegments.push({
            a: pts[i],
            b: pts[i + 1],
            radius: tun.radius * 1.18,
          });
        }
        // Extend slightly inward toward chamber center from the nearest tunnel endpoint to guarantee clean wall punch
        const nearPt = tun.from === ch.id ? pts[0] : pts[pts.length - 1];
        const nextPt = tun.from === ch.id ? pts[1] : pts[pts.length - 2];
        if (nearPt && nextPt) {
          const dir = new THREE.Vector3(
            nextPt[0] - nearPt[0],
            nextPt[1] - nearPt[1],
            nextPt[2] - nearPt[2]
          ).normalize();
          const inward = [
            nearPt[0] - dir.x * 6.0,
            nearPt[1] - dir.y * 6.0,
            nearPt[2] - dir.z * 6.0,
          ];
          punchSegments.push({ a: inward, b: nearPt, radius: tun.radius * 1.18 });
          if (!tun.secretWallId) {
            // Find approximate doorway ring position right on the chamber ellipsoid wall
            for (let step = 0; step <= 20; step += 1) {
              const f = step / 20;
              const px = nearPt[0] + (nextPt[0] - nearPt[0]) * f;
              const py = nearPt[1] + (nextPt[1] - nearPt[1]) * f;
              const pz = nearPt[2] + (nextPt[2] - nearPt[2]) * f;
              const norm = Math.hypot((px - cx) / sx, (py - cy) / sy, (pz - cz) / sz);
              if (norm >= 0.94) {
                doorwayMarkers.push({
                  pos: new THREE.Vector3(px, py, pz),
                  dir,
                  radius: tun.radius * 0.98,
                });
                break;
              }
            }
          }
        }
      }

      // 1. Chamber seabed floor disc
      const avgR = Math.max(ch.rx, ch.rz) * 1.02;
      const floor = new THREE.Mesh(
        new THREE.CylinderGeometry(avgR, avgR * 1.08, 2.2, 28, 1),
        this.floorMat
      );
      floor.position.set(cx, floorY - 1.1, cz);
      chGroup.add(floor);

      // 2. Organic vaulted cave shell with PUNCHED OPEN TUNNEL DOORWAYS!
      const rawDomeGeo = ch.hasSkylight
        ? new THREE.SphereGeometry(1.0, 36, 22, 0, Math.PI * 2, Math.PI * 0.26, Math.PI * 0.68)
        : new THREE.SphereGeometry(1.0, 36, 22);
      const domeGeo = punchChamberOpenings(rawDomeGeo, ch, sx, sy, sz, punchSegments);
      const dome = new THREE.Mesh(domeGeo, this.caveWallMat);
      dome.position.set(cx, cy, cz);
      dome.scale.set(sx, sy, sz);
      chGroup.add(dome);

      // 3. Sculpted glowing cave entrance archway rings framing every open tunnel mouth!
      for (const dm of doorwayMarkers) {
        const archRing = new THREE.Mesh(
          new THREE.TorusGeometry(dm.radius, 0.22, 6, 20),
          portalArchMat
        );
        archRing.position.copy(dm.pos);
        quat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dm.dir);
        archRing.quaternion.copy(quat);
        chGroup.add(archRing);
      }

      if (ch.hasSkylight) {
        // Sunlit skylight aperture halo + tall BackSide rock chimney collar (blocks peeking sideways at other tunnels!)
        const skyR = Math.min(ch.rx, ch.rz) * 0.68;
        const rimY = cy + ch.ry * 0.72;
        const chimneyTopY = 20.5;
        const chimneyH = Math.max(4.0, chimneyTopY - rimY);

        const chimney = new THREE.Mesh(
          new THREE.CylinderGeometry(skyR * 0.96, skyR * 1.06, chimneyH, 24, 1, true),
          this.caveWallMat
        );
        chimney.position.set(cx, rimY + chimneyH * 0.5 - 0.6, cz);
        chGroup.add(chimney);

        const rim = new THREE.Mesh(new THREE.TorusGeometry(skyR, 0.2, 8, 36), skylightRimMat);
        rim.rotation.x = Math.PI * 0.5;
        rim.position.set(cx, rimY, cz);
        chGroup.add(rim);

        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(skyR * 0.55, skyR * 0.9, ch.ry * 1.5, 14, 1, true),
          rayMat
        );
        shaft.position.set(cx, cy + ch.ry * 0.08, cz);
        chGroup.add(shaft);
      } else {
        // Enclosed subterranean vault gets a soft bioluminescent central ceiling light + hanging crystal stalactites
        const vaultLight = new THREE.PointLight(new THREE.Color(ch.accent || '#38bdf8'), 2.6, 36);
        vaultLight.position.set(cx, cy + ch.ry * 0.52, cz);
        chGroup.add(vaultLight);

        const localStal = [];
        for (let k = 0; k < 7; k += 1) {
          const a = (k / 7) * Math.PI * 2;
          const r = Math.min(ch.rx, ch.rz) * (0.28 + (k % 3) * 0.14);
          dummy.position.set(cx + Math.cos(a) * r, cy + ch.ry * 0.78, cz + Math.sin(a) * r);
          const sc = 0.75 + (k % 3) * 0.45;
          dummy.scale.set(sc, sc * 1.25, sc);
          dummy.rotation.set(0, a, 0);
          dummy.updateMatrix();
          localStal.push(dummy.matrix.clone());
        }
        const inst = new THREE.InstancedMesh(stalactiteGeo, stalactiteMat, localStal.length);
        localStal.forEach((m, i) => inst.setMatrixAt(i, m));
        inst.instanceMatrix.needsUpdate = true;
        chGroup.add(inst);
      }

      this.group.add(chGroup);
      this.chamberGroups.set(ch.id, chGroup);
    }
  }

  _buildTunnels() {
    const ribMat = new THREE.MeshStandardMaterial({
      color: this._theme.ribColor,
      emissive: this._theme.ribEmissive,
      emissiveIntensity: 0.36,
      roughness: 0.4,
      metalness: 0.48,
      flatShading: true,
    });
    const veinGuideMat = new THREE.MeshBasicMaterial({
      color: this._theme.guideColor,
      transparent: true,
      opacity: 0.62,
      toneMapped: false,
    });
    const secretGuideMat = new THREE.MeshBasicMaterial({
      color: this._theme.secretColor,
      transparent: true,
      opacity: 0.56,
      toneMapped: false,
    });

    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion();

    for (const tun of this.graph.tunnels) {
      const tunGroup = new THREE.Group();
      const vecPts = tun.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      const curve = new THREE.CatmullRomCurve3(vecPts, false, 'catmullrom', 0.35);
      const length = curve.getLength();
      const tubularSegs = Math.max(14, Math.min(44, Math.round(length / 2.2)));

      // 1. Smooth BackSide tubular cave rock interior (open ends blend straight into punched chamber doorways!)
      const tubeGeo = new THREE.TubeGeometry(curve, tubularSegs, tun.radius * 1.04, 14, false);
      const tubeMesh = new THREE.Mesh(tubeGeo, this.caveWallMat);
      tunGroup.add(tubeMesh);

      // 2. Organic glowing floor guide vein tracing curves, forks & vertical bends
      const floorPts = vecPts.map((v) => new THREE.Vector3(v.x, v.y - tun.radius * 0.72, v.z));
      const floorCurve = new THREE.CatmullRomCurve3(floorPts, false, 'catmullrom', 0.35);
      const guideMesh = new THREE.Mesh(
        new THREE.TubeGeometry(floorCurve, Math.max(10, Math.round(tubularSegs * 0.7)), 0.18, 5, false),
        tun.secretWallId ? secretGuideMat : veinGuideMat
      );
      tunGroup.add(guideMesh);

      // 3. Sculpted cave structural ribs spaced along the tube so turns & depth pop visually!
      const ribCount = Math.max(2, Math.floor(length / 13.0));
      for (let i = 1; i <= ribCount; i += 1) {
        const u = i / (ribCount + 1);
        const pt = curve.getPointAt(u);
        const tan = curve.getTangentAt(u).normalize();
        const rib = new THREE.Mesh(new THREE.TorusGeometry(tun.radius * 0.96, 0.32, 6, 16), ribMat);
        rib.position.copy(pt);
        quat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
        rib.quaternion.copy(quat);
        tunGroup.add(rib);

        // Soft glowing mineral accent bead on top of every other rib
        if (i % 2 === 1) {
          const bead = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.32, 0),
            tun.secretWallId ? secretGuideMat : veinGuideMat
          );
          bead.position.copy(pt).addScaledVector(up, tun.radius * 0.84);
          tunGroup.add(bead);
        }
      }

      this.group.add(tunGroup);
      this.tunnelEntries.push({ def: tun, group: tunGroup });
    }
  }

  _buildGates() {
    for (const g of this.graph.gates || []) {
      const holder = new THREE.Group();
      holder.position.set(g.pos[0], g.pos[1], g.pos[2]);
      const normal = new THREE.Vector3(g.normal[0], g.normal[1], g.normal[2]).normalize();
      holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);

      const discMat = new THREE.MeshBasicMaterial({
        color: g.colorHex || 0xfde047,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(g.radius, 6), discMat);
      holder.add(disc);

      const outerRing = new THREE.Mesh(
        new THREE.TorusGeometry(g.radius * 0.96, 0.18, 8, 6),
        new THREE.MeshBasicMaterial({ color: g.colorHex || 0xfde047, toneMapped: false })
      );
      holder.add(outerRing);

      const lockCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.15, 0),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          wireframe: true,
          toneMapped: false,
        })
      );
      holder.add(lockCore);

      const light = new THREE.PointLight(g.colorHex || 0xfde047, 2.4, 20);
      holder.add(light);

      this.group.add(holder);
      this.gateObjects.set(g.id, {
        def: g,
        group: holder,
        disc,
        discMat,
        outerRing,
        lockCore,
        position: new THREE.Vector3(g.pos[0], g.pos[1], g.pos[2]),
        unlocked: false,
      });
    }
  }

  _buildKeys() {
    for (const k of this.graph.keys || []) {
      const holder = new THREE.Group();
      holder.position.set(k.pos[0], k.pos[1], k.pos[2]);

      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.85, 0),
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          emissive: k.colorHex || 0xfde047,
          emissiveIntensity: 1.65,
          roughness: 0.14,
          metalness: 0.6,
          flatShading: true,
        })
      );
      core.scale.set(0.8, 1.55, 0.8);
      holder.add(core);

      const ringA = new THREE.Mesh(
        new THREE.TorusGeometry(1.42, 0.06, 8, 32),
        new THREE.MeshBasicMaterial({ color: k.colorHex || 0xfde047, toneMapped: false })
      );
      holder.add(ringA);

      const ringB = new THREE.Mesh(
        new THREE.TorusGeometry(1.18, 0.045, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0x5eead4, toneMapped: false })
      );
      ringB.rotation.y = Math.PI * 0.5;
      holder.add(ringB);

      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.34, 14.0, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: k.colorHex || 0xfde047,
          transparent: true,
          opacity: 0.34,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        })
      );
      beam.position.y = 6.2;
      holder.add(beam);

      const light = new THREE.PointLight(k.colorHex || 0xfde047, 2.8, 22);
      holder.add(light);

      this.group.add(holder);
      this.keyObjects.set(k.id, {
        def: k,
        group: holder,
        core,
        ringA,
        ringB,
        position: new THREE.Vector3(k.pos[0], k.pos[1], k.pos[2]),
        collected: false,
      });
    }
  }

  _buildPylons() {
    for (const p of this.graph.pylons || []) {
      const holder = new THREE.Group();
      holder.position.set(p.pos[0], p.pos[1], p.pos[2]);

      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.75, 2.2, 6),
        new THREE.MeshStandardMaterial({
          color: 0x110c24,
          emissive: 0x2e1065,
          emissiveIntensity: 0.45,
          roughness: 0.42,
          metalness: 0.55,
          flatShading: true,
        })
      );
      pedestal.position.y = -1.2;
      holder.add(pedestal);

      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: p.colorHex || 0x38bdf8,
        emissiveIntensity: 0.65,
        roughness: 0.16,
        metalness: 0.6,
        flatShading: true,
      });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), coreMat);
      core.scale.set(0.75, 2.1, 0.75);
      core.position.y = 1.4;
      holder.add(core);

      const ringMatA = new THREE.MeshBasicMaterial({
        color: p.colorHex || 0x38bdf8,
        transparent: true,
        opacity: 0.72,
        toneMapped: false,
      });
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.08, 8, 32), ringMatA);
      ringA.position.y = 1.4;
      holder.add(ringA);

      const ringB = new THREE.Mesh(
        new THREE.TorusGeometry(1.42, 0.055, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.65, toneMapped: false })
      );
      ringB.position.y = 1.4;
      ringB.rotation.x = Math.PI * 0.5;
      holder.add(ringB);

      const beamMat = new THREE.MeshBasicMaterial({
        color: p.colorHex || 0x38bdf8,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.52, 16.0, 10, 1, true), beamMat);
      beam.position.y = 8.4;
      holder.add(beam);

      const light = new THREE.PointLight(p.colorHex || 0x38bdf8, 2.4, 28);
      light.position.y = 2.0;
      holder.add(light);

      // Glowing overhead energy conduit line stretching straight back toward its target gate!
      let conduitMat = null;
      const targetGate = (this.graph.gates || []).find((g) => g.id === p.gateId);
      if (targetGate) {
        const startV = new THREE.Vector3(p.pos[0], p.pos[1] + 2.6, p.pos[2]);
        const endV = new THREE.Vector3(targetGate.pos[0], targetGate.pos[1] + 2.8, targetGate.pos[2]);
        const midV = startV.clone().lerp(endV, 0.5);
        midV.y += 4.5;
        const curve = new THREE.QuadraticBezierCurve3(startV, midV, endV);
        conduitMat = new THREE.MeshBasicMaterial({
          color: 0x64748b,
          transparent: true,
          opacity: 0.28,
          toneMapped: false,
        });
        const conduit = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.16, 5, false), conduitMat);
        this.group.add(conduit);
      }

      this.group.add(holder);
      this.pylonObjects.set(p.id, {
        def: p,
        group: holder,
        core,
        coreMat,
        ringA,
        ringB,
        beamMat,
        conduitMat,
        light,
        position: new THREE.Vector3(p.pos[0], p.pos[1], p.pos[2]),
        activated: false,
      });
    }
  }

  _buildSecretWalls() {
    for (const sw of this.graph.secretWalls || []) {
      const holder = new THREE.Group();
      holder.position.set(sw.pos[0], sw.pos[1], sw.pos[2]);
      const normal = new THREE.Vector3(sw.normal[0], sw.normal[1], sw.normal[2]).normalize();
      holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);

      const wallMat = new THREE.MeshStandardMaterial({
        color: 0x0f2536,
        emissive: 0x1e3a5f,
        emissiveIntensity: 0.38,
        roughness: 0.52,
        metalness: 0.42,
        flatShading: true,
      });
      const slab = new THREE.Mesh(new THREE.CylinderGeometry(sw.radius, sw.radius * 1.04, 1.3, 7), wallMat);
      slab.rotation.x = Math.PI * 0.5;
      holder.add(slab);

      // Glowing luminous crystal fracture cracks (distinct visual tell inside punched rock archway!)
      const crackMat = new THREE.MeshBasicMaterial({
        color: this._theme.secretColor || 0xc084fc,
        transparent: true,
        opacity: 0.82,
        toneMapped: false,
      });
      for (let c = 0; c < 5; c += 1) {
        const crack = new THREE.Mesh(new THREE.BoxGeometry(sw.radius * 1.45, 0.14, 1.56), crackMat);
        crack.rotation.z = (c / 5) * Math.PI + 0.35;
        holder.add(crack);
      }
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(sw.radius * 0.96, 0.16, 6, 18),
        crackMat
      );
      holder.add(rim);

      const seamLight = new THREE.PointLight(this._theme.secretColor || 0xc084fc, 1.8, 16);
      holder.add(seamLight);

      // Optional far-end stone plug closing the exit doorway of the secret tunnel until shattered!
      let farPlug = null;
      if (sw.farPlugPos && sw.farPlugNormal) {
        farPlug = new THREE.Mesh(new THREE.CylinderGeometry(sw.radius, sw.radius * 1.04, 1.4, 7), wallMat);
        farPlug.position.set(sw.farPlugPos[0], sw.farPlugPos[1], sw.farPlugPos[2]);
        const fNorm = new THREE.Vector3(...sw.farPlugNormal).normalize();
        farPlug.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), fNorm);
        this.group.add(farPlug);
      }

      this.group.add(holder);
      this.secretWallObjects.set(sw.id, {
        def: sw,
        group: holder,
        farPlug,
        wallMat,
        crackMat,
        position: new THREE.Vector3(sw.pos[0], sw.pos[1], sw.pos[2]),
        hp: sw.maxHp || 35,
        broken: false,
        hitFlash: 0,
      });
    }
  }

  _buildTraps() {
    const chimneyMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.45,
      roughness: 0.6,
      flatShading: true,
    });

    for (const tr of this.graph.traps || []) {
      const holder = new THREE.Group();
      holder.position.set(tr.pos[0], tr.pos[1], tr.pos[2]);

      if (tr.type === 'geyser') {
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.85, 1.4, 7), chimneyMat);
        vent.position.y = 0.7;
        holder.add(vent);

        const warnMat = new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: 0,
          toneMapped: false,
        });
        const warnMesh = new THREE.Mesh(new THREE.TorusGeometry(tr.radius * 0.85, 0.14, 8, 28), warnMat);
        warnMesh.rotation.x = Math.PI * 0.5;
        warnMesh.position.y = 1.5;
        holder.add(warnMesh);

        const activeMat = new THREE.MeshBasicMaterial({
          color: 0xf97316,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        });
        const activeMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(tr.radius * 0.9, tr.radius * 0.55, tr.height, 12, 1, true),
          activeMat
        );
        activeMesh.position.y = tr.height * 0.5 + 0.8;
        holder.add(activeMesh);

        this.group.add(holder);
        this.trapObjects.push({
          def: tr,
          group: holder,
          warnMesh,
          warnMat,
          activeMesh,
          activeMat,
          hitCooldown: 0,
        });
      } else if (tr.type === 'piezo_arc') {
        const dir = new THREE.Vector3(tr.dir[0], tr.dir[1], tr.dir[2]).normalize();
        const span = tr.halfSpan * 2;
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

        for (const s of [-1, 1]) {
          const pylon = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), chimneyMat);
          pylon.position.copy(dir).multiplyScalar(s * tr.halfSpan);
          holder.add(pylon);
        }

        const warnMat = new THREE.MeshBasicMaterial({
          color: 0xfde047,
          transparent: true,
          opacity: 0,
          toneMapped: false,
        });
        const warnMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, span, 6), warnMat);
        warnMesh.quaternion.copy(q);
        holder.add(warnMesh);

        const activeMat = new THREE.MeshBasicMaterial({
          color: 0xf43f5e,
          transparent: true,
          opacity: 0,
          toneMapped: false,
        });
        const activeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, span, 8), activeMat);
        activeMesh.quaternion.copy(q);
        holder.add(activeMesh);

        this.group.add(holder);
        this.trapObjects.push({
          def: tr,
          group: holder,
          dir,
          warnMesh,
          warnMat,
          activeMesh,
          activeMat,
          hitCooldown: 0,
        });
      }
    }
  }

  syncState({ unlockedGates = [], collectedKeys = [], activatedPylons = [], brokenSecrets = [] } = {}) {
    const gateSet = new Set(unlockedGates || []);
    const keySet = new Set(collectedKeys || []);
    const pylonSet = new Set(activatedPylons || []);
    const secretSet = new Set(brokenSecrets || []);

    for (const [id, g] of this.gateObjects.entries()) {
      g.unlocked = gateSet.has(id);
      g.group.visible = !g.unlocked;
    }
    for (const [id, k] of this.keyObjects.entries()) {
      k.collected = keySet.has(id);
      k.group.visible = !k.collected;
    }
    for (const [id, p] of this.pylonObjects.entries()) {
      p.activated = pylonSet.has(id);
      p.coreMat.emissive.setHex(p.activated ? 0x5eead4 : p.def.colorHex || 0x38bdf8);
      p.coreMat.emissiveIntensity = p.activated ? 1.85 : 0.65;
      p.beamMat.color.setHex(p.activated ? 0x5eead4 : p.def.colorHex || 0x38bdf8);
      p.beamMat.opacity = p.activated ? 0.45 : 0.16;
      p.light.color.setHex(p.activated ? 0x5eead4 : p.def.colorHex || 0x38bdf8);
      p.light.intensity = p.activated ? 4.2 : 2.2;
      if (p.conduitMat) {
        p.conduitMat.color.setHex(p.activated ? 0x5eead4 : 0x64748b);
        p.conduitMat.opacity = p.activated ? 0.85 : 0.26;
      }
    }
    for (const [id, sw] of this.secretWallObjects.entries()) {
      sw.broken = secretSet.has(id);
      sw.group.visible = !sw.broken;
      if (sw.farPlug) sw.farPlug.visible = !sw.broken;
    }
    this._brokenSecretSet = secretSet;
  }

  findNearInactivePylon(playerPos) {
    for (const [, p] of this.pylonObjects.entries()) {
      if (p.activated) continue;
      if (playerPos.distanceTo(p.position) < 6.4) {
        return p.def;
      }
    }
    return null;
  }

  checkKeyPickup(playerPos) {
    for (const [, k] of this.keyObjects.entries()) {
      if (k.collected) continue;
      if (playerPos.distanceTo(k.position) < 2.9) {
        k.collected = true;
        k.group.visible = false;
        return k.def;
      }
    }
    return null;
  }

  findNearLockedGate(playerPos) {
    for (const [, g] of this.gateObjects.entries()) {
      if (g.unlocked) continue;
      if (playerPos.distanceTo(g.position) < g.def.radius + 2.8) {
        return g.def;
      }
    }
    return null;
  }

  findNearSecretWall(playerPos) {
    for (const [, sw] of this.secretWallObjects.entries()) {
      if (sw.broken) continue;
      if (playerPos.distanceTo(sw.position) < sw.def.radius + 3.2) {
        return sw;
      }
    }
    return null;
  }

  damageSecretWall(playerPos, damage, { heavy = false, plunge = false } = {}) {
    for (const [, sw] of this.secretWallObjects.entries()) {
      if (sw.broken) continue;
      if (playerPos.distanceTo(sw.position) > sw.def.radius + 3.4) continue;
      sw.hitFlash = 1.0;
      const eff = heavy || plunge ? sw.def.maxHp : Math.max(18, damage);
      sw.hp -= eff;
      if (sw.hp <= 0) {
        sw.broken = true;
        sw.group.visible = false;
        if (sw.farPlug) sw.farPlug.visible = false;
        this._brokenSecretSet?.add(sw.def.id);
        return { hit: true, broken: true, wall: sw.def, position: sw.position.clone() };
      }
      return { hit: true, broken: false, wall: sw.def, position: sw.position.clone() };
    }
    return null;
  }

  /**
   * Portal-Graph Visibility Culling:
   * Only shows the player's current chamber(s), attached tunnels, and immediate 1-hop neighbor
   * chambers so swimming up in a room NEVER reveals distant world tunnels floating outside!
   */
  _updateChamberVisibility(playerPos, showAll = false) {
    const brokenSet = this._brokenSecretSet || new Set();
    if (showAll || !playerPos) {
      for (const grp of this.chamberGroups.values()) grp.visible = true;
      for (const te of this.tunnelEntries) {
        te.group.visible = !te.def.secretWallId || brokenSet.has(te.def.secretWallId);
      }
      return;
    }

    // If player is deep in the other zone (more than 95m outside this graph's Z bounds), cull whole network
    const zInGraph =
      this.graph.zone === 1 ? playerPos.z > -375 : playerPos.z < -245;
    if (!zInGraph) {
      for (const grp of this.chamberGroups.values()) grp.visible = false;
      for (const te of this.tunnelEntries) te.group.visible = false;
      return;
    }

    const activeChambers = new Set();
    let nearestId = null;
    let nearestScore = Infinity;

    for (const ch of this.graph.chambers) {
      const nx = (playerPos.x - ch.center[0]) / ch.rx;
      const ny = (playerPos.y - ch.center[1]) / ch.ry;
      const nz = (playerPos.z - ch.center[2]) / ch.rz;
      const score = nx * nx + ny * ny + nz * nz;
      if (score < nearestScore) {
        nearestScore = score;
        nearestId = ch.id;
      }
      if (score <= 1.35) {
        activeChambers.add(ch.id);
      }
    }

    // Also include endpoints of any tunnel the player is physically swimming inside
    for (const te of this.tunnelEntries) {
      if (te.def.secretWallId && !brokenSet.has(te.def.secretWallId)) continue;
      const pts = te.def.points;
      for (let i = 0; i < pts.length - 1; i += 1) {
        const d = distPointToSeg3D(
          playerPos.x,
          playerPos.y,
          playerPos.z,
          pts[i][0],
          pts[i][1],
          pts[i][2],
          pts[i + 1][0],
          pts[i + 1][1],
          pts[i + 1][2]
        );
        if (d <= te.def.radius + 4.0) {
          activeChambers.add(te.def.from);
          activeChambers.add(te.def.to);
          break;
        }
      }
    }

    if (activeChambers.size === 0 && nearestId) {
      activeChambers.add(nearestId);
    }

    const visibleChambers = new Set(activeChambers);
    for (const te of this.tunnelEntries) {
      const secretHidden = Boolean(te.def.secretWallId && !brokenSet.has(te.def.secretWallId));
      const touchesActive = activeChambers.has(te.def.from) || activeChambers.has(te.def.to);
      te.group.visible = !secretHidden && touchesActive;
      if (te.group.visible) {
        visibleChambers.add(te.def.from);
        visibleChambers.add(te.def.to);
      }
    }

    for (const [id, grp] of this.chamberGroups.entries()) {
      grp.visible = visibleChambers.has(id);
    }
  }

  update(dt, elapsedTime, playerPos, { onTrapHit = null, isPlayerInvulnerable = false, showAll = false } = {}) {
    this.caveWallMat.uniforms.uTime.value = elapsedTime;
    this.floorMat.uniforms.uTime.value = elapsedTime;
    this._updateChamberVisibility(playerPos, showAll);

    for (const [, g] of this.gateObjects.entries()) {
      if (g.unlocked) continue;
      g.outerRing.rotation.z = elapsedTime * 0.45;
      g.lockCore.rotation.y = elapsedTime * 1.4;
      g.lockCore.rotation.x = elapsedTime * 0.9;
      g.discMat.opacity = 0.28 + Math.sin(elapsedTime * 2.6) * 0.08;
    }

    for (const [, k] of this.keyObjects.entries()) {
      if (k.collected) continue;
      k.core.rotation.y = elapsedTime * 1.8;
      k.ringA.rotation.x = elapsedTime * 1.3;
      k.ringB.rotation.z = -elapsedTime * 1.6;
      k.group.position.y = k.def.pos[1] + Math.sin(elapsedTime * 2.2) * 0.3;
    }

    for (const [, p] of this.pylonObjects.entries()) {
      const rate = p.activated ? 2.4 : 0.75;
      p.core.rotation.y = elapsedTime * rate;
      p.core.position.y = 1.4 + Math.sin(elapsedTime * 1.8) * 0.24;
      p.ringA.rotation.x = elapsedTime * rate * 0.8;
      p.ringA.rotation.y = elapsedTime * rate * 0.5;
      p.ringB.rotation.z = -elapsedTime * rate * 1.1;
    }

    for (const [, sw] of this.secretWallObjects.entries()) {
      if (sw.broken) continue;
      sw.hitFlash = Math.max(0, sw.hitFlash - dt * 3.5);
      sw.crackMat.opacity = 0.48 + Math.sin(elapsedTime * 3.0) * 0.24 + sw.hitFlash * 0.5;
      sw.wallMat.emissiveIntensity = 0.35 + sw.hitFlash * 1.4;
    }

    // Update rhythmic traps & test player collisions
    for (const tr of this.trapObjects) {
      tr.hitCooldown = Math.max(0, tr.hitCooldown - dt);
      const st = sampleTrapState(tr.def, elapsedTime);

      if (tr.def.type === 'geyser') {
        if (st.phase === 'warn') {
          tr.warnMat.opacity = 0.45 + Math.sin(elapsedTime * 22.0) * 0.35;
          tr.warnMesh.scale.setScalar(0.85 + st.progress * 0.35);
          tr.activeMat.opacity = 0;
        } else if (st.phase === 'active') {
          tr.warnMat.opacity = 0.85;
          tr.activeMat.opacity = 0.55 + Math.sin(elapsedTime * 18.0) * 0.15;
          tr.activeMesh.rotation.y = elapsedTime * 5.0;
          if (playerPos && tr.hitCooldown <= 0 && !isPlayerInvulnerable) {
            const horiz = Math.hypot(playerPos.x - tr.def.pos[0], playerPos.z - tr.def.pos[2]);
            const relY = playerPos.y - tr.def.pos[1];
            if (horiz < tr.def.radius && relY >= -0.5 && relY <= tr.def.height + 0.8) {
              tr.hitCooldown = 1.0;
              onTrapHit?.({
                trap: tr.def,
                damage: tr.def.damage || 22,
                knockback: new THREE.Vector3(0, 14.0, 0),
                label: 'HYDROTHERMAL GEYSER!',
              });
            }
          }
        } else {
          tr.warnMat.opacity = 0;
          tr.activeMat.opacity = 0;
        }
      } else if (tr.def.type === 'piezo_arc') {
        if (st.phase === 'warn') {
          tr.warnMat.opacity = 0.35 + Math.sin(elapsedTime * 26.0) * 0.35;
          tr.activeMat.opacity = 0;
        } else if (st.phase === 'active') {
          tr.warnMat.opacity = 0;
          tr.activeMat.opacity = 0.88;
          if (playerPos && tr.hitCooldown <= 0 && !isPlayerInvulnerable) {
            const rel = new THREE.Vector3(
              playerPos.x - tr.def.pos[0],
              playerPos.y - tr.def.pos[1],
              playerPos.z - tr.def.pos[2]
            );
            const along = rel.dot(tr.dir);
            if (Math.abs(along) <= tr.def.halfSpan) {
              const perp = rel.clone().addScaledVector(tr.dir, -along);
              if (perp.length() < 1.35) {
                tr.hitCooldown = 1.0;
                const push = perp.lengthSq() > 0.01 ? perp.normalize().multiplyScalar(11.0) : new THREE.Vector3(0, 4, 8);
                onTrapHit?.({
                  trap: tr.def,
                  damage: tr.def.damage || 24,
                  knockback: push,
                  label: 'PIEZO-ARC BEAM!',
                });
              }
            }
          }
        } else {
          tr.warnMat.opacity = 0;
          tr.activeMat.opacity = 0;
        }
      }
    }
  }
}
