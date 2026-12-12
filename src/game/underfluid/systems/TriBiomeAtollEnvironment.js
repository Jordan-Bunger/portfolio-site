/**
 * TriBiomeAtollEnvironment — Seamless Land + Air Biomes & Fluid Surface Membrane
 *
 * Mounts directly above and around the existing Underfluid LevelEnvironment:
 *  - Animated translucent dual-sided Fluid Surface Shader at y = WATER_SURFACE_Y (14.5)
 *  - Continuous heightfield-sampled Volcanic Atoll Land ring + Central Sanctuary Forge Beacon
 *  - Floating Crystalline Sky Spires, rotating Wind-Shear Rings & Thermal Geyser Plumes
 *  - 3 Biome Stronghold Beacons (Abyssal Vent, Caldera Ridge, Sky Spire) with live seal/cleared state
 *  - InstancedMesh volcanic crystal clusters & stratospheric motes for steady 60 FPS
 */

import * as THREE from 'three';
import {
  ATOLL_LANDMARKS,
  SKY_PLATFORMS,
  TRI_BIOME_UPDRAFTS,
  WATER_SURFACE_Y,
  sampleAtollGroundY,
} from './AtollWorldMath.js';

export const BIOME_PALETTES = Object.freeze({
  fluid: {
    bg: new THREE.Color(0x04121d),
    fog: new THREE.Color(0x04121d),
    fogDensity: 0.017,
    ambient: new THREE.Color(0x38bdf8),
    sun: new THREE.Color(0x7dd3fc),
    sunIntensity: 1.35,
  },
  land: {
    bg: new THREE.Color(0x131a2a),
    fog: new THREE.Color(0x182236),
    fogDensity: 0.0068,
    ambient: new THREE.Color(0xfdba74),
    sun: new THREE.Color(0xfef3c7),
    sunIntensity: 1.55,
  },
  air: {
    bg: new THREE.Color(0x0d1f3c),
    fog: new THREE.Color(0x163156),
    fogDensity: 0.0042,
    ambient: new THREE.Color(0x93c5fd),
    sun: new THREE.Color(0xe0f2fe),
    sunIntensity: 1.72,
  },
});

function createFluidSurfaceMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uShallowColor: { value: new THREE.Color(0x22d3ee) },
      uDeepColor: { value: new THREE.Color(0x06344d) },
      uFoamColor: { value: new THREE.Color(0x99f6e4) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.14 + uTime * 1.45) * 0.28;
        float w2 = cos(wp.z * 0.17 - uTime * 1.2) * 0.24;
        float w3 = sin((wp.x + wp.z) * 0.09 + uTime * 0.85) * 0.18;
        wp.y += w1 + w2 + w3;
        vWave = w1 + w2 + w3;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFoamColor;
      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        float shimmer = 0.5 + 0.5 * sin(vWorldPos.x * 0.42 - uTime * 1.9 + cos(vWorldPos.z * 0.36 + uTime * 1.3));
        float crest = smoothstep(0.18, 0.55, vWave + shimmer * 0.25);
        vec3 col = mix(uDeepColor, uShallowColor, 0.45 + shimmer * 0.35);
        col = mix(col, uFoamColor, crest * 0.65);
        float edgeX = 1.0 - smoothstep(46.0, 68.0, abs(vWorldPos.x));
        float edgeZ = smoothstep(-338.0, -312.0, vWorldPos.z) * (1.0 - smoothstep(42.0, 62.0, vWorldPos.z));
        float radialFade = edgeX * edgeZ;
        gl_FragColor = vec4(col, (0.28 + crest * 0.26) * radialFade);
      }
    `,
  });
}

export class TriBiomeAtollEnvironment {
  constructor() {
    this.group = new THREE.Group();
    this.act3Group = new THREE.Group();
    this.group.add(this.act3Group);
    this.updrafts = TRI_BIOME_UPDRAFTS.map((u) => ({ ...u }));
    this.animatedRings = [];
    this.strongholdBeacons = {};
    this._windRings = [];
    this._skyMotes = null;
    this._act3Visible = true;

    this._buildFluidSurface();
    this._buildAtollLandTerrain();
    this._buildSanctuaryBeacon();
    this._buildSkyPlatformsAndWindRings();
    this._buildThermalGeyserPlumes();
    this._buildStrongholdBeacons();
    this._buildInstancedAtollCrystals();
    this._buildStratosphereMotes();
  }

  setAct3Visible(visible) {
    this._act3Visible = Boolean(visible);
    // Keep the rippling water surface membrane visible overhead for sunlit underwater atmosphere,
    // while gating Act III Land/Air sky platforms, stronghold beacons, and surface geysers cleanly.
    for (const child of this.group.children) {
      if (child === this.surfaceMesh) continue;
      child.visible = this._act3Visible;
    }
  }

  _buildFluidSurface() {
    this.surfaceMat = createFluidSurfaceMaterial();
    const geo = new THREE.PlaneGeometry(142, 396, 40, 92);
    geo.rotateX(-Math.PI * 0.5);
    this.surfaceMesh = new THREE.Mesh(geo, this.surfaceMat);
    this.surfaceMesh.position.set(0, WATER_SURFACE_Y, -138);
    this.surfaceMesh.renderOrder = 3;
    this.group.add(this.surfaceMesh);
  }

  _buildAtollLandTerrain() {
    // Displaced volcanic silicate heightfield mesh matching sampleAtollGroundY(x, z)
    const sizeX = 132;
    const sizeZ = 132;
    const segs = 76;
    const geo = new THREE.PlaneGeometry(sizeX, sizeZ, segs, segs);
    geo.rotateX(-Math.PI * 0.5);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cDeep = new THREE.Color(0x071a28);
    const cShore = new THREE.Color(0x154055);
    const cBasalt = new THREE.Color(0x283142);
    const cCaldera = new THREE.Color(0x473848);
    const cGlow = new THREE.Color(0xf97316);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i += 1) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i) - 8;
      const wy = sampleAtollGroundY(wx, wz);

      // Push deep open-basin vertices below original seabed so existing Underfluid floor shines cleanly,
      // and carve an open underwater grotto mouth for the Sanctuary Entry Tunnel (|x| < 6.4, z in 10..23)
      const inTunnelMouth = Math.abs(wx) < 6.4 && wz >= 10.0 && wz <= 23.0 && wy < 9.5;
      const finalY = wy <= -5.8 || inTunnelMouth ? -9.5 : wy;
      pos.setY(i, finalY);

      if (wy < WATER_SURFACE_Y - 1.5) {
        tmp.copy(cDeep).lerp(cShore, THREE.MathUtils.clamp((wy + 6) / 19, 0, 1));
      } else if (wy < WATER_SURFACE_Y + 2.2) {
        tmp.copy(cShore).lerp(cBasalt, THREE.MathUtils.clamp((wy - (WATER_SURFACE_Y - 1.5)) / 3.7, 0, 1));
      } else {
        const elev = THREE.MathUtils.clamp((wy - (WATER_SURFACE_Y + 2.2)) / 8.0, 0, 1);
        tmp.copy(cBasalt).lerp(cCaldera, elev);
        // Subtle glowing volcanic veins on high Caldera slopes
        const vein = Math.sin(wx * 0.45 + wz * 0.32);
        if (elev > 0.45 && vein > 0.86) {
          tmp.lerp(cGlow, 0.55);
        }
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    this.landMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.22,
      flatShading: true,
    });
    this.landMesh = new THREE.Mesh(geo, this.landMat);
    this.landMesh.position.set(0, 0, -8);
    this.group.add(this.landMesh);
  }

  _buildSanctuaryBeacon() {
    const lm = ATOLL_LANDMARKS.sanctuaryBeacon;
    const root = new THREE.Group();
    root.position.set(lm.x, lm.y, lm.z);

    // Hexagonal bio-tech forge dais
    const dais = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 4.5, 0.8, 6),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.45,
        metalness: 0.55,
      })
    );
    dais.position.y = 0.2;
    root.add(dais);

    // Floating emerald-cyan Sanctuary Crystal Forge
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.15, 0),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.9,
        toneMapped: false,
      })
    );
    crystal.position.y = 2.9;
    crystal.scale.set(0.85, 1.55, 0.85);
    root.add(crystal);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.5, 0.07, 8, 48),
      new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0.78,
        toneMapped: false,
      })
    );
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = 1.05;
    root.add(ring);

    const light = new THREE.PointLight(0x34d399, 2.4, 24);
    light.position.y = 3.2;
    root.add(light);

    this.sanctuaryBeacon = { root, crystal, ring };
    this.group.add(root);
  }

  _buildSkyPlatformsAndWindRings() {
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.35,
      roughness: 0.5,
      metalness: 0.38,
      flatShading: true,
    });

    for (const p of SKY_PLATFORMS) {
      const holder = new THREE.Group();
      holder.position.set(p.x, p.y, p.z);

      // Flat-topped floating crystalline island with inverted crystal spire underside
      const topDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(p.radius, p.radius * 0.82, p.thickness * 0.5, 9),
        rockMat
      );
      topDisc.position.y = -p.thickness * 0.25;
      holder.add(topDisc);

      const underSpire = new THREE.Mesh(
        new THREE.ConeGeometry(p.radius * 0.78, p.radius * 1.15, 7),
        rockMat
      );
      underSpire.rotation.x = Math.PI;
      underSpire.position.y = -p.thickness * 0.5 - p.radius * 0.55;
      holder.add(underSpire);

      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(p.radius * 1.02, 0.09, 8, 48),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.68,
          toneMapped: false,
        })
      );
      rim.rotation.x = Math.PI * 0.5;
      rim.position.y = 0.08;
      holder.add(rim);

      this.group.add(holder);
    }

    // Scenic rotating Aero Wind-Shear Rings suspended between Sky Platforms
    const ringSpots = [
      { pos: [-12, 42, 8], rotY: 0.55, r: 4.4 },
      { pos: [14, 44, 2], rotY: -0.62, r: 4.6 },
      { pos: [8, 52, -31], rotY: 0.25, r: 5.0 },
    ];
    for (const rs of ringSpots) {
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(rs.r, 0.12, 8, 48),
        new THREE.MeshBasicMaterial({
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.55,
          toneMapped: false,
        })
      );
      mesh.position.set(rs.pos[0], rs.pos[1], rs.pos[2]);
      mesh.rotation.y = rs.rotY;
      this.group.add(mesh);
      this._windRings.push(mesh);
    }
  }

  _buildThermalGeyserPlumes() {
    const colMatAir = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const colMatFluid = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.09,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    for (const u of TRI_BIOME_UPDRAFTS) {
      const h = u.maxY - u.minY;
      const column = new THREE.Mesh(
        new THREE.CylinderGeometry(u.radius * 0.72, u.radius * 0.42, h, 12, 1, true),
        u.biome === 'air' ? colMatAir : colMatFluid
      );
      column.position.set(u.x, u.minY + h * 0.5, u.z);
      this.group.add(column);

      const ringColor = u.biome === 'air' ? 0x93c5fd : 0x5eead4;
      for (let i = 0; i < 4; i += 1) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(u.radius * 0.58, 0.06, 6, 24),
          new THREE.MeshBasicMaterial({
            color: ringColor,
            transparent: true,
            opacity: 0.48,
            toneMapped: false,
          })
        );
        ring.rotation.x = Math.PI * 0.5;
        ring.position.set(u.x, u.minY + (i / 4) * h, u.z);
        this.group.add(ring);
        this.animatedRings.push({
          mesh: ring,
          minY: u.minY,
          maxY: u.maxY,
          speed: u.biome === 'air' ? 9.5 : 6.2,
        });
      }
    }
  }

  _buildStrongholdBeacons() {
    const defs = [
      { key: 'fluid', lm: ATOLL_LANDMARKS.strongholdFluid, color: 0x22d3ee },
      { key: 'land', lm: ATOLL_LANDMARKS.strongholdLand, color: 0xf97316 },
      { key: 'air', lm: ATOLL_LANDMARKS.strongholdAir, color: 0xc084fc },
    ];

    for (const d of defs) {
      const holder = new THREE.Group();
      holder.position.set(d.lm.x, d.lm.y, d.lm.z);

      const obeliskMat = new THREE.MeshBasicMaterial({
        color: d.color,
        wireframe: false,
        transparent: true,
        opacity: 0.85,
        toneMapped: false,
      });
      const obelisk = new THREE.Mesh(new THREE.OctahedronGeometry(1.35, 0), obeliskMat);
      obelisk.scale.set(0.7, 2.2, 0.7);
      obelisk.position.y = 2.6;
      holder.add(obelisk);

      const haloMat = new THREE.MeshBasicMaterial({
        color: d.color,
        transparent: true,
        opacity: 0.65,
        toneMapped: false,
      });
      const halo = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.09, 8, 48), haloMat);
      halo.rotation.x = Math.PI * 0.5;
      halo.position.y = 0.6;
      holder.add(halo);

      // Vertical skyward locator beam so players can spot Strongholds across biomes!
      const beamMat = new THREE.MeshBasicMaterial({
        color: d.color,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.7, 28, 10, 1, true), beamMat);
      beam.position.y = 14;
      holder.add(beam);

      this.group.add(holder);
      this.strongholdBeacons[d.key] = {
        holder,
        obelisk,
        obeliskMat,
        halo,
        haloMat,
        beam,
        beamMat,
        baseColor: d.color,
      };
    }
  }

  _buildInstancedAtollCrystals() {
    // 48 instanced volcanic silicate crystal outcrops across the Atoll Land ring
    const count = 48;
    const geo = new THREE.ConeGeometry(0.62, 3.2, 5);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0xf97316,
      emissiveIntensity: 0.22,
      roughness: 0.42,
      metalness: 0.45,
      flatShading: true,
    });
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const dummy = new THREE.Object3D();

    let placed = 0;
    for (let i = 0; i < 160 && placed < count; i += 1) {
      const a = i * 2.39996;
      const r = 24 + (i % 7) * 5.2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r - 4;
      const y = sampleAtollGroundY(x, z);
      if (y < WATER_SURFACE_Y + 0.6) continue;
      // Keep Sanctuary pad clear
      if (Math.hypot(x - ATOLL_LANDMARKS.sanctuaryBeacon.x, z - ATOLL_LANDMARKS.sanctuaryBeacon.z) < 7.5) {
        continue;
      }
      dummy.position.set(x, y + 1.1, z);
      dummy.rotation.set(((i % 5) - 2) * 0.12, a, (((i + 2) % 5) - 2) * 0.12);
      const s = 0.65 + (i % 4) * 0.32;
      dummy.scale.set(s, s * 1.15, s);
      dummy.updateMatrix();
      inst.setMatrixAt(placed, dummy.matrix);
      placed += 1;
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    this.group.add(inst);
  }

  _buildStratosphereMotes() {
    const count = 260;
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pts[i * 3] = (Math.random() - 0.5) * 124;
      pts[i * 3 + 1] = WATER_SURFACE_Y + 4 + Math.random() * 62;
      pts[i * 3 + 2] = (Math.random() - 0.5) * 116 - 10;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.24,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._skyMotes = new THREE.Points(geo, mat);
    this.group.add(this._skyMotes);
  }

  setStrongholdStatus(clearedMap = {}) {
    for (const [key, b] of Object.entries(this.strongholdBeacons)) {
      const cleared = Boolean(clearedMap[key]);
      const hex = cleared ? 0x34d399 : b.baseColor;
      b.obeliskMat.color.setHex(hex);
      b.haloMat.color.setHex(hex);
      b.beamMat.color.setHex(hex);
      b.beamMat.opacity = cleared ? 0.06 : 0.16;
    }
  }

  update(elapsedTime, dt = 0.016) {
    this.surfaceMat.uniforms.uTime.value = elapsedTime;

    if (this.sanctuaryBeacon) {
      this.sanctuaryBeacon.crystal.rotation.y = elapsedTime * 0.9;
      this.sanctuaryBeacon.crystal.position.y = 2.9 + Math.sin(elapsedTime * 1.8) * 0.28;
      this.sanctuaryBeacon.ring.rotation.z = elapsedTime * 0.5;
    }

    for (const r of this.animatedRings) {
      r.mesh.position.y += r.speed * dt;
      if (r.mesh.position.y > r.maxY) {
        r.mesh.position.y = r.minY;
      }
    }

    for (let i = 0; i < this._windRings.length; i += 1) {
      this._windRings[i].rotation.z = elapsedTime * (0.45 + i * 0.12);
    }

    for (const b of Object.values(this.strongholdBeacons)) {
      b.obelisk.rotation.y = elapsedTime * 1.05;
      b.halo.rotation.z = -elapsedTime * 0.65;
    }

    if (this._skyMotes) {
      this._skyMotes.rotation.y = elapsedTime * 0.012;
    }
  }
}
