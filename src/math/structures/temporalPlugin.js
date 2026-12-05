/**
 * P8.2 Structure Plugin: Live 3D Interactive Clock, Infinite Zoomable Calendar Timeline,
 * 3D Stopwatch, 3D Countdown Timer & Allen Interval Algebra Structures
 * (Pure JS — zero DOM / Three.js / Web Audio dependencies)
 */

import { normalizeSoundproofSpec } from '../structureRegistry.js';

export const TEMPORAL_PLUGIN_ID = 'temporal';

export const TIME_ZONES = Object.freeze([
  { value: 'local', label: 'Local System Time' },
  { value: 'UTC', label: 'UTC (Coordinated Universal)' },
  { value: 'America/New_York', label: 'America/New_York (ET)' },
  { value: 'America/Chicago', label: 'America/Chicago (CT)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PT)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'Europe/Berlin', label: 'Europe/Berlin (CET)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (JST)' },
  { value: 'Asia/Seoul', label: 'Asia/Seoul (KST)' },
  { value: 'Asia/Shanghai', label: 'Asia/Shanghai (CST)' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney (AEST)' },
]);

export const CALENDAR_SCALES = Object.freeze([
  { id: 'seconds', label: 'Seconds (grouped by Minute)', stepMs: 1000, groupLabel: 'Minutes' },
  { id: 'minutes', label: 'Minutes (grouped by Hour)', stepMs: 60_000, groupLabel: 'Hours' },
  { id: 'hours', label: 'Hours (grouped by Day)', stepMs: 3_600_000, groupLabel: 'Days' },
  { id: 'days', label: 'Days / Weekdays (grouped by Month)', stepMs: 86_400_000, groupLabel: 'Months' },
  { id: 'months', label: 'Months (grouped by Year)', stepMs: 30.4375 * 86_400_000, groupLabel: 'Years' },
  { id: 'years', label: 'Years (grouped by Decade)', stepMs: 365.25 * 86_400_000, groupLabel: 'Decades' },
]);

/**
 * Formats an exact timestamp into structured Year / Month / Day / Weekday / Hour / Minute / Second / Meridiem / TZ.
 */
export function formatZonedClockParts(dateMs = Date.now(), { timeZone = 'local', hourFormat = '12h' } = {}) {
  const d = new Date(dateMs);
  const resolvedTz =
    timeZone && timeZone !== 'local'
      ? timeZone
      : Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const hour12 = hourFormat !== '24h';

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: resolvedTz,
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12,
      timeZoneName: 'short',
    }).formatToParts(d);

    const get = (t) => parts.find((p) => p.type === t)?.value || '';
    // Also grab numeric 24h hour for analog hand calculation
    const h24Parts = new Intl.DateTimeFormat('en-US', {
      timeZone: resolvedTz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(d);
    const h24 = Number(h24Parts.find((p) => p.type === 'hour')?.value || 0);
    const min = Number(h24Parts.find((p) => p.type === 'minute')?.value || 0);
    const sec = Number(h24Parts.find((p) => p.type === 'second')?.value || 0);
    const ms = d.getMilliseconds();

    const meridiem = hour12 ? get('dayPeriod') || (h24 >= 12 ? 'PM' : 'AM') : '24H';
    const year = get('year');
    const month = get('month');
    const day = get('day');
    const weekday = get('weekday');
    const hourStr = get('hour');
    const minStr = get('minute');
    const secStr = get('second');
    const tzShort = get('timeZoneName') || resolvedTz;

    return {
      year,
      month,
      day,
      weekday,
      hourStr,
      minStr,
      secStr,
      meridiem,
      timeZone: resolvedTz,
      tzShort,
      hour24: h24,
      minute: min,
      second: sec,
      ms,
      digitalTime: hour12
        ? `${hourStr}:${minStr}:${secStr} ${meridiem}`
        : `${String(h24).padStart(2, '0')}:${minStr}:${secStr}`,
      digitalDate: `${weekday}, ${month} ${day}, ${year} · ${tzShort}`,
    };
  } catch {
    return {
      year: String(d.getUTCFullYear()),
      month: String(d.getUTCMonth() + 1).padStart(2, '0'),
      day: String(d.getUTCDate()).padStart(2, '0'),
      weekday: 'UTC',
      hourStr: String(d.getUTCHours()).padStart(2, '0'),
      minStr: String(d.getUTCMinutes()).padStart(2, '0'),
      secStr: String(d.getUTCSeconds()).padStart(2, '0'),
      meridiem: hour12 ? (d.getUTCHours() >= 12 ? 'PM' : 'AM') : '24H',
      timeZone: 'UTC',
      tzShort: 'UTC',
      hour24: d.getUTCHours(),
      minute: d.getUTCMinutes(),
      second: d.getUTCSeconds(),
      ms: d.getMilliseconds(),
      digitalTime: d.toISOString().slice(11, 19),
      digitalDate: d.toISOString().slice(0, 10),
    };
  }
}

/**
 * Generates visible multi-scale calendar timeline ticks around `centerMs` for a given `timeScale`.
 */
export function buildCalendarTimelineTicks(centerMs = Date.now(), scaleId = 'days') {
  const scale = CALENDAR_SCALES.find((s) => s.id === scaleId) || CALENDAR_SCALES[3];
  const halfTicks = 6;
  const ticks = [];
  const base = Math.floor(centerMs / scale.stepMs) * scale.stepMs;

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  for (let i = -halfTicks; i <= halfTicks; i += 1) {
    const tMs = base + i * scale.stepMs;
    const d = new Date(tMs);
    let label = '';
    let groupKey = '';
    let isGroupBoundary = false;

    if (scale.id === 'seconds') {
      label = `:${String(d.getSeconds()).padStart(2, '0')}s`;
      groupKey = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      isGroupBoundary = d.getSeconds() === 0;
    } else if (scale.id === 'minutes') {
      label = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      groupKey = `${String(d.getHours()).padStart(2, '0')}:00`;
      isGroupBoundary = d.getMinutes() === 0;
    } else if (scale.id === 'hours') {
      label = `${String(d.getHours()).padStart(2, '0')}:00`;
      groupKey = `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()}`;
      isGroupBoundary = d.getHours() === 0;
    } else if (scale.id === 'days') {
      label = `${DAYS[d.getDay()]} ${d.getDate()}`;
      groupKey = `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
      isGroupBoundary = d.getDate() === 1 || d.getDay() === 0;
    } else if (scale.id === 'months') {
      label = `${MONTHS[d.getMonth()]} '${String(d.getFullYear()).slice(-2)}`;
      groupKey = String(d.getFullYear());
      isGroupBoundary = d.getMonth() === 0;
    } else {
      label = String(d.getFullYear());
      groupKey = `${Math.floor(d.getFullYear() / 10) * 10}s`;
      isGroupBoundary = d.getFullYear() % 10 === 0;
    }

    ticks.push({ index: i + halfTicks, tMs, label, groupKey, isGroupBoundary });
  }

  return {
    scale,
    centerMs,
    minMs: ticks[0].tMs,
    maxMs: ticks[ticks.length - 1].tMs,
    ticks,
  };
}

export function formatDurationMs(ms) {
  const abs = Math.max(0, Math.round(ms));
  const cs = Math.floor((abs % 1000) / 10);
  const totalSec = Math.floor(abs / 1000);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60) % 60;
  const hrs = Math.floor(totalSec / 3600);
  const mm = String(min).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  const cc = String(cs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}.${cc}` : `${mm}:${ss}.${cc}`;
}

export function classifyAllenRelation(a, b) {
  if (a.start === b.start && a.end === b.end) return 'equals';
  if (a.end < b.start) return 'before';
  if (a.end === b.start) return 'meets';
  if (b.end < a.start) return 'after';
  if (b.end === a.start) return 'met-by';
  if (a.start < b.start && a.end > b.start && a.end < b.end) return 'overlaps';
  if (b.start < a.start && b.end > a.start && b.end < a.end) return 'overlapped-by';
  if (a.start === b.start && a.end < b.end) return 'starts';
  if (a.start === b.start && a.end > b.end) return 'started-by';
  if (a.end === b.end && a.start > b.start) return 'finishes';
  if (a.end === b.end && a.start < b.start) return 'finished-by';
  if (a.start > b.start && a.end < b.end) return 'during';
  return 'contains';
}

export function analyzeIntervals(intervals = []) {
  const clean = intervals
    .map((iv, idx) => ({
      id: iv.id || `t${idx + 1}`,
      label: iv.label || `Task ${idx + 1}`,
      start: Number(iv.start) || 0,
      end: Math.max((Number(iv.start) || 0) + 0.5, Number(iv.end) || 1),
      track: iv.track ?? idx,
    }))
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const ticks = [...new Set(clean.flatMap((iv) => [iv.start, iv.end]))].sort((a, b) => a - b);
  const slices = [];
  let peakConcurrency = 0;

  for (let i = 0; i < ticks.length - 1; i += 1) {
    const t0 = ticks[i];
    const t1 = ticks[i + 1];
    const mid = (t0 + t1) * 0.5;
    const activeIndices = [];
    clean.forEach((iv, idx) => {
      if (iv.start <= mid && mid <= iv.end) activeIndices.push(idx);
    });
    if (activeIndices.length > peakConcurrency) peakConcurrency = activeIndices.length;
    slices.push({ index: i, start: t0, end: t1, duration: t1 - t0, activeIndices });
  }

  const allenCounts = {};
  let overlapPairs = 0;
  for (let i = 0; i < clean.length; i += 1) {
    for (let j = i + 1; j < clean.length; j += 1) {
      const rel = classifyAllenRelation(clean[i], clean[j]);
      allenCounts[rel] = (allenCounts[rel] || 0) + 1;
      if (!['before', 'after', 'meets', 'met-by'].includes(rel)) overlapPairs += 1;
    }
  }

  return {
    intervals: clean,
    minStart: ticks[0] ?? 0,
    maxEnd: ticks[ticks.length - 1] ?? 1,
    totalSpan: (ticks[ticks.length - 1] ?? 1) - (ticks[0] ?? 0),
    slices,
    peakConcurrency,
    overlapPairs,
    allenCounts,
  };
}

// Live mutable runtime state for interactive Stopwatch & Timer sessions
const LIVE_CHRONO = {
  swRunning: false,
  swStartPerfMs: 0,
  swAccumMs: 0,
  swLaps: [],

  tmRunning: false,
  tmDurationMs: 60_000,
  tmStartPerfMs: 0,
  tmRemainingMs: 60_000,
  tmCompleted: false,
};

export function getStopwatchElapsedMs() {
  if (!LIVE_CHRONO.swRunning) return LIVE_CHRONO.swAccumMs;
  return LIVE_CHRONO.swAccumMs + Math.max(0, Date.now() - LIVE_CHRONO.swStartPerfMs);
}

export function getTimerRemainingMs() {
  if (!LIVE_CHRONO.tmRunning) return LIVE_CHRONO.tmRemainingMs;
  const elapsed = Math.max(0, Date.now() - LIVE_CHRONO.tmStartPerfMs);
  const rem = Math.max(0, LIVE_CHRONO.tmRemainingMs - elapsed);
  if (rem === 0) {
    LIVE_CHRONO.tmRunning = false;
    LIVE_CHRONO.tmRemainingMs = 0;
    LIVE_CHRONO.tmCompleted = true;
  }
  return rem;
}

const PRESETS = [
  { id: 'live-clock', name: '⏱ Live 3D Analog + Digital Clock (Time Zones · 12h/24h)', description: 'Real-time ticking or smoothly gliding 3D clock with adjustable time zones, AM/PM vs 24h & full calendar date.', tags: ['clock', 'live', 'analog', 'digital', 'timezone', 'watch'] },
  { id: 'calendar-timeline', name: '📅 Infinite Zoomable Calendar Timeline (Default: Now)', description: 'Zoom seamlessly across Seconds, Minutes, Hours, Days/Weekdays, Months & Years and demarcate any time interval.', tags: ['calendar', 'timeline', 'zoom', 'infinite', 'interval', 'date'] },
  { id: 'stopwatch-3d', name: '⏲ 3D Interactive Audiovisual Stopwatch (Start · Lap · Reset)', description: 'Precision chrono dial with orbital 3D lap crystals and acoustic lap chimes.', tags: ['stopwatch', 'chrono', 'lap', 'interactive'] },
  { id: 'timer-3d', name: '⏳ 3D Interactive Audiovisual Countdown Timer', description: 'Draining 3D luminous countdown arc with quick presets (10s · 30s · 1m · 5m · 25m) & completion chord.', tags: ['timer', 'countdown', 'pomodoro', 'interactive'] },
  { id: 'allen-intervals', name: 'Allen Interval Algebra Schedule (Linear / Radial Wheel)', description: 'Overlapping temporal intervals with exact Allen relations & legato sweep-line polyphony.', tags: ['intervals', 'allen', 'temporal', 'schedule', 'wheel'] },
  { id: 'pipeline-latency-trace', name: 'Distributed Trace Spans (Kafka → BigQuery)', description: 'Nested parent/child latency spans modeled as an exact containment & overlap interval graph.', tags: ['trace', 'spans', 'distributed', 'intervals'] },
  { id: 'musical-polyrhythm', name: 'Polyrhythmic Temporal Lattice (3 : 4 : 5 : 7)', description: 'Cross-rhythmic Euclidean & polyrhythmic time cycles rendered as concentric or linear spans.', tags: ['polyrhythm', 'music', 'cycles', 'intervals'] },
  { id: 'planetary-orbits', name: 'Synodic Planetary Calendar (Mercury · Venus · Earth · Mars)', description: 'Inner solar system orbital periods in Earth-day interval harmonies.', tags: ['astronomy', 'orbits', 'calendar', 'cycles'] },
];

function buildInstance(presetId, params = {}) {
  const geomMode = params?.geometryMode === 'radial' ? 'radial' : 'linear';

  if (presetId === 'live-clock') {
    const timeZone = params?.timeZone || 'local';
    const hourFormat = params?.hourFormat === '24h' ? '24h' : '12h';
    const clockMotion = params?.clockMotion === 'glide' ? 'glide' : 'tick';
    const tickAudio = Boolean(params?.tickAudio);
    const snapshot = formatZonedClockParts(Date.now(), { timeZone, hourFormat });
    return {
      id: 'live-clock',
      structureId: TEMPORAL_PLUGIN_ID,
      presetId: 'live-clock',
      name: `Live 3D Clock (${snapshot.tzShort})`,
      source: 'preset',
      data: {
        kind: 'live-clock',
        timeZone,
        hourFormat,
        clockMotion,
        tickAudio,
        snapshot,
        analysis: analyzeIntervals([
          { label: 'Year', start: 0, end: 12 },
          { label: 'Month', start: 0, end: 4 },
          { label: 'Day', start: 2, end: 8 },
          { label: 'Hour', start: 4, end: 10 },
        ]),
      },
    };
  }

  if (presetId === 'calendar-timeline') {
    const timeScale = params?.timeScale || 'days';
    const panSteps = Number(params?.panSteps) || 0;
    const scaleObj = CALENDAR_SCALES.find((s) => s.id === timeScale) || CALENDAR_SCALES[3];
    const nowMs = Date.now();
    const centerMs = nowMs + panSteps * scaleObj.stepMs;
    const timeline = buildCalendarTimelineTicks(centerMs, timeScale);
    const markDurUnits = Math.max(0.5, Number(params?.markDurationSteps) || 2);
    const markStartMs = Number(params?.markStartMs) || nowMs;
    const markEndMs = Number(params?.markEndMs) || markStartMs + markDurUnits * scaleObj.stepMs;

    return {
      id: `calendar-timeline-${timeScale}`,
      structureId: TEMPORAL_PLUGIN_ID,
      presetId: 'calendar-timeline',
      name: `Calendar Timeline · ${scaleObj.label.split(' ')[0]}`,
      source: 'preset',
      data: {
        kind: 'calendar-timeline',
        timeScale,
        nowMs,
        centerMs,
        timeline,
        demarcation: {
          startMs: Math.min(markStartMs, markEndMs),
          endMs: Math.max(markStartMs, markEndMs),
          durationMs: Math.abs(markEndMs - markStartMs),
        },
        analysis: analyzeIntervals([
          { label: 'Demarcated Span', start: 0, end: markDurUnits },
          { label: 'Current Window', start: 0, end: 6 },
        ]),
      },
    };
  }

  if (presetId === 'stopwatch-3d') {
    return {
      id: 'stopwatch-3d',
      structureId: TEMPORAL_PLUGIN_ID,
      presetId: 'stopwatch-3d',
      name: '3D Interactive Stopwatch',
      source: 'preset',
      data: {
        kind: 'stopwatch',
        chrono: LIVE_CHRONO,
        analysis: analyzeIntervals(
          LIVE_CHRONO.swLaps.length > 0
            ? LIVE_CHRONO.swLaps.map((ms, i) => ({ label: `Lap ${i + 1}`, start: i === 0 ? 0 : LIVE_CHRONO.swLaps[i - 1] / 1000, end: Math.max(0.5, ms / 1000) }))
            : [{ label: 'Chrono Dial', start: 0, end: 60 }]
        ),
      },
    };
  }

  if (presetId === 'timer-3d') {
    return {
      id: 'timer-3d',
      structureId: TEMPORAL_PLUGIN_ID,
      presetId: 'timer-3d',
      name: `3D Countdown Timer (${Math.round(LIVE_CHRONO.tmDurationMs / 1000)}s)`,
      source: 'preset',
      data: {
        kind: 'timer',
        chrono: LIVE_CHRONO,
        analysis: analyzeIntervals([{ label: 'Countdown', start: 0, end: Math.max(1, LIVE_CHRONO.tmDurationMs / 1000) }]),
      },
    };
  }

  if (presetId === 'pipeline-latency-trace') {
    const intervals = [
      { id: 'sp-req', label: 'POST /chat [0..10]', start: 0, end: 10, track: 0 },
      { id: 'sp-guard', label: 'sqlglot AST [1..3]', start: 1, end: 3, track: 1 },
      { id: 'sp-bq', label: 'BigQuery [3..7]', start: 3, end: 7, track: 2 },
      { id: 'sp-llm', label: 'Gemini Stream [5..9]', start: 5, end: 9, track: 3 },
      { id: 'sp-tts', label: 'Web Speech [7..10]', start: 7, end: 10, track: 4 },
    ];
    return {
      id: 'pipeline-latency-trace',
      structureId: TEMPORAL_PLUGIN_ID,
      presetId: 'pipeline-latency-trace',
      name: 'Distributed Trace Spans (5 Nested)',
      source: 'preset',
      data: { kind: 'intervals', geometryMode: geomMode, analysis: analyzeIntervals(intervals) },
    };
  }

  if (presetId === 'musical-polyrhythm') {
    const intervals = [
      { label: '3-Pulse A', start: 0, end: 4, track: 0 },
      { label: '3-Pulse B', start: 4, end: 8, track: 0 },
      { label: '3-Pulse C', start: 8, end: 12, track: 0 },
      { label: '4-Pulse A', start: 0, end: 3, track: 1 },
      { label: '4-Pulse B', start: 3, end: 6, track: 1 },
      { label: '4-Pulse C', start: 6, end: 9, track: 1 },
      { label: '4-Pulse D', start: 9, end: 12, track: 1 },
      { label: '5-Arc', start: 2, end: 10, track: 2 },
    ];
    return {
      id: 'musical-polyrhythm',
      structureId: TEMPORAL_PLUGIN_ID,
      presetId: 'musical-polyrhythm',
      name: 'Polyrhythmic Lattice (3:4:5)',
      source: 'preset',
      data: { kind: 'intervals', geometryMode: geomMode, analysis: analyzeIntervals(intervals) },
    };
  }

  if (presetId === 'planetary-orbits') {
    const intervals = [
      { label: 'Mercury (88d)', start: 0, end: 8.8, track: 0 },
      { label: 'Venus (225d)', start: 0, end: 22.5, track: 1 },
      { label: 'Earth (365d)', start: 0, end: 36.5, track: 2 },
      { label: 'Mars (687d)', start: 0, end: 68.7, track: 3 },
      { label: 'Synodic Window', start: 12, end: 38, track: 4 },
    ];
    return {
      id: 'planetary-orbits',
      structureId: TEMPORAL_PLUGIN_ID,
      presetId: 'planetary-orbits',
      name: 'Synodic Planetary Calendar',
      source: 'preset',
      data: { kind: 'intervals', geometryMode: 'radial', analysis: analyzeIntervals(intervals) },
    };
  }

  // Default Allen Intervals
  const intervals = [
    { id: 'iv-ingest', label: 'Ingest [0..4]', start: 0, end: 4, track: 0 },
    { id: 'iv-validate', label: 'Validate [1..3]', start: 1, end: 3, track: 1 },
    { id: 'iv-stream', label: 'Kafka [2..6]', start: 2, end: 6, track: 2 },
    { id: 'iv-enrich', label: 'Enrich [4..8]', start: 4, end: 8, track: 3 },
    { id: 'iv-olap', label: 'BigQuery [6..9]', start: 6, end: 9, track: 4 },
  ];
  return {
    id: 'allen-intervals',
    structureId: TEMPORAL_PLUGIN_ID,
    presetId: 'allen-intervals',
    name: 'Allen Interval Algebra (5 Spans)',
    source: 'preset',
    data: { kind: 'intervals', geometryMode: geomMode, analysis: analyzeIntervals(intervals) },
  };
}

export const temporalPlugin = {
  id: TEMPORAL_PLUGIN_ID,
  name: 'Dates, Clocks & Intervals',
  shortName: 'Time & Intervals',
  category: 'numbers-orders',
  version: '2.0.0',
  status: 'live',
  accent: '#fbbf24',
  symbol: '⏱',
  summary:
    'Live 3D Analog+Digital Clock (time zones · 12h/24h · tick/glide), Infinite Zoomable Calendar Timeline (default Now + interval demarcation), 3D Stopwatch, 3D Countdown Timer & Allen Interval Algebras.',
  presets: PRESETS,
  paramSchema: [
    { id: 'timeZone', label: 'Time Zone', type: 'select', defaultValue: 'local', options: TIME_ZONES },
    { id: 'hourFormat', label: 'Clock Format', type: 'select', defaultValue: '12h', options: [{ value: '12h', label: '12-Hour (AM / PM)' }, { value: '24h', label: '24-Hour (Military)' }] },
    { id: 'clockMotion', label: 'Hand Motion', type: 'select', defaultValue: 'glide', options: [{ value: 'glide', label: 'Ambient Glide (Smooth 60fps)' }, { value: 'tick', label: 'Quartz Tick (1 Hz Step)' }] },
    { id: 'tickAudio', label: 'Audible 1 Hz Tick Chime', type: 'toggle', defaultValue: false },
    { id: 'timeScale', label: 'Calendar Zoom Scale', type: 'select', defaultValue: 'days', options: CALENDAR_SCALES.map((s) => ({ value: s.id, label: s.label })) },
    { id: 'panSteps', label: 'Pan Earlier / Later', type: 'range', min: -12, max: 12, step: 1, defaultValue: 0 },
    { id: 'markDurationSteps', label: 'Demarcated Interval Width (Units)', type: 'range', min: 1, max: 10, step: 1, defaultValue: 3 },
    { id: 'geometryMode', label: 'Interval Geometry', type: 'select', defaultValue: 'linear', options: [{ value: 'linear', label: '3D Linear Gantt + Laser Playhead' }, { value: 'radial', label: '3D Circular Chord Wheel' }] },
  ],
  exportFormats: [
    { id: 'suite-json', label: 'Suite JSON (v1)', ext: 'json', mime: 'application/json' },
    { id: 'csv', label: 'Intervals CSV', ext: 'csv', mime: 'text/csv' },
    { id: 'adjacency-csv', label: 'Interval Graph Adjacency CSV', ext: 'csv', mime: 'text/csv' },
  ],
  importFormats: ['CSV (label,start,end)', 'Suite JSON v1'],

  getParamSchema(instance) {
    const kind = instance?.data?.kind || 'live-clock';
    if (kind === 'live-clock') {
      return [
        this.paramSchema.find((p) => p.id === 'timeZone'),
        { ...this.paramSchema.find((p) => p.id === 'hourFormat'), half: true },
        { ...this.paramSchema.find((p) => p.id === 'clockMotion'), half: true },
        this.paramSchema.find((p) => p.id === 'tickAudio'),
      ];
    }
    if (kind === 'calendar-timeline') {
      return [
        this.paramSchema.find((p) => p.id === 'timeScale'),
        this.paramSchema.find((p) => p.id === 'panSteps'),
        this.paramSchema.find((p) => p.id === 'markDurationSteps'),
        {
          id: 'calActions',
          type: 'actions',
          buttons: [
            { action: 'cal-zoom-in', label: '🔍+ Zoom In' },
            { action: 'cal-now', label: '⌖ Today / Now' },
            { action: 'cal-zoom-out', label: '🔍− Zoom Out' },
            { action: 'cal-mark-now', label: '📌 Mark From Now' },
          ],
        },
      ];
    }
    if (kind === 'stopwatch') {
      return [
        {
          id: 'swControls',
          label: 'Stopwatch Controls',
          type: 'actions',
          buttons: [
            { action: 'sw-toggle', label: LIVE_CHRONO.swRunning ? '❚❚ Pause' : '▶ Start', active: LIVE_CHRONO.swRunning },
            { action: 'sw-lap', label: `⚑ Lap (${LIVE_CHRONO.swLaps.length})` },
            { action: 'sw-reset', label: '↺ Reset' },
          ],
        },
      ];
    }
    if (kind === 'timer') {
      return [
        {
          id: 'tmControls',
          label: 'Countdown Timer Controls',
          type: 'actions',
          buttons: [
            { action: 'tm-toggle', label: LIVE_CHRONO.tmRunning ? '❚❚ Pause' : '▶ Start', active: LIVE_CHRONO.tmRunning },
            { action: 'tm-reset', label: '↺ Reset' },
          ],
        },
        {
          id: 'tmPresets',
          label: 'Quick Duration',
          type: 'actions',
          buttons: [
            { action: 'tm-set', arg: '10', label: '10s' },
            { action: 'tm-set', arg: '30', label: '30s' },
            { action: 'tm-set', arg: '60', label: '1m' },
            { action: 'tm-set', arg: '300', label: '5m' },
            { action: 'tm-set', arg: '1500', label: '25m' },
          ],
        },
      ];
    }
    return [this.paramSchema.find((p) => p.id === 'geometryMode')];
  },

  getLiveReadout(instance, params) {
    const kind = instance?.data?.kind;
    if (kind === 'live-clock') {
      const p = formatZonedClockParts(Date.now(), {
        timeZone: params?.timeZone || 'local',
        hourFormat: params?.hourFormat || '12h',
      });
      return {
        primary: p.digitalTime,
        secondary: p.digitalDate,
        extra: `Mode: ${params?.clockMotion === 'tick' ? '1 Hz Quartz Tick' : 'Ambient Glide'} · TZ: ${p.timeZone}`,
      };
    }
    if (kind === 'stopwatch') {
      const ms = getStopwatchElapsedMs();
      const lastLap = LIVE_CHRONO.swLaps.length > 0 ? ` · Last Lap: ${formatDurationMs(LIVE_CHRONO.swLaps[LIVE_CHRONO.swLaps.length - 1])}` : '';
      return {
        primary: formatDurationMs(ms),
        secondary: `${LIVE_CHRONO.swRunning ? 'RUNNING' : 'PAUSED'} · ${LIVE_CHRONO.swLaps.length} Lap(s)${lastLap}`,
      };
    }
    if (kind === 'timer') {
      const rem = getTimerRemainingMs();
      return {
        primary: formatDurationMs(rem),
        secondary: LIVE_CHRONO.tmCompleted
          ? 'COMPLETE · Countdown Finished!'
          : `${LIVE_CHRONO.tmRunning ? 'COUNTING DOWN' : 'READY / PAUSED'} · Target ${Math.round(LIVE_CHRONO.tmDurationMs / 1000)}s`,
      };
    }
    if (kind === 'calendar-timeline') {
      const dem = instance.data.demarcation;
      const nowParts = formatZonedClockParts(Date.now(), { hourFormat: '12h' });
      const hrs = (dem.durationMs / 3_600_000).toFixed(1);
      return {
        primary: `NOW · ${nowParts.digitalTime}`,
        secondary: `${nowParts.digitalDate}`,
        extra: `Demarcated Interval: ${hrs} hrs (${(dem.durationMs / 86_400_000).toFixed(2)} days)`,
      };
    }
    return null;
  },

  handleAction(action, arg, { params }) {
    // Calendar timeline actions
    const scaleIdx = CALENDAR_SCALES.findIndex((s) => s.id === (params?.timeScale || 'days'));
    if (action === 'cal-zoom-in') {
      const next = CALENDAR_SCALES[Math.max(0, (scaleIdx < 0 ? 3 : scaleIdx) - 1)].id;
      return { params: { timeScale: next }, playChime: 587.33 };
    }
    if (action === 'cal-zoom-out') {
      const next = CALENDAR_SCALES[Math.min(CALENDAR_SCALES.length - 1, (scaleIdx < 0 ? 3 : scaleIdx) + 1)].id;
      return { params: { timeScale: next }, playChime: 392 };
    }
    if (action === 'cal-now') {
      return { params: { panSteps: 0 }, playChime: 523.25 };
    }
    if (action === 'cal-mark-now') {
      const sObj = CALENDAR_SCALES[Math.max(0, scaleIdx)] || CALENDAR_SCALES[3];
      const now = Date.now();
      const dur = Math.max(1, Number(params?.markDurationSteps) || 3) * sObj.stepMs;
      return { params: { markStartMs: now, markEndMs: now + dur }, playChime: 659.25 };
    }

    // Stopwatch actions
    if (action === 'sw-toggle') {
      if (LIVE_CHRONO.swRunning) {
        LIVE_CHRONO.swAccumMs = getStopwatchElapsedMs();
        LIVE_CHRONO.swRunning = false;
      } else {
        LIVE_CHRONO.swStartPerfMs = Date.now();
        LIVE_CHRONO.swRunning = true;
      }
      return { playChime: LIVE_CHRONO.swRunning ? 523.25 : 392, rebuild: false, skipSnapshot: true };
    }
    if (action === 'sw-lap') {
      LIVE_CHRONO.swLaps.push(getStopwatchElapsedMs());
      return { playChime: 659.25, rebuild: true, skipSnapshot: true };
    }
    if (action === 'sw-reset') {
      LIVE_CHRONO.swRunning = false;
      LIVE_CHRONO.swAccumMs = 0;
      LIVE_CHRONO.swLaps = [];
      return { playChime: 329.63, rebuild: true, skipSnapshot: true };
    }

    // Timer actions
    if (action === 'tm-toggle') {
      if (LIVE_CHRONO.tmRunning) {
        LIVE_CHRONO.tmRemainingMs = getTimerRemainingMs();
        LIVE_CHRONO.tmRunning = false;
      } else {
        if (LIVE_CHRONO.tmRemainingMs <= 0) LIVE_CHRONO.tmRemainingMs = LIVE_CHRONO.tmDurationMs;
        LIVE_CHRONO.tmCompleted = false;
        LIVE_CHRONO.tmStartPerfMs = Date.now();
        LIVE_CHRONO.tmRunning = true;
      }
      return { playChime: LIVE_CHRONO.tmRunning ? 523.25 : 392, rebuild: false, skipSnapshot: true };
    }
    if (action === 'tm-reset') {
      LIVE_CHRONO.tmRunning = false;
      LIVE_CHRONO.tmCompleted = false;
      LIVE_CHRONO.tmRemainingMs = LIVE_CHRONO.tmDurationMs;
      return { playChime: 329.63, rebuild: false, skipSnapshot: true };
    }
    if (action === 'tm-set') {
      const secs = Math.max(5, Number(arg) || 60);
      LIVE_CHRONO.tmRunning = false;
      LIVE_CHRONO.tmCompleted = false;
      LIVE_CHRONO.tmDurationMs = secs * 1000;
      LIVE_CHRONO.tmRemainingMs = secs * 1000;
      return { playChime: 440, rebuild: true, skipSnapshot: true };
    }

    return null;
  },

  createDefault(params) {
    return buildInstance('live-clock', params);
  },

  getPreset(presetId, params) {
    if (!PRESETS.some((p) => p.id === presetId)) return null;
    return buildInstance(presetId, params);
  },

  computeInvariants(instance) {
    const d = instance?.data || {};
    if (d.kind === 'live-clock') {
      const s = d.snapshot || formatZonedClockParts();
      return {
        summary: `${s.digitalTime} · ${s.digitalDate}`,
        items: [
          { key: 'date', label: 'Calendar Date', value: `${s.weekday} ${s.month} ${s.day}, ${s.year}`, badge: s.tzShort, tone: 'info', detail: 'Full Gregorian date & day of week.' },
          { key: 'format', label: 'Format · Meridiem', value: `${d.hourFormat.toUpperCase()} · ${s.meridiem}`, badge: d.clockMotion === 'tick' ? '1 Hz Tick' : 'Glide', tone: 'good', detail: 'Switchable 12h/24h & tick/glide motion.' },
          { key: 'tz', label: 'IANA Time Zone', value: s.timeZone, tone: 'accent', detail: 'Native Intl.DateTimeFormat zone conversion.' },
          { key: 'topology', label: 'Cyclic Group', value: 'S¹ × S¹ × S¹', badge: '12 · 60 · 60', tone: 'neutral', detail: '3-torus phase space of Hour, Minute & Second hands.' },
        ],
      };
    }
    if (d.kind === 'calendar-timeline') {
      const sc = d.timeline?.scale || CALENDAR_SCALES[3];
      return {
        summary: `Calendar Timeline · ${sc.label}`,
        items: [
          { key: 'scale', label: 'Active Zoom Scale', value: sc.id.toUpperCase(), badge: `Group: ${sc.groupLabel}`, tone: 'info', detail: 'Hierarchical calendar zoom scale.' },
          { key: 'ticks', label: 'Visible Ticks', value: String(d.timeline?.ticks?.length || 13), badge: 'Infinite Scroll', tone: 'good', detail: 'Pan arbitrarily into past or future.' },
          { key: 'interval', label: 'Demarcated Span', value: `${((d.demarcation?.durationMs || 0) / 3_600_000).toFixed(1)} hrs`, badge: 'Bracketed', tone: 'accent', detail: 'Highlighted 3D time interval bracket.' },
          { key: 'origin', label: 'Default Anchor', value: 'Today · Now', tone: 'neutral', detail: 'Press Today/Now anytime to re-center.' },
        ],
      };
    }
    if (d.kind === 'stopwatch') {
      return {
        summary: `3D Stopwatch · ${LIVE_CHRONO.swLaps.length} laps`,
        items: [
          { key: 'state', label: 'Chrono State', value: LIVE_CHRONO.swRunning ? 'Running' : 'Paused', badge: `${LIVE_CHRONO.swLaps.length} laps`, tone: LIVE_CHRONO.swRunning ? 'good' : 'neutral', detail: 'Live interactive 3D chrono dial.' },
          { key: 'precision', label: 'Resolution', value: '10 ms (1/100s)', tone: 'info', detail: 'Centisecond precision telemetry.' },
          { key: 'laps', label: 'Orbital Lap Markers', value: String(LIVE_CHRONO.swLaps.length), badge: '3D Crystals', tone: 'accent', detail: 'Each lap places a glowing marker crystal on the 3D dial.' },
          { key: 'sound', label: 'Audio Feedback', value: 'Start · Lap Chime', tone: 'neutral', detail: 'Harmonically tuned Web Audio chimes.' },
        ],
      };
    }
    if (d.kind === 'timer') {
      return {
        summary: `3D Timer · ${Math.round(LIVE_CHRONO.tmDurationMs / 1000)}s`,
        items: [
          { key: 'target', label: 'Target Duration', value: `${Math.round(LIVE_CHRONO.tmDurationMs / 1000)} sec`, badge: LIVE_CHRONO.tmRunning ? 'Active' : 'Standby', tone: 'info', detail: 'Configurable countdown duration.' },
          { key: 'progress', label: 'Remaining', value: `${Math.round((getTimerRemainingMs() / Math.max(1, LIVE_CHRONO.tmDurationMs)) * 100)}%`, badge: 'Draining Arc', tone: 'accent', detail: '3D luminous arc drains smoothly toward 00:00.' },
          { key: 'alarm', label: 'Completion Signal', value: 'Cmaj9 Solve Chord', tone: 'good', detail: 'Plays celebratory harmonic chord upon completion.' },
          { key: 'duality', label: 'Temporal Dual', value: 'Stopwatch ↔ Timer', tone: 'neutral', detail: 'Forward elapsed accumulation vs reverse countdown.' },
        ],
      };
    }

    const a = d.analysis || analyzeIntervals([]);
    const topRel = Object.entries(a.allenCounts).sort((x, y) => y[1] - x[1])[0];
    return {
      summary: `${a.intervals.length} intervals · span ${a.totalSpan} · peak concurrency χ = ${a.peakConcurrency}`,
      items: [
        { key: 'count', label: 'Intervals |I|', value: String(a.intervals.length), badge: `${a.slices.length} slices`, tone: 'info', detail: 'Active temporal spans.' },
        { key: 'peak', label: 'Peak Concurrency', value: `χ = ω = ${a.peakConcurrency}`, badge: 'Chordal / Helly', tone: 'good', detail: 'Interval graphs are perfect & Helly: chromatic number equals max clique.' },
        { key: 'overlaps', label: 'Overlap Pairs', value: String(a.overlapPairs), badge: topRel ? `${topRel[0]} (${topRel[1]})` : 'Disjoint', tone: 'accent', detail: 'Pairwise Allen algebra intersections.' },
        { key: 'span', label: 'Total Horizon', value: `[${a.minStart}, ${a.maxEnd}]`, badge: `Δt = ${a.totalSpan}`, tone: 'neutral', detail: 'Earliest start to latest end timestamp.' },
      ],
    };
  },

  toSoundproofSpec(instance) {
    const a = instance?.data?.analysis || analyzeIntervals([]);
    const channels = a.intervals.map((iv, idx) => ({
      index: idx,
      label: iv.label,
      pitchIndex: idx,
    }));
    const steps = a.slices.map((sl, idx) => ({
      index: idx,
      label: `[${sl.start}..${sl.end}]`,
      durationMult: Math.max(0.5, Math.min(2.0, sl.duration * 0.5)),
      voices: sl.activeIndices.map((ivIdx) => ({
        channel: ivIdx,
        pitchIndex: ivIdx,
        weight: 0.9,
        label: a.intervals[ivIdx]?.label,
      })),
    }));

    return normalizeSoundproofSpec({
      structureId: TEMPORAL_PLUGIN_ID,
      instanceId: instance.id,
      title: instance.name,
      axisTimeLabel: 'Sweep-Line Time Slices Δt',
      axisPitchLabel: 'Concurrent Intervals / Clock Cycles',
      dualityTheorem:
        'Each interval sustains legato across every time slice it spans; Helly’s 1D theorem guarantees pairwise overlaps share a simultaneous chord moment.',
      transposable: true,
      channels: channels.length ? channels : [{ index: 0, label: 'Pulse', pitchIndex: 0 }],
      steps: steps.length ? steps : [{ index: 0, label: 'Now', voices: [{ channel: 0, weight: 0.7 }] }],
    });
  },

  toCanonicalExchange(instance) {
    const a = instance?.data?.analysis || analyzeIntervals([]);
    const n = a.intervals.length;
    const nonEmptySlices = a.slices.filter((s) => s.activeIndices.length > 0);
    const incidenceMatrix = nonEmptySlices.map((sl) => {
      const row = new Array(n).fill(0);
      for (const idx of sl.activeIndices) row[idx] = 1;
      return row;
    });
    return {
      name: instance.name,
      structureId: TEMPORAL_PLUGIN_ID,
      incidenceMatrix,
      rowLabels: nonEmptySlices.map((s) => `t[${s.start}..${s.end}]`),
      colLabels: a.intervals.map((iv) => iv.label),
      tableRows: a.intervals.map((iv) => ({ label: iv.label, start: iv.start, end: iv.end, duration: iv.end - iv.start })),
      payload: instance.data,
    };
  },

  fromCanonicalExchange(exchange) {
    if (exchange?.payload?.analysis?.intervals) {
      return {
        id: 'imp-temporal',
        structureId: TEMPORAL_PLUGIN_ID,
        presetId: null,
        name: exchange.name || 'Imported Intervals',
        source: 'imported',
        data: exchange.payload,
      };
    }
    const m = exchange?.incidenceMatrix || [];
    const cols = exchange?.colLabels || [];
    const numCols = m[0]?.length || cols.length;
    const intervals = [];
    for (let j = 0; j < numCols; j += 1) {
      let first = -1;
      let last = -1;
      for (let i = 0; i < m.length; i += 1) {
        if (m[i][j]) {
          if (first < 0) first = i;
          last = i;
        }
      }
      if (first >= 0) {
        intervals.push({ id: `iv-${j}`, label: cols[j] || `v${j + 1}`, start: first, end: last + 1, track: j });
      }
    }
    return {
      id: 'conv-temporal',
      structureId: TEMPORAL_PLUGIN_ID,
      presetId: null,
      name: `${exchange?.name || 'Structure'} · Interval Span`,
      source: 'converted',
      data: {
        kind: 'intervals',
        geometryMode: 'linear',
        analysis: analyzeIntervals(intervals.length > 0 ? intervals : [{ label: 'span', start: 0, end: 1 }]),
      },
    };
  },

  deserialize(rawText) {
    const lines = String(rawText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    const intervals = [];
    lines.forEach((line, idx) => {
      const parts = line.split(',').map((s) => s.trim());
      if (parts.length >= 3) {
        const s = Number(parts[1]);
        const e = Number(parts[2]);
        if (Number.isFinite(s) && Number.isFinite(e) && e > s) {
          intervals.push({ id: `iv-${idx}`, label: parts[0], start: s, end: e, track: intervals.length });
        }
      }
    });
    if (intervals.length > 0) {
      return {
        format: 'Temporal Intervals CSV',
        instance: {
          id: 'custom-intervals',
          structureId: TEMPORAL_PLUGIN_ID,
          presetId: null,
          name: `Custom Schedule (${intervals.length} spans)`,
          source: 'imported',
          data: { kind: 'intervals', geometryMode: 'linear', analysis: analyzeIntervals(intervals) },
        },
      };
    }
    throw new Error('Could not parse as Temporal Intervals.');
  },
};
