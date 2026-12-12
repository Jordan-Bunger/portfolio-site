/**
 * Repeatable Hybrid Trailer Capture Script — SILICATE // UNDERFLUID
 *
 * Launches the live in-engine 45s scripted trailer at `/games/silicate-underfluid?trailer=record`
 * via Playwright Chromium, captures synchronized 60fps WebGL canvas + procedural Web Audio
 * through `window.__underfluidTrailer`, and writes `artifacts/silicate-underfluid-trailer.webm`
 * (plus optional H.264 `.mp4` transcode if `ffmpeg` is available on PATH).
 *
 * Usage:
 *   1. Start dev server in one terminal: `npm run dev`
 *   2. Run capture: `node scripts/capture-trailer.mjs --url http://localhost:5173/games/silicate-underfluid`
 *
 * Note: You can also export a `.webm` directly in any desktop browser without Playwright
 * by clicking `WATCH TRAILER` on the Title Screen and pressing `EXPORT .WEBM`!
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

function parseArgs(argv) {
  const args = {
    url: 'http://localhost:5173/games/silicate-underfluid',
    outDir: path.resolve('artifacts'),
    filename: 'silicate-underfluid-trailer.webm',
    width: 1920,
    height: 1080,
    timeoutSec: 70,
  };
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    const v = argv[i + 1];
    if (k === '--url' && v) args.url = v;
    else if (k === '--out' && v) args.outDir = path.resolve(v);
    else if (k === '--width' && v) args.width = Number(v) || 1920;
    else if (k === '--height' && v) args.height = Number(v) || 1080;
  }
  return args;
}

async function main() {
  const cfg = parseArgs(process.argv);
  await fs.mkdir(cfg.outDir, { recursive: true });
  const webmPath = path.join(cfg.outDir, cfg.filename);

  let playwright;
  try {
    playwright = await import('playwright');
  } catch {
    console.error(
      '[capture-trailer] Playwright is not installed in this environment.\n' +
        'Install it (`npm i -D playwright`) OR open the game in Chrome/Edge, click WATCH TRAILER, and press EXPORT .WEBM.'
    );
    process.exit(1);
  }

  const targetUrl = cfg.url.includes('?') ? `${cfg.url}&trailer=record` : `${cfg.url}?trailer=record`;
  console.log(`[capture-trailer] Launching ${cfg.width}x${cfg.height} capture -> ${targetUrl}`);

  const browser = await playwright.chromium.launch({
    headless: false,
    args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle'],
  });
  const context = await browser.newContext({
    viewport: { width: cfg.width, height: cfg.height },
    acceptDownloads: true,
  });
  const page = await context.newPage();

  const downloadPromise = page.waitForEvent('download', { timeout: cfg.timeoutSec * 1000 });
  await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__underfluidTrailer), { timeout: 20_000 });

  console.log('[capture-trailer] Live in-engine trailer recording started (~45s)...');
  const download = await downloadPromise;
  await download.saveAs(webmPath);
  await browser.close();
  console.log(`[capture-trailer] Saved WebM trailer -> ${webmPath}`);

  // Optional MP4 transcode when ffmpeg is installed
  const mp4Path = webmPath.replace(/\.webm$/i, '.mp4');
  try {
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      webmPath,
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      mp4Path,
    ]);
    console.log(`[capture-trailer] Transcoded MP4 trailer -> ${mp4Path}`);
  } catch {
    console.log('[capture-trailer] ffmpeg not found on PATH; keeping WebM output.');
  }
}

main().catch((err) => {
  console.error('[capture-trailer] Failed:', err);
  process.exit(1);
});
