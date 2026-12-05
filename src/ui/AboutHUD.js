import '../styles/about-hud.css';
import { subscribeLocale, t } from '../services/i18n.js';

const MOBILE_BREAKPOINT = 860;

export class AboutHUD {
  constructor(topics, { onClose, onPrev, onNext, onSelect } = {}) {
    this.topics = Array.isArray(topics) ? topics : [];
    this.onClose = typeof onClose === 'function' ? onClose : null;
    this.onPrev = typeof onPrev === 'function' ? onPrev : null;
    this.onNext = typeof onNext === 'function' ? onNext : null;
    this.onSelect = typeof onSelect === 'function' ? onSelect : null;

    this.root = null;
    this.cardEl = null;
    this.eyebrowEl = null;
    this.titleEl = null;
    this.listEl = null;
    this.dotButtons = [];

    this._mounted = false;
    this._open = false;
    this._activeIndex = -1;
    this._cleanupFns = [];
  }

  isOpen() {
    return this._open;
  }

  isMobileLayout(width = window.innerWidth) {
    return width <= MOBILE_BREAKPOINT;
  }

  mount() {
    if (this._mounted) return;

    this.root = document.createElement('div');
    this.root.id = 'about-hud';
    this.root.className = 'about-hud';

    const dotsMarkup = this.topics
      .map(
        (topic, idx) => `
          <button
            type="button"
            class="about-card__dot"
            data-action="select-dot"
            data-index="${idx}"
            aria-label="Inspect ${topic.label}"
            title="${topic.eyebrow}"
          ></button>`
      )
      .join('');

    this.root.innerHTML = `
      <aside
        class="about-card"
        data-about-card
        role="region"
        aria-label="About topic details"
        aria-hidden="true"
      >
        <div class="about-card__header">
          <div class="about-card__heading-group">
            <span class="about-card__eyebrow" data-field="eyebrow"></span>
            <h2 class="about-card__title" data-field="title"></h2>
          </div>
          <button
            type="button"
            class="about-card__close"
            data-action="close"
            aria-label="Close detail card"
            title="${t('about.closeTitle')}"
          >&times;</button>
        </div>

        <div class="about-card__body" data-card-body>
          <ul class="about-card__list" data-field="list"></ul>
        </div>

        <div class="about-card__footer">
          <button
            type="button"
            class="about-card__nav-btn"
            data-action="prev"
            aria-label="Previous topic"
          >${t('about.prev')}</button>

          <div class="about-card__progress" role="group" aria-label="Topic progress">
            ${dotsMarkup}
          </div>

          <button
            type="button"
            class="about-card__nav-btn"
            data-action="next"
            aria-label="Next topic"
          >${t('about.next')}</button>
        </div>
      </aside>
    `;

    document.body.appendChild(this.root);

    this.cardEl = this.root.querySelector('[data-about-card]');
    this.eyebrowEl = this.root.querySelector('[data-field="eyebrow"]');
    this.titleEl = this.root.querySelector('[data-field="title"]');
    this.listEl = this.root.querySelector('[data-field="list"]');
    this.bodyEl = this.root.querySelector('[data-card-body]');
    this.dotButtons = Array.from(this.root.querySelectorAll('[data-action="select-dot"]'));

    const closeBtn = this.root.querySelector('[data-action="close"]');
    const prevBtn = this.root.querySelector('[data-action="prev"]');
    const nextBtn = this.root.querySelector('[data-action="next"]');

    const bind = (el, eventName, handler) => {
      if (!el) return;
      el.addEventListener(eventName, handler);
      this._cleanupFns.push(() => el.removeEventListener(eventName, handler));
    };

    bind(closeBtn, 'click', (e) => {
      e.stopPropagation();
      this.onClose?.();
    });

    bind(prevBtn, 'click', (e) => {
      e.stopPropagation();
      this.onPrev?.();
    });

    bind(nextBtn, 'click', (e) => {
      e.stopPropagation();
      this.onNext?.();
    });

    this.dotButtons.forEach((btn, idx) => {
      bind(btn, 'click', (e) => {
        e.stopPropagation();
        this.onSelect?.(idx);
      });
    });

    this._cleanupFns.push(
      subscribeLocale(() => {
        if (!this.root) return;
        const prevBtn = this.root.querySelector('[data-action="prev"]');
        const nextBtn = this.root.querySelector('[data-action="next"]');
        const closeBtn = this.root.querySelector('[data-action="close"]');
        if (prevBtn) prevBtn.textContent = t('about.prev');
        if (nextBtn) nextBtn.textContent = t('about.next');
        if (closeBtn) closeBtn.title = t('about.closeTitle');
      })
    );

    this._mounted = true;
    this._open = false;
    this._activeIndex = -1;
  }

  unmount() {
    document.body.classList.remove('about-card-open');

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
    this.eyebrowEl = null;
    this.titleEl = null;
    this.listEl = null;
    this.bodyEl = null;
    this.dotButtons = [];
    this._mounted = false;
    this._open = false;
    this._activeIndex = -1;
  }

  showTopic(index) {
    if (!this._mounted) {
      this.mount();
    }

    const topic = this.topics[index];
    if (!topic) return;

    this._activeIndex = index;
    this._open = true;

    if (this.eyebrowEl) {
      this.eyebrowEl.textContent = topic.eyebrow;
    }
    if (this.titleEl) {
      this.titleEl.textContent = topic.title;
    }
    if (this.listEl) {
      this.listEl.innerHTML = topic.bullets
        .map(
          (bullet) =>
            `<li class="about-card__item"><strong>${bullet.lead}</strong> ${bullet.html}</li>`
        )
        .join('');
    }
    if (this.bodyEl) {
      this.bodyEl.scrollTop = 0;
    }

    this.dotButtons.forEach((dot, idx) => {
      const active = idx === index;
      dot.classList.toggle('is-active', active);
      dot.setAttribute('aria-current', active ? 'true' : 'false');
    });

    if (this.cardEl) {
      this.cardEl.classList.add('is-open');
      this.cardEl.setAttribute('aria-hidden', 'false');
    }
    document.body.classList.add('about-card-open');
  }

  close() {
    this._open = false;
    this._activeIndex = -1;
    document.body.classList.remove('about-card-open');

    if (this.cardEl) {
      this.cardEl.classList.remove('is-open');
      this.cardEl.setAttribute('aria-hidden', 'true');
    }
    this.dotButtons.forEach((dot) => {
      dot.classList.remove('is-active');
      dot.setAttribute('aria-current', 'false');
    });
  }

  /**
   * Returns horizontal pixels reserved on the right side when the desktop card
   * is open, or 0 when closed or docked at the bottom on narrow viewports.
   */
  getReservedRightWidth(viewportWidth = window.innerWidth) {
    if (!this._mounted || !this._open || this.isMobileLayout(viewportWidth)) {
      return 0;
    }
    const cardWidth = this.cardEl?.offsetWidth || Math.min(410, viewportWidth * 0.38);
    return cardWidth + 32;
  }

  dispose() {
    this.unmount();
  }
}
