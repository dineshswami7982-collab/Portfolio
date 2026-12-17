(() => {
  'use strict';

  // Configurable Calendly URL — replace empty string with your live Calendly link when ready
  const CALENDLY_BOOKING_URL = '';
  const CONTACT_EMAIL = 'dinesh@voltrixmedia.in';

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointerQuery = window.matchMedia('(pointer: fine)');

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  /* =========================================================
     Sticky Topbar & Mobile Hamburger Menu
     ========================================================= */
  function initNavigation() {
    const topbar = document.getElementById('topbar');
    const hero = document.getElementById('top');
    const toggle = document.getElementById('nav-toggle');
    const drawer = document.getElementById('mobile-nav-drawer');

    const updateTopbarScroll = () => {
      if (!topbar) return;
      const threshold = hero ? Math.max(160, hero.offsetHeight - 100) : 160;
      topbar.classList.toggle('is-scrolled', window.scrollY > threshold);
    };

    updateTopbarScroll();
    window.addEventListener('scroll', updateTopbarScroll, { passive: true });
    window.addEventListener('resize', updateTopbarScroll, { passive: true });

    if (!toggle || !drawer) return;

    function setMenuOpen(open) {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute(
        'aria-label',
        open ? 'Close navigation menu' : 'Open navigation menu'
      );
      if (topbar) topbar.classList.toggle('is-menu-open', open);
      drawer.hidden = !open;
      const overflowVal = open ? 'hidden' : '';
      document.documentElement.style.overflow = overflowVal;
      document.body.style.overflow = overflowVal;
    }

    toggle.addEventListener('click', () => {
      const isOpen = toggle.getAttribute('aria-expanded') === 'true';
      setMenuOpen(!isOpen);
    });

    drawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setMenuOpen(false));
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setMenuOpen(false);
        toggle.focus();
      }
    });

    document.addEventListener('click', (e) => {
      if (
        toggle.getAttribute('aria-expanded') === 'true' &&
        topbar &&
        !topbar.contains(e.target)
      ) {
        setMenuOpen(false);
      }
    });

    window.addEventListener(
      'resize',
      () => {
        if (window.innerWidth > 1080) {
          setMenuOpen(false);
        }
      },
      { passive: true }
    );
  }

  /* =========================================================
     Interactive 6-Stage Growth System
     ========================================================= */
  function initGrowthSystem() {
    const nodes = Array.from(document.querySelectorAll('.system-node'));
    const trackFill = document.getElementById('system-track-fill');
    const detailStep = document.getElementById('system-detail-step');
    const detailTitle = document.getElementById('system-detail-title');
    const detailText = document.getElementById('system-detail-text');
    if (!nodes.length || !trackFill) return;

    function activateStage(index) {
      const target = nodes[index];
      if (!target) return;

      nodes.forEach((node, i) => {
        const active = i === index;
        node.classList.toggle('is-active', active);
        node.setAttribute('aria-selected', String(active));
      });

      const pct = ((index + 1) / nodes.length) * 100;
      trackFill.style.width = `${pct}%`;

      if (detailStep) {
        detailStep.textContent = `STAGE 0${index + 1} / 0${nodes.length}`;
      }
      if (detailTitle) {
        detailTitle.textContent =
          target.querySelector('.node-title')?.textContent || '';
      }
      if (detailText) {
        detailText.textContent =
          target.querySelector('.node-desc')?.textContent || '';
      }
    }

    nodes.forEach((node, idx) => {
      node.addEventListener('click', () => activateStage(idx));
      node.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          const next = (idx + 1) % nodes.length;
          nodes[next].focus();
          activateStage(next);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          const prev = (idx - 1 + nodes.length) % nodes.length;
          nodes[prev].focus();
          activateStage(prev);
        }
      });
    });
  }

  /* =========================================================
     FAQ Accordion
     ========================================================= */
  function initFaq() {
    const triggers = Array.from(document.querySelectorAll('.faq-trigger'));
    if (!triggers.length) return;

    triggers.forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const isOpen = trigger.getAttribute('aria-expanded') === 'true';

        triggers.forEach((other) => {
          other.setAttribute('aria-expanded', 'false');
          const panel = other.nextElementSibling;
          if (panel) panel.hidden = true;
        });

        if (!isOpen) {
          trigger.setAttribute('aria-expanded', 'true');
          const panel = trigger.nextElementSibling;
          if (panel) panel.hidden = false;
        }
      });
    });
  }

  /* =========================================================
     Configurable Calendly Booking Links
     ========================================================= */
  function initBookingLinks() {
    const bookingLinks = document.querySelectorAll('[data-booking-cta]');
    const statusNote = document.getElementById('booking-status-note');

    bookingLinks.forEach((link) => {
      if (CALENDLY_BOOKING_URL) {
        link.setAttribute('href', CALENDLY_BOOKING_URL);
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
      } else {
        link.addEventListener('click', (e) => {
          const href = link.getAttribute('href');
          if (statusNote) statusNote.hidden = false;
          if (href === '#booking' || href === '#contact') {
            e.preventDefault();
            const target = document.getElementById(
              href === '#booking' ? 'booking' : 'contact'
            );
            if (target) {
              target.scrollIntoView({
                behavior: reducedMotionQuery.matches ? 'auto' : 'smooth',
              });
            }
          }
        });
      }
    });
  }

  /* =========================================================
     Email-Based Contact Form Submission
     ========================================================= */
  function initContactForm() {
    const form = document.getElementById('inquiry-form');
    const status = document.getElementById('form-status');
    if (!form || !status) return;

    form.addEventListener('submit', (e) => {
      e.preventDefault();

      const name = form.name.value.trim();
      const email = form.email.value.trim();
      const niche = form.niche.value.trim();
      const challenge = form.challenge.value.trim();
      const message = form.message.value.trim();

      if (!name || !email || !niche || !challenge || !message) {
        status.textContent = 'Please complete all fields before sending.';
        return;
      }

      const subject = `Growth Partnership Inquiry — ${name} (${niche})`;
      const bodyLines = [
        `Name: ${name}`,
        `Email: ${email}`,
        `Coaching / Business Niche: ${niche}`,
        `Current Challenge: ${challenge}`,
        '',
        'Message:',
        message,
      ];

      const mailtoHref = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(bodyLines.join('\n'))}`;

      status.innerHTML = `Opening your email draft to <a href="${mailtoHref}">${CONTACT_EMAIL}</a>.`;
      window.location.href = mailtoHref;
    });
  }

  /* =========================================================
     Desktop-Only Magnetic Buttons & Scroll Reveals
     ========================================================= */
  function initMagneticButtons() {
    if (reducedMotionQuery.matches || !finePointerQuery.matches) return;

    document.querySelectorAll('.magnetic-btn').forEach((btn) => {
      btn.addEventListener('mousemove', (e) => {
        const rect = btn.getBoundingClientRect();
        const x = clamp((e.clientX - rect.left - rect.width / 2) * 0.14, -6, 6);
        const y = clamp((e.clientY - rect.top - rect.height / 2) * 0.14, -6, 6);
        btn.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      });
      btn.addEventListener('mouseleave', () => {
        btn.style.transform = '';
      });
    });
  }

  function initReveals() {
    const elements = document.querySelectorAll('.reveal');
    if (reducedMotionQuery.matches || !('IntersectionObserver' in window)) {
      elements.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -24px 0px' }
    );

    elements.forEach((el) => observer.observe(el));
  }

  function init() {
    const yearEl = document.getElementById('current-year');
    if (yearEl) {
      yearEl.textContent = String(new Date().getFullYear());
    }

    initNavigation();
    initReveals();
    initGrowthSystem();
    initFaq();
    initBookingLinks();
    initContactForm();
    initMagneticButtons();
  }

  init();
})();
