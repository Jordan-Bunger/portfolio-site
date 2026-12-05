/**
 * Pure-JS Holographic Live Agent State, Palette, Caption & Audio-Modulation Math (P6.4)
 *
 * Zero DOM / Zero Three.js dependencies so every state transition, caption window,
 * 8-aesthetic palette adaptation, and reduced-motion modulation rule is deterministically
 * verifiable in Node (`npm run test:math`).
 */

export const AVATAR_STATES = Object.freeze(['idle', 'listening', 'thinking', 'speaking']);
export const AVATAR_MODES = Object.freeze(['minimized', 'maximized']);

/**
 * Deterministic priority resolution for the avatar's expressive state:
 * thinking > speaking > listening > idle
 */
export function resolveAvatarState({
  isThinking = false,
  isSpeaking = false,
  isListening = false,
} = {}) {
  if (isThinking) return 'thinking';
  if (isSpeaking) return 'speaking';
  if (isListening) return 'listening';
  return 'idle';
}

/**
 * Cleanly strips inline markdown tokens from agent responses before displaying
 * in captions or handing to Web Speech synthesis.
 */
export function sanitizeCaptionText(rawText = '') {
  return String(rawText || '')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits a live caption into `{ before, active, after, full, truncated }` around
 * the active Web Speech `onboundary` character index, keeping a readable rolling
 * window for long responses across both Latin and CJK scripts.
 */
export function segmentCaptionForHighlight(text = '', charIndex = -1, { maxChars = 185 } = {}) {
  const clean = sanitizeCaptionText(text);
  if (!clean) {
    return { before: '', active: '', after: '', full: '', truncated: false };
  }

  const limit = Math.max(40, Math.floor(maxChars || 185));
  const hasBoundary = Number.isFinite(charIndex) && charIndex >= 0 && charIndex < clean.length;

  let windowStart = 0;
  let windowEnd = clean.length;
  let truncatedStart = false;
  let truncatedEnd = false;

  if (clean.length > limit) {
    if (hasBoundary) {
      windowStart = Math.max(0, charIndex - Math.floor(limit * 0.35));
      if (windowStart > 0) {
        const nextSpace = clean.indexOf(' ', windowStart);
        if (nextSpace > windowStart && nextSpace - windowStart < 18) {
          windowStart = nextSpace + 1;
        }
        truncatedStart = windowStart > 0;
      }
      windowEnd = Math.min(clean.length, windowStart + limit);
      if (windowEnd < clean.length) {
        const lastSpace = clean.lastIndexOf(' ', windowEnd);
        if (lastSpace > windowStart + Math.floor(limit * 0.6)) {
          windowEnd = lastSpace;
        }
        truncatedEnd = windowEnd < clean.length;
      }
    } else {
      windowEnd = limit;
      const lastSpace = clean.lastIndexOf(' ', windowEnd);
      if (lastSpace > Math.floor(limit * 0.65)) {
        windowEnd = lastSpace;
      }
      truncatedEnd = windowEnd < clean.length;
    }
  }

  const slice = clean.slice(windowStart, windowEnd);
  const prefix = truncatedStart ? '…' : '';
  const suffix = truncatedEnd ? '…' : '';

  if (!hasBoundary || charIndex < windowStart || charIndex >= windowEnd) {
    return {
      before: `${prefix}${slice}${suffix}`,
      active: '',
      after: '',
      full: clean,
      truncated: truncatedStart || truncatedEnd,
    };
  }

  const relIdx = charIndex - windowStart;
  // Find word/token end (handles both space-delimited Latin and CJK glyphs)
  let tokenEnd = relIdx + 1;
  const firstChar = slice[relIdx];
  const isCjk = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/.test(firstChar);
  if (isCjk) {
    tokenEnd = Math.min(slice.length, relIdx + 2);
  } else {
    while (tokenEnd < slice.length && !/[\s,.;:!?()[\]{}·—–]/.test(slice[tokenEnd])) {
      tokenEnd += 1;
    }
  }

  return {
    before: `${prefix}${slice.slice(0, relIdx)}`,
    active: slice.slice(relIdx, tokenEnd),
    after: `${slice.slice(tokenEnd)}${suffix}`,
    full: clean,
    truncated: truncatedStart || truncatedEnd,
  };
}

/**
 * Decides whether the contextual Holo-Caption card should be shown beside the avatar.
 * - Maximized: always visible inside the expanded stage card.
 * - Minimized: hidden while calm/idle; pops open cleanly during `thinking`, `speaking`,
 *   or a fresh recent caption — while suppressing duplicate text when `tourBannerVisible`
 *   is already presenting the same Persona Tour narration.
 */
export function shouldShowCaptionCard({
  mode = 'minimized',
  state = 'idle',
  captionText = '',
  tourBannerVisible = false,
  captionPinned = false,
  dismissed = false,
} = {}) {
  if (mode === 'maximized') return true;
  if (dismissed) return false;
  if (tourBannerVisible) return false;
  if (state === 'thinking') return true;
  if (state === 'speaking' && sanitizeCaptionText(captionText).length > 0) return true;
  if (captionPinned && sanitizeCaptionText(captionText).length > 0) return true;
  return false;
}

const AESTHETIC_PALETTES = Object.freeze({
  midnight: {
    isLight: false,
    idle: 0x38bdf8,
    listening: 0x34d399,
    thinking: 0xfbbf24,
    speaking: 0x22d3ee,
    secondary: 0x818cf8,
    visor: 0xe0f2fe,
    fillOpacity: 0.24,
    wireOpacity: 0.72,
    scanOpacity: 0.2,
    fresnelPower: 2.1,
    emissiveScale: 1.0,
  },
  'neon-mesh': {
    isLight: false,
    idle: 0x00f5ff,
    listening: 0x00f5a0,
    thinking: 0xffbe0b,
    speaking: 0xff1f7a,
    secondary: 0xff1f7a,
    visor: 0xffffff,
    fillOpacity: 0.22,
    wireOpacity: 0.88,
    scanOpacity: 0.24,
    fresnelPower: 1.9,
    emissiveScale: 1.15,
  },
  'atelier-light': {
    isLight: true,
    idle: 0x0284c7,
    listening: 0x0d9488,
    thinking: 0xb45309,
    speaking: 0xe11d48,
    secondary: 0x0f172a,
    visor: 0x0f172a,
    fillOpacity: 0.28,
    wireOpacity: 0.86,
    scanOpacity: 0.14,
    fresnelPower: 1.5,
    emissiveScale: 0.45,
  },
  'monochrome-noir': {
    isLight: false,
    idle: 0xe2e8f0,
    listening: 0xf8fafc,
    thinking: 0xa1a1aa,
    speaking: 0xffffff,
    secondary: 0x71717a,
    visor: 0xffffff,
    fillOpacity: 0.22,
    wireOpacity: 0.78,
    scanOpacity: 0.18,
    fresnelPower: 2.2,
    emissiveScale: 0.85,
  },
  synthwave: {
    isLight: false,
    idle: 0x00f0ff,
    listening: 0x00f5a0,
    thinking: 0xffbe0b,
    speaking: 0xff2e97,
    secondary: 0xff2e97,
    visor: 0xfff0f8,
    fillOpacity: 0.26,
    wireOpacity: 0.82,
    scanOpacity: 0.24,
    fresnelPower: 1.95,
    emissiveScale: 1.12,
  },
  blueprint: {
    isLight: false,
    idle: 0xeaf6ff,
    listening: 0x7dd3fc,
    thinking: 0xfde68a,
    speaking: 0xffffff,
    secondary: 0x38bdf8,
    visor: 0xffffff,
    fillOpacity: 0.18,
    wireOpacity: 0.92,
    scanOpacity: 0.14,
    fresnelPower: 1.6,
    emissiveScale: 0.65,
  },
  bioluminescent: {
    isLight: false,
    idle: 0x00f5a0,
    listening: 0x2dd4bf,
    thinking: 0xfbbf24,
    speaking: 0x00d9f5,
    secondary: 0x00d9f5,
    visor: 0xecfeff,
    fillOpacity: 0.26,
    wireOpacity: 0.76,
    scanOpacity: 0.2,
    fresnelPower: 2.0,
    emissiveScale: 1.05,
  },
  risograph: {
    isLight: true,
    idle: 0x1d3557,
    listening: 0x2a6f97,
    thinking: 0x9b2226,
    speaking: 0xe63946,
    secondary: 0xe63946,
    visor: 0x1d3557,
    fillOpacity: 0.34,
    wireOpacity: 0.94,
    scanOpacity: 0.16,
    fresnelPower: 1.35,
    emissiveScale: 0.25,
  },
});

export function resolveAvatarAestheticPalette(aestheticId = 'midnight', state = 'idle') {
  const base = AESTHETIC_PALETTES[aestheticId] || AESTHETIC_PALETTES.midnight;
  const normalizedState = AVATAR_STATES.includes(state) ? state : 'idle';
  const primaryHex = base[normalizedState] ?? base.idle;
  const edgeHex = base.isLight
    ? normalizedState === 'speaking'
      ? base.speaking
      : base.secondary
    : primaryHex;
  return {
    aestheticId: AESTHETIC_PALETTES[aestheticId] ? aestheticId : 'midnight',
    state: normalizedState,
    isLight: base.isLight,
    primaryHex,
    secondaryHex: base.secondary,
    edgeHex,
    visorHex: base.visor,
    fillOpacity: base.fillOpacity,
    wireOpacity: base.wireOpacity,
    scanOpacity: base.scanOpacity,
    fresnelPower: base.fresnelPower,
    emissiveScale: base.emissiveScale,
  };
}

/**
 * Pure-JS 60fps audio-reactive & state-driven animation parameters.
 * Strictly respects `reducedMotion` by flattening bobbing, head nods, and high-frequency
 * oscillation to calm, steady luminance/ring indicators.
 */
export function computeAvatarAudioModulation({
  state = 'idle',
  elapsedTime = 0,
  boundaryPulse = 0,
  ambientEnergy = 0,
  reducedMotion = false,
} = {}) {
  const t = Number.isFinite(elapsedTime) ? elapsedTime : 0;
  const pulse = Math.max(0, Math.min(1, Number(boundaryPulse) || 0));
  const amb = Math.max(0, Math.min(1, Number(ambientEnergy) || 0));
  const st = AVATAR_STATES.includes(state) ? state : 'idle';

  if (reducedMotion) {
    const staticEnergy =
      st === 'speaking' ? 0.58 : st === 'thinking' ? 0.44 : st === 'listening' ? 0.3 : 0.12;
    return {
      energy: staticEnergy,
      visorAmp: st === 'speaking' ? 0.35 : st === 'listening' ? 0.14 : 0.04,
      haloSpeed: 0,
      headNod: 0,
      headTilt: st === 'listening' ? -0.05 : 0,
      headYaw: 0,
      bobY: 0,
      pulseScale: 1,
      scanSpeed: 0,
    };
  }

  if (st === 'speaking') {
    const syllableWave =
      0.5 +
      0.3 * Math.sin(t * 14.5) +
      0.2 * Math.sin(t * 23.2 + 0.9) * Math.cos(t * 5.7);
    const energy = Math.max(0.22, Math.min(1, 0.36 + syllableWave * 0.38 + pulse * 0.42 + amb * 0.08));
    return {
      energy,
      visorAmp: Math.min(1, 0.32 + energy * 0.68),
      haloSpeed: 1.15 + energy * 0.85,
      headNod: Math.sin(t * 5.4) * 0.065 * (0.4 + energy),
      headTilt: Math.sin(t * 2.1) * 0.045,
      headYaw: Math.sin(t * 1.6) * 0.18,
      bobY: Math.sin(t * 2.4) * 0.045,
      pulseScale: 1 + energy * 0.055,
      scanSpeed: 1.65,
    };
  }

  if (st === 'thinking') {
    const breath = 0.5 + 0.5 * Math.sin(t * 4.4);
    const energy = 0.34 + breath * 0.36 + amb * 0.08;
    return {
      energy,
      visorAmp: 0.2 + breath * 0.25,
      haloSpeed: 2.35,
      headNod: -0.04 + Math.sin(t * 2.2) * 0.03,
      headTilt: Math.sin(t * 1.7) * 0.09,
      headYaw: Math.sin(t * 1.9) * 0.26,
      bobY: Math.sin(t * 2.8) * 0.055,
      pulseScale: 1 + breath * 0.04,
      scanSpeed: 2.2,
    };
  }

  if (st === 'listening') {
    const shimmer = 0.5 + 0.5 * Math.sin(t * 3.1);
    const energy = 0.26 + shimmer * 0.22 + amb * 0.1;
    return {
      energy,
      visorAmp: 0.16 + shimmer * 0.18,
      haloSpeed: 0.85,
      headNod: -0.065,
      headTilt: 0.055,
      headYaw: Math.sin(t * 0.9) * 0.08,
      bobY: Math.sin(t * 1.9) * 0.035,
      pulseScale: 1 + shimmer * 0.025,
      scanSpeed: 1.1,
    };
  }

  // Idle
  const idleWave = 0.5 + 0.5 * Math.sin(t * 1.6);
  const energy = 0.1 + idleWave * 0.08 + amb * 0.16;
  return {
    energy,
    visorAmp: 0.04 + amb * 0.12,
    haloSpeed: 0.38,
    headNod: Math.sin(t * 1.1) * 0.02,
    headTilt: Math.sin(t * 0.7) * 0.025,
    headYaw: Math.sin(t * 0.65) * 0.16,
    bobY: Math.sin(t * 1.6) * 0.032,
    pulseScale: 1 + idleWave * 0.014,
    scanSpeed: 0.65,
  };
}
