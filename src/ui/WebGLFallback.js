/**
 * Clean Semantic HTML Fallback when WebGL is Unavailable (P5.2)
 *
 * Detects WebGL2 / WebGL1 context availability before Three.js initializes and
 * renders an accessible, localized portfolio summary + links to Living Docs,
 * GitHub, LinkedIn, and Email if GPU rendering is disabled or unsupported.
 */

import '../styles/a11y.css';
import { t } from '../services/i18n.js';

export function detectWebGLSupport(canvas = null) {
  if (typeof document === 'undefined') return false;
  try {
    const testCanvas = canvas || document.createElement('canvas');
    if (typeof testCanvas.getContext !== 'function') return false;
    const gl =
      testCanvas.getContext('webgl2') ||
      testCanvas.getContext('webgl') ||
      testCanvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

export function mountWebGLFallback() {
  if (typeof document === 'undefined') return null;
  document.documentElement.style.overflow = 'auto';
  document.body.style.overflow = 'auto';

  const uiLayer = document.getElementById('ui-layer');
  if (uiLayer) uiLayer.hidden = true;
  const canvas = document.querySelector('canvas.webgl');
  if (canvas) canvas.hidden = true;

  const existing = document.getElementById('webgl-fallback');
  if (existing) return existing;

  const main = document.createElement('main');
  main.id = 'webgl-fallback';
  main.className = 'webgl-fallback';
  main.setAttribute('aria-label', 'Jordan Bunger Portfolio — Accessible HTML Mode');
  main.innerHTML = `
    <div class="webgl-fallback__inner">
      <header>
        <p class="hud-eyebrow" style="--scene-accent:#38bdf8;">${t('scene.Home.subtitle', null, 'DATA & AI ENGINEER // INTERACTIVE 3D PORTFOLIO')}</p>
        <h1 class="hud-title" style="margin-top:0.35rem;">${t('scene.Home.title', null, 'JORDAN BUNGER')}</h1>
      </header>

      <div class="webgl-fallback__banner" role="status">
        ${t(
          'a11y.webglFallbackBanner',
          null,
          'WebGL 3D hardware acceleration is unavailable in this browser or device. Showing the accessible HTML edition of jordanbunger.info.'
        )}
      </div>

      <section class="webgl-fallback__card">
        <h2>${t('a11y.webglProjectsHeading', null, 'Featured Engineering Systems')}</h2>
        <div class="webgl-fallback__grid">
          <div>
            <strong>Live Clickstream Pipeline (Visitors)</strong>
            <p class="a11y-section__hint">FastAPI Producer (Cloud Run) → Confluent Kafka → Cloud Scheduler + Python Consumer → Firestore hot path &amp; BigQuery cold path + Cloud Run Gemini /chat with sqlglot read-only AST guardrails.</p>
          </div>
          <div>
            <strong>3D Hypergraph Researcher Workbench</strong>
            <p class="a11y-section__hint">T₀ Encyclopedia, exact combinatorial invariants (ν, τ, ν* = τ*, Kőnig, Helly, GYO, |Aut(H)|, Nerve Betti), Visual Proofs Atlas, Conjectures Lab &amp; Acoustic Loom (M ↔ Mᵀ).</p>
          </div>
          <div>
            <strong>3D Games Hub &amp; Puzzle Constellation</strong>
            <p class="a11y-section__hint">12-stage progressive T₀ hypergraph reconstruction puzzle constellation across 4 complexity tiers.</p>
          </div>
        </div>
      </section>

      <section class="webgl-fallback__card">
        <h2>${t('contact.title', null, 'Direct Signal')}</h2>
        <p class="a11y-section__hint">
          ${t('contact.focusValue', null, 'Data, AI & Software Engineering')} ·
          ${t('contact.locationsValue', null, 'Remote · US Relocation')}
          ${t('contact.locationsSub', null, '(Priority: Seattle, Bay Area, Pittsburgh)')}
        </p>
        <div class="webgl-fallback__links" style="margin-top:0.85rem;">
          <a class="webgl-fallback__link" href="/docs/">${t('a11y.openLivingDocs', null, 'Open Living Docs & Roadmap (/docs/)')}</a>
          <a class="webgl-fallback__link" href="https://github.com/Jordan-Bunger" target="_blank" rel="noopener noreferrer">GitHub</a>
          <a class="webgl-fallback__link" href="https://www.linkedin.com/in/jordan-bunger/" target="_blank" rel="noopener noreferrer">LinkedIn</a>
          <a class="webgl-fallback__link" href="mailto:jordanbunger@gmail.com">jordanbunger@gmail.com</a>
        </div>
      </section>
    </div>
  `;

  document.body.appendChild(main);
  return main;
}
