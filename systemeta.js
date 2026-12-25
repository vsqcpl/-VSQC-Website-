/* Systemeta page: hero devices, "ten tools → one system" scroll scene, video captions */
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

  /* ---------- 1. Hero: the laptop stands up as you scroll; parts follow the pointer ---------- */
  const dev = document.querySelector('[data-sys-dev]');
  /* ---------- 2. Ten tools: start scattered (x, y in screen fractions from the centre, turn, size) ---------- */
  const join = document.querySelector('[data-sys-join]');
  const tiles = join ? [...join.querySelectorAll('.sys-tile')] : [];
  const SCATTER = [
    [-0.40, -0.30, -16, 1.10], [0.39, -0.33, 13, 0.95], [-0.24, 0.12, 9, 0.85], [0.21, 0.36, -11, 1.15], [0.43, 0.06, 18, 1.05],
    [-0.41, 0.34, 12, 1.00], [-0.10, 0.38, -8, 0.90], [0.05, 0.14, 15, 0.80], [0.27, 0.02, -14, 0.90], [-0.42, 0.01, 7, 0.80],
  ];
  /* phones: the tiles are wide, so they start smaller and in two loose columns */
  const SCATTER_S = [
    [-0.30, -0.12, -14, 0.80], [0.28, -0.15, 12, 0.75], [-0.20, 0.02, 10, 0.75], [0.30, 0.00, -12, 0.80], [-0.32, 0.14, -8, 0.80],
    [0.16, 0.12, 14, 0.70], [-0.10, 0.25, 12, 0.75], [0.32, 0.24, -9, 0.80], [-0.30, 0.36, 9, 0.75], [0.20, 0.37, -15, 0.80],
  ];
  const place = () => {
    if (!tiles.length) return;
    const board = join.querySelector('.sys-board'), w = join.clientWidth, h = join.clientHeight, set = w <= 900 ? SCATTER_S : SCATTER;
    tiles.forEach((t, i) => {
      const [sx, sy, rot, sc] = set[i];
      const x = w / 2 + sx * w - (board.offsetLeft + t.offsetLeft + t.offsetWidth / 2);
      const y = h / 2 + sy * h - (board.offsetTop + t.offsetTop + t.offsetHeight / 2);
      t.style.setProperty('--apart', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${rot}deg) scale(${sc})`);
    });
  };

  /* ---------- Audito opening: the devices swing in; the checksheet ticks itself ---------- */
  const aud = document.querySelector('[data-aud-open]');
  const audDev = aud && aud.querySelector('.aud-dev'), sheet = aud && aud.querySelector('.aud-sheet');

  const frame = () => {
    const vh = innerHeight;
    if (aud) {
      const d = audDev.getBoundingClientRect(), s = sheet.getBoundingClientRect();
      audDev.style.setProperty('--in', clamp((vh * 1.05 - d.top) / (vh * 0.75)).toFixed(4));
      if (s.top < vh * 0.9 && s.bottom > 0) sheet.classList.remove('is-blank');
      else if (s.top >= vh) sheet.classList.add('is-blank');
    }
    if (dev) {
      const r = dev.getBoundingClientRect();
      dev.style.setProperty('--up', clamp(scrollY / Math.max(200, r.top + scrollY - vh * 0.2)).toFixed(4));   /* 0 at the top of the page, 1 when the laptop is fully in view */
    }
    if (join) {   /* scattered while it comes in, joins by itself once it is half way up; resets when out of sight */
      const r = join.getBoundingClientRect();
      if (r.top < vh * 0.45 && r.bottom > 0) join.classList.remove('is-apart');
      else if (r.top >= vh || r.bottom <= 0) join.classList.add('is-apart');
    }
  };

  if (still) {
    if (dev) dev.style.setProperty('--up', 1);
  } else {
    let queued = false;
    const ask = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; frame(); }); } };
    const redo = () => { place(); frame(); };
    addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', redo);
    addEventListener('load', redo);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(redo);
    redo();
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
      [dev, audDev].forEach((el) => el && el.closest('section').addEventListener('pointermove', (e) => {
        el.style.setProperty('--mx', (e.clientX / innerWidth - 0.5).toFixed(3));
        el.style.setProperty('--my', (e.clientY / innerHeight - 0.5).toFixed(3));
      }));
    }
  }

  /* ---------- 3. Video: four scenes of 2.5 s ---------- */
  document.querySelectorAll('[data-sys-flow]').forEach((flow) => {
    const SCENE = 2.5, v = flow.querySelector('video');
    const says = [...flow.querySelectorAll('[data-scene]')], tabs = [...flow.querySelectorAll('[data-go]')], line = flow.querySelector('.aud-line');
    const show = () => {
      const n = Math.min(3, Math.floor(v.currentTime / SCENE));
      says.forEach((s) => s.classList.toggle('is-dim', n !== 0 && +s.dataset.scene !== n));   /* Projects: the whole line is lit */
      if (line) line.style.setProperty('--all', clamp((v.currentTime - SCENE) / (3 * SCENE)).toFixed(3));
      tabs.forEach((b, i) => {
        b.classList.toggle('is-on', i === n);
        b.setAttribute('aria-pressed', i === n);
        b.style.setProperty('--w', i === n ? ((v.currentTime - n * SCENE) / SCENE).toFixed(3) : 0);
      });
      if (!v.paused) requestAnimationFrame(show);
    };
    v.addEventListener('play', show);
    v.addEventListener('seeked', show);
    v.addEventListener('loadedmetadata', show);
    tabs.forEach((b) => b.addEventListener('click', () => {
      v.currentTime = +b.dataset.go * SCENE + 0.02;
      if (!still) { const p = v.play(); if (p) p.catch(() => {}); }
    }));
    if (still) { v.removeAttribute('autoplay'); v.removeAttribute('data-autopause'); v.pause(); }
    show();
  });
})();
