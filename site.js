/* Nav bar: option B (white glass) is fixed on every page via <html data-navopt="b"> */
/* ================================================================
   VSQC — shared behaviour for every page
   1. Smooth scroll (Lenis)        5. Standards search + accordion
   2. Nav + menu                   6. Contact tabs + prefill
   3. Scroll reveals + parallax    7. Forms (endpoint or email)
   4. Background video pausing     8. Portal links
   Settings come from window.VSQC_CONFIG (set in _build/content.py).
   ================================================================ */
(() => {
  'use strict';

  const CONFIG = window.VSQC_CONFIG || {};
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const VSQC = (window.VSQC = window.VSQC || {});

  /* ---------- 1. Smooth inertial scrolling (wheel only; touch stays native) ---------- */
  let lenis = null;
  // not on touch screens: phones scroll natively, and Lenis would fight the services snap points
  if (window.Lenis && !reduceMotion && !matchMedia('(pointer: coarse)').matches) {
    lenis = new window.Lenis({ lerp: 0.085, wheelMultiplier: 0.9 });
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }
  VSQC.lenis = lenis;

  // Smooth in-page anchor links (#what-we-do etc.)
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest('a[href^="#"]');
    if (!a || a.hasAttribute('data-scroll-step')) return;
    const id = a.getAttribute('href').slice(1);
    const target = id && document.getElementById(id);
    if (!target) return;
    ev.preventDefault();
    VSQC.closeMenu();
    const y = target.getBoundingClientRect().top + scrollY - (id === 'main' ? 0 : 80);
    // Home: About sits below all seven service screens. Racing past them flashed their
    // colours, so the page softly fades straight to it instead.
    if (document.querySelector('.showcase') && document.startViewTransition && !reduceMotion && Math.abs(y - scrollY) > innerHeight * 1.5) {
      document.startViewTransition(() => {
        document.documentElement.classList.add('arrive');
        if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
        else scrollTo(0, y);
        dispatchEvent(new Event('scroll'));
        target.querySelectorAll('.lw').forEach((w) => w.classList.add('on'));
      });
      return;
    }
    if (lenis) lenis.scrollTo(y, { duration: 1.4 });
    else scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  /* ---------- 2. Nav: solid once scrolled; mobile menu ---------- */
  const nav = document.getElementById('nav');
  const onScrollNav = () => nav && nav.classList.toggle('is-solid', scrollY > 24);
  addEventListener('scroll', onScrollNav, { passive: true });
  onScrollNav();

  /* Glass highlight follows the pointer (decorative, mouse only) */
  document.querySelectorAll('[data-glass]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
      el.style.setProperty('--glow', '1');
    });
    el.addEventListener('pointerleave', () => el.style.setProperty('--glow', '0.5'));
  });

  // Lets the home page mark "Services" active while the showcase is on screen
  VSQC.setNav = (key) => {
    document.querySelectorAll('.menu__link[data-nav], .nav__link[data-nav], .nav__cta[data-nav]').forEach((a) => {
      if (a.dataset.nav === key) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  };

  /* Menu: the pill's dropdown holds every link */
  const toggle = document.querySelector('.nav__toggle');
  const menu = document.getElementById('menu');
  const scrim = document.querySelector('.nav__scrim');
  const toggleText = document.querySelector('.nav__toggle-text');
  const isOpen = () => nav.classList.contains('is-open');

  function setMenu(open, { instant = false, restoreFocus = true } = {}) {
    if (!toggle || open === isOpen()) return;
    // Keyboard-driven close happens instantly — no animation on repeated actions
    nav.classList.toggle('no-motion', instant);
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (toggleText) toggleText.textContent = open ? 'Close' : 'Menu';
    menu.inert = !open;
    if (lenis) open ? lenis.stop() : lenis.start();
    if (open) {
      const first = menu.querySelector('[aria-current="page"]') || menu.querySelector('a');
      requestAnimationFrame(() => first && first.focus({ preventScroll: true }));
    } else if (restoreFocus && menu.contains(document.activeElement)) {
      toggle.focus({ preventScroll: true });
    }
    if (instant) requestAnimationFrame(() => requestAnimationFrame(() => nav.classList.remove('no-motion')));
  }
  VSQC.closeMenu = () => setMenu(false, { restoreFocus: false });

  if (toggle) {
    menu.inert = true;
    toggle.setAttribute('aria-label', 'Open menu');
    toggle.addEventListener('click', () => setMenu(!isOpen()));
    scrim.addEventListener('click', () => setMenu(false));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false, { restoreFocus: false }); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) setMenu(false, { instant: true }); });
    // Tabbing out of the nav closes the menu
    nav.addEventListener('focusout', (e) => { if (isOpen() && e.relatedTarget && !nav.contains(e.relatedTarget)) setMenu(false, { restoreFocus: false }); });
  }

  /* Desktop: hovering "Services" opens the services list with a live preview.
     Clicking "Services" goes straight to service 01 on the home page. */
  const megaBtn = document.querySelector('.nav__dd .nav__link');
  const mega = document.getElementById('nav-mega');
  if (megaBtn && mega) {
    const isMega = () => nav.classList.contains('is-mega');
    const setMega = (open) => {
      if (open === isMega()) return;
      nav.classList.toggle('is-mega', open);
      megaBtn.setAttribute('aria-expanded', String(open));
      mega.inert = !open;
    };
    mega.inert = true;
    const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
    megaBtn.addEventListener('click', (e) => {
      // touch screens: first tap opens the list, a second tap follows the link
      if (!fine && !isMega()) { e.preventDefault(); e.stopImmediatePropagation(); setMega(true); return; }
      setMega(false);
    });
    if (fine) {
      let closeTimer = 0;
      const dd = megaBtn.parentElement;
      [dd, mega].forEach((el) => {
        el.addEventListener('mouseenter', () => { clearTimeout(closeTimer); setMega(true); });
        el.addEventListener('mouseleave', () => { closeTimer = setTimeout(() => setMega(false), 160); });
      });
    }
    mega.addEventListener('click', (e) => { if (e.target.closest('a')) setMega(false); });
    document.addEventListener('click', (e) => { if (isMega() && !nav.contains(e.target)) setMega(false); });
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isMega()) { setMega(false); megaBtn.focus({ preventScroll: true }); }
    });
    nav.addEventListener('focusout', (e) => { if (isMega() && e.relatedTarget && !nav.contains(e.relatedTarget)) setMega(false); });
  }

  /* ---------- 3. Reveal-on-scroll + hero parallax ---------- */
  const revealEls = document.querySelectorAll('.rv');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.classList.add('in');
        io.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    // Stagger siblings that enter together
    revealEls.forEach((el) => {
      const sibs = [...el.parentElement.children].filter((c) => c.classList.contains('rv'));
      el.style.setProperty('--d', `${Math.min(sibs.indexOf(el), 6) * 70}ms`);
      io.observe(el);
    });
  } else {
    revealEls.forEach((el) => el.classList.add('in'));
  }

  /* Videos start below the nav bar. The strip above them is painted with the
     video's own top-edge colours (sampled left → right), so there is no band. */
  const edgeCanvas = document.createElement('canvas');
  edgeCanvas.width = 24;
  edgeCanvas.height = 1;
  const edgeCtx = edgeCanvas.getContext('2d', { willReadFrequently: true });
  VSQC.sampleEdge = (video, target) => {
    if (!edgeCtx || video.readyState < 2 || !video.videoWidth) return;
    try {
      // The part of the video that is on screen, and where it sits in `target`
      const r = video.getBoundingClientRect(), t = target.getBoundingClientRect();
      const x0 = Math.max(r.left, t.left), x1 = Math.min(r.right, t.right);
      if (x1 <= x0 || !t.width) return;
      const vw = video.videoWidth;
      const sx = ((x0 - r.left) / r.width) * vw, sw = ((x1 - x0) / r.width) * vw;
      edgeCtx.drawImage(video, sx, 0, sw, 2, 0, 0, 24, 1);   // the very top rows only
      const d = edgeCtx.getImageData(0, 0, 24, 1).data;
      const stops = [];
      for (let i = 0; i < 24; i++) {
        const at = ((x0 - t.left + (i / 23) * (x1 - x0)) / t.width) * 100;
        stops.push(`rgb(${d[i * 4]}, ${d[i * 4 + 1]}, ${d[i * 4 + 2]}) ${at.toFixed(1)}%`);
      }
      target.style.setProperty('--edge', `linear-gradient(90deg, ${stops.join(', ')})`);
    } catch (e) { /* canvas blocked: keep the plain page colour */ }
  };
  document.querySelectorAll('.phero__video').forEach((v) => {
    const media = v.closest('.phero__media');
    const sample = () => VSQC.sampleEdge(v, media);
    v.addEventListener('loadeddata', sample);
    v.addEventListener('seeked', sample);
    sample();
  });

  const parallax = document.querySelector('[data-parallax]');
  const pheroInner = document.querySelector('.phero__inner');
  if (parallax && !reduceMotion) {
    let ticking = false;
    const update = () => {
      ticking = false;
      const h = innerHeight;
      const p = Math.min(1, Math.max(0, scrollY / h));
      // video drifts slower than the page and eases back (depth), text lifts away faster
      parallax.style.transform = `translate3d(0, ${(p * h * 0.22).toFixed(1)}px, 0) scale(${(1 - p * 0.06).toFixed(4)})`;
      if (pheroInner) {
        pheroInner.style.transform = `translate3d(0, ${(-p * h * 0.12).toFixed(1)}px, 0)`;
        pheroInner.style.opacity = String(1 - p * 1.4);
      }
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }

  // About timeline (three chapters): when in view, the line runs across and the chapters light up one after another
  document.querySelectorAll('[data-ch]').forEach((ch) => {
    const cols = [...ch.querySelectorAll('.ch__col')];
    const go = () => { ch.style.setProperty('--cp', 1); cols.forEach((c, i) => setTimeout(() => c.classList.add('is-on'), reduceMotion ? 0 : 150 + i * 800)); };
    if (reduceMotion || !('IntersectionObserver' in window)) { go(); return; }
    const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { go(); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(ch);
  });

  // Team photos: drop a file at team/<first-last>.jpg and it replaces the initials automatically
  document.querySelectorAll('[data-photo]').forEach((box) => {
    const img = new Image();
    img.onload = () => { box.style.backgroundImage = `url("${box.dataset.photo}")`; box.classList.add('has-photo'); };
    img.src = box.dataset.photo;
  });

  // Team mosaic (team page hero): a soft light wave moves across the tiles, a few at a time
  document.querySelectorAll('[data-mosaic]').forEach((grid) => {
    const tiles = [...grid.querySelectorAll('.mz')];
    if (reduceMotion || !tiles.length) return;
    let k = 0;
    setInterval(() => {
      tiles.forEach((t) => t.classList.remove('is-lit'));
      for (let j = 0; j < 3; j++) tiles[(k + j * 6) % tiles.length].classList.add('is-lit');
      k = (k + 1) % tiles.length;
    }, 900);
  });

  // Statement words light up one by one as the line scrolls up the screen
  document.querySelectorAll('[data-light-words]').forEach((el) => {
    if (reduceMotion) return;
    const words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.innerHTML = '';
    const spans = words.map((w, i) => {
      const s = document.createElement('span');
      s.className = new RegExp(el.dataset.lightKey || '^properly', 'i').test(w) ? 'lw lw--key' : 'lw';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = w;
      el.append(s, i < words.length - 1 ? ' ' : '');
      return s;
    });
    el.classList.add('is-scrub');
    let ticking = false;
    const update = () => {
      ticking = false;
      const r = el.getBoundingClientRect();
      const h = innerHeight;
      // 0 when the line's top reaches 85% down the screen, 1 when its bottom reaches 45%
      const p = document.documentElement.classList.contains('arrive') ? 1   // opened from the menu: readable at once
        : Math.min(1, Math.max(0, (h * 0.85 - r.top) / (h * 0.4 + r.height)));
      const lit = Math.round(p * spans.length);
      spans.forEach((s, i) => { if (i < lit) s.classList.add('on'); });   // once lit, words stay lit (no fading on scroll-up)
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    addEventListener('resize', update);
    update();
  });

  /* ---------- 4. Pause background videos when off screen ---------- */
  const bgVideos = document.querySelectorAll('video[data-autopause]');
  if (bgVideos.length && 'IntersectionObserver' in window) {
    const vio = new IntersectionObserver((entries) => entries.forEach((en) => {
      const v = en.target;
      if (en.isIntersecting && !document.hidden) { const p = v.play(); if (p) p.catch(() => {}); }
      else v.pause();
    }));
    bgVideos.forEach((v) => vio.observe(v));
  }

  /* ---------- 5. Standards: search + accordion ---------- */
  document.querySelectorAll('[data-standards]').forEach((box) => {
    const items = [...box.querySelectorAll('.std')];
    const input = box.querySelector('[data-standards-search]');
    const count = box.querySelector('[data-standards-count]');
    const empty = box.querySelector('[data-standards-empty]');
    items.forEach((li) => {
      const btn = li.querySelector('.std__btn');
      const panel = li.querySelector('.std__panel');
      btn.addEventListener('click', () => {
        const open = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', String(open));
        panel.hidden = !open;
      });
    });
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      let shown = 0;
      items.forEach((li) => {
        const hit = !q || li.dataset.search.includes(q);
        li.hidden = !hit;
        if (hit) shown++;
      });
      count.textContent = `${shown} standard${shown === 1 ? '' : 's'}`;
      empty.hidden = shown !== 0;
    });
  });

  /* ---------- 6. Contact tabs + prefill from the URL ---------- */
  const tabs = [...document.querySelectorAll('.tab[role="tab"]')];
  function selectTab(key, focus) {
    tabs.forEach((t) => {
      const on = t.dataset.tab === key;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      if (on && focus) t.focus();
    });
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(t.dataset.tab));
    t.addEventListener('keydown', (e) => {
      const next = e.key === 'ArrowRight' || e.key === 'ArrowDown';
      const prev = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
      if (!next && !prev) return;
      e.preventDefault();
      const n = tabs[(i + (next ? 1 : tabs.length - 1)) % tabs.length];
      selectTab(n.dataset.tab, true);
    });
  });
  // Links elsewhere on the page (contact desk) open a form and scroll to it
  document.querySelectorAll('[data-open-tab]').forEach((a) => {
    a.addEventListener('click', () => { if (tabs.some((t) => t.dataset.tab === a.dataset.openTab)) selectTab(a.dataset.openTab); });
  });
  // "Copy" next to the email address
  document.querySelectorAll('[data-copy]').forEach((b) => {
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; }
      catch (err) { b.textContent = 'Copy failed'; }
      setTimeout(() => { b.textContent = 'Copy'; }, 1800);
    });
  });
  // Offices: live local time in each country
  const clocks = [...document.querySelectorAll('[data-tz] b')];
  if (clocks.length) {
    const tick = () => clocks.forEach((b) => {
      b.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: b.parentElement.dataset.tz });
    });
    tick();
    setInterval(tick, 30000);
  }
  if (tabs.length) {
    const qs = new URLSearchParams(location.search);
    const form = qs.get('form');
    const topic = qs.get('topic');
    const service = qs.get('service');
    if (topic && !form) selectTab('feedback');
    if (form && tabs.some((t) => t.dataset.tab === form)) selectTab(form);
    else if (!topic) selectTab('rfq');
    if (topic) document.querySelectorAll('input[name="topic"]').forEach((i) => { i.value = topic; });
    if (service) document.querySelectorAll('select[name="service"]').forEach((s) => { s.value = service; });
    if (form || topic || service) {
      // jump to the forms once the page has laid out
      addEventListener('load', () => {
        const el = document.getElementById('forms');
        if (el) scrollTo({ top: el.getBoundingClientRect().top + scrollY - 80 });
      });
    }
  }

  /* ---------- 7. Forms ---------- */
  document.querySelectorAll('[data-anonymous-form]').forEach((form) => {
    const box = form.querySelector('[data-anonymous]');
    const identity = form.querySelector('[data-identity]');
    const note = form.querySelector('[data-anon-note]');
    box.addEventListener('change', () => {
      const anon = box.checked && !!CONFIG.form_endpoint;
      identity.hidden = anon;
      identity.querySelectorAll('input').forEach((i) => { i.required = !anon; });
      note.hidden = !(box.checked && !CONFIG.form_endpoint);
    });
  });

  document.querySelectorAll('form[data-form]').forEach((form) => {
    const status = form.querySelector('.form__status');
    const btn = form.querySelector('button[type="submit"]');
    const setStatus = (msg, kind) => {
      status.textContent = msg;
      status.dataset.kind = kind || '';
    };

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      form.classList.add('was-validated');
      if (!form.checkValidity()) {
        const bad = form.querySelector(':invalid');
        setStatus('Please complete the highlighted fields.', 'error');
        if (bad) bad.focus();
        return;
      }
      const data = new FormData(form);
      if (data.get('_gotcha')) return; // bot
      data.delete('_gotcha');
      const label = form.dataset.form;
      data.append('form', label);
      data.append('page', location.href);

      if (CONFIG.form_endpoint) {
        btn.disabled = true;
        setStatus('Sending…');
        try {
          const res = await fetch(CONFIG.form_endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
          if (!res.ok) throw new Error(res.status);
          form.reset();
          form.classList.remove('was-validated');
          setStatus('Thank you. Your message has reached VSQC — we will be in touch shortly.', 'ok');
        } catch (err) {
          setStatus(`Sorry, that didn't send. Please email ${CONFIG.email}.`, 'error');
        } finally {
          btn.disabled = false;
        }
        return;
      }

      // No form service configured: open the visitor's email app with everything filled in
      const lines = [];
      for (const [k, v] of data.entries()) {
        if (k === 'form' || k === 'page' || !String(v).trim()) continue;
        lines.push(`${k.charAt(0).toUpperCase() + k.slice(1)}: ${v}`);
      }
      const subject = `[VSQC website] ${label}${data.get('company') ? ' — ' + data.get('company') : ''}`;
      location.href = `mailto:${CONFIG.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
      setStatus('Your email app should now open with this message ready to send.', 'ok');
    });
  });

  /* ---------- 8. Portal links ---------- */
  document.querySelectorAll('[data-portal]').forEach((a) => {
    const url = CONFIG[`portal_${a.dataset.portal}_url`];
    if (url) { a.href = url; a.rel = 'noopener'; return; }
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const note = document.querySelector('[data-portal-note]');
      if (note) { note.hidden = false; note.classList.add('in'); }
    });
  });

  /* ---------- misc ---------- */
  document.querySelectorAll('[data-year]').forEach((s) => { s.textContent = new Date().getFullYear(); });
})();

/* ---------- 9. Light / dark screens ----------
   Sections after the first screen alternate light · dark · light …
   On the home page the hero is light and the services alternate
   (01 dark, 02 light …). Colours live in styles.css. */
(() => {
  const show = document.querySelector('.showcase');
  [...document.querySelectorAll('main > section')].filter((s) => s !== show)
    /* home: the sections below the services start dark */
    .forEach((s, i) => {
      if (s.hasAttribute('data-tone-lock')) return;   // section keeps the tone written in its HTML
      s.dataset.tone = (i + (show ? 1 : 0)) % 2 === 0 ? 'light' : 'dark';
    });

  const stage = document.getElementById('stage');
  if (!show || !stage) return;
  const n = show.querySelectorAll('.svc').length;
  const tick = () => {
    if (!stage.offsetHeight) return;   /* not laid out yet */
    const p = -show.getBoundingClientRect().top / stage.offsetHeight;
    const step = p < 0.5 ? -1 : Math.min(n - 1, Math.floor(p - 0.5));
    /* light: hero, 02 ESG (green), 04 InfoSec, 05 Health & Safety (green), 06 Training; dark: 01, 03, 07 */
    const theme = [-1, 1, 3, 4, 5].includes(step) ? 'light' : 'dark';
    /* laptop home: main.js sets the theme from the video's real colour (data-live) */
    if (!show.hasAttribute('data-live') && show.dataset.theme !== theme) show.dataset.theme = theme;
    if (show.dataset.step !== String(step + 1)) show.dataset.step = step + 1;   /* 0 = hero, 1 = service 01 … */
  };
  tick();
  addEventListener('scroll', tick, { passive: true });
  setInterval(tick, 200);
  setTimeout(() => { show.dataset.ready = ''; }, 150);
})();
