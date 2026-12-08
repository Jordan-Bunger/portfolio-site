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
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(baseColor) },
      uCausticColor: { value: new THREE.Color(causticColor) },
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
        float upMask = clamp(dot(normalize(vNormal), vec3(0.0, 1.0, 0.0)) * 0.75 + 0.35, 0.0, 1.0);
        float c1 = causticPattern(vWorldPos.xz + vec2(vWorldPos.y * 0.12), uTime);
        float c2 = causticPattern(vWorldPos.xz * 1.45 - vec2(uTime * 0.28, -uTime * 0.2), uTime * 1.15);
        float caustics = (c1 * 0.65 + c2 * 0.45) * upMask;

        // Subtle strata bands on basalt rock
        float strata = 0.86 + 0.14 * sin(vWorldPos.y * 2.4 + vWorldPos.x * 0.3);
        float depthAtten = clamp((vWorldPos.y + 18.0) / 28.0, 0.22, 1.15);

        vec3 col = uBaseColor * strata + uCausticColor * caustics * 0.58 * depthAtten;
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
