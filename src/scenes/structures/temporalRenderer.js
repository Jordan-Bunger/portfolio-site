/**
 * P8.2 3D Renderer: Live 3D Analog+Digital Clock, Infinite Zoomable Calendar Timeline,
 * 3D Interactive Stopwatch, 3D Countdown Timer & Linear/Radial Interval Algebras
 */

import * as THREE from 'three';
import {
  TEMPORAL_PLUGIN_ID,
  analyzeIntervals,
  formatDurationMs,
  formatZonedClockParts,
  getStopwatchElapsedMs,
  getTimerRemainingMs,
} from '../../math/structures/temporalPlugin.js';

function createDigitalCanvasPlane(width = 3.2, height = 0.72) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // Sub-bloom color multiplier (0.74) keeps luminance safely below UnrealBloomPass threshold (0.85)
  // so digital time/date digits remain razor-sharp with zero glow washout!
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: new THREE.Color(0.74, 0.77, 0.8),
    transparent: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.raycast = () => {};

  const draw = (primary, secondary = '') => {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(6, 11, 24, 0.96)';
    ctx.beginPath();
    ctx.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 18);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#d8e4f2';
    ctx.font = '700 48px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(primary, canvas.width / 2, 58);

    if (secondary) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 23px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillText(secondary, canvas.width / 2, 116);
    }
    tex.needsUpdate = true;
  };

  return { mesh, tex, mat, draw };
}

function makeLabelSprite(text, { color = '#cbd5e1', scale = 0.25 } = {}) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = 'rgba(6, 11, 24, 0.94)';
  ctx.beginPath();
  ctx.roundRect(8, 10, 240, 52, 12);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = '700 26px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text).slice(0, 14), 128, 38);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    color: new THREE.Color(0.76, 0.78, 0.8),
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale * 3.2, scale, 1);
  return { sprite, tex, mat };
}

export const temporalRenderer = {
  structureId: TEMPORAL_PLUGIN_ID,

  buildModel(instance, { scale = 1.0, interactive = true } = {}) {
    const group = new THREE.Group();
    group.scale.setScalar(scale);
    const d = instance?.data || {};
    const disposables = [];
    const hitTargets = [];

    const track = (r) => {
      if (r && typeof r.dispose === 'function') disposables.push(r);
      return r;
    };

    // 1. LIVE 3D ANALOG + DIGITAL CLOCK (Time Zones · 12h/24h · Tick vs Glide)
    if (d.kind === 'live-clock') {
      const clockRoot = new THREE.Group();
      clockRoot.position.y = 0.35;
      group.add(clockRoot);

      // Outer horological bezel + crisp non-blooming analog face
      const bezel = new THREE.Mesh(
        track(new THREE.TorusGeometry(1.42, 0.045, 16, 80)),
        track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.42, metalness: 0.5, roughness: 0.25 }))
      );
      bezel.userData = { isStructureBody: true };
      clockRoot.add(bezel);
      if (interactive) hitTargets.push(bezel);

      const glassDial = new THREE.Mesh(
        track(new THREE.CircleGeometry(1.38, 64)),
        track(new THREE.MeshPhysicalMaterial({ color: 0x070d1d, roughness: 0.2, transparent: true, opacity: 0.72, side: THREE.DoubleSide }))
      );
      glassDial.position.z = -0.04;
      glassDial.userData = { isStructureBody: true };
      clockRoot.add(glassDial);
      if (interactive) hitTargets.push(glassDial);

      // Hour markers + crisp cardinal numerals (12/3/6/9 or 24/6/12/18) calibrated below bloom threshold
      const numMarks = d.hourFormat === '24h' ? 24 : 12;
      for (let i = 0; i < numMarks; i += 1) {
        const a = Math.PI / 2 - (i / numMarks) * Math.PI * 2;
        const isQuarter = i % (numMarks / 4) === 0;
        const mGeo = track(new THREE.BoxGeometry(isQuarter ? 0.06 : 0.03, isQuarter ? 0.16 : 0.09, 0.04));
        const mMat = track(new THREE.MeshStandardMaterial({ color: isQuarter ? 0xd97706 : 0x38bdf8, emissive: isQuarter ? 0xb45309 : 0x0369a1, emissiveIntensity: 0.45 }));
        const mark = new THREE.Mesh(mGeo, mMat);
        mark.position.set(Math.cos(a) * 1.24, Math.sin(a) * 1.24, 0.02);
        mark.rotation.z = a - Math.PI / 2;
        clockRoot.add(mark);

        if (isQuarter) {
          const numText = i === 0 ? String(numMarks) : String(i);
          const sp = makeLabelSprite(numText, { color: '#cbd5e1', scale: 0.19 });
          if (sp) {
            track(sp.tex);
            track(sp.mat);
            sp.sprite.position.set(Math.cos(a) * 0.96, Math.sin(a) * 0.96, 0.05);
            clockRoot.add(sp.sprite);
          }
        }
      }

      // Pivoting Hour, Minute, Second 3D crystal hands (crisp, non-glaring)
      const makeHand = (len, width, color, z) => {
        const pivot = new THREE.Group();
        pivot.position.z = z;
        const mesh = new THREE.Mesh(
          track(new THREE.BoxGeometry(width, len, 0.04)),
          track(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.48, roughness: 0.25 }))
        );
        mesh.position.y = len * 0.44;
        pivot.add(mesh);
        clockRoot.add(pivot);
        return pivot;
      };

      const hourPivot = makeHand(0.74, 0.075, 0xcbd5e1, 0.04);
      const minPivot = makeHand(1.04, 0.05, 0x38bdf8, 0.08);
      const secPivot = makeHand(1.2, 0.024, 0xf43f5e, 0.12);

      const centerPin = new THREE.Mesh(
        track(new THREE.OctahedronGeometry(0.085, 0)),
        track(new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0xb45309, emissiveIntensity: 0.5 }))
      );
      centerPin.position.z = 0.15;
      clockRoot.add(centerPin);

      const digital = createDigitalCanvasPlane(3.4, 0.78);
      if (digital) {
        track(digital.tex);
        track(digital.mat);
        track(digital.mesh.geometry);
        digital.mesh.position.set(0, -1.52, 0.12);
        group.add(digital.mesh);
      }

      let lastTickSec = -1;
      let lastDrawMs = 0;

      return {
        group,
        hitTargets,
        updateVisuals({ params = {}, onTickSound } = {}) {
          const now = Date.now();
          const tz = params?.timeZone || d.timeZone || 'local';
          const hf = params?.hourFormat || d.hourFormat || '12h';
          const motion = params?.clockMotion || d.clockMotion || 'glide';
          const p = formatZonedClockParts(now, { timeZone: tz, hourFormat: hf });

          const fracSec = motion === 'glide' ? p.second + p.ms / 1000 : p.second;
          const fracMin = p.minute + fracSec / 60;
          const hourSpan = hf === '24h' ? 24 : 12;
          const fracHour = (p.hour24 % hourSpan) + fracMin / 60;

          secPivot.rotation.z = -(fracSec / 60) * Math.PI * 2;
          minPivot.rotation.z = -(fracMin / 60) * Math.PI * 2;
          hourPivot.rotation.z = -(fracHour / hourSpan) * Math.PI * 2;

          if (p.second !== lastTickSec) {
            lastTickSec = p.second;
            if (params?.tickAudio) {
              onTickSound?.(p.second % 15 === 0 ? 659.25 : 440);
            }
          }

          if (digital && now - lastDrawMs >= 120) {
            lastDrawMs = now;
            digital.draw(p.digitalTime, p.digitalDate);
          }
        },
        dispose() {
          for (const r of disposables) r.dispose();
        },
      };
    }

    // 2. INFINITE ZOOMABLE CALENDAR TIMELINE (Default: Today / Now + Demarcated Interval!)
    if (d.kind === 'calendar-timeline') {
      const tl = d.timeline;
      const width3D = 5.0;
      const minMs = tl?.minMs ?? Date.now() - 86_400_000;
      const maxMs = tl?.maxMs ?? Date.now() + 86_400_000;
      const spanMs = Math.max(1, maxMs - minMs);
      const toX = (ms) => ((ms - minMs) / spanMs - 0.5) * width3D;

      // Primary timeline beam
      const beam = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.025, 0.025, width3D * 1.05, 10)).rotateZ(Math.PI / 2),
        track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.7 }))
      );
      beam.userData = { isStructureBody: true };
      group.add(beam);
      if (interactive) hitTargets.push(beam);

      // Grouped calendar ticks
      const tickGeo = track(new THREE.BoxGeometry(0.035, 0.28, 0.035));
      const grpGeo = track(new THREE.BoxGeometry(0.055, 0.56, 0.055));
      (tl?.ticks || []).forEach((tk, idx) => {
        const x = toX(tk.tMs);
        const col = tk.isGroupBoundary ? 0xfbbf24 : 0x38bdf8;
        const mat = track(new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: tk.isGroupBoundary ? 1.0 : 0.5 }));
        const mesh = new THREE.Mesh(tk.isGroupBoundary ? grpGeo : tickGeo, mat);
        mesh.position.set(x, 0, 0);
        mesh.userData = { isStructureBody: true };
        group.add(mesh);
        if (interactive) hitTargets.push(mesh);

        if (idx % 2 === 0 || tk.isGroupBoundary) {
          const sp = makeLabelSprite(tk.label, { color: tk.isGroupBoundary ? '#fde68a' : '#cbd5e1', scale: 0.23 });
          if (sp) {
            track(sp.tex);
            track(sp.mat);
            sp.sprite.position.set(x, -0.44, 0);
            group.add(sp.sprite);
          }
        }
        if (tk.isGroupBoundary) {
          const gsp = makeLabelSprite(tk.groupKey, { color: '#fbbf24', scale: 0.24 });
          if (gsp) {
            track(gsp.tex);
            track(gsp.mat);
            gsp.sprite.position.set(x, 0.58, 0);
            group.add(gsp.sprite);
          }
        }
      });

      // Glowing NOW beacon
      let nowBeacon = null;
      if (d.nowMs >= minMs && d.nowMs <= maxMs) {
        const nx = toX(d.nowMs);
        nowBeacon = new THREE.Mesh(
          track(new THREE.OctahedronGeometry(0.16, 0)),
          track(new THREE.MeshStandardMaterial({ color: 0xff2a5f, emissive: 0xff2a5f, emissiveIntensity: 1.3 }))
        );
        nowBeacon.position.set(nx, 0.25, 0.12);
        group.add(nowBeacon);
      }

      // Demarcated Time Interval Bracket Bar
      if (d.demarcation) {
        const x0 = THREE.MathUtils.clamp(toX(d.demarcation.startMs), -width3D * 0.5, width3D * 0.5);
        const x1 = THREE.MathUtils.clamp(toX(d.demarcation.endMs), -width3D * 0.5, width3D * 0.5);
        const w = Math.max(0.18, Math.abs(x1 - x0));
        const bar = new THREE.Mesh(
          track(new THREE.BoxGeometry(w, 0.22, 0.34)),
          track(new THREE.MeshPhysicalMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.65, transparent: true, opacity: 0.72 }))
        );
        bar.position.set((x0 + x1) * 0.5, 0.92, 0);
        bar.userData = { isStructureBody: true };
        group.add(bar);
        if (interactive) hitTargets.push(bar);
      }

      return {
        group,
        hitTargets,
        updateVisuals({ elapsedTime = 0 } = {}) {
          if (nowBeacon) {
            nowBeacon.rotation.y = elapsedTime * 1.4;
            nowBeacon.scale.setScalar(1 + Math.sin(elapsedTime * 3.5) * 0.12);
          }
        },
        dispose() {
          for (const r of disposables) r.dispose();
        },
      };
    }

    // 3. 3D INTERACTIVE AUDIOVISUAL STOPWATCH
    if (d.kind === 'stopwatch') {
      const dialRoot = new THREE.Group();
      dialRoot.position.y = 0.35;
      group.add(dialRoot);

      const outer = new THREE.Mesh(
        track(new THREE.TorusGeometry(1.38, 0.04, 16, 72)),
        track(new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.65 }))
      );
      outer.userData = { isStructureBody: true };
      dialRoot.add(outer);
      if (interactive) hitTargets.push(outer);

      const handPivot = new THREE.Group();
      const hand = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.042, 1.24, 0.04)),
        track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.2 }))
      );
      hand.position.y = 0.55;
      handPivot.add(hand);
      dialRoot.add(handPivot);

      // Orbital lap crystals around the perimeter!
      const lapGeo = track(new THREE.OctahedronGeometry(0.11, 0));
      const lapMat = track(new THREE.MeshStandardMaterial({ color: 0xff2a5f, emissive: 0xff2a5f, emissiveIntensity: 1.1 }));
      (d.chrono?.swLaps || []).forEach((lapMs) => {
        const a = Math.PI / 2 - (((lapMs / 1000) % 60) / 60) * Math.PI * 2;
        const m = new THREE.Mesh(lapGeo, lapMat);
        m.position.set(Math.cos(a) * 1.38, Math.sin(a) * 1.38, 0.12);
        dialRoot.add(m);
      });

      const digital = createDigitalCanvasPlane(3.2, 0.74);
      if (digital) {
        track(digital.tex);
        track(digital.mat);
        track(digital.mesh.geometry);
        digital.mesh.position.set(0, -1.48, 0.1);
        group.add(digital.mesh);
      }

      let lastDraw = 0;
      return {
        group,
        hitTargets,
        updateVisuals() {
          const ms = getStopwatchElapsedMs();
          handPivot.rotation.z = -(((ms / 1000) % 60) / 60) * Math.PI * 2;
          const now = Date.now();
          if (digital && now - lastDraw >= 60) {
            lastDraw = now;
            digital.draw(formatDurationMs(ms), `STOPWATCH · ${(d.chrono?.swLaps || []).length} LAPS`);
          }
        },
        dispose() {
          for (const r of disposables) r.dispose();
        },
      };
    }

    // 4. 3D INTERACTIVE AUDIOVISUAL COUNTDOWN TIMER
    if (d.kind === 'timer') {
      const timerRoot = new THREE.Group();
      timerRoot.position.y = 0.35;
      group.add(timerRoot);

      const bgRing = new THREE.Mesh(
        track(new THREE.TorusGeometry(1.35, 0.032, 12, 72)),
        track(new THREE.MeshBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.65 }))
      );
      bgRing.userData = { isStructureBody: true };
      timerRoot.add(bgRing);
      if (interactive) hitTargets.push(bgRing);

      // Draining crystal core & sweeping countdown needle
      const coreMat = track(
        new THREE.MeshPhysicalMaterial({
          color: 0xfbbf24,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.75,
          roughness: 0.2,
          transparent: true,
          opacity: 0.75,
        })
      );
      const core = new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.62, 1)), coreMat);
      core.userData = { isStructureBody: true };
      timerRoot.add(core);
      if (interactive) hitTargets.push(core);

      const needlePivot = new THREE.Group();
      const needle = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.045, 1.24, 0.04)),
        track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.2 }))
      );
      needle.position.y = 0.56;
      needlePivot.add(needle);
      timerRoot.add(needlePivot);

      const digital = createDigitalCanvasPlane(3.2, 0.74);
      if (digital) {
        track(digital.tex);
        track(digital.mat);
        track(digital.mesh.geometry);
        digital.mesh.position.set(0, -1.48, 0.1);
        group.add(digital.mesh);
      }

      let firedComplete = false;
      let lastDraw = 0;

      return {
        group,
        hitTargets,
        updateVisuals({ elapsedTime = 0, onTimerComplete } = {}) {
          const total = Math.max(1000, d.chrono?.tmDurationMs || 60_000);
          const rem = getTimerRemainingMs();
          const frac = rem / total;
          needlePivot.rotation.z = -(1 - frac) * Math.PI * 2;
          core.scale.setScalar(0.28 + frac * 0.78);
          core.rotation.y = elapsedTime * 0.65;

          if (rem === 0 && d.chrono?.tmCompleted && !firedComplete) {
            firedComplete = true;
            onTimerComplete?.();
          } else if (rem > 0) {
            firedComplete = false;
          }

          const now = Date.now();
          if (digital && now - lastDraw >= 60) {
            lastDraw = now;
            digital.draw(formatDurationMs(rem), rem === 0 ? 'TIMER COMPLETE!' : `COUNTDOWN · ${Math.round(frac * 100)}%`);
          }
        },
        dispose() {
          for (const r of disposables) r.dispose();
        },
      };
    }

    // 5. ALLEN INTERVAL ALGEBRA — RADIAL CHORD WHEEL OR LINEAR GANTT
    const analysis = d.analysis || analyzeIntervals([]);
    const intervals = analysis.intervals || [];
    const span = Math.max(1, analysis.totalSpan || 1);
    const minT = analysis.minStart || 0;
    const barItems = [];

    if (d.geometryMode === 'radial') {
      intervals.forEach((iv, idx) => {
        const radius = 0.58 + idx * 0.28;
        const a0 = ((iv.start - minT) / span) * Math.PI * 2;
        const a1 = ((iv.end - minT) / span) * Math.PI * 2;
        const arcLen = Math.max(0.18, a1 - a0);
        const col = new THREE.Color().setHSL((0.12 + idx * 0.16) % 1, 0.85, 0.58);
        const mat = track(new THREE.MeshStandardMaterial({ color: col, emissive: col.clone(), emissiveIntensity: 0.55, roughness: 0.22 }));
        const arc = new THREE.Mesh(track(new THREE.TorusGeometry(radius, 0.065, 12, 48, arcLen)), mat);
        arc.rotation.z = Math.PI / 2 - a1;
        arc.position.z = (idx - intervals.length * 0.5) * 0.12;
        arc.userData = { isStructureBody: true, label: iv.label };
        group.add(arc);
        if (interactive) hitTargets.push(arc);
        barItems.push({ index: idx, mesh: arc, mat });
      });

      return {
        group,
        hitTargets,
        updateVisuals({ activeVertices = [], pulseEnergy = 0 } = {}) {
          const activeSet = new Set(activeVertices || []);
          for (const item of barItems) {
            const lit = activeSet.has(item.index);
            item.mat.emissiveIntensity = lit ? 1.6 : 0.5 + pulseEnergy * 0.3;
          }
        },
        dispose() {
          for (const r of disposables) r.dispose();
        },
      };
    }

    // Linear 3D Gantt + Laser Playhead
    const width3D = 4.2;
    const n = Math.max(1, intervals.length);
    const toX = (t) => ((t - minT) / span - 0.5) * width3D;

    const axisLine = new THREE.Line(
      track(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-width3D * 0.52, -1.45, 0), new THREE.Vector3(width3D * 0.52, -1.45, 0)])),
      track(new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.7 }))
    );
    axisLine.raycast = () => {};
    group.add(axisLine);

    intervals.forEach((iv, idx) => {
      const x0 = toX(iv.start);
      const x1 = toX(iv.end);
      const w = Math.max(0.14, x1 - x0);
      const y = ((n - 1) * 0.5 - idx) * Math.min(0.48, 2.4 / Math.max(1, n));
      const col = new THREE.Color().setHSL((0.12 + idx * 0.14) % 1, 0.85, 0.58);
      const mat = track(new THREE.MeshPhysicalMaterial({ color: col, emissive: col.clone(), emissiveIntensity: 0.44, roughness: 0.2, transparent: true, opacity: 0.84 }));
      const geo = track(new THREE.BoxGeometry(w, 0.24, 0.32));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((x0 + x1) * 0.5, y, 0);
      mesh.userData = { isStructureBody: true, label: iv.label };
      group.add(mesh);
      if (interactive) hitTargets.push(mesh);
      barItems.push({ index: idx, mesh, mat });
    });

    const playheadMat = track(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }));
    const playhead = new THREE.Mesh(track(new THREE.PlaneGeometry(0.06, 2.8)), playheadMat);
    playhead.position.set(-width3D * 0.5, 0, 0.28);
    playhead.raycast = () => {};
    group.add(playhead);

    const sliceMidXs = (analysis.slices || []).map((sl) => toX((sl.start + sl.end) * 0.5));
    const tmpScale = new THREE.Vector3();

    return {
      group,
      hitTargets,
      updateVisuals({ elapsedTime = 0, activeRow = -1, activeVertices = [], pulseEnergy = 0 } = {}) {
        const activeSet = new Set(activeVertices || []);
        const targetX =
          activeRow >= 0 && sliceMidXs[activeRow] !== undefined
            ? sliceMidXs[activeRow]
            : Math.sin(elapsedTime * 0.55) * (width3D * 0.45);
        playhead.position.x += (targetX - playhead.position.x) * 0.16;
        playheadMat.opacity = activeRow >= 0 ? 0.62 : 0.25;

        for (const item of barItems) {
          const lit = activeSet.has(item.index);
          tmpScale.set(1, lit ? 1.28 : 1.0, lit ? 1.35 : 1.0);
          item.mesh.scale.lerp(tmpScale, 0.2);
          item.mat.emissiveIntensity = lit ? 1.45 : 0.4 + pulseEnergy * 0.28;
        }
      },
      dispose() {
        for (const r of disposables) r.dispose();
      },
    };
  },
};
