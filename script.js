(() => {
  'use strict';

  // Configurable Calendly URL — replace empty string with your live Calendly link when ready
  const CALENDLY_BOOKING_URL = '';
  const CONTACT_EMAIL = 'dinesh@voltrixmedia.in';

  // Optional future Reels config: populate url/title/topic when real Reel URLs are ready
  const INSTAGRAM_REELS = [];

  const FRAME_COUNT = 96;
  const FRAME_DIR = 'video_frames_24fps';
  const SMOOTHING_SPEED = 14;
  const CONCURRENT_LOADS = 8;
  const MASK_W = 320;
  const MASK_H = 180;

  const stage = document.querySelector('.bg-stage');
  const canvas = document.getElementById('sequence-canvas');
  const ctx = canvas.getContext('2d', { alpha: true });
  const wordmark = document.querySelector('.portfolio-wordmark');

  const frames = new Array(FRAME_COUNT).fill(null);
  const masks = new Array(FRAME_COUNT).fill(null);
  const loaded = new Array(FRAME_COUNT).fill(false);

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointerQuery = window.matchMedia('(pointer: fine)');

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = MASK_W;
  maskCanvas.height = MASK_H;
  const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });

  const compCanvas = document.createElement('canvas');
  const compCtx = compCanvas.getContext('2d');

  let maskSupported = true;
  let targetProgress = 0;
  let currentProgress = 0;
  let lastRenderedFrame = -1;
  let rafId = 0;
  let lastTimestamp = 0;

  function getFramePath(index) {
    const number = String(index + 1).padStart(4, '0');
    return `${FRAME_DIR}/frame_${number}.png`;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function getScrollProgress() {
    const maxScroll =
      document.documentElement.scrollHeight - window.innerHeight;
    if (maxScroll <= 0) return 0;
    return clamp(window.scrollY / maxScroll, 0, 1);
  }

  /* =========================================================
     Exterior Studio Matte Separation (Silhouette Envelope)
     Fills the entire subject silhouette from left-edge to
     right-edge per scanline so dark hair, eyes, eyebrows,
     and suit remain 100% opaque in front of PORTFOLIO.
     ========================================================= */
  function createAlphaMask(img) {
    if (!maskSupported) return null;
    try {
      maskCtx.clearRect(0, 0, MASK_W, MASK_H);
      maskCtx.drawImage(img, 0, 0, MASK_W, MASK_H);
      const pixels = maskCtx.getImageData(0, 0, MASK_W, MASK_H).data;

      const leftRaw = new Int16Array(MASK_H).fill(-1);
      const rightRaw = new Int16Array(MASK_H).fill(-1);
      const watermarkCutY = Math.floor(MASK_H * 0.72);
      const watermarkCutX = Math.floor(MASK_W * 0.86);

      for (let y = 0; y < MASK_H; y++) {
        const maxX = y >= watermarkCutY ? watermarkCutX : MASK_W - 1;
        let first = -1;
        let last = -1;

        for (let x = 0; x <= maxX; x++) {
          const p = (y * MASK_W + x) * 4;
          if (pixels[p] >= 8 || pixels[p + 1] >= 8 || pixels[p + 2] >= 8) {
            if (first === -1) first = x;
            last = x;
          }
        }

        if (first !== -1 && last - first >= 2) {
          leftRaw[y] = first;
          rightRaw[y] = last;
        }
      }

      // Vertical envelope smoothing (closes any tiny crown/edge dips)
      const leftBound = new Int16Array(MASK_H).fill(-1);
      const rightBound = new Int16Array(MASK_H).fill(-1);

      for (let y = 0; y < MASK_H; y++) {
        let minL = MASK_W;
        let maxR = -1;
        const y0 = Math.max(0, y - 2);
        const y1 = Math.min(MASK_H - 1, y + 2);
        for (let yy = y0; yy <= y1; yy++) {
          if (leftRaw[yy] !== -1) {
            if (leftRaw[yy] < minL) minL = leftRaw[yy];
            if (rightRaw[yy] > maxR) maxR = rightRaw[yy];
          }
        }
        if (maxR !== -1) {
          leftBound[y] = minL;
          rightBound[y] = maxR;
        }
      }

      const outCanvas = document.createElement('canvas');
      outCanvas.width = MASK_W;
      outCanvas.height = MASK_H;
      const outCtx = outCanvas.getContext('2d');
      const outData = outCtx.createImageData(MASK_W, MASK_H);
      const data = outData.data;

      for (let y = 0; y < MASK_H; y++) {
        const l = leftBound[y];
        const r = rightBound[y];
        if (l === -1) continue;

        const feather = 3;
        const startX = Math.max(0, l - feather);
        const endX = Math.min(MASK_W - 1, r + feather);

        for (let x = startX; x <= endX; x++) {
          let a = 255;
          if (x < l) {
            a = Math.round(((x - (l - feather)) / feather) * 255);
          } else if (x > r) {
            a = Math.round((((r + feather) - x) / feather) * 255);
          }
          const p = (y * MASK_W + x) * 4;
          data[p] = 255;
          data[p + 1] = 255;
          data[p + 2] = 255;
          data[p + 3] = clamp(a, 0, 255);
        }
      }

      outCtx.putImageData(outData, 0, 0);
      return outCanvas;
    } catch {
      maskSupported = false;
      stage.classList.add('is-fallback-blend');
      return null;
    }
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = stage.clientWidth || window.innerWidth;
    const height = stage.clientHeight || window.innerHeight;
    const targetW = Math.max(1, Math.round(width * dpr));
    const targetH = Math.max(1, Math.round(height * dpr));

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      lastRenderedFrame = -1;
      render(currentProgress, true);
    }
  }

  function findNearestLoaded(targetIndex) {
    if (loaded[targetIndex]) return targetIndex;
    for (let offset = 1; offset < FRAME_COUNT; offset++) {
      const prev = targetIndex - offset;
      if (prev >= 0 && loaded[prev]) return prev;
      const next = targetIndex + offset;
      if (next < FRAME_COUNT && loaded[next]) return next;
    }
    return -1;
  }

  function drawFrameSource(index, alpha) {
    const img = frames[index];
    if (!img) return;

    const cw = canvas.width;
    const ch = canvas.height;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    if (!iw || !ih) return;

    const scale = Math.max(cw / iw, ch / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (cw - dw) * 0.5;
    const dy = (ch - dh) * 0.08;

    const mask = masks[index];
    if (mask) {
      if (compCanvas.width !== iw || compCanvas.height !== ih) {
        compCanvas.width = iw;
        compCanvas.height = ih;
      }
      compCtx.globalCompositeOperation = 'source-over';
      compCtx.clearRect(0, 0, iw, ih);
      compCtx.drawImage(img, 0, 0, iw, ih);
      compCtx.globalCompositeOperation = 'destination-in';
      compCtx.drawImage(mask, 0, 0, iw, ih);
      compCtx.globalCompositeOperation = 'source-over';

      ctx.globalAlpha = alpha;
      ctx.drawImage(compCanvas, dx, dy, dw, dh);
    } else {
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, dx, dy, dw, dh);
    }
  }

  function render(progress, force = false) {
    const exactFrame = clamp(progress, 0, 1) * (FRAME_COUNT - 1);
    if (!force && Math.abs(exactFrame - lastRenderedFrame) < 0.001) {
      return;
    }

    const lowIdx = Math.floor(exactFrame);
    const highIdx = Math.min(FRAME_COUNT - 1, lowIdx + 1);
    const frac = exactFrame - lowIdx;

    const resolvedLow = findNearestLoaded(lowIdx);
    if (resolvedLow === -1) return;

    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    drawFrameSource(resolvedLow, 1);

    if (
      resolvedLow === lowIdx &&
      highIdx !== lowIdx &&
      loaded[highIdx] &&
      frac > 0.005
    ) {
      drawFrameSource(highIdx, frac);
    }

    ctx.globalAlpha = 1;
    lastRenderedFrame = exactFrame;
  }

  function updateBackdropDepth() {
    if (!wordmark || reducedMotionQuery.matches) return;
    const offset = Math.min(window.scrollY * 0.08, 90);
    wordmark.style.transform = `translate3d(0, ${offset}px, -40px)`;
  }

  function tick(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;

    if (reducedMotionQuery.matches) {
      currentProgress = targetProgress;
    } else {
      const ease = 1 - Math.exp(-SMOOTHING_SPEED * dt);
      currentProgress += (targetProgress - currentProgress) * ease;
    }

    if (Math.abs(targetProgress - currentProgress) < 0.0001) {
      currentProgress = targetProgress;
      render(currentProgress);
      rafId = 0;
      lastTimestamp = 0;
      return;
    }

    render(currentProgress);
    rafId = window.requestAnimationFrame(tick);
  }

  function startAnimationLoop() {
    if (!rafId) {
      lastTimestamp = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function onScroll() {
    targetProgress = getScrollProgress();
    updateBackdropDepth();

    if (reducedMotionQuery.matches) {
      currentProgress = targetProgress;
      render(currentProgress);
      return;
    }
    startAnimationLoop();
  }

  function loadFrame(index) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = getFramePath(index);

      const finish = () => {
        frames[index] = img;
        masks[index] = createAlphaMask(img);
        loaded[index] = true;

        const currentIdx = Math.round(currentProgress * (FRAME_COUNT - 1));
        if (Math.abs(currentIdx - index) <= 1 || lastRenderedFrame === -1) {
          render(currentProgress, true);
        }
        resolve();
      };

      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(finish, finish);
        } else {
          finish();
        }
      };

      img.onerror = () => resolve();
    });
  }

  async function preloadFrames(priorityIndex) {
    await loadFrame(priorityIndex);

    const queue = [];
    for (let offset = 1; offset < FRAME_COUNT; offset++) {
      const next = priorityIndex + offset;
      const prev = priorityIndex - offset;
      if (next < FRAME_COUNT) queue.push(next);
      if (prev >= 0) queue.push(prev);
    }

    let cursor = 0;
    async function worker() {
      while (cursor < queue.length) {
        const idx = queue[cursor++];
        await loadFrame(idx);
      }
    }

    const workers = [];
    for (let i = 0; i < CONCURRENT_LOADS; i++) {
      workers.push(worker());
    }
    await Promise.all(workers);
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
     Optional Real Reels Populator (for future Reel URLs)
     ========================================================= */
  function initInstagramReels() {
    if (!INSTAGRAM_REELS.length) return;
    const grid = document.getElementById('instagram-reels-grid');
    if (!grid) return;

    grid.hidden = false;
    grid.innerHTML = '';
    INSTAGRAM_REELS.slice(0, 3).forEach((reel) => {
      const slot = document.createElement('div');
      slot.className = 'ig-reel-slot';

      const badge = document.createElement('span');
      badge.className = 'reel-badge';
      badge.textContent = reel.topic || 'REEL';

      const center = document.createElement('div');
      center.className = 'reel-center';
      const title = document.createElement('h4');
      title.textContent = reel.title || 'Instagram Reel';
      center.appendChild(title);

      const link = document.createElement('a');
      link.className = 'reel-link';
      link.href = reel.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Watch on Instagram →';

      slot.append(badge, center, link);
      grid.appendChild(slot);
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

    targetProgress = getScrollProgress();
    currentProgress = targetProgress;

    resizeCanvas();
    updateBackdropDepth();
    initReveals();
    initGrowthSystem();
    initFaq();
    initBookingLinks();
    initInstagramReels();
    initContactForm();
    initMagneticButtons();

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener(
      'resize',
      () => {
        resizeCanvas();
        targetProgress = getScrollProgress();
      },
      { passive: true }
    );

    const initialIndex = clamp(
      Math.round(currentProgress * (FRAME_COUNT - 1)),
      0,
      FRAME_COUNT - 1
    );
    preloadFrames(initialIndex);
  }

  init();
})();
