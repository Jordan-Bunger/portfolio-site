/**
 * Custom GLSL Shaders for Vertical Slice #1 — Crystalline Bioluminescent Lithics
 *
 * - Animated Voronoi/interference underfluid caustics with exponential turbidity fog
 * - Silicate / Piezoelectric Fresnel cleavage shader (reactive to charge & telegraph)
 * - Drifting planktonic silica turbidity motes
 */

import * as THREE from 'three';

export function createUnderfluidCausticsMaterial({
  baseColor = 0x091a26,
  causticColor = 0x38e8ff,
  fogColor = 0x04121d,
  fogDensity = 0.022,
  veinColor = 0x14b8a6,
  veinIntensity = 0.28,
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(baseColor) },
      uCausticColor: { value: new THREE.Color(causticColor) },
      uVeinColor: { value: new THREE.Color(veinColor) },
      uVeinIntensity: { value: veinIntensity },
      uFogColor: { value: new THREE.Color(fogColor) },
      uFogDensity: { value: fogDensity },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vFogDepth;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uBaseColor;
      uniform vec3 uCausticColor;
      uniform vec3 uVeinColor;
      uniform float uVeinIntensity;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vFogDepth;

      float causticPattern(vec2 p, float t) {
        vec2 uv = p * 0.24;
        float a = sin(uv.x * 3.1 + t * 0.9 + sin(uv.y * 2.4 - t * 0.6));
        float b = cos(uv.y * 3.4 - t * 0.75 + cos(uv.x * 2.7 + t * 0.5));
        float c = sin((uv.x + uv.y) * 2.2 + t * 0.65);
        float web = abs(a + b + c * 0.65);
        return pow(clamp(1.0 - web * 0.55, 0.0, 1.0), 4.0);
      }

      void main() {
        vec3 n = normalize(vNormal);
        float upMask = clamp(dot(n, vec3(0.0, 1.0, 0.0)) * 0.75 + 0.35, 0.0, 1.0);
        float wallMask = 1.0 - abs(n.y);

        float c1 = causticPattern(vWorldPos.xz + vec2(vWorldPos.y * 0.14), uTime);
        float c2 = causticPattern(vWorldPos.xz * 1.45 - vec2(uTime * 0.28, -uTime * 0.2), uTime * 1.15);
        float caustics = (c1 * 0.65 + c2 * 0.45) * upMask;

        // Multi-scale geological basalt strata ribs + vertical cleavage grain on walls & floors
        float warp = sin(vWorldPos.x * 0.22 + vWorldPos.z * 0.17) * 1.15;
        float strataLarge = sin((vWorldPos.y + warp) * 1.65);
        float strataFine = sin((vWorldPos.y * 5.2) + cos(vWorldPos.x * 0.8 + vWorldPos.z * 0.65) * 1.4);
        float verticalRib = 0.5 + 0.5 * sin(vWorldPos.x * 1.9 + vWorldPos.z * 1.5);
        float rockRelief = 0.78 + 0.16 * strataLarge + 0.07 * strataFine + 0.08 * verticalRib * wallMask;

        // Subtle glowing piezo-mineral veins threading through rock crevices on walls & shelves
        float veinWave = abs(sin((vWorldPos.y * 0.68 + warp * 0.45) + cos(vWorldPos.z * 0.19 - vWorldPos.x * 0.24) * 1.8));
        float veinPulse = 0.65 + 0.35 * sin(uTime * 1.45 - vWorldPos.z * 0.08 + vWorldPos.y * 0.25);
        float veinLine = smoothstep(0.065, 0.0, veinWave) * (0.35 + 0.65 * wallMask) * veinPulse;

        // Directional top-down + lateral oceanic rim shading so cliffs feel sculpted
        vec3 sunDir = normalize(vec3(0.28, 0.88, 0.32));
        float diff = max(dot(n, sunDir), 0.0) * 0.45 + 0.62;
        float depthAtten = clamp((vWorldPos.y + 22.0) / 30.0, 0.24, 1.18);

        vec3 col = uBaseColor * rockRelief * diff;
        col += uCausticColor * caustics * 0.62 * depthAtten;
        col += uVeinColor * veinLine * uVeinIntensity;

        float fogFactor = 1.0 - exp(-pow(vFogDepth * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.94));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function createSilicateMaterial({
  coreColor = 0x102536,
  rimColor = 0x22f3e8,
  telegraphColor = 0xff9f1c,
  fresnelPower = 2.4,
  opacity = 0.95,
} = {}) {
  return new THREE.ShaderMaterial({
    transparent: opacity < 0.99,
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(coreColor) },
      uRimColor: { value: new THREE.Color(rimColor) },
      uTelegraphColor: { value: new THREE.Color(telegraphColor) },
      uCharge: { value: 0.65 },
      uTelegraph: { value: 0.0 },
      uHitFlash: { value: 0.0 },
      uFresnelPower: { value: fresnelPower },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCoreColor;
      uniform vec3 uRimColor;
      uniform vec3 uTelegraphColor;
      uniform float uCharge;
      uniform float uTelegraph;
      uniform float uHitFlash;
      uniform float uFresnelPower;
      uniform float uOpacity;

      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 n = normalize(vNormalW);
        vec3 v = normalize(vViewDir);
        float fresnel = pow(1.0 - max(dot(n, v), 0.0), uFresnelPower);

        // Crystalline piezo cleavage bands pulsing across the mineral body
        float piezo = 0.5 + 0.5 * sin(vLocalPos.y * 9.0 - uTime * 3.8 + vLocalPos.x * 4.5);
        float vein = smoothstep(0.76, 0.98, piezo) * (0.35 + uCharge * 0.65);

        vec3 activeRim = mix(uRimColor, uTelegraphColor, clamp(uTelegraph, 0.0, 1.0));
        vec3 lightDir = normalize(vec3(0.35, 0.85, 0.45));
        float diff = max(dot(n, lightDir), 0.0) * 0.55 + 0.45;

        vec3 col = uCoreColor * diff;
        col += activeRim * (fresnel * (0.85 + uCharge * 0.65 + uTelegraph * 1.15) + vein * 0.55);
        col = mix(col, vec3(1.0, 0.98, 0.92), clamp(uHitFlash, 0.0, 1.0));

        gl_FragColor = vec4(col, uOpacity);
      }
    `,
  });
}

export function createTurbidityParticles(count = 420, radius = 38, height = 28) {
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * radius;
    positions[i * 3] = Math.cos(angle) * r;
    positions[i * 3 + 1] = -9 + Math.random() * height;
    positions[i * 3 + 2] = Math.sin(angle) * r;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0x5eead4) },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime;
      varying float vAlpha;

      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.35 + aPhase) * 0.45;
        p.y += cos(uTime * 0.28 + aPhase * 1.3) * 0.32;
        p.z += cos(uTime * 0.31 + aPhase * 0.7) * 0.45;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(24.0 / max(-mv.z, 1.0), 1.5, 5.2);
        vAlpha = 0.24 + 0.22 * sin(uTime * 1.4 + aPhase);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;

      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.08, d);
        gl_FragColor = vec4(uColor, soft * vAlpha);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, material: mat, geometry: geo };
}

/**
 * Opaque Shimmering Resonance Veil (Abyssal Souls-like Boss Fog Wall).
 * Completely conceals the dormant boss behind a rippling piezo-crystalline pressure membrane
 * until the player interacts to traverse it, then smoothly dissolves upon crossing or boss defeat.
 */
export function createResonanceVeilMaterial({
  deepColor = 0x090414,
  veilColor = 0xf43f5e,
  edgeColor = 0xfde047,
} = {}) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(deepColor) },
      uVeilColor: { value: new THREE.Color(veilColor) },
      uEdgeColor: { value: new THREE.Color(edgeColor) },
      uDissolve: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vRipple;
      varying vec3 vWorldPos;

      void main() {
        vUv = uv;
        vec3 p = position;
        float w1 = sin(p.x * 0.85 + uTime * 2.1 + p.y * 0.45);
        float w2 = cos(p.y * 1.15 - uTime * 1.7 + p.x * 0.35);
        vRipple = (w1 + w2) * 0.5;
        p.z += vRipple * 0.24;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uVeilColor;
      uniform vec3 uEdgeColor;
      uniform float uDissolve;

      varying vec2 vUv;
      varying float vRipple;
      varying vec3 vWorldPos;

      void main() {
        vec2 c = vUv - vec2(0.5, 0.38);
        float r = length(c) * 2.0;

        // Swirling crystalline mist bands (completely opaque from outside so boss cannot be peeked!)
        float swirlA = sin(vUv.y * 14.0 - uTime * 2.4 + sin(vUv.x * 9.0 + uTime * 1.1));
        float swirlB = cos(vUv.x * 11.0 + uTime * 1.6 - cos(vUv.y * 8.0 - uTime * 1.3));
        float mist = clamp(0.5 + 0.35 * swirlA + 0.25 * swirlB, 0.0, 1.0);

        float rim = smoothstep(0.58, 0.98, r);
        vec3 col = mix(uDeepColor, uVeilColor, mist * 0.72 + 0.14);
        col += uEdgeColor * (rim * 0.88 + pow(mist, 4.0) * 0.42);
        col += vec3(0.08, 0.05, 0.12) * vRipple;

        // From inside the boss arena (camera north of veil) or very close to camera, fade smoothly
        // so the fog wall never blinds the player during boss combat!
        float camDist = length(cameraPosition - vWorldPos);
        float insideArena = 1.0 - smoothstep(-1.5, 2.5, cameraPosition.z - vWorldPos.z);
        float nearFade = smoothstep(1.8, 6.8, camDist);
        float visScale = mix(1.0, 0.22, insideArena) * mix(0.22, 1.0, nearFade);

        float alpha = clamp((0.97 - uDissolve * 1.15) * visScale, 0.0, 1.0);
        if (alpha <= 0.02) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Zone-Reactive Procedural Abyssal Skybox Dome (Phase 5).
 * Smoothly blends between:
 *  - Level 1 (uZoneBlend=0): Sunlit Underfluid Snell's Window, shimmering surface ripples & radial god-rays
 *  - Level 2 (uZoneBlend=1): Deep Pressurized Fracture Chasm indigo/violet void, drifting pelagic currents & distant amber tectonic fault glow
 *  - Crystalline Nexus (uNexusBlend=1): Serene bioluminescent aquamarine-lavender crystal aurora dome
 */
export function createAbyssalSkyboxMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uZoneBlend: { value: 0 }, // 0 = Level 1, 1 = Level 2
      uNexusBlend: { value: 0 }, // 0 = World, 1 = Nexus
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;

      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uZoneBlend;
      uniform float uNexusBlend;

      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 d = normalize(vDir);
        float y = d.y;
        float az = atan(d.z, d.x);

        // --- 1. LEVEL 1: Sunlit Oceanic Teal + Overhead Snell's Window & Radial Rays ---
        vec3 l1Nadir = vec3(0.012, 0.042, 0.075);
        vec3 l1Horiz = vec3(0.025, 0.11, 0.175);
        vec3 l1Zenith = vec3(0.07, 0.34, 0.48);
        vec3 col1 = mix(l1Nadir, l1Horiz, smoothstep(-0.55, 0.05, y));
        col1 = mix(col1, l1Zenith, smoothstep(0.02, 0.85, y));

        // Overhead Snell's Window caustic shimmer (projected onto dome top)
        float snellMask = smoothstep(0.28, 0.94, y);
        vec2 domeUv = d.xz / max(y + 0.35, 0.25);
        float rippleA = sin(domeUv.x * 7.5 + uTime * 0.85 + sin(domeUv.y * 6.2 - uTime * 0.55));
        float rippleB = cos(domeUv.y * 8.1 - uTime * 0.7 + cos(domeUv.x * 5.8 + uTime * 0.45));
        float snellCaustic = pow(clamp(0.5 + 0.28 * rippleA + 0.25 * rippleB, 0.0, 1.0), 3.0);
        col1 += vec3(0.24, 0.82, 0.95) * snellMask * (0.28 + snellCaustic * 0.65);

        // Radial underwater sun shafts descending through horizon mist
        float rayBands = pow(0.5 + 0.5 * sin(az * 7.0 + uTime * 0.14 + sin(az * 3.0) * 1.4), 3.0);
        float rayMask = smoothstep(-0.15, 0.45, y) * (1.0 - smoothstep(0.65, 0.98, y));
        col1 += vec3(0.14, 0.68, 0.78) * rayBands * rayMask * 0.22;

        // Distant bioluminescent reef glow band near horizon
        float horizBand = exp(-abs(y + 0.02) * 7.5);
        float reefWave = 0.5 + 0.5 * sin(az * 5.0 - uTime * 0.12);
        col1 += vec3(0.06, 0.42, 0.44) * horizBand * (0.4 + 0.6 * reefWave) * 0.34;

        // --- 2. LEVEL 2: Crushing Fracture Chasm Indigo/Violet + Distant Tectonic Rift Glow ---
        vec3 l2Nadir = vec3(0.015, 0.008, 0.038);
        vec3 l2Horiz = vec3(0.048, 0.025, 0.115);
        vec3 l2Zenith = vec3(0.028, 0.022, 0.088);
        vec3 col2 = mix(l2Nadir, l2Horiz, smoothstep(-0.5, 0.06, y));
        col2 = mix(col2, l2Zenith, smoothstep(0.06, 0.88, y));

        // Slow drifting deep-abyssal pelagic nebula ribbons
        float abyssCurtain = sin(az * 4.0 + y * 5.5 - uTime * 0.22 + sin(az * 9.0 + uTime * 0.15) * 0.6);
        float abyssGlow = smoothstep(0.15, 0.95, 0.5 + 0.5 * abyssCurtain) * smoothstep(-0.2, 0.75, y);
        col2 += vec3(0.32, 0.12, 0.62) * abyssGlow * 0.28;

        // Distant amber-gold geothermal fault veins glowing faintly along deep chasm horizon
        float riftBand = exp(-abs(y + 0.08) * 11.0);
        float riftPulse = pow(0.5 + 0.5 * sin(az * 6.0 + 1.2 + sin(az * 13.0) * 0.5), 4.0);
        col2 += vec3(0.95, 0.52, 0.16) * riftBand * riftPulse * (0.28 + 0.12 * sin(uTime * 1.1 + az));

        // Faint high-pressure abyssal bioluminescent dust glints
        vec2 starGrid = floor(vec2(az * 18.0, y * 36.0));
        float sp = hash21(starGrid);
        float glint = step(0.975, sp) * (0.4 + 0.6 * sin(uTime * 1.8 + sp * 40.0)) * smoothstep(-0.1, 0.6, y);
        col2 += vec3(0.68, 0.56, 0.98) * glint * 0.42;

        // --- 3. CRYSTALLINE NEXUS: Serene Aquamarine-Lavender Crystal Aurora Sanctuary ---
        vec3 nxNadir = vec3(0.015, 0.055, 0.10);
        vec3 nxHoriz = vec3(0.035, 0.14, 0.22);
        vec3 nxZenith = vec3(0.06, 0.18, 0.34);
        vec3 colN = mix(nxNadir, nxHoriz, smoothstep(-0.5, 0.08, y));
        colN = mix(colN, nxZenith, smoothstep(0.08, 0.9, y));

        float auroraA = sin(az * 3.0 + uTime * 0.25 + sin(y * 7.0 - uTime * 0.3) * 1.2);
        float auroraB = cos(az * 5.0 - uTime * 0.18 + cos(y * 5.0 + uTime * 0.22));
        float auroraMask = smoothstep(-0.05, 0.55, y) * (1.0 - smoothstep(0.75, 0.99, y));
        colN += vec3(0.18, 0.85, 0.76) * pow(clamp(0.5 + 0.5 * auroraA, 0.0, 1.0), 2.5) * auroraMask * 0.32;
        colN += vec3(0.58, 0.42, 0.96) * pow(clamp(0.5 + 0.5 * auroraB, 0.0, 1.0), 3.0) * auroraMask * 0.26;
        colN += vec3(0.45, 0.92, 0.95) * glint * 0.5;

        vec3 worldCol = mix(col1, col2, clamp(uZoneBlend, 0.0, 1.0));
        vec3 finalCol = mix(worldCol, colN, clamp(uNexusBlend, 0.0, 1.0));
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}
