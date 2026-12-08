/**
 * Site-Wide 5-Aesthetic Render, Lighting & Shading Engine
 *
 * Transforms all 9 Three.js scenes + EffectComposer Bloom + HTML HUD chrome across 5 bespoke aesthetics:
 * 1. 'midnight'        — Midnight Glass (Canonical Dark)
 * 2. 'neon-mesh'       — Neon Wireframe & Computational Mesh (3Blue1Brown / Tron CAD)
 * 3. 'atelier-light'   — Drafting Light (Warm Vellum Mathematical Monograph)
 * 4. 'monochrome-noir' — Noir Monochrome (Silver-Gelatin & Brushed Chrome)
 * 5. 'synthwave'       — Synthwave Horizon (Ultraviolet Fog, Hot-Pink/Cyan Rim & Grid)
 *
 * Non-destructive backup guarantee:
 * Every touched scene background, fog, light, and material has its original values
 * stored in a WeakMap so switching back to 'midnight' restores exact canonical rendering.
 */

import * as THREE from 'three';
import { achievements } from './achievements.js';

const STORAGE_KEY = 'portfolio_aesthetic_v1';

export const AESTHETICS = [
  {
    id: 'midnight',
    name: 'Midnight Glass',
    shortName: 'Midnight',
    tagline: 'Canonical deep-space sapphire & luminous glass',
    swatches: ['#060913', '#ff2a5f', '#00b4ff'],
    bgHex: 0x060913,
    fog: null,
    bloom: { strength: 1.5, threshold: 0.85, radius: 0.4 },
    canvasFilter: 'none',
    showHorizonGrid: false,
    gridColors: null,
    lightRig: null, // Pure canonical per-scene lighting
    shading: {
      wireframeForce: false,
      emissiveMult: 1.0,
      roughnessDelta: 0,
      metalnessDelta: 0,
      opacityMult: 1.0,
      starColorHex: null,
    },
  },
  {
    id: 'neon-mesh',
    name: 'Neon Computational Mesh',
    shortName: 'Neon Mesh',
    tagline: 'Pure obsidian CAD wireframe & glowing vector topology (3B1B × Tron)',
    swatches: ['#03050a', '#00f5ff', '#ff1f7a'],
    bgHex: 0x03050a,
    fog: { color: 0x03050a, density: 0.028 },
    bloom: { strength: 1.92, threshold: 0.62, radius: 0.46 },
    canvasFilter: 'contrast(1.08) saturate(1.18)',
    showHorizonGrid: true,
    gridColors: { major: 0x00f5ff, minor: 0x164e63, opacity: 0.24 },
    lightRig: {
      ambientColor: 0x99f6e4,
      ambientMult: 0.88,
      keyColor: 0x00f5ff,
      keyMult: 1.25,
      rimColor: 0xff1f7a,
      rimMult: 1.45,
      accentColor: 0xffbe0b,
      accentIntensity: 1.1,
    },
    shading: {
      wireframeForce: true,
      emissiveMult: 1.48,
      roughnessDelta: -0.1,
      metalnessDelta: 0.15,
      opacityMult: 1.05,
      starColorHex: 0x00f5ff,
    },
  },
  {
    id: 'atelier-light',
    name: 'Drafting Light',
    shortName: 'Light',
    tagline: 'Warm archival vellum, sculptural jewel acrylics & crisp ink',
    swatches: ['#f2efe8', '#e11d48', '#0284c7'],
    bgHex: 0xf2efe8,
    fog: { color: 0xf2efe8, density: 0.018 },
    bloom: { strength: 0.18, threshold: 0.96, radius: 0.2 },
    canvasFilter: 'contrast(1.03) saturate(1.08)',
    showHorizonGrid: true,
    gridColors: { major: 0x94a3b8, minor: 0xcbd5e1, opacity: 0.36 },
    lightRig: {
      ambientColor: 0xfffdf7,
      ambientMult: 1.45,
      keyColor: 0xfff7ed,
      keyMult: 1.35,
      rimColor: 0x93c5fd,
      rimMult: 0.9,
      accentColor: 0xfde68a,
      accentIntensity: 0.45,
    },
    shading: {
      wireframeForce: false,
      emissiveMult: 0.28,
      roughnessDelta: 0.12,
      metalnessDelta: -0.1,
      opacityMult: 1.38,
      starColorHex: 0x64748b,
      darkenPaleLines: true,
    },
  },
  {
    id: 'monochrome-noir',
    name: 'Noir Monochrome',
    shortName: 'Noir B&W',
    tagline: 'High-contrast silver-gelatin sculpture & brushed platinum',
    swatches: ['#08090b', '#e2e8f0', '#52525b'],
    bgHex: 0x08090b,
    fog: { color: 0x08090b, density: 0.022 },
    bloom: { strength: 1.15, threshold: 0.78, radius: 0.35 },
    canvasFilter: 'saturate(0.04) contrast(1.14)',
    showHorizonGrid: false,
    gridColors: null,
    lightRig: {
      ambientColor: 0xe4e4e7,
      ambientMult: 0.95,
      keyColor: 0xffffff,
      keyMult: 1.45,
      rimColor: 0xa1a1aa,
      rimMult: 1.35,
      accentColor: 0xffffff,
      accentIntensity: 0.8,
    },
    shading: {
      wireframeForce: false,
      emissiveMult: 0.92,
      roughnessDelta: -0.12,
      metalnessDelta: 0.26,
      opacityMult: 1.05,
      starColorHex: 0xa1a1aa,
    },
  },
  {
    id: 'synthwave',
    name: 'Synthwave Horizon',
    shortName: 'Synthwave',
    tagline: 'Ultraviolet night, hot-pink & laser-cyan dual rim glow',
    swatches: ['#0d061f', '#ff2e97', '#00f0ff'],
    bgHex: 0x0d061f,
    fog: { color: 0x160936, density: 0.036 },
    bloom: { strength: 2.02, threshold: 0.68, radius: 0.52 },
    canvasFilter: 'saturate(1.22) contrast(1.06)',
    showHorizonGrid: true,
    gridColors: { major: 0xff2e97, minor: 0x4c1d95, opacity: 0.34 },
    lightRig: {
      ambientColor: 0xc084fc,
      ambientMult: 0.92,
      keyColor: 0xff2e97,
      keyMult: 1.38,
      rimColor: 0x00f0ff,
      rimMult: 1.5,
      accentColor: 0xff9e00,
      accentIntensity: 1.15,
    },
    shading: {
      wireframeForce: false,
      emissiveMult: 1.36,
      roughnessDelta: -0.08,
      metalnessDelta: 0.14,
      opacityMult: 1.08,
      starColorHex: 0xf472b6,
    },
  },
  {
    id: 'blueprint',
    name: 'Blueprint Cyanotype',
    shortName: 'Blueprint',
    tagline: 'Prussian-blue architectural cyanotype & crisp chalk-white lines',
    swatches: ['#0a2540', '#eaf6ff', '#38bdf8'],
    bgHex: 0x0a2540,
    fog: { color: 0x0a2540, density: 0.016 },
    bloom: { strength: 0.0, threshold: 1.0, radius: 0.0 },
    canvasFilter: 'contrast(1.06)',
    showHorizonGrid: true,
    gridColors: { major: 0xdbeeff, minor: 0x265887, opacity: 0.38 },
    lightRig: {
      ambientColor: 0xdbeafe,
      ambientMult: 1.25,
      keyColor: 0xffffff,
      keyMult: 1.15,
      rimColor: 0x93c5fd,
      rimMult: 1.1,
      accentColor: 0x60a5fa,
      accentIntensity: 0.55,
    },
    shading: {
      wireframeForce: true,
      emissiveMult: 0.38,
      roughnessDelta: 0.2,
      metalnessDelta: -0.15,
      opacityMult: 1.15,
      starColorHex: 0xdbeeff,
      lineColorOverride: 0xeaf6ff,
    },
  },
  {
    id: 'bioluminescent',
    name: 'Bioluminescent Abyss',
    shortName: 'Abyss',
    tagline: 'Deep oceanic teal-black with organic emerald & aqua glow',
    swatches: ['#020d12', '#00f5a0', '#00d9f5'],
    bgHex: 0x020d12,
    fog: { color: 0x031820, density: 0.044 },
    bloom: { strength: 1.78, threshold: 0.66, radius: 0.62 },
    canvasFilter: 'saturate(1.16) contrast(1.04)',
    showHorizonGrid: false,
    gridColors: null,
    lightRig: {
      ambientColor: 0x0f766e,
      ambientMult: 1.05,
      keyColor: 0x00f5a0,
      keyMult: 1.38,
      rimColor: 0x00d9f5,
      rimMult: 1.48,
      accentColor: 0x2dd4bf,
      accentIntensity: 1.2,
    },
    shading: {
      wireframeForce: false,
      emissiveMult: 1.4,
      roughnessDelta: -0.14,
      metalnessDelta: 0.06,
      opacityMult: 0.94,
      starColorHex: 0x2dd4bf,
    },
  },
  {
    id: 'risograph',
    name: 'Risograph / E-Ink',
    shortName: 'Risograph',
    tagline: 'Matte newsprint, flat vermilion & indigo ink, zero specular',
    swatches: ['#f5f1e6', '#e63946', '#1d3557'],
    bgHex: 0xf5f1e6,
    fog: { color: 0xf5f1e6, density: 0.012 },
    bloom: { strength: 0.0, threshold: 1.0, radius: 0.0 },
    canvasFilter: 'contrast(1.12) saturate(1.14)',
    showHorizonGrid: true,
    gridColors: { major: 0x1d3557, minor: 0xc8c2b2, opacity: 0.34 },
    lightRig: {
      ambientColor: 0xfffdf7,
      ambientMult: 1.65,
      keyColor: 0xfff8eb,
      keyMult: 0.95,
      rimColor: 0x1d3557,
      rimMult: 0.55,
      accentColor: 0xe63946,
      accentIntensity: 0.35,
    },
    shading: {
      wireframeForce: false,
      emissiveMult: 0.08,
      roughnessForce: 0.98,
      metalnessForce: 0.0,
      clearcoatForce: 0.0,
      roughnessDelta: 0,
      metalnessDelta: 0,
      opacityMult: 1.48,
      starColorHex: 0x1d3557,
      darkenPaleLines: true,
    },
  },
];

const AESTHETIC_MAP = new Map(AESTHETICS.map((a) => [a.id, a]));

function readSavedAesthetic() {
  try {
    const saved = window.localStorage?.getItem(STORAGE_KEY);
    if (saved && AESTHETIC_MAP.has(saved)) return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'midnight';
}

function writeSavedAesthetic(id) {
  try {
    window.localStorage?.setItem(STORAGE_KEY, id);
  } catch {
    // Ignore storage access errors
  }
}

export class AestheticEngine {
  constructor({ canvas = null, bloomPass = null, spacetime = null } = {}) {
    this.canvas = canvas;
    this.bloomPass = bloomPass;
    this.spacetime = spacetime;

    this.currentId = readSavedAesthetic();
    this.suspended = false;
    this.listeners = new Set();
    this.registeredScenes = new Set();

    // Non-destructive backups of original Three.js objects
    this._sceneBackup = new WeakMap();
    this._lightBackup = new WeakMap();
    this._matBackup = new WeakMap();
    this._sceneDecor = new WeakMap(); // scene -> { grid, accentLight }

    this._applyDocumentTheme();
  }

  getCurrent() {
    return AESTHETIC_MAP.get(this.currentId) || AESTHETICS[0];
  }

  getAll() {
    return AESTHETICS;
  }

  subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify() {
    const cur = this.getCurrent();
    for (const fn of this.listeners) {
      try {
        fn(cur);
      } catch {
        // Ignore subscriber UI errors
      }
    }
  }

  registerScene(sceneInstance) {
    if (!sceneInstance?.scene) return;
    if (sceneInstance.isolatePortfolioAesthetic || sceneInstance.hidePortfolioChrome) return;
    this.registeredScenes.add(sceneInstance);
    this.applyToScene(sceneInstance.scene);
  }

  setSuspended(suspended) {
    const next = Boolean(suspended);
    if (next === this.suspended) return;
    this.suspended = next;
    if (typeof document !== 'undefined' && document.documentElement) {
      if (this.suspended) {
        document.documentElement.dataset.aestheticIsolated = 'true';
      } else {
        delete document.documentElement.dataset.aestheticIsolated;
      }
    }
    if (this.suspended) {
      if (this.canvas) {
        this.canvas.style.filter = 'none';
      }
    } else {
      this._applyDocumentTheme();
      this._applyBloomPreset();
    }
  }

  setAesthetic(id) {
    if (!AESTHETIC_MAP.has(id)) return this.getCurrent();
    this.currentId = id;
    writeSavedAesthetic(id);
    achievements.recordAestheticUsed(id);
    this._applyDocumentTheme();
    this._applyBloomPreset();
    for (const s of this.registeredScenes) {
      this.applyToScene(s.scene);
    }
    this._notify();
    return this.getCurrent();
  }

  cycleNext() {
    const idx = AESTHETICS.findIndex((a) => a.id === this.currentId);
    const next = AESTHETICS[(idx + 1) % AESTHETICS.length];
    return this.setAesthetic(next.id);
  }

  _applyDocumentTheme() {
    const preset = this.getCurrent();
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.dataset.aesthetic = preset.id;
    }
    if (this.canvas) {
      this.canvas.style.filter = this.suspended ? 'none' : (preset.canvasFilter || 'none');
    }
  }

  _applyBloomPreset() {
    if (this.suspended) return;
    const preset = this.getCurrent();
    if (this.bloomPass && preset.bloom) {
      this.bloomPass.strength = preset.bloom.strength;
      this.bloomPass.threshold = preset.bloom.threshold;
      this.bloomPass.radius = preset.bloom.radius;
    }
    // Keep SpacetimeController sliders synced with the newly chosen aesthetic's bloom & wireframe
    if (this.spacetime) {
      this.spacetime.state.bloomStrength = preset.bloom.strength;
      this.spacetime.state.bloomThreshold = preset.bloom.threshold;
      this.spacetime.state.wireframeMode = Boolean(preset.shading.wireframeForce);
      this.spacetime._notify();
    }
  }

  /**
   * Applies the active aesthetic's background, fog, horizon grid, bespoke lighting,
   * and material shading non-destructively to a Three.js Scene.
   * Safe to call repeatedly (e.g., when a scene dynamically rebuilds meshes!).
   */
  applyToScene(threeScene) {
    if (!threeScene) return;
    const preset = this.getCurrent();

    // 1. Backup original scene background & fog once
    if (!this._sceneBackup.has(threeScene)) {
      this._sceneBackup.set(threeScene, {
        background: threeScene.background ? threeScene.background.clone() : new THREE.Color(0x060913),
        fog: threeScene.fog || null,
      });
    }
    const origScene = this._sceneBackup.get(threeScene);

    // 2. Background & Fog
    if (preset.id === 'midnight') {
      threeScene.background = origScene.background.clone();
      threeScene.fog = origScene.fog;
    } else {
      threeScene.background = new THREE.Color(preset.bgHex);
      threeScene.fog = preset.fog
        ? new THREE.FogExp2(preset.fog.color, preset.fog.density)
        : null;
    }

    // 3. Managed aesthetic decor (subtle architectural/synthwave horizon grid + accent light)
    this._syncSceneDecor(threeScene, preset);

    // 4. Bespoke lighting & material shading pass
    const rig = preset.lightRig;
    const sh = preset.shading;
    const forceWire = Boolean(sh.wireframeForce || this.spacetime?.state?.wireframeMode);

    threeScene.traverse((obj) => {
      if (obj.userData?.isAestheticDecor) return;

      // Lights
      if (obj.isLight) {
        if (!this._lightBackup.has(obj)) {
          this._lightBackup.set(obj, {
            color: obj.color.clone(),
            intensity: obj.intensity,
          });
        }
        const orig = this._lightBackup.get(obj);
        if (!rig) {
          obj.color.copy(orig.color);
          obj.intensity = orig.intensity;
        } else if (obj.isAmbientLight || obj.isHemisphereLight) {
          obj.color.setHex(rig.ambientColor);
          obj.intensity = orig.intensity * rig.ambientMult;
        } else if (obj.isDirectionalLight) {
          obj.color.setHex(rig.rimColor);
          obj.intensity = orig.intensity * rig.rimMult;
        } else if (obj.isPointLight) {
          obj.color.setHex(rig.keyColor);
          obj.intensity = orig.intensity * rig.keyMult;
        }
        return;
      }

      // Starfield Points
      if (obj.isPoints && obj.material) {
        const mat = obj.material;
        if (!this._matBackup.has(mat)) {
          this._matBackup.set(mat, {
            color: mat.color ? mat.color.clone() : null,
            opacity: mat.opacity,
          });
        }
        const orig = this._matBackup.get(mat);
        if (sh.starColorHex !== null && mat.color) {
          mat.color.setHex(sh.starColorHex);
          mat.opacity = preset.id === 'atelier-light' ? 0.34 : orig.opacity;
        } else if (orig.color && mat.color) {
          mat.color.copy(orig.color);
          mat.opacity = orig.opacity;
        }
        return;
      }

      // 3D Canvas Label Sprites (ensure pale labels read as crisp dark ink on Light / Risograph)
      if (obj.isSprite && obj.material) {
        const mat = obj.material;
        if (!this._matBackup.has(mat)) {
          this._matBackup.set(mat, {
            color: mat.color ? mat.color.clone() : null,
            opacity: mat.opacity,
          });
        }
        const orig = this._matBackup.get(mat);
        if (sh.darkenPaleLines && mat.color) {
          mat.color.setHex(preset.id === 'risograph' ? 0x1d3557 : 0x0f172a);
        } else if (orig.color && mat.color) {
          mat.color.copy(orig.color);
        }
        return;
      }

      // Meshes & Lines
      if ((obj.isMesh || obj.isLine || obj.isLineSegments) && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat.opacity === 0 && mat.transparent) continue; // Skip invisible raycast hit spheres

          if (!this._matBackup.has(mat)) {
            this._matBackup.set(mat, {
              wireframe: 'wireframe' in mat ? Boolean(mat.wireframe) : false,
              emissiveIntensity: 'emissiveIntensity' in mat ? mat.emissiveIntensity : null,
              roughness: 'roughness' in mat ? mat.roughness : null,
              metalness: 'metalness' in mat ? mat.metalness : null,
              clearcoat: 'clearcoat' in mat ? mat.clearcoat : null,
              opacity: mat.opacity,
              color: mat.color ? mat.color.clone() : null,
            });
          }
          const orig = this._matBackup.get(mat);

          if ('wireframe' in mat) {
            mat.wireframe = forceWire ? true : orig.wireframe;
          }
          if ('emissiveIntensity' in mat && orig.emissiveIntensity !== null) {
            mat.emissiveIntensity = orig.emissiveIntensity * sh.emissiveMult;
          }
          if ('roughness' in mat && orig.roughness !== null) {
            mat.roughness =
              sh.roughnessForce !== undefined
                ? sh.roughnessForce
                : THREE.MathUtils.clamp(orig.roughness + sh.roughnessDelta, 0.05, 1);
          }
          if ('metalness' in mat && orig.metalness !== null) {
            mat.metalness =
              sh.metalnessForce !== undefined
                ? sh.metalnessForce
                : THREE.MathUtils.clamp(orig.metalness + sh.metalnessDelta, 0, 1);
          }
          if ('clearcoat' in mat && orig.clearcoat !== null) {
            mat.clearcoat =
              sh.clearcoatForce !== undefined ? sh.clearcoatForce : orig.clearcoat;
          }
          if (mat.transparent && orig.opacity > 0.05 && orig.opacity < 0.88) {
            mat.opacity = THREE.MathUtils.clamp(orig.opacity * sh.opacityMult, 0.06, 0.92);
          } else if (preset.id === 'midnight') {
            mat.opacity = orig.opacity;
          }

          // Line color overrides (Blueprint chalk-white lines, Light/Risograph ink darkening)
          if (obj.isLine || obj.isLineSegments) {
            if (sh.lineColorOverride !== undefined && mat.color) {
              mat.color.setHex(sh.lineColorOverride);
            } else if (sh.darkenPaleLines && orig.color && mat.color) {
              const hsl = {};
              orig.color.getHSL(hsl);
              if (hsl.l > 0.58) {
                mat.color.setHSL(hsl.h, Math.min(1, hsl.s * 1.15), Math.max(0.22, hsl.l * 0.48));
              } else {
                mat.color.copy(orig.color);
              }
            } else if (orig.color && mat.color) {
              mat.color.copy(orig.color);
            }
          }
        }
      }
    });
  }

  /**
   * Lightweight per-frame check that applies the active aesthetic only to newly
   * created meshes (e.g. after switching hypergraphs or loading a DB) without
   * reallocating fog, lights, or scene decor.
   */
  syncDynamicMeshes(threeScene) {
    if (!threeScene || this.currentId === 'midnight') return;
    const preset = this.getCurrent();
    const sh = preset.shading;
    const forceWire = Boolean(sh.wireframeForce || this.spacetime?.state?.wireframeMode);

    threeScene.traverse((obj) => {
      if (obj.userData?.isAestheticDecor) return;
      if (obj.isSprite && obj.material) {
        const mat = obj.material;
        if (!this._matBackup.has(mat)) {
          this._matBackup.set(mat, {
            color: mat.color ? mat.color.clone() : null,
            opacity: mat.opacity,
          });
          if (sh.darkenPaleLines && mat.color) {
            mat.color.setHex(preset.id === 'risograph' ? 0x1d3557 : 0x0f172a);
          }
        }
        return;
      }
      if (!obj.isMesh && !obj.isLine && !obj.isLineSegments) return;
      if (!obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (this._matBackup.has(mat)) continue; // Already styled!
        if (mat.opacity === 0 && mat.transparent) continue;
        this._matBackup.set(mat, {
          wireframe: 'wireframe' in mat ? Boolean(mat.wireframe) : false,
          emissiveIntensity: 'emissiveIntensity' in mat ? mat.emissiveIntensity : null,
          roughness: 'roughness' in mat ? mat.roughness : null,
          metalness: 'metalness' in mat ? mat.metalness : null,
          clearcoat: 'clearcoat' in mat ? mat.clearcoat : null,
          opacity: mat.opacity,
          color: mat.color ? mat.color.clone() : null,
        });
        const orig = this._matBackup.get(mat);
        if ('wireframe' in mat) mat.wireframe = forceWire ? true : orig.wireframe;
        if ('emissiveIntensity' in mat && orig.emissiveIntensity !== null) {
          mat.emissiveIntensity = orig.emissiveIntensity * sh.emissiveMult;
        }
        if ('roughness' in mat && orig.roughness !== null) {
          mat.roughness =
            sh.roughnessForce !== undefined
              ? sh.roughnessForce
              : THREE.MathUtils.clamp(orig.roughness + sh.roughnessDelta, 0.05, 1);
        }
        if ('metalness' in mat && orig.metalness !== null) {
          mat.metalness =
            sh.metalnessForce !== undefined
              ? sh.metalnessForce
              : THREE.MathUtils.clamp(orig.metalness + sh.metalnessDelta, 0, 1);
        }
        if ('clearcoat' in mat && orig.clearcoat !== null && sh.clearcoatForce !== undefined) {
          mat.clearcoat = sh.clearcoatForce;
        }
        if (mat.transparent && orig.opacity > 0.05 && orig.opacity < 0.88) {
          mat.opacity = THREE.MathUtils.clamp(orig.opacity * sh.opacityMult, 0.06, 0.92);
        }
        if ((obj.isLine || obj.isLineSegments) && sh.lineColorOverride !== undefined && mat.color) {
          mat.color.setHex(sh.lineColorOverride);
        }
      }
    });
  }

  _syncSceneDecor(threeScene, preset) {
    let decor = this._sceneDecor.get(threeScene);
    if (!decor) {
      decor = { grid: null, accentLight: null };
      this._sceneDecor.set(threeScene, decor);
    }

    // Horizon grid & accent light — only rebuild when aesthetic preset actually changes
    if (decor.presetId === preset.id) {
      return;
    }
    decor.presetId = preset.id;

    if (decor.grid) {
      threeScene.remove(decor.grid);
      decor.grid.geometry?.dispose?.();
      if (Array.isArray(decor.grid.material)) decor.grid.material.forEach((m) => m.dispose?.());
      else decor.grid.material?.dispose?.();
      decor.grid = null;
    }

    if (preset.showHorizonGrid && preset.gridColors) {
      const grid = new THREE.GridHelper(
        34,
        34,
        preset.gridColors.major,
        preset.gridColors.minor
      );
      grid.position.set(0, -3.75, 0);
      grid.userData.isAestheticDecor = true;
      grid.raycast = () => {};
      const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
      mats.forEach((m) => {
        m.transparent = true;
        m.opacity = preset.gridColors.opacity;
        m.depthWrite = false;
      });
      threeScene.add(grid);
      decor.grid = grid;
    }

    // Aesthetic rim accent light
    if (decor.accentLight) {
      threeScene.remove(decor.accentLight);
      decor.accentLight = null;
    }
    if (preset.lightRig?.accentColor) {
      const accent = new THREE.PointLight(
        preset.lightRig.accentColor,
        preset.lightRig.accentIntensity || 0.9,
        28
      );
      accent.position.set(0, -4.5, 4.5);
      accent.userData.isAestheticDecor = true;
      threeScene.add(accent);
      decor.accentLight = accent;
    }
  }
}
