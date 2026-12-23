/* ================================================================
   VSQC — hero + scroll-driven services showcase
   ----------------------------------------------------------------
   1. CONFIG            tweak timings here
   2. VideoStage        swaps 4 stacked <video> layers, never blank
   3. Scroll controller maps scroll position → step (-1 = hero, 0–6)
   4. Text              word-split titles, enter / leave classes
   5. Edge colour       blends the strip above the video
   6. Nav, menu, smooth scroll, visibility
   ================================================================ */
(() => {
  'use strict';

  /* ---------------------------------------------------------------
     1. CONFIG
     Clip map:  clip-1 hero loop
                clip-2 hero → service 1 transition
                clip-3 service 1 loop, clip-4 1 → 2, clip-5 service 2 loop …
                clip-15 service 7 loop
     --------------------------------------------------------------- */
  const CONFIG = {
    transitionRate: 2.2,  // transition clips are 10 s slow morphs → ~4.5 s on screen (faster drops frames = judder)
    catchUpRate: 3.5,     // if the user scrolls on mid-transition, finish it quickly
    snapGap: 220,         // ms of wheel silence that ends one scroll gesture (one gesture = one step)
    textDelay: 0.8,       // s after a transition starts that the new text slides in (after the screen colour has turned)
    startBlend: 0.3,      // tiny blend from a mid-loop frame into a transition's first frame
    crossfade: 0.7,       // backward / multi-step jumps (spec: 0.6–0.8 s)
    textFallback: 6000,   // show text anyway if a video never loads
  };

  /* TEMP preview: play only the moving part of new Flow transitions.
     hold = no matching new loop yet → stay on the transition's last frame. */
  const TRIM = {   // all transitions ≈ 2.0 s on screen
    2:  { start: 0.0, end: 5.3, rate: 2.5 },
    4:  { start: 0.0, end: 5.0, rate: 2.5 },
    6:  { start: 0.2, end: 6.2, rate: 3.0 },
    8:  { start: 0.0, end: 5.0, rate: 2.5 },
    10: { start: 0.1, end: 6.0, rate: 2.9 },
    12: { start: 0.0, end: 5.1, rate: 2.5 },
    14: { start: 0.1, end: 5.2, rate: 2.5 },
  };

  const clipSrc = (n) => `clip-${n}.mp4`;
  const loopClipFor = (step) => (step < 0 ? 1 : 3 + step * 2);
  const transitionClipFor = (step) => 2 + step * 2; // transition INTO `step`

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const once = (el, ev) => new Promise((r) => el.addEventListener(ev, r, { once: true }));
  const play = (v) => { const p = v.play(); if (p) p.catch(() => {}); };

  /* ---------------------------------------------------------------
     2. VideoStage
     - Each layer is a <video>. The visible one is `front`.
     - New content is always placed ON TOP of what is showing, and
       only once it has a decoded frame, so nothing blank ever shows.
     - Forward 1 step:   transition clip → instant cut to loop clip
     - Anything else:    crossfade straight to the target loop clip
     --------------------------------------------------------------- */
  class VideoStage {
    constructor(videos, onArrive) {
      this.layers = videos.map((el) => ({ el, clip: 0, used: 0 }));
      this.onArrive = onArrive;   // called when a step's visual has "landed"
      this.front = null;          // visible layer
      this.pending = null;        // layer being prepared for display
      this.current = null;        // step whose visual is showing / settling
      this.transition = null;     // { step, layer, queued, cued } while one plays
      this.token = 0;             // bumps on every new operation; stale ops bail
      this.z = 1;
      this.active = true;         // false when the section is off screen
    }

    /* Find the layer holding `clip`, or load it into the least-recently
       used layer that is not on screen or in use. */
    layerFor(clip, keep = []) {
      let layer = this.layers.find((l) => l.clip === clip);
      if (layer) return layer;
      const busy = new Set([this.front, this.pending, this.transition && this.transition.layer, ...keep]);
      const free = this.layers.filter((l) => !busy.has(l)).sort((a, b) => a.used - b.used);
      // Prefer layers that are already hidden; never blank one that is still on screen if avoidable
      layer = free.find((l) => !l.el.classList.contains('is-visible')) || free[0];
      if (!layer) return this.front; // should never happen with 4 layers
      layer.clip = clip;
      layer.used = performance.now();
      layer.el.src = clipSrc(clip);
      layer.el.preload = 'auto';
      layer.el.load();
      return layer;
    }

    /* Resolve once the layer has a frame to show (optionally at time 0). */
    async ready(layer, rewind) {
      const v = layer.el;
      if (v.readyState < 2) await Promise.race([once(v, 'loadeddata'), wait(8000)]);
      if (rewind && v.currentTime > 0.01) {
        v.currentTime = 0;
        await Promise.race([once(v, 'seeked'), wait(1500)]);
      }
    }

    /* Put `layer` on top. fade = 0 → instant cut. Others are hidden after. */
    reveal(layer, fade) {
      const v = layer.el;
      layer.used = performance.now();
      v.style.zIndex = ++this.z;
      v.style.transition = fade ? `opacity ${fade}s cubic-bezier(.45,0,.25,1)` : 'none';
      v.classList.add('is-visible');
      this.front = layer;
      if (this.pending === layer) this.pending = null;
      const hideOthers = () => {
        if (this.front !== layer) return;
        this.layers.forEach((l) => {
          if (l === layer || l === this.pending) return;
          l.el.style.transition = 'none';
          l.el.classList.remove('is-visible');
          l.el.pause();
        });
      };
      if (fade) setTimeout(hideOthers, fade * 1000 + 60);
      else requestAnimationFrame(() => requestAnimationFrame(hideOthers));
    }

    /* Public: go to a step (-1 = hero). */
    goTo(step) {
      const t = this.transition;
      if (t) {
        if (step === t.step) {                 // user came back to the step being entered
          t.queued = null;
          t.layer.el.playbackRate = CONFIG.transitionRate;
          return;
        }
        if (step === t.step + 1 && !reduceMotion.matches) {
          t.queued = step;                     // finish this one fast, then chain the next
          t.layer.el.playbackRate = CONFIG.catchUpRate;
          return;
        }
        this.transition = null;                // backward / far jump: cancel, crossfade
        this.crossfadeTo(step);
        return;
      }
      if (step === this.current) return;
      if (!reduceMotion.matches && this.current !== null && step === this.current + 1) {
        this.playTransition(step, false);
      } else {
        this.crossfadeTo(step, this.current === null ? 0.5 : CONFIG.crossfade);
      }
    }

    /* Forward one step: transition clip, then a frame-perfect cut to the loop. */
    async playTransition(step, chained) {
      const token = ++this.token;
      const layer = this.layerFor(transitionClipFor(step));
      const t = (this.transition = { step, layer, queued: null, cued: false });
      const v = layer.el;
      v.loop = false;
      this.pending = layer;
      await this.ready(layer, true);
      if (this.transition !== t || token !== this.token) return;

      const trim = TRIM[transitionClipFor(step)];
      if (trim) {
        v.currentTime = trim.start;
        await Promise.race([once(v, 'seeked'), wait(1500)]);
        if (this.transition !== t || token !== this.token) return;
      }
      v.playbackRate = trim ? trim.rate : CONFIG.transitionRate;

      // A loop clip only matches the transition's first frame at its own start/end.
      // Mid-loop, blend for a fraction of a second so the hand-off stays invisible.
      let blend = 0;
      const out = this.front && this.front.el;
      if (!chained && out && out.duration) {
        const pos = out.currentTime % out.duration;
        if (pos > 0.2 && out.duration - pos > 0.2) blend = CONFIG.startBlend;
      }
      if (trim && trim.blendIn) blend = trim.blendIn;
      this.reveal(layer, blend);
      if (this.active) play(v);

      // Second half (if any): load it and park it on its first used frame
      const nx = trim && trim.next;
      const l2 = nx ? this.layerFor(nx.clip, [layer]) : null;
      if (l2) {
        l2.el.loop = false;
        this.ready(l2).then(() => { l2.el.pause(); l2.el.currentTime = nx.start; });
      }

      // Preload the loop we will cut to
      this.layerFor(loopClipFor(step), l2 ? [layer, l2] : [layer]);

      // Text slides in alongside the video instead of waiting for it to finish
      setTimeout(() => {
        if (this.transition === t && !t.cued && t.queued === null) { t.cued = true; this.onArrive(step); }
      }, CONFIG.textDelay * 1000);

      const onEnded = () => {
        if (this.transition !== t) return;
        this.transition = null;
        this.current = step;
        if (t.queued !== null) { this.playTransition(t.queued, true); return; }
        if (!t.cued) this.onArrive(step);
        if (trim && trim.hold) return;
        this.cutToLoop(step);
      };
      if (trim) {
        let half2 = false, done = false;
        // checked every frame AND on the videos' own time events (frames can be throttled)
        const tick = () => {
          if (done || this.transition !== t) { done = true; return; }
          const cur = half2 ? l2.el : v;
          const end = half2 ? nx.end : trim.end;
          if (cur.currentTime >= end || cur.ended) {
            if (l2 && !half2) {               // join mid-spin: first half keeps spinning under a short fade
              half2 = true;
              l2.el.playbackRate = nx.rate;
              t.layer = l2;
              this.reveal(l2, nx.fade);
              if (this.active) play(l2.el);
              return;
            }
            done = true;
            cur.pause(); onEnded();
          }
        };
        const loop = () => { tick(); if (!done) requestAnimationFrame(loop); };
        requestAnimationFrame(loop);
        [v, l2 && l2.el].forEach((el) => {
          if (!el) return;
          el.addEventListener('timeupdate', tick);
          el.addEventListener('ended', tick);
          setTimeout(() => { el.removeEventListener('timeupdate', tick); el.removeEventListener('ended', tick); }, 15000);
        });
      } else {
        v.addEventListener('ended', onEnded, { once: true });
      }
    }

    /* Transition finished: its last frame == the loop's first frame → hard cut. */
    async cutToLoop(step) {
      const token = ++this.token;
      const layer = this.layerFor(loopClipFor(step));
      layer.el.loop = true;
      layer.el.playbackRate = 1;
      this.pending = layer;
      await this.ready(layer, true);   // while waiting, the transition's last frame stays up
      if (token !== this.token) return;
      this.reveal(layer, 0);
      if (this.active) play(layer.el);
      setTimeout(() => token === this.token && this.preloadAround(step), 300);
    }

    /* Backward / jump / reduced motion: soft crossfade to the target loop. */
    async crossfadeTo(step, fade = CONFIG.crossfade) {
      const token = ++this.token;
      this.current = step;
      const layer = this.layerFor(loopClipFor(step));
      if (layer === this.front) {
        if (this.active) play(layer.el);
        this.onArrive(step);
        return;
      }
      layer.el.loop = true;
      layer.el.playbackRate = 1;
      this.pending = layer;
      await this.ready(layer, false);
      if (token !== this.token) return;
      this.reveal(layer, fade);
      if (this.active) play(layer.el);
      setTimeout(() => token === this.token && this.onArrive(step), fade * 450);
      setTimeout(() => token === this.token && this.preloadAround(step), fade * 1000 + 200);
    }

    /* Keep the likely next clips loaded in the spare layers. */
    preloadAround(step) {
      const keep = [];
      const want = [];
      if (step + 1 <= 6) want.push(transitionClipFor(step + 1), loopClipFor(step + 1));
      if (step >= 0) want.push(loopClipFor(step - 1));
      want.forEach((clip) => keep.push(this.layerFor(clip, keep)));
    }

    /* Pause everything when the section is off screen. */
    setActive(on) {
      if (on === this.active) return;
      this.active = on;
      const v = this.front && this.front.el;
      if (!v) return;
      if (on && !v.ended) play(v);
      else v.pause();
    }
  }

  /* ---------------------------------------------------------------
     DOM
     --------------------------------------------------------------- */
  const nav = document.getElementById('nav');
  const showcase = document.querySelector('.showcase');
  const stageEl = document.getElementById('stage');
  const camera = document.getElementById('camera');
  const hero = document.getElementById('hero');
  const ui = document.getElementById('services-ui');
  const aboutEl = document.getElementById('about');
  // sections the nav links point to, in page order
  const navSections = ['about', 'achievements', 'systemeta', 'clients', 'team', 'contact']
    .map((id) => document.getElementById(id)).filter(Boolean);
  const articles = [...document.querySelectorAll('.svc')];
  const STEPS = articles.length;

  /* ---------------------------------------------------------------
     4. Text — split titles into masked words
     --------------------------------------------------------------- */
  articles.forEach((a) => {
    const h = a.querySelector('.svc__title');
    const words = h.textContent.trim().split(/\s+/);
    h.setAttribute('aria-label', h.textContent.trim());
    h.innerHTML = words
      .map((w, i) => `<span class="w" aria-hidden="true"><span style="--i:${i}">${w}</span></span>`)
      .join(' ');
  });

  const state = { step: null, shown: null, lock: null };
  let lockTimer = 0;
  let fallbackTimer = 0;

  function leave(a) {
    clearTimeout(a._t);
    if (!a.classList.contains('is-active')) return;
    a.classList.remove('is-active');
    a.classList.add('is-leaving');
    a._t = setTimeout(() => a.classList.remove('is-leaving'), 800);
  }

  function enter(step) {
    if (step !== state.step || state.shown === step) return;
    state.shown = step;
    if (step < 0) return;
    const a = articles[step];
    clearTimeout(a._t);
    a.classList.remove('is-leaving');
    void a.offsetWidth; // restart transitions from the hidden pose
    a.classList.add('is-active');
  }

  const stage = new VideoStage([...camera.querySelectorAll('video')], enter);

  /* ---------------------------------------------------------------
     3. Scroll controller
     p = how many screens we are into the showcase.
       p < 0.5          → hero (step -1)
       0.5 + i ≤ p      → service i (one screen each)
     --------------------------------------------------------------- */
  function setStep(step) {
    if (step === state.step) return;
    state.step = step;
    state.shown = null;
    articles.forEach(leave);
    clearTimeout(fallbackTimer);
    // Videos switched off in CSS (.stage__camera hidden): don't wait for (or download)
    // them — the text comes in right away. With videos on, text follows the video.
    if (getComputedStyle(camera).display === 'none') {
      // Balanced: the old text fades out fully, the page is nearly settled, then the
      // new text rises in. Touch: 0.9 s from finger lift — the old text (0.55 s fade)
      // is fully gone and the glide (0.85 s) has landed, so the two never overlap.
      // Laptop: counted from the scroll's halfway point.
      fallbackTimer = setTimeout(() => enter(step), window.VSQC && VSQC.lenis ? 350 : 900);
      return;
    }
    stage.goTo(step);
    fallbackTimer = setTimeout(() => enter(step), CONFIG.textFallback);
  }

  let heroP = 0;
  function onScroll() {
    const vh = stageEl.offsetHeight;
    const p = -showcase.getBoundingClientRect().top / vh;

    // Hero leaves with a little extra depth; services UI fades in
    heroP = clamp(p, 0, 1);
    hero.style.setProperty('--hero-p', reduceMotion.matches ? 0 : heroP.toFixed(4));
    hero.style.opacity = reduceMotion.matches ? String(1 - clamp(p * 2, 0, 1)) : '';
    const uiO = clamp((p - 0.3) / 0.3, 0, 1);
    ui.style.setProperty('--ui', uiO.toFixed(3));
    ui.classList.toggle('is-on', uiO > 0.5);

    // Nav bubble on the home page: "About" while the About section is on screen
    // (About has no page of its own), otherwise "Home". Other pages mark their own item.
    let navKey = 'home';
    if (aboutEl) {
      const r = aboutEl.getBoundingClientRect();
      if (r.top < innerHeight / 2 && r.bottom > innerHeight / 2) navKey = 'about';
    }
    if (navKey !== state.nav && window.VSQC && VSQC.setNav) { state.nav = navKey; VSQC.setNav(navKey); }

    const step = p < 0.5 ? -1 : clamp(Math.floor(p - 0.5), 0, STEPS - 1);
    if (state.lock !== null) {
      if (step !== state.lock) return;    // passing through steps during a jump
      state.lock = null;
    }
    setStep(step);
  }

  function unlock() {
    if (state.lock === null) return;
    clearTimeout(lockTimer);
    state.lock = null;
    onScroll();
  }
  // The user taking over the scroll mid-jump ends the jump
  ['wheel', 'touchstart', 'keydown'].forEach((ev) => addEventListener(ev, unlock, { passive: true }));

  /* Scroll so that `step` is centred in its range. Far jumps skip
     the intermediate transitions (crossfade straight to the target). */
  function scrollToStep(step) {
    const top = showcase.getBoundingClientRect().top + scrollY;
    const y = top + (step + 1) * stageEl.offsetHeight;
    const touchGlide = !(window.VSQC && VSQC.lenis) && !reduceMotion.matches;
    const far = state.step === null || Math.abs(step - state.step) > 1;
    // Touch: switch the text the moment the finger lifts (not halfway through the glide)
    if (far || touchGlide) {
      state.lock = step;
      setStep(step);
      clearTimeout(lockTimer);
      lockTimer = setTimeout(unlock, 5000);            // safety net if the scroll is interrupted
    }
    const lenis = window.VSQC && VSQC.lenis;
    if (lenis) {
      lenis.scrollTo(y, {
        duration: far ? 1.8 : 1.4,
        easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
        onComplete: far ? unlock : undefined,
      });
    } else if (reduceMotion.matches) {
      scrollTo(0, y);
      if (far) unlock();
    } else {
      // touch screens (no Lenis): our own fixed-time glide — the browser's
      // smooth scroll starts late or not at all on some phones
      glideTo(y, far ? 1100 : 850, unlock);
    }
  }
  let glideId = 0;
  function glideTo(y, ms, done) {
    const id = ++glideId, y0 = scrollY, t0 = performance.now();
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const frame = (now) => {
      if (id !== glideId) return;                       // a newer glide / a new touch took over
      const t = Math.min(1, (now - t0) / ms);
      scrollTo(0, y0 + (y - y0) * ease(t));
      if (t < 1) requestAnimationFrame(frame);
      else { glideId++; if (done) done(); }             // finished: the safety below stands down
    };
    requestAnimationFrame(frame);
    // Safety: if the phone drops animation frames (busy, battery saver), still land on
    // the target — otherwise the text (already switched) and the page would disagree
    // and the old service's text would come back.
    setTimeout(() => {
      if (id !== glideId) return;
      glideId++;
      scrollTo(0, y);
      if (done) done();
    }, ms + 250);
  }

  /* One scroll gesture = one step. Inside the showcase, wheel / swipe / keys
     move exactly one service (or hero ↔ service 1); a gesture keeps the page
     locked until it ends, so trackpad inertia can't skip ahead. Scrolling up
     from the hero or down past the last service scrolls the page normally. */
  const snap = { busyUntil: 0, lastWheel: 0, used: false, touchY: null };
  const nearestStep = () => {
    const p = -showcase.getBoundingClientRect().top / stageEl.offsetHeight;
    return p < -0.05 || p > STEPS + 0.05 ? null : clamp(Math.round(p) - 1, -1, STEPS - 1);
  };
  // Returns true when the gesture belongs to the showcase (caller blocks native scroll)
  function snapStep(dir) {
    if (reduceMotion.matches) return false;
    const from = nearestStep();
    if (from === null) return false;
    const to = from + dir;
    if (to < -1 || to > STEPS - 1) return false;       // leave the showcase normally
    const now = performance.now();
    if (now < snap.busyUntil || snap.used) return true;  // still moving / same gesture
    snap.used = true;
    snap.busyUntil = now + 1100;
    scrollToStep(to);
    return true;
  }
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;   // pinch-zoom / sideways
    const now = performance.now();
    if (now - snap.lastWheel > CONFIG.snapGap) {                       // a new gesture began
      snap.used = false;
      snap.startedOutside = nearestStep() === null;
    }
    snap.lastWheel = now;
    // A gesture that scrolled in from outside the showcase only lands; the next one steps
    if (snap.startedOutside && nearestStep() !== null) snap.used = true;
    if (snapStep(Math.sign(e.deltaY))) { e.preventDefault(); e.stopPropagation(); }
  }, { passive: false, capture: true });

  /* Touch (phones/tablets): one swipe = exactly one service, however fast the
     flick. Inside the showcase the native scroll is blocked while the finger
     moves; when the finger LIFTS, the page glides to the next/previous service.
     (Starting the glide on lift matters: real phones cancel a scripted scroll
     while the finger is still moving.) Lenis is off on touch screens (site.js),
     so the glide is the browser's own smooth scroll. */
  addEventListener('touchstart', (e) => { snap.touchY = e.touches[0].clientY; snap.used = false; }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (snap.touchY === null || reduceMotion.matches) return;
    const dy = snap.touchY - e.touches[0].clientY;
    const from = nearestStep();
    if (from === null || !dy) return;
    const to = from + Math.sign(dy);
    if (to >= -1 && to <= STEPS - 1) e.preventDefault();   // the showcase owns this swipe
  }, { passive: false });
  addEventListener('touchend', (e) => {
    if (snap.touchY === null) return;
    const dy = snap.touchY - e.changedTouches[0].clientY;
    snap.touchY = null;
    if (Math.abs(dy) > 30) snapStep(Math.sign(dy));
  }, { passive: true });

  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (document.getElementById('nav').classList.contains('is-open')) return;
    const down = ['ArrowDown', 'PageDown', ' '].includes(e.key) && !e.shiftKey;
    const up = ['ArrowUp', 'PageUp'].includes(e.key) || (e.key === ' ' && e.shiftKey);
    if (!down && !up) return;
    snap.used = false;
    if (snapStep(down ? 1 : -1)) e.preventDefault();
  });

  document.querySelectorAll('[data-scroll-step]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      if (window.VSQC && VSQC.closeMenu) VSQC.closeMenu();
      scrollToStep(Number(a.dataset.scrollStep));
    })
  );

  /* ---------------------------------------------------------------
     5. Edge colour — the picture starts below the nav bar (CSS). The
        strip above it is painted with the showing video's top-edge
        colours, re-sampled a few times a second because transitions
        morph them. No camera tilt / zoom: both made the video shake
        and showed its edges.
     --------------------------------------------------------------- */
  const media = stageEl.querySelector('.stage__media');
  setInterval(() => {
    if (showcase.hasAttribute('data-live')) return;   // laptop: the page already is the picture's colour
    if (stage.active && stage.front && window.VSQC && VSQC.sampleEdge) VSQC.sampleEdge(stage.front.el, media);
  }, 250);

  /* ---------------------------------------------------------------
     5b. Canvas picture + live page colour (laptop)
        The browser shows a <video> through its own colour path, which can
        differ from the colours a script reads from it (dark navy came out
        lighter on screen than the page). So the videos are not shown
        directly: every screen refresh their current frames are drawn into
        one canvas (crossfades included), and the page colour is read from
        those same pixels. Page and picture are then always exactly the same
        colour, also mid-transition while navy turns into a light colour.
        The text colour (light / dark) follows the picture's brightness, so
        it flips when the background really changes, not when the scroll does.
        The tool's small sparkle mark is painted over in the canvas itself.
     --------------------------------------------------------------- */
  const desk = matchMedia('(min-width: 821px)');
  const vids = [...camera.querySelectorAll('video')];
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d');
  // Colours are read from a tiny 2×1 copy of the finished picture: reading a
  // whole video frame back from the graphics card every refresh (what this did
  // before) was so heavy that videos started late and played jerky.
  const probe = document.createElement('canvas').getContext('2d');
  if (ctx && probe) {
    cv.className = 'stage__canvas';
    cv.setAttribute('aria-hidden', 'true');
    cv.width = 1280; cv.height = 720;
    camera.appendChild(cv);
    probe.canvas.width = 2; probe.canvas.height = 1;
    probe.imageSmoothingQuality = 'low';
    const W = cv.width, H = cv.height;
    const MARK = { x: 0.91 * W, y: 0.847 * H, r: 72 };   // the sparkle, same spot in every old clip
    const NEW_CLIPS = new Set([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]); // TEMP: new Flow clips installed so far
    const NEW_MARK = { x: 0.904 * W, y: 0.826 * H, r: 34, off: 52, dy: -12 };
    const patch = document.createElement('canvas').getContext('2d');
    patch.canvas.width = patch.canvas.height = NEW_MARK.r * 2;
    const patchMask = patch.createRadialGradient(NEW_MARK.r, NEW_MARK.r, 0, NEW_MARK.r, NEW_MARK.r, NEW_MARK.r);
    patchMask.addColorStop(0, 'rgba(0,0,0,1)'); patchMask.addColorStop(0.55, 'rgba(0,0,0,1)'); patchMask.addColorStop(1, 'rgba(0,0,0,0)');
    /* Same platform size in every service (the size of 06 Training / 07 Supply).
       Each loop clip's platform was measured (width, centre x, bottom y, as parts
       of the frame) and is scaled + moved to one target box; a transition glides
       from its start loop's box to its end loop's box along with its playback. */
    const SIZE = { w: 0.69, right: 0.955, by: 0.857 };   // platform width, its right end, its bottom
    const PLAT = {
      // [width, centre x, bottom y, right end] of the platform in each clip
      3: [0.775, 0.6075, 0.894, 0.9945], 5: [0.748, 0.621, 0.900, 0.9984], 7: [0.773, 0.6085, 0.894, 0.9953],
      9: [0.772, 0.609, 0.894, 0.9945], 11: [0.795, 0.5975, 0.892, 0.9992], 13: [0.673, 0.6475, 0.844, 0.9883], 15: [0.711, 0.6215, 0.869, 0.9836],
    };
    const fitOf = (n) => {
      const p = PLAT[n];
      if (!p) return { s: 1, dx: 0, dy: 0 };
      const s = SIZE.w / p[0];
      // every platform ends at the same spot, clear of the page's fade on the far right
      return { s, dx: SIZE.right - p[3] * s, dy: SIZE.by - p[2] * s };
    };
    const fitFor = (n, v) => {
      if (n % 2 || !n) return fitOf(n);
      const a = fitOf(n - 1), b = fitOf(n + 1), tr = TRIM[n];
      const t0 = tr ? tr.start : 0, t1 = tr ? tr.end : (v.duration || 1);
      let x = clamp((v.currentTime - t0) / (t1 - t0), 0, 1); x = x * x * (3 - 2 * x);
      return { s: a.s + (b.s - a.s) * x, dx: a.dx + (b.dx - a.dx) * x, dy: a.dy + (b.dy - a.dy) * x };
    };
    const mk = () => { const c = document.createElement('canvas').getContext('2d'); c.canvas.width = W; c.canvas.height = H; return c; };
    const lay = mk(), box = mk(), edge = mk();
    // the clip's empty left edge (no buildings there), squeezed to one column and
    // stretched across: its own dark-top / light-middle background, without smudges
    const small = (w, h) => { const c = document.createElement('canvas').getContext('2d'); c.canvas.width = w; c.canvas.height = h; c.imageSmoothingQuality = 'high'; return c; };
    const col = small(1, 90);
    box.imageSmoothingQuality = 'high';
    // soft edges for a scaled-down frame, so it melts into the background around it:
    // wide on the left, thin top and bottom (tall buildings), a hair on the right
    // (the platforms reach the clips' right edge, so it must not eat into them)
    { const gx = edge.createLinearGradient(0, 0, W, 0), gy = edge.createLinearGradient(0, 0, 0, H);
      gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(0.1, '#000'); gx.addColorStop(0.996, '#000'); gx.addColorStop(1, 'rgba(0,0,0,0)');
      gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(0.05, '#000'); gy.addColorStop(0.95, '#000'); gy.addColorStop(1, 'rgba(0,0,0,0)');
      edge.fillStyle = gx; edge.fillRect(0, 0, W, H);
      edge.globalCompositeOperation = 'destination-in'; edge.fillStyle = gy; edge.fillRect(0, 0, W, H); }
    let theme = null;
    /* The clips have ~16 real frames a second and transitions play 2.2× fast,
       so a navy ↔ light change arrives in visible steps — and the whole page
       follows it. During transitions each new frame is blended into the
       picture over ~50 ms (picture and page colour by the same amount, so
       they stay identical): the steps become one smooth change. */
    const comp = document.createElement('canvas').getContext('2d');
    comp.canvas.width = W; comp.canvas.height = H;
    const TAU = 0.05;                        // s, blend time during transitions
    let shown = null, lastT = 0, lastKey = '', settled = true;

    const drawFrame = (now) => {
      requestAnimationFrame(drawFrame);
      const dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 0;
      lastT = now;
      if (!desk.matches || !stage.active) { shown = null; return; }
      const layers = [];
      let key = '';
      for (const v of vids) {
        if (v.readyState < 2 || !v.videoWidth) continue;
        const a = +getComputedStyle(v).opacity;
        if (a > 0.003) { layers.push({ v, a, z: +v.style.zIndex || 0 }); key += v.currentTime.toFixed(3) + ':' + a.toFixed(3) + ';'; }
      }
      if (!layers.length) return;            // nothing decoded yet: keep the last picture
      // nothing new on screen (loops have 24 frames a second, the screen 60+): skip
      if (key === lastKey && settled) return;
      lastKey = key;
      layers.sort((p, q) => p.z - q.z);
      try {
        // framing: 0 = landing (pinned right), 1 = services; the landing → 01
        // transition glides from one to the other along with its own playback
        let fr = null;
        // blending (transitions): build the frame aside, then mix it in; otherwise
        // draw straight onto the visible canvas (one copy less per frame)
        const k = stage.transition && shown && dt ? 1 - Math.exp(-dt / TAU) : 1;
        const tgt = k < 1 ? comp : ctx;
        tgt.clearRect(0, 0, W, H);
        let oldA = 0;
        for (const { v, a } of layers) {
          const src = v.getAttribute('src') || '';
          const num = +((src.match(/clip-(\d+)\.mp4/) || [])[1] || 0);
          const f = fitFor(num, v);
          const plain = Math.abs(f.s - 1) < 0.002 && Math.abs(f.dx) < 0.001 && Math.abs(f.dy) < 0.001;
          // plain: straight onto the picture; scaled: the full frame aside first
          const dst = plain ? tgt : lay;
          if (plain) tgt.globalAlpha = a;
          else { lay.globalCompositeOperation = 'source-over'; lay.clearRect(0, 0, W, H); }
          dst.drawImage(v, 0, 0, W, H);
          if (NEW_CLIPS.has(num)) {
            // new Flow clips: sparkle sits on the platform rim edge -> clone a soft patch from just left of it
            const R = NEW_MARK.r, S2 = R * 2;
            patch.globalCompositeOperation = 'source-over';
            patch.clearRect(0, 0, S2, S2);
            patch.drawImage(dst.canvas, NEW_MARK.x - R - NEW_MARK.off, NEW_MARK.y - R - NEW_MARK.dy, S2, S2, 0, 0, S2, S2);
            patch.globalCompositeOperation = 'destination-in';
            patch.fillStyle = patchMask;
            patch.fillRect(0, 0, S2, S2);
            dst.drawImage(patch.canvas, NEW_MARK.x - R, NEW_MARK.y - R);
          }
          if (!plain) {
            // background: the left-edge column stretched across, then the frame on top,
            // scaled + moved to the shared box
            col.drawImage(v, 0, 0, v.videoWidth * 0.03, v.videoHeight, 0, 0, 1, 90);
            lay.globalCompositeOperation = 'destination-in';
            lay.drawImage(edge.canvas, 0, 0);
            box.clearRect(0, 0, W, H);
            box.drawImage(col.canvas, 0, 0, W, H);
            box.drawImage(lay.canvas, f.dx * W, f.dy * H, W * f.s, H * f.s);
            tgt.globalAlpha = a;
            tgt.drawImage(box.canvas, 0, 0);
          }
          if (!NEW_CLIPS.has(num)) oldA += a;
          let ft = 1;
          if (/clip-1\.mp4/.test(src)) ft = 0;
          else if (/clip-2\.mp4/.test(src) && v.duration) {
            const tr = TRIM[2], a0 = tr ? tr.start : 0, a1 = tr ? tr.end : v.duration;
            const x = clamp((v.currentTime - a0) / (a1 - a0), 0, 1); ft = x * x * (3 - 2 * x);
          }
          fr = fr === null ? ft : fr + (ft - fr) * a;
        }
        tgt.globalAlpha = 1;
        // the two colour spots (plain background top-left, beside the mark), tiny copy
        probe.clearRect(0, 0, 2, 1);
        probe.drawImage(tgt.canvas, W * 0.02, H * 0.04, W * 0.03, H * 0.04, 0, 0, 1, 1);
        probe.drawImage(tgt.canvas, W * 0.955, H * 0.82, W * 0.03, H * 0.04, 1, 0, 1, 1);
        const d = probe.getImageData(0, 0, 2, 1).data;
        let bg = [d[0], d[1], d[2]];
        const mrgb = `${d[4]}, ${d[5]}, ${d[6]}`;
        // cover the sparkle with the colour right next to it
        const g = tgt.createRadialGradient(MARK.x, MARK.y, 0, MARK.x, MARK.y, MARK.r);
        g.addColorStop(0, `rgb(${mrgb})`); g.addColorStop(0.5, `rgb(${mrgb})`); g.addColorStop(1, `rgba(${mrgb}, 0)`);
        if (oldA > 0.003) {
          tgt.globalAlpha = Math.min(1, oldA);
          tgt.fillStyle = g;
        tgt.fillRect(MARK.x - MARK.r, MARK.y - MARK.r, MARK.r * 2, MARK.r * 2);
          tgt.globalAlpha = 1;
        }

        // blend into what is on screen (transitions) or replace it (loops)
        if (k < 1) { ctx.globalAlpha = k; ctx.drawImage(comp.canvas, 0, 0); ctx.globalAlpha = 1; }
        ctx.globalAlpha = 1;
        const prev = shown;
        shown = shown && k < 1 ? shown.map((c, i) => c + (bg[i] - c) * k) : bg.slice();
        // keep redrawing while the blend is still catching up
        settled = k >= 1 || !prev || Math.max(...shown.map((c, i) => Math.abs(c - bg[i]))) < 0.5;
        bg = shown;
        const rgb = bg.map(Math.round).join(', ');

        const fs = fr.toFixed(4);
        if (fs !== camera._f) { camera._f = fs; camera.style.setProperty('--f', fs); }
        if (rgb !== showcase._live) {
          showcase._live = rgb;
          showcase.style.setProperty('--bg', `rgb(${rgb})`);
          showcase.style.setProperty('--bg-rgb', rgb);
          const lum = (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255;
          const next = theme === 'dark' ? (lum > 0.5 ? 'light' : 'dark') : (lum < 0.42 ? 'dark' : 'light');
          if (next !== theme) { theme = next; showcase.dataset.theme = next; }
        }
        if (!showcase.hasAttribute('data-live')) { showcase.setAttribute('data-live', ''); media.style.removeProperty('--edge'); }
      } catch (e) {
        // canvas blocked for some reason: fall back to showing the videos themselves
        showcase.removeAttribute('data-live');
      }
    };
    requestAnimationFrame(drawFrame);
    desk.addEventListener('change', () => {
      if (desk.matches) return;
      showcase.removeAttribute('data-live');
      ['--bg', '--bg-rgb'].forEach((p) => showcase.style.removeProperty(p));
      camera.style.removeProperty('--f'); camera._f = null;
      showcase._live = null; theme = null; lastKey = '';
    });
  }
  /* ---------------------------------------------------------------
     6. Visibility + start-up (nav, menu and smooth scroll live in site.js)
     --------------------------------------------------------------- */
  // Pause videos when the showcase is off screen or the tab is hidden
  new IntersectionObserver(([e]) => stage.setActive(e.isIntersecting && !document.hidden))
    .observe(showcase);
  document.addEventListener('visibilitychange', () => {
    const r = showcase.getBoundingClientRect();
    stage.setActive(!document.hidden && r.bottom > 0 && r.top < innerHeight);
  });

  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);

  // Arriving from another page via index.html#services → open on service 1
  if (location.hash === '#services') {
    history.replaceState(null, '', location.pathname);
    const y = showcase.offsetTop + stageEl.offsetHeight;
    const lenis = window.VSQC && VSQC.lenis;
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
    else scrollTo(0, y);
  }
  // …and via index.html#about, #achievements … #contact → that section, just under the nav bar
  const hashEl = navSections.find((el) => location.hash === '#' + el.id);
  if (hashEl) {
    history.replaceState(null, '', location.pathname);
    const y = hashEl.getBoundingClientRect().top + scrollY - 80;
    const lenis = window.VSQC && VSQC.lenis;
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
    else scrollTo(0, y);
  }
  onScroll();
})();
