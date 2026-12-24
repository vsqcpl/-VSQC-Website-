/* ================================================================
   Service pages ("Blueprint" layout)
   1. Hero frame tilts gently with the pointer
   2. Step line draws down the page; each step lights as it's reached
   3. Go digital: particles gather into a certification seal when in view
   (standards tiles flip in via .rv / .in from site.js)
   ================================================================ */
(() => {
  'use strict';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 1. Hero frame tilt ---------- */
  const frame = document.querySelector('[data-tilt]');
  if (frame && !reduceMotion && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const hero = frame.closest('section');
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const tick = () => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      frame.style.transform = `rotateY(${(-12 + x * 14).toFixed(2)}deg) rotateX(${(4 - y * 10).toFixed(2)}deg)`;
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(tick) : 0;
    };
    hero.addEventListener('pointermove', (e) => {
      tx = e.clientX / innerWidth - 0.5;
      ty = e.clientY / innerHeight - 0.5;
      if (!raf) raf = requestAnimationFrame(tick);
    });
  }

  /* ---------- 1b. Hero video: hide the Flow sparkle, centre the island ----------
     The new Flow clips carry a small sparkle on the platform rim (bottom right).
     Same fix as the home page (main.js): each frame is drawn into a canvas and a
     soft patch cloned from just left of the sparkle is laid over it.
     The islands sit right of centre in the clips, so the frame is redrawn into a
     3:2 canvas with the island in the middle; the strips this opens at the edges
     are filled by stretching the clip's own edge pixels (plain navy), so no seam. */
  const PLAT = {   // [width, centre x] of the platform in each clip (same numbers as main.js)
    3: [0.775, 0.6075], 5: [0.748, 0.621], 7: [0.773, 0.6085], 9: [0.772, 0.609],
    11: [0.795, 0.5975], 13: [0.673, 0.6475], 15: [0.711, 0.6215],
  };
  document.querySelectorAll('.bp-frame video[data-mark]').forEach((v) => {
    const W = 1280, H = 720, CW = 1080, CH = 720;
    const src = document.createElement('canvas').getContext('2d');   // the clip, sparkle removed
    const out = document.createElement('canvas');
    const ctx = out.getContext('2d');
    if (!src || !ctx) return;
    src.canvas.width = W; src.canvas.height = H;
    out.width = CW; out.height = CH;
    out.setAttribute('aria-hidden', 'true');
    const n = +((v.getAttribute('src') || '').match(/clip-(\d+)/) || [])[1];
    const p = PLAT[n] || [0.78, 0.5];
    const s = (0.86 * CW) / (p[0] * W);          // island fills 86% of the frame width
    const dw = W * s, dh = H * s;
    const dx = CW / 2 - p[1] * W * s, dy = (CH - dh) / 2;
    const M = { x: 0.904 * W, y: 0.826 * H, r: 34, off: 52, dy: -12 };
    const S2 = M.r * 2;
    const patch = document.createElement('canvas').getContext('2d');
    patch.canvas.width = patch.canvas.height = S2;
    const mask = patch.createRadialGradient(M.r, M.r, 0, M.r, M.r, M.r);
    mask.addColorStop(0, 'rgba(0,0,0,1)'); mask.addColorStop(0.55, 'rgba(0,0,0,1)'); mask.addColorStop(1, 'rgba(0,0,0,0)');
    const c = src.canvas;
    const draw = () => {
      if (v.readyState >= 2) {
        src.drawImage(v, 0, 0, W, H);
        patch.globalCompositeOperation = 'source-over';
        patch.clearRect(0, 0, S2, S2);
        patch.drawImage(c, M.x - M.r - M.off, M.y - M.r - M.dy, S2, S2, 0, 0, S2, S2);
        patch.globalCompositeOperation = 'destination-in';
        patch.fillStyle = mask;
        patch.fillRect(0, 0, S2, S2);
        src.drawImage(patch.canvas, M.x - M.r, M.y - M.r);
        // edge strips first (stretched 2px edges of the clip), then the clip itself
        const x1 = dx + dw, y1 = dy + dh;
        if (dx > 0) ctx.drawImage(c, 0, 0, 2, H, 0, dy, dx + 1, dh);
        if (x1 < CW) ctx.drawImage(c, W - 2, 0, 2, H, x1 - 1, dy, CW - x1 + 1, dh);
        if (dy > 0) {
          ctx.drawImage(c, 0, 0, W, 2, dx, 0, dw, dy + 1);
          ctx.drawImage(c, 0, H - 2, W, 2, dx, y1 - 1, dw, CH - y1 + 1);
          if (x1 < CW) { ctx.drawImage(c, W - 2, 0, 2, 2, x1 - 1, 0, CW - x1 + 1, dy + 1); ctx.drawImage(c, W - 2, H - 2, 2, 2, x1 - 1, y1 - 1, CW - x1 + 1, CH - y1 + 1); }
          if (dx > 0) { ctx.drawImage(c, 0, 0, 2, 2, 0, 0, dx + 1, dy + 1); ctx.drawImage(c, 0, H - 2, 2, 2, 0, y1 - 1, dx + 1, CH - y1 + 1); }
        }
        ctx.drawImage(c, dx, dy, dw, dh);
        if (!v.parentNode.classList.contains('has-canvas')) v.parentNode.classList.add('has-canvas');
      }
      next();
    };
    const next = () => (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(draw) : requestAnimationFrame(draw));
    v.after(out);
    next();
  });

  /* ---------- 2. Step line ---------- */
  const flow = document.querySelector('[data-flow]');
  if (flow) {
    const line = document.createElement('i');
    line.className = 'bp-flow__line';
    line.setAttribute('aria-hidden', 'true');
    flow.prepend(line);
    const rows = [...flow.querySelectorAll('.bp-row')];
    if (reduceMotion) {
      line.style.height = '100%';
      rows.forEach((r) => r.classList.add('is-lit'));
    } else {
      let ticking = false;
      const draw = () => {
        ticking = false;
        const r = flow.getBoundingClientRect();
        // the line's tip sits 60% down the screen
        const reach = Math.min(r.height, Math.max(0, innerHeight * 0.6 - r.top));
        line.style.height = `${reach}px`;
        rows.forEach((row) => row.classList.toggle('is-lit', row.offsetTop + row.offsetHeight / 2 <= reach));
      };
      addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(draw); } }, { passive: true });
      addEventListener('resize', draw);
      draw();
    }
  }

  /* ---------- 3. Particle seal ---------- */
  const seal = document.querySelector('[data-seal]');
  if (seal && seal.getContext) {
    const ctx = seal.getContext('2d');
    let W = 0, H = 0, dpr = 1, parts = [], formed = false, visible = false, raf = 0;
    const mouse = { x: -1e4, y: -1e4 };
    const shape = seal.dataset.seal || 'seal';   // 'seal' (tick) or 'leaf'

    // Trace the seal (ring + tick) on a hidden canvas and keep a point wherever it is painted
    function targets(size) {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d');
      const m = size / 2;
      g.strokeStyle = '#fff';
      g.lineCap = g.lineJoin = 'round';
      const S = (v) => size * v;
      if (shape === 'leaf') {
        // a leaf inside a thin ring: outline, mid-rib and veins
        g.lineWidth = S(0.012);
        g.beginPath(); g.arc(m, m, S(0.44), 0, Math.PI * 2); g.stroke();
        g.lineWidth = S(0.045);
        g.beginPath();
        g.moveTo(S(0.27), S(0.75));
        g.bezierCurveTo(S(0.2), S(0.45), S(0.42), S(0.24), S(0.76), S(0.22));
        g.bezierCurveTo(S(0.78), S(0.56), S(0.56), S(0.78), S(0.27), S(0.75));
        g.stroke();
        g.lineWidth = S(0.03);
        g.beginPath(); g.moveTo(S(0.2), S(0.82)); g.quadraticCurveTo(S(0.45), S(0.55), S(0.7), S(0.29)); g.stroke();
        g.lineWidth = S(0.018);
        [[0.4, 0.62, 0.35, 0.45], [0.5, 0.5, 0.47, 0.34], [0.6, 0.4, 0.6, 0.27], [0.4, 0.62, 0.56, 0.67], [0.5, 0.5, 0.66, 0.55], [0.6, 0.4, 0.73, 0.42]]
          .forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(S(a), S(b)); g.lineTo(S(c), S(d)); g.stroke(); });
      } else if (shape === 'helmet') {
        // safety helmet inside a thin ring: dome, centre ridge and brim
        g.lineWidth = S(0.012);
        g.beginPath(); g.arc(m, m, S(0.44), 0, Math.PI * 2); g.stroke();
        g.lineWidth = S(0.045);
        g.beginPath(); g.moveTo(S(0.28), S(0.6)); g.bezierCurveTo(S(0.28), S(0.38), S(0.38), S(0.28), S(0.5), S(0.28)); g.bezierCurveTo(S(0.62), S(0.28), S(0.72), S(0.38), S(0.72), S(0.6)); g.stroke();
        g.lineWidth = S(0.03);
        g.beginPath(); g.moveTo(S(0.5), S(0.28)); g.lineTo(S(0.5), S(0.6)); g.stroke();
        g.beginPath(); g.moveTo(S(0.42), S(0.31)); g.lineTo(S(0.42), S(0.6)); g.moveTo(S(0.58), S(0.31)); g.lineTo(S(0.58), S(0.6)); g.stroke();
        g.lineWidth = S(0.05);
        g.beginPath(); g.moveTo(S(0.2), S(0.64)); g.lineTo(S(0.8), S(0.64)); g.stroke();
      } else if (shape === 'lock') {
        // padlock inside a thin ring: open-ready shackle, body and keyhole
        g.lineWidth = S(0.012);
        g.beginPath(); g.arc(m, m, S(0.44), 0, Math.PI * 2); g.stroke();
        g.lineWidth = S(0.05);
        g.beginPath(); g.moveTo(S(0.36), S(0.47)); g.lineTo(S(0.36), S(0.36)); g.arc(S(0.5), S(0.36), S(0.14), Math.PI, 0); g.lineTo(S(0.64), S(0.47)); g.stroke();
        g.lineWidth = S(0.04);
        g.beginPath(); g.moveTo(S(0.32), S(0.47)); g.lineTo(S(0.68), S(0.47)); g.lineTo(S(0.68), S(0.74)); g.lineTo(S(0.32), S(0.74)); g.closePath(); g.stroke();
        g.fillStyle = '#fff';
        g.beginPath(); g.arc(S(0.5), S(0.57), S(0.035), 0, Math.PI * 2); g.fill();
        g.lineWidth = S(0.03);
        g.beginPath(); g.moveTo(S(0.5), S(0.58)); g.lineTo(S(0.5), S(0.66)); g.stroke();
      } else if (shape === 'chart') {
        // live dashboard inside a thin ring: rising bars, a trend line and its peak point
        g.lineWidth = S(0.012);
        g.beginPath(); g.arc(m, m, S(0.44), 0, Math.PI * 2); g.stroke();
        g.lineWidth = S(0.016);
        g.beginPath(); g.moveTo(S(0.24), S(0.72)); g.lineTo(S(0.78), S(0.72)); g.stroke();
        g.lineWidth = S(0.055);
        [[0.3, 0.62], [0.42, 0.54], [0.54, 0.58], [0.66, 0.44]].forEach(([x, top]) => { g.beginPath(); g.moveTo(S(x), S(0.7)); g.lineTo(S(x), S(top)); g.stroke(); });
        g.lineWidth = S(0.024);
        g.beginPath(); g.moveTo(S(0.26), S(0.48)); g.lineTo(S(0.4), S(0.4)); g.lineTo(S(0.52), S(0.44)); g.lineTo(S(0.72), S(0.27)); g.stroke();
        g.fillStyle = '#fff';
        g.beginPath(); g.arc(S(0.72), S(0.27), S(0.035), 0, Math.PI * 2); g.fill();
      } else if (shape === 'cap') {
        // graduation cap inside a thin ring: board, cap band, tassel
        g.lineWidth = S(0.012);
        g.beginPath(); g.arc(m, m, S(0.44), 0, Math.PI * 2); g.stroke();
        g.lineWidth = S(0.04);
        g.beginPath(); g.moveTo(S(0.5), S(0.26)); g.lineTo(S(0.84), S(0.42)); g.lineTo(S(0.5), S(0.58)); g.lineTo(S(0.16), S(0.42)); g.closePath(); g.stroke();
        g.beginPath(); g.moveTo(S(0.3), S(0.5)); g.lineTo(S(0.3), S(0.66)); g.quadraticCurveTo(S(0.5), S(0.78), S(0.7), S(0.66)); g.lineTo(S(0.7), S(0.5)); g.stroke();
        g.lineWidth = S(0.022);
        g.beginPath(); g.moveTo(S(0.5), S(0.42)); g.lineTo(S(0.8), S(0.46)); g.lineTo(S(0.8), S(0.66)); g.stroke();
        g.fillStyle = '#fff';
        g.beginPath(); g.arc(S(0.8), S(0.69), S(0.03), 0, Math.PI * 2); g.fill();
      } else if (shape === 'network') {
        // supply network: a hub joined to six partner nodes, partners linked in a ring
        const hub = [0.5, 0.5];
        const nodes = [...Array(6)].map((_, i) => { const a = -Math.PI / 2 + i * Math.PI / 3; return [0.5 + Math.cos(a) * 0.34, 0.5 + Math.sin(a) * 0.34]; });
        g.lineWidth = S(0.014);
        nodes.forEach((n, i) => {
          const nx = nodes[(i + 1) % 6];
          g.beginPath(); g.moveTo(S(n[0]), S(n[1])); g.lineTo(S(nx[0]), S(nx[1])); g.stroke();
        });
        g.lineWidth = S(0.022);
        nodes.forEach((n) => { g.beginPath(); g.moveTo(S(hub[0]), S(hub[1])); g.lineTo(S(n[0]), S(n[1])); g.stroke(); });
        g.fillStyle = '#fff';
        nodes.forEach((n) => { g.beginPath(); g.arc(S(n[0]), S(n[1]), S(0.05), 0, Math.PI * 2); g.fill(); });
        g.lineWidth = S(0.03);
        g.beginPath(); g.arc(S(hub[0]), S(hub[1]), S(0.1), 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.arc(S(hub[0]), S(hub[1]), S(0.035), 0, Math.PI * 2); g.fill();
      } else {
        g.lineWidth = S(0.045);
        g.beginPath(); g.arc(m, m, S(0.4), 0, Math.PI * 2); g.stroke();
        g.lineWidth = S(0.012);
        g.beginPath(); g.arc(m, m, S(0.31), 0, Math.PI * 2); g.stroke();
        g.lineWidth = S(0.07);
        g.beginPath(); g.moveTo(S(0.33), S(0.52)); g.lineTo(S(0.45), S(0.63)); g.lineTo(S(0.68), S(0.38)); g.stroke();
      }
      const data = g.getImageData(0, 0, size, size).data;
      const gap = Math.max(5, Math.round(size / 52));
      const pts = [];
      for (let y = 0; y < size; y += gap) {
        for (let x = 0; x < size; x += gap) {
          if (data[(y * size + x) * 4 + 3] > 128) pts.push([x, y]);
        }
      }
      return pts;
    }

    function setup() {
      const r = seal.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      seal.width = Math.round(W * dpr); seal.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pts = targets(Math.round(W));
      const old = parts;
      parts = pts.map(([tx, ty], i) => {
        const p = old[i] || { x: W / 2, y: H / 2, vx: 0, vy: 0, s: 0.9 + Math.random() * 1.5, ph: Math.random() * 6.28 };
        p.tx = tx; p.ty = ty;
        const a = Math.random() * 6.283, rr = Math.sqrt(Math.random()) * W * 0.46;   // loose "drift" home inside a round cloud
        p.hx = W / 2 + Math.cos(a) * rr; p.hy = H / 2 + Math.sin(a) * rr;
        return p;
      });
      if (reduceMotion) { parts.forEach((p) => { p.x = p.tx; p.y = p.ty; }); paint(0); }
    }

    function paint(t) {
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        const glow = 0.6 + 0.4 * Math.sin(t / 900 + p.ph);
        ctx.fillStyle = `rgba(111, 211, 232, ${glow.toFixed(2)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.283); ctx.fill();
      }
    }

    function frame(t) {
      raf = 0;
      if (!visible) return;
      for (const p of parts) {
        // gathered: pull to the seal; loose: wander around a random home
        const gx = formed ? p.tx : p.hx + Math.sin(t / 1400 + p.ph) * 18;
        const gy = formed ? p.ty : p.hy + Math.cos(t / 1700 + p.ph) * 18;
        p.vx += (gx - p.x) * (formed ? 0.018 : 0.004);
        p.vy += (gy - p.y) * (formed ? 0.018 : 0.004);
        // the pointer pushes particles away
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx * dx + dy * dy;
        if (d2 < 2500) { const f = (2500 - d2) / 2500 * 2.2; const d = Math.sqrt(d2) || 1; p.vx += dx / d * f; p.vy += dy / d * f; }
        p.vx *= 0.86; p.vy *= 0.86;
        p.x += p.vx; p.y += p.vy;
      }
      paint(t);
      raf = requestAnimationFrame(frame);
    }
    const run = () => { if (!raf && !reduceMotion) raf = requestAnimationFrame(frame); };

    setup();
    addEventListener('resize', () => { setup(); run(); });
    seal.addEventListener('pointermove', (e) => { const r = seal.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
    seal.addEventListener('pointerleave', () => { mouse.x = mouse.y = -1e4; });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        // gather a moment after it comes into view
        if (visible && !formed) setTimeout(() => { formed = true; }, 600);
        run();
      }, { threshold: 0.35 }).observe(seal);
    } else {
      visible = formed = true; run();
    }
  }

  /* ---------- 4. Tabs (ESG journey) ---------- */
  document.querySelectorAll('[data-tabs]').forEach((list) => {
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const show = (tab, focus) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.classList.toggle('is-on', on);
      });
      if (focus) tab.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(t));
      t.addEventListener('keydown', (e) => {
        const k = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (k) { e.preventDefault(); show(tabs[(i + k + tabs.length) % tabs.length], true); }
      });
    });
    show(tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0]);
  });

  /* ---------- 6. Expanding rows (Training "8 ways we help"): one open at a time, light follows the pointer ---------- */
  document.querySelectorAll('[data-rows]').forEach((list) => {
    const rows = [...list.querySelectorAll('.tr-row')];
    const set = (row, open) => {
      row.classList.toggle('is-open', open);
      row.querySelector('.tr-row__head').setAttribute('aria-expanded', String(open));
    };
    rows.forEach((row) => {
      set(row, row.querySelector('.tr-row__head').getAttribute('aria-expanded') === 'true');
      row.querySelector('.tr-row__head').addEventListener('click', () => {
        const open = !row.classList.contains('is-open');
        rows.forEach((r) => set(r, r === row ? open : false));
      });
    });
    list.addEventListener('pointermove', (e) => {
      const r = list.getBoundingClientRect();
      list.style.setProperty('--mx', `${e.clientX - r.left}px`);
      list.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
    list.addEventListener('pointerleave', () => list.style.setProperty('--my', '-400px'));
  });

  /* ---------- 9. Highlighter: key phrases (<mark class="hl">) get marked as they scroll into view ---------- */
  const marks = [...document.querySelectorAll('mark.hl')];
  if (marks.length) {
    if (reduceMotion || !('IntersectionObserver' in window)) {
      marks.forEach((m) => m.classList.add('is-on'));
    } else {
      const hlIO = new IntersectionObserver((entries) => {
        entries.filter((e) => e.isIntersecting).forEach((e) => {
          hlIO.unobserve(e.target);
          // phrases in the same paragraph are marked one after another, like a pen moving along
          const siblings = [...e.target.parentElement.querySelectorAll('mark.hl')];
          const base = e.target.closest('.hero-in') ? 900 : 250;   // hero: wait for its entrance animation
          setTimeout(() => e.target.classList.add('is-on'), base + siblings.indexOf(e.target) * 650);
        });
      }, { threshold: 0.5, rootMargin: '0px 0px -10% 0px' });
      marks.forEach((m) => hlIO.observe(m));
    }
  }

  /* ---------- 10. Safe / Green board (HSE): light follows the pointer; the big words fill when in view ---------- */
  const eh = document.querySelector('[data-eh]');
  if (eh) {
    eh.querySelectorAll('.eh-half').forEach((half) => {
      half.addEventListener('pointermove', (e) => {
        const r = half.getBoundingClientRect();
        half.style.setProperty('--mx', `${e.clientX - r.left}px`);
        half.style.setProperty('--my', `${e.clientY - r.top}px`);
      });
      half.addEventListener('pointerleave', () => half.style.setProperty('--my', '-300px'));
    });
    if ('IntersectionObserver' in window) {
      const ehIO = new IntersectionObserver((en) => { if (en[0].isIntersecting) { setTimeout(() => eh.classList.add('is-in'), 300); ehIO.disconnect(); } }, { threshold: 0.3 });
      ehIO.observe(eh);
    } else eh.classList.add('is-in');
  }

  /* ---------- 11. Inspection checklist (HSE): rows tick in order as they scroll in; score fills; stamp lands ---------- */
  const ck = document.querySelector('[data-ck]');
  if (ck) {
    const rows = [...ck.querySelectorAll('.ck__row')];
    const nEl = ck.querySelector('.ck__n');
    const bar = ck.querySelector('.ck__bar');
    let done = 0, busy = false;
    const pending = [];
    const tick = (row) => {
      row.classList.add('is-checked');
      done += 1;
      if (nEl) nEl.textContent = done;
      if (bar) bar.style.setProperty('--p', done / rows.length);
      if (done === rows.length) setTimeout(() => ck.classList.add('is-done'), 500);
    };
    const pump = () => {
      if (busy || !pending.length) return;
      busy = true;
      tick(pending.shift());
      setTimeout(() => { busy = false; pump(); }, 260);
    };
    if (reduceMotion || !('IntersectionObserver' in window)) {
      rows.forEach(tick);
    } else {
      const ckIO = new IntersectionObserver((entries) => {
        entries.filter((e) => e.isIntersecting).forEach((e) => {
          ckIO.unobserve(e.target);
          pending.push(e.target);
          pending.sort((a, b) => rows.indexOf(a) - rows.indexOf(b));
        });
        pump();
      }, { threshold: 0.6, rootMargin: '0px 0px -10% 0px' });
      rows.forEach((r) => ckIO.observe(r));
    }
  }

  /* ---------- 8. Vault (InfoSec): each card unlocks as it scrolls in, its title decrypts ---------- */
  const vault = document.querySelector('[data-vault]');
  if (vault) {
    const cards = [...vault.querySelectorAll('.vault__card')];
    const glyphs = 'ABCDEF0123456789#$%&@<>/\\{}[]=+*';
    const decrypt = (el, done) => {
      const text = el.textContent;
      const span = document.createElement('span');
      span.className = 'is-scramble';
      el.textContent = '';
      el.appendChild(span);
      const total = 26;   // frames (about 0.9 s)
      let f = 0;
      const step = () => {
        f++;
        const keep = Math.floor((f / total) * text.length);   // letters already "decoded"
        let out = text.slice(0, keep);
        for (let i = keep; i < text.length; i++) out += text[i] === ' ' ? ' ' : glyphs[(Math.random() * glyphs.length) | 0];
        span.textContent = out;
        if (f < total) setTimeout(step, 34);
        else { el.textContent = text; done(); }
      };
      step();
    };
    const open = (card, delay) => setTimeout(() => {
      const h = card.querySelector('[data-decrypt]');
      if (reduceMotion || !h) { card.classList.add('is-open'); return; }
      decrypt(h, () => card.classList.add('is-open'));
    }, delay);
    if (reduceMotion || !('IntersectionObserver' in window)) {
      cards.forEach((c) => c.classList.add('is-open'));
    } else {
      let queue = 0;
      const io = new IntersectionObserver((entries) => {
        entries.filter((e) => e.isIntersecting).forEach((e) => {
          io.unobserve(e.target);
          open(e.target, (queue++) * 160);
          setTimeout(() => { queue = Math.max(0, queue - 1); }, 400);
        });
      }, { threshold: 0.45 });
      cards.forEach((c) => io.observe(c));
    }
  }

  /* ---------- 7. Sideways strip (Training "8 ways we help") ----------
     The section is made tall; while it passes, the strip slides left.
     The card nearest the middle of the screen is "in focus". Phones swipe instead (CSS). */
  const hs = document.querySelector('[data-hscroll]');
  if (hs) {
    const track = hs.querySelector('.hs__track');
    const bar = hs.querySelector('.hs__bar');
    const cards = [...track.children];
    const wide = matchMedia('(min-width: 821px)');
    let dist = 0, ticking = false;
    const count = hs.querySelector('.hs__count');
    const sticky = hs.querySelector('.hs__sticky');
    const pad = (n) => String(n).padStart(2, '0');
    const focus = () => {
      const box = sticky.getBoundingClientRect();
      const mid = box.left + box.width / 2;
      let best = 0, bestD = Infinity;
      cards.forEach((c, i) => { const r = c.getBoundingClientRect(); const d = Math.abs(r.left + r.width / 2 - mid); if (d < bestD) { bestD = d; best = i; } });
      cards.forEach((c, i) => c.classList.toggle('is-focus', i === best));
      if (count) count.textContent = `${pad(best + 1)} / ${pad(cards.length)}`;
      hs.classList.toggle('is-end', best === cards.length - 1);
    };
    const draw = () => {
      ticking = false;
      if (!wide.matches || reduceMotion) { focus(); return; }
      const r = hs.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / (hs.offsetHeight - innerHeight || 1)));
      track.style.transform = `translate3d(${(-p * dist).toFixed(1)}px, 0, 0)`;
      bar.style.setProperty('--p', p.toFixed(3));
      focus();
    };
    const size = () => {
      if (!wide.matches || reduceMotion) { hs.style.height = ''; track.style.transform = ''; draw(); return; }
      track.style.transform = '';
      dist = Math.max(0, track.scrollWidth - sticky.clientWidth);   // track padding lets the first and last card sit in the centre
      hs.style.height = `${innerHeight + dist}px`;   // one pixel of scroll = one pixel sideways
      draw();
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(draw); } }, { passive: true });
    track.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(draw); } }, { passive: true });
    addEventListener('resize', size);
    wide.addEventListener('change', size);
    size();
  }

  /* ---------- 5. Training catalogue: subject chips + search ---------- */
  const tc = document.querySelector('[data-tc]');
  if (tc) {
    const chips = [...tc.querySelectorAll('.tc-chip')];
    const groups = [...tc.querySelectorAll('.tc-group')];
    const input = tc.querySelector('[data-tc-search]');
    const empty = tc.querySelector('[data-tc-empty]');
    const items = groups.flatMap((g) => [...g.querySelectorAll('li')]);
    // "ISO 9001", "ISO9001" and "9001:2026" should all match a tile
    items.forEach((li) => {
      const parts = [...li.children].map((c) => c.textContent).join(' ').toLowerCase();
      li.dataset.text = `${parts} ${parts.replace(/\s+/g, '')}`;
    });
    let cat = 'all';
    const apply = () => {
      const q = (input.value || '').trim().toLowerCase();
      let shown = 0;
      groups.forEach((g) => {
        const inCat = q || cat === 'all' || g.dataset.cat === cat;   // a search looks across every subject
        let n = 0;
        g.querySelectorAll('li').forEach((li) => {
          const ok = inCat && (!q || li.dataset.text.includes(q));
          li.hidden = !ok;
          if (ok) n++;
        });
        g.hidden = n === 0;
        shown += n;
      });
      empty.hidden = shown > 0;
      tc.classList.remove('is-filtering'); void tc.offsetWidth; tc.classList.add('is-filtering');
    };
    chips.forEach((c) => c.addEventListener('click', () => {
      cat = c.dataset.cat;
      chips.forEach((x) => x.setAttribute('aria-selected', String(x === c)));
      if (input.value) input.value = '';
      apply();
    }));
    input.addEventListener('input', () => {
      if (input.value.trim()) chips.forEach((x) => x.setAttribute('aria-selected', String(x.dataset.cat === 'all')));
      if (input.value.trim()) cat = 'all';
      apply();
    });
  }
})();
