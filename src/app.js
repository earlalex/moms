import __Protect__, {
  createBoundary,
  createComputed,
  createReactiveStore,
  createSignal,
  defineContract,
  email,
  minLength,
  oneOf,
  pattern,
  toPlain,
  validateBoundary,
} from './protect.esm.js';

export const SERVICE_TYPES = Object.freeze(['residential', 'commercial', 'deep-cleaning']);

export const EstimateRequestSchema = defineContract({
  name: minLength(2, 'name (at least 2 characters)'),
  email: email('valid email address'),
  phone: pattern(/^(?:\+?1[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}$/, 'valid US phone number'),
  serviceType: oneOf(SERVICE_TYPES),
  message: minLength(10, 'cleaning details (at least 10 characters)'),
});

export const validateEstimateSubmission = createBoundary(
  EstimateRequestSchema,
  (data) => ({
    ok: true,
    data: {
      ...data,
      submittedAt: new Date().toISOString(),
    },
  }),
  {
    name: 'EstimateRequestBoundary',
    onViolation: 'silent',
    fallback: (_err, ctx) => ({
      ok: false,
      issues: ctx?.issues ?? [],
    }),
  }
);

export function normalizeEstimateForm(raw = {}) {
  return {
    name: String(raw.name ?? '').trim(),
    email: String(raw.email ?? '').trim(),
    phone: String(raw.phone ?? '').trim(),
    serviceType: String(raw['service-type'] ?? raw.serviceType ?? '').trim(),
    message: String(raw.message ?? '').trim(),
  };
}

export const VIDEO_STATES = Object.freeze(['idle', 'playing', 'paused', 'ended']);
export const FORM_STATUSES = Object.freeze(['idle', 'success', 'error']);

export function createSiteStore() {
  return createReactiveStore(
    {
      navOpen: false,
      scrolled: false,
      videoState: 'idle',
      submissionCount: 0,
      lastStatus: 'idle',
    },
    {
      navOpen: 'boolean',
      scrolled: 'boolean',
      videoState: { test: (v) => VIDEO_STATES.includes(v), label: 'VideoState' },
      submissionCount: 'number',
      lastStatus: { test: (v) => FORM_STATUSES.includes(v), label: 'FormStatus' },
    },
    { name: 'MomsSiteStore' }
  );
}

const SiteControllerBase = class SiteController {
  constructor(store = createSiteStore()) {
    this.store = store;
    this.activeSection = createSignal('home', 'string', { name: 'activeSection' });
    this.isHeaderElevated = createComputed(
      [this.store],
      () => this.store.get('scrolled') || this.store.get('navOpen'),
      'boolean',
      { name: 'isHeaderElevated' }
    );
    this.__submissions = [];
    this.__Interface__ = defineContract({
      toggleNav: {
        __boundary: true,
        __params: ['boolean?'],
        __return: 'boolean',
      },
      setVideoState: {
        __boundary: true,
        __params: [oneOf(VIDEO_STATES)],
        __return: 'string',
      },
      submitEstimate: {
        __boundary: true,
        __params: ['object'],
        __return: 'object',
      },
    });
  }

  toggleNav(force) {
    const next = typeof force === 'boolean' ? force : !this.store.get('navOpen');
    this.store.set('navOpen', next);
    return next;
  }

  setVideoState(state) {
    this.store.set('videoState', state);
    return state;
  }

  submitEstimate(payload) {
    const normalized = normalizeEstimateForm(payload);
    const check = validateBoundary(EstimateRequestSchema, normalized, 'EstimateRequest');
    if (!check.ok) {
      this.store.set('lastStatus', 'error');
      return {
        ok: false,
        issues: check.issues,
      };
    }

    const handled = validateEstimateSubmission(normalized);
    if (!handled || !handled.ok) {
      this.store.set('lastStatus', 'error');
      return {
        ok: false,
        issues: handled?.issues ?? [],
      };
    }

    this.__submissions.push(handled.data);
    this.store.batch((s) => {
      s.set('submissionCount', this.__submissions.length);
      s.set('lastStatus', 'success');
    });

    return {
      ok: true,
      data: handled.data,
      count: this.__submissions.length,
    };
  }

  getSummary() {
    return toPlain({
      ...this.store.snapshot(),
      activeSection: this.activeSection.get(),
      headerElevated: this.isHeaderElevated.get(),
    });
  }
};

export const SiteController = __Protect__(false, SiteControllerBase, {
  mode: 'fast',
  onViolation: 'throw',
});

const FIELD_ERROR_MAP = Object.freeze({
  name: { inputId: 'name', errorId: 'name-error', message: 'Please enter your full name (at least 2 characters).' },
  email: { inputId: 'email', errorId: 'email-error', message: 'Please enter a valid email address.' },
  phone: { inputId: 'phone', errorId: 'phone-error', message: 'Please enter a valid 10-digit phone number.' },
  serviceType: { inputId: 'service-type', errorId: 'service-type-error', message: 'Please select a cleaning service type.' },
  message: { inputId: 'message', errorId: 'message-error', message: 'Please share at least 10 characters about your cleaning needs.' },
});

function clearFormErrors(doc) {
  Object.values(FIELD_ERROR_MAP).forEach(({ inputId, errorId }) => {
    const input = doc.getElementById(inputId);
    const errorEl = doc.getElementById(errorId);
    if (input) input.removeAttribute('aria-invalid');
    if (errorEl) errorEl.textContent = '';
  });
}

function renderFieldIssues(doc, issues) {
  let firstInvalid = null;
  for (const issue of issues) {
    const key = String(issue.path || '').replace(/^[^.]*\./, '');
    const meta = FIELD_ERROR_MAP[key];
    if (!meta) continue;
    const input = doc.getElementById(meta.inputId);
    const errorEl = doc.getElementById(meta.errorId);
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      if (!firstInvalid) firstInvalid = input;
    }
    if (errorEl && !errorEl.textContent) {
      errorEl.textContent = meta.message;
    }
  }
  if (firstInvalid) {
    firstInvalid.focus();
  }
}

export function mountSite(doc = document, win = window) {
  const controller = new SiteController();
  const header = doc.querySelector('[data-header]');
  const navToggle = doc.querySelector('[data-nav-toggle]');
  const navMenu = doc.querySelector('[data-nav-menu]');
  const video = doc.getElementById('presentation-video');
  const videoStatus = doc.querySelector('[data-video-status]');
  const contactForm = doc.getElementById('contact-form');
  const formStatus = doc.getElementById('form-status');
  const reducedMotion = win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

  controller.store.subscribe('navOpen', (isOpen) => {
    if (navToggle) navToggle.setAttribute('aria-expanded', String(isOpen));
    if (navMenu) navMenu.classList.toggle('is-open', isOpen);
  });

  controller.isHeaderElevated.subscribe((elevated) => {
    if (header) header.classList.toggle('is-scrolled', elevated);
  });

  if (navToggle) {
    navToggle.addEventListener('click', () => {
      controller.toggleNav();
    });
  }

  doc.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && controller.store.get('navOpen')) {
      controller.toggleNav(false);
      navToggle?.focus();
    }
  });

  doc.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (event) => {
      const href = anchor.getAttribute('href');
      if (!href || href === '#') return;
      const target = doc.querySelector(href);
      if (!target) return;
      event.preventDefault();
      controller.activeSection.set(href.slice(1));
      const headerHeight = header?.offsetHeight ?? 80;
      win.scrollTo({
        top: Math.max(0, target.offsetTop - headerHeight),
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
      if (controller.store.get('navOpen')) {
        controller.toggleNav(false);
      }
    });
  });

  const onScroll = () => {
    controller.store.set('scrolled', win.scrollY > 12);
  };
  win.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (video) {
    const syncVideo = (state, announcement) => {
      controller.setVideoState(state);
      if (videoStatus) videoStatus.textContent = announcement;
    };
    video.addEventListener('play', () => syncVideo('playing', 'Presentation video playing.'));
    video.addEventListener('pause', () => syncVideo('paused', 'Presentation video paused.'));
    video.addEventListener('ended', () => syncVideo('ended', 'Presentation video finished.'));
  }

  if (contactForm) {
    contactForm.addEventListener('input', (event) => {
      const target = event.target;
      if (!(target instanceof win.HTMLElement) || !target.id) return;
      target.removeAttribute('aria-invalid');
      const err = doc.getElementById(`${target.id}-error`);
      if (err) err.textContent = '';
    });

    contactForm.addEventListener('submit', (event) => {
      event.preventDefault();
      clearFormErrors(doc);

      const formData = new FormData(contactForm);
      const result = controller.submitEstimate(Object.fromEntries(formData.entries()));

      if (!result.ok) {
        renderFieldIssues(doc, result.issues);
        if (formStatus) {
          formStatus.hidden = false;
          formStatus.className = 'form-status is-error';
          formStatus.textContent = 'Please review the highlighted fields before requesting your estimate.';
        }
        return;
      }

      if (formStatus) {
        formStatus.hidden = false;
        formStatus.className = 'form-status is-success';
        formStatus.textContent = `Thank you, ${result.data.name}! Your free estimate request has been received. We will contact you soon.`;
      }
      contactForm.reset();
    });
  }

  const revealEls = Array.from(doc.querySelectorAll('[data-reveal]'));
  if (!reducedMotion && 'IntersectionObserver' in win) {
    const observer = new win.IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    for (const el of revealEls) {
      el.classList.add('reveal-ready');
      observer.observe(el);
    }
  }

  return controller;
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => mountSite());
  } else {
    mountSite();
  }
}
