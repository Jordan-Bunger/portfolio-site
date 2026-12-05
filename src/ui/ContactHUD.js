import '../styles/contact-hud.css';
import { subscribeLocale, t } from '../services/i18n.js';

const MOBILE_BREAKPOINT = 860;
const COPY_RESET_MS = 2500;

export const CONTACT_LINKS = {
  email: 'jordanbunger@gmail.com',
  mailto: 'mailto:jordanbunger@gmail.com?subject=Hello%20from%20jordanbunger.info',
  linkedin: 'https://www.linkedin.com/in/jordan-bunger/',
  github: 'https://github.com/Jordan-Bunger',
};

async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export class ContactHUD {
  constructor({ onCopyEmail, onSendEmail } = {}) {
    this.onCopyEmail = typeof onCopyEmail === 'function' ? onCopyEmail : null;
    this.onSendEmail = typeof onSendEmail === 'function' ? onSendEmail : null;

    this.root = null;
    this.cardEl = null;
    this.copyBtn = null;
    this.copyLabelEl = null;
    this.copyIconDefault = null;
    this.copyIconDone = null;
    this.liveRegionEl = null;

    this._mounted = false;
    this._copyTimer = null;
    this._revealRaf = null;
    this._cleanupFns = [];
  }

  isMobileLayout(width = window.innerWidth) {
    return width <= MOBILE_BREAKPOINT;
  }

  mount() {
    if (this._mounted) return;

    this.root = document.createElement('div');
    this.root.id = 'contact-hud';
    this.root.className = 'contact-hud';

    this.root.innerHTML = `
      <aside class="contact-card" data-contact-card role="region" aria-label="Direct Signal contact channels">
        <div class="contact-card__header">
          <div class="contact-card__status">
            <span class="contact-card__status-dot" aria-hidden="true"></span>
            <span data-i18n="contact.status">${t('contact.status')}</span>
          </div>
          <h2 class="contact-card__title" data-i18n="contact.title">${t('contact.title')}</h2>
          <p class="contact-card__lead" data-i18n="contact.lead">
            ${t('contact.lead')}
          </p>
        </div>

        <div class="contact-card__specs">
          <div class="contact-spec">
            <span class="contact-spec__label" data-i18n="contact.focusLabel">${t('contact.focusLabel')}</span>
            <span class="contact-spec__value">
              <strong data-i18n="contact.focusValue">${t('contact.focusValue')}</strong>
              <span class="contact-spec__sub" data-i18n="contact.focusSub">${t('contact.focusSub')}</span>
            </span>
          </div>

          <div class="contact-spec">
            <span class="contact-spec__label" data-i18n="contact.locationsLabel">${t('contact.locationsLabel')}</span>
            <span class="contact-spec__value">
              <strong data-i18n="contact.locationsValue">${t('contact.locationsValue')}</strong>
              <span class="contact-spec__sub" data-i18n="contact.locationsSub">${t('contact.locationsSub')}</span>
            </span>
          </div>
        </div>

        <div class="contact-card__actions">
          <button
            type="button"
            class="contact-copy-btn"
            data-action="copy-email"
            aria-label="Copy email address ${CONTACT_LINKS.email}"
          >
            <span class="contact-copy-btn__meta">
              <span class="contact-copy-btn__label" data-copy-label data-i18n="contact.copyEmail">${t('contact.copyEmail')}</span>
              <span class="contact-copy-btn__email">${CONTACT_LINKS.email}</span>
            </span>
            <span class="contact-copy-btn__icon" aria-hidden="true">
              <svg data-copy-icon="default" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
              <svg data-copy-icon="done" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </span>
          </button>

          <div class="contact-secondary-row">
            <a
              class="contact-action-link contact-action-link--primary"
              href="${CONTACT_LINKS.mailto}"
              data-action="send-email"
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="2" y="4" width="20" height="16" rx="2" />
                <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
              </svg>
              <span>Send Email</span>
            </a>

            <div class="contact-links-grid">
              <a
                class="contact-action-link"
                href="${CONTACT_LINKS.linkedin}"
                target="_blank"
                rel="noopener noreferrer"
                data-action="external-link"
              >
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                  <rect x="2" y="9" width="4" height="12" />
                  <circle cx="4" cy="4" r="2" />
                </svg>
                <span>LinkedIn</span>
              </a>

              <a
                class="contact-action-link"
                href="${CONTACT_LINKS.github}"
                target="_blank"
                rel="noopener noreferrer"
                data-action="external-link"
              >
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
                  <path d="M9 18c-4.51 2-5-2-7-2" />
                </svg>
                <span>GitHub</span>
              </a>
            </div>
          </div>
        </div>

        <span class="contact-sr-live" role="status" aria-live="polite" data-live-region></span>
      </aside>
    `;

    document.body.appendChild(this.root);

    this.cardEl = this.root.querySelector('[data-contact-card]');
    this.copyBtn = this.root.querySelector('[data-action="copy-email"]');
    this.copyLabelEl = this.root.querySelector('[data-copy-label]');
    this.copyIconDefault = this.root.querySelector('[data-copy-icon="default"]');
    this.copyIconDone = this.root.querySelector('[data-copy-icon="done"]');
    this.liveRegionEl = this.root.querySelector('[data-live-region]');

    const sendEmailLink = this.root.querySelector('[data-action="send-email"]');
    const externalLinks = Array.from(this.root.querySelectorAll('[data-action="external-link"]'));

    const bind = (el, eventName, handler) => {
      if (!el) return;
      el.addEventListener(eventName, handler);
      this._cleanupFns.push(() => el.removeEventListener(eventName, handler));
    };

    bind(this.copyBtn, 'click', async (event) => {
      event.stopPropagation();
      await copyTextToClipboard(CONTACT_LINKS.email);
      this._showCopiedState();
      this.onCopyEmail?.();
    });

    bind(sendEmailLink, 'click', (event) => {
      event.stopPropagation();
      this.onSendEmail?.();
    });

    externalLinks.forEach((link) => {
      bind(link, 'click', (event) => {
        event.stopPropagation();
      });
    });

    this._cleanupFns.push(
      subscribeLocale(() => {
        if (!this.root) return;
        this.root.querySelectorAll('[data-i18n]').forEach((el) => {
          el.textContent = t(el.dataset.i18n);
        });
      })
    );

    this._mounted = true;

    this._revealRaf = requestAnimationFrame(() => {
      this._revealRaf = null;
      if (this.cardEl) {
        this.cardEl.classList.add('is-visible');
      }
    });
  }

  _showCopiedState() {
    if (!this._mounted) return;

    if (this._copyTimer !== null) {
      clearTimeout(this._copyTimer);
      this._copyTimer = null;
    }

    this.copyBtn?.classList.add('is-copied');
    if (this.copyLabelEl) {
      this.copyLabelEl.textContent = '\u2713 Copied';
    }
    if (this.liveRegionEl) {
      this.liveRegionEl.textContent = `${CONTACT_LINKS.email} copied to clipboard`;
    }

    this._copyTimer = window.setTimeout(() => {
      this._copyTimer = null;
      this._resetCopiedState();
    }, COPY_RESET_MS);
  }

  _resetCopiedState() {
    this.copyBtn?.classList.remove('is-copied');
    if (this.copyLabelEl) {
      this.copyLabelEl.textContent = 'Copy Email';
    }
    if (this.liveRegionEl) {
      this.liveRegionEl.textContent = '';
    }
  }

  setExiting(exiting) {
    if (!this.cardEl) return;
    this.cardEl.classList.toggle('is-exiting', Boolean(exiting));
  }

  /**
   * Returns horizontal pixels reserved on the right side on desktop viewports,
   * or 0 when unmounted or docked at the bottom on narrow viewports.
   */
  getReservedRightWidth(viewportWidth = window.innerWidth) {
    if (!this._mounted || this.isMobileLayout(viewportWidth)) {
      return 0;
    }
    const cardWidth = this.cardEl?.offsetWidth || Math.min(404, viewportWidth * 0.38);
    return cardWidth + 32;
  }

  unmount() {
    if (this._revealRaf !== null) {
      cancelAnimationFrame(this._revealRaf);
      this._revealRaf = null;
    }

    if (this._copyTimer !== null) {
      clearTimeout(this._copyTimer);
      this._copyTimer = null;
    }

    while (this._cleanupFns.length > 0) {
      const cleanup = this._cleanupFns.pop();
      try {
        cleanup();
      } catch {
        // Ignore teardown errors
      }
    }

    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }

    this.root = null;
    this.cardEl = null;
    this.copyBtn = null;
    this.copyLabelEl = null;
    this.copyIconDefault = null;
    this.copyIconDone = null;
    this.liveRegionEl = null;
    this._mounted = false;
  }

  dispose() {
    this.unmount();
  }
}
