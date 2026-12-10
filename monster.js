/* Planet Zorgon — the Zorgling: a little star-eating monster that lives in the top section.
   It follows your mouse (or swims to where you tap on a phone), eats stars, and more keep appearing.
   You don't need to edit this file. */
(function () {
  const hero = document.querySelector(".hero");
  if (!hero || !window.HTMLCanvasElement) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = window.matchMedia("(hover: none)").matches;

  /* ---------- pieces on the page ---------- */
  const canvas = document.createElement("canvas");
  canvas.className = "zorgling";
  canvas.setAttribute("aria-hidden", "true");
  hero.appendChild(canvas);
  const ctx = canvas.getContext("2d");

  const chip = document.createElement("p");
  chip.className = "munch";
  chip.setAttribute("aria-hidden", "true"); // a toy, not content: screen readers skip it
  chip.innerHTML = `<svg viewBox="0 0 24 24"><use href="#i-spark"/></svg><span class="munch__text"></span>`;
  hero.appendChild(chip);
  const chipText = chip.querySelector(".munch__text");

  let best = 0;
  try { best = parseInt(localStorage.getItem("pz-zorgling-best") || "0", 10) || 0; } catch (e) {}
  let eaten = 0;
  function renderChip() {
    if (!eaten) {
      chipText.textContent = coarse ? "Tap the sky to feed the Zorgling" : "Move your mouse to feed the Zorgling";
      return;
    }
    const n = `${eaten} star${eaten === 1 ? "" : "s"} eaten`;
    chipText.innerHTML = best > eaten ? `${n} <b>Best ${best}</b>` : n;
  }
  renderChip();

  /* ---------- colours follow the day/night palette ---------- */
  let C = {};
  function readColours() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n, f) => (cs.getPropertyValue(n).trim() || f);
    C = { pink: v("--pink", "#ff48b0"), pinkLite: v("--pink-lite", "#ff9fcd"), yellow: v("--yellow", "#ffd23f"),
          paper: v("--paper", "#f2efe9"), ink: v("--ink", "#17184a"), deep: v("--blue-deep", "#1d2d8f") };
  }
  readColours();
  new MutationObserver(readColours).observe(document.documentElement, { attributes: true, attributeFilter: ["data-sky"] });

  /* ---------- sizing ---------- */
  let W = 0, H = 0, dpr = 1;
  function resize() {
    const r = hero.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  new ResizeObserver(resize).observe(hero);

  /* ---------- the monster ---------- */
  const baseR = () => Math.max(30, Math.min(52, W * 0.034));
  const m = { x: W * 0.72, y: H * 0.62, vx: 0, vy: 0, face: 0, mouth: 0, chomp: 0, grow: 0, blink: 0, t: 0 };
  let target = null;          // where the pointer is (null = wander)
  let lastMove = 0;

  function toLocal(e) {
    const r = hero.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  hero.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { target = toLocal(e); lastMove = performance.now(); } });
  hero.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") target = null; });
  // on phones a tap sets a destination; scrolling still works because nothing is blocked
  hero.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" && !e.target.closest("a, button")) { target = toLocal(e); lastMove = performance.now(); } });

  /* ---------- stars ---------- */
  const stars = [];
  const crumbs = [];
  const rings = [];
  const MAX = () => (W < 600 ? 6 : 9);
  let spawnTimer = 0;
  function spawn() {
    const R = baseR();
    for (let tries = 0; tries < 20; tries++) {
      const x = 24 + Math.random() * (W - 48), y = 70 + Math.random() * (H - 110);
      if (Math.hypot(x - m.x, y - m.y) < R * 4) continue;
      if (blocked(x, y)) continue;
      if (stars.some((s) => Math.hypot(x - s.x, y - s.y) < 60)) continue;
      stars.push({ x, y, r: 7 + Math.random() * 7, born: m.t, ph: Math.random() * 6.28, gold: Math.random() < 0.72 });
      return;
    }
  }
  for (let i = 0; i < MAX(); i++) spawn();
  stars.forEach((s) => (s.born = -1000));

  // keep new stars off the words and buttons so the text stays readable
  function blocked(x, y) {
    const hr = hero.getBoundingClientRect();
    return [...hero.querySelectorAll(".hero__title span, .hero__tag, .moon, .hero__latest, .munch")].some((el) => {
      const r = el.getBoundingClientRect(); if (!r.width) return false;
      const pad = 18;
      return x > r.left - hr.left - pad && x < r.right - hr.left + pad && y > r.top - hr.top - pad && y < r.bottom - hr.top + pad;
    });
  }

  function starPath(x, y, r) {
    const k = r * 0.32;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + k * 0.35, y - k * 0.35, x + r, y);
    ctx.quadraticCurveTo(x + k * 0.35, y + k * 0.35, x, y + r);
    ctx.quadraticCurveTo(x - k * 0.35, y + k * 0.35, x - r, y);
    ctx.quadraticCurveTo(x - k * 0.35, y - k * 0.35, x, y - r);
    ctx.closePath();
  }

  function eat(s, i) {
    stars.splice(i, 1);
    eaten++; m.chomp = 1;
    for (let k = 0; k < 7; k++) {
      const a = Math.random() * 6.28, sp = 1 + Math.random() * 2.4;
      crumbs.push({ x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6, life: 1, c: s.gold ? C.yellow : C.paper });
    }
    if (eaten % 10 === 0) { m.grow = Math.min(m.grow + 0.12, 0.6); rings.push({ x: m.x, y: m.y, life: 1 }); }
    if (eaten > best) { best = eaten; try { localStorage.setItem("pz-zorgling-best", String(best)); } catch (e) {} }
    renderChip();
    chip.classList.remove("is-pop"); void chip.offsetWidth; chip.classList.add("is-pop");
  }

  /* ---------- loop ---------- */
  let running = false, raf = 0, last = 0;
  function step(now) {
    raf = 0;
    if (!running) return;
    const dt = Math.min(3, (now - (last || now)) / 16.67); last = now;
    m.t += dt;
    const R = baseR() * (1 + m.grow);

    // where to go: the pointer, or a lazy wander around the planet when nobody is playing
    let tx, ty;
    if (target && now - lastMove < (coarse ? 6000 : 4000)) { tx = target.x; ty = target.y; }
    else { target = null; tx = W * 0.7 + Math.cos(m.t / 140) * W * 0.16; ty = H * 0.55 + Math.sin(m.t / 95) * H * 0.22; }
    const k = target ? 0.012 : 0.004, damp = 0.86;
    m.vx = (m.vx + (tx - m.x) * k * dt) * Math.pow(damp, dt);
    m.vy = (m.vy + (ty - m.y) * k * dt) * Math.pow(damp, dt);
    const sp = Math.hypot(m.vx, m.vy), cap = 14;
    if (sp > cap) { m.vx *= cap / sp; m.vy *= cap / sp; }
    m.x = Math.max(R, Math.min(W - R, m.x + m.vx * dt));
    m.y = Math.max(R + 50, Math.min(H - R, m.y + m.vy * dt));

    // nearest star: the eye watches it, the mouth opens as it gets close
    let near = null, nd = Infinity;
    stars.forEach((s) => { const d = Math.hypot(s.x - m.x, s.y - m.y); if (d < nd) { nd = d; near = s; } });
    const look = near ? Math.atan2(near.y - m.y, near.x - m.x) : Math.atan2(m.vy, m.vx || 1);
    const goal = sp > 1.2 ? Math.atan2(m.vy, m.vx) : look;
    let dA = Math.atan2(Math.sin(goal - m.face), Math.cos(goal - m.face));
    m.face += dA * Math.min(1, 0.12 * dt);
    const want = near ? Math.max(0, Math.min(1, 1 - (nd - R) / (R * 3.2))) : 0;
    m.mouth += (Math.max(want, m.chomp > 0.5 ? 0 : want) - m.mouth) * Math.min(1, 0.25 * dt);
    m.chomp = Math.max(0, m.chomp - 0.08 * dt);

    for (let i = stars.length - 1; i >= 0; i--) {
      const s = stars[i];
      if (Math.hypot(s.x - m.x, s.y - m.y) < R + s.r * 0.4) eat(s, i);
    }
    spawnTimer -= dt;
    if (stars.length < MAX() && spawnTimer <= 0) { spawn(); spawnTimer = 40 + Math.random() * 40; }
    if (Math.random() < 0.004 * dt) m.blink = 1;
    m.blink = Math.max(0, m.blink - 0.12 * dt);

    draw(R, look);
    raf = requestAnimationFrame(step);
  }

  function draw(R, look) {
    ctx.clearRect(0, 0, W, H);

    // stars: pop in, then twinkle
    stars.forEach((s) => {
      const age = Math.min(1, (m.t - s.born) / 22);
      const pop = age < 1 ? 1 - Math.pow(1 - age, 3) * Math.cos(age * 6) : 1;
      const tw = reduce ? 1 : 0.86 + Math.sin(m.t / 18 + s.ph) * 0.14;
      starPath(s.x, s.y, s.r * pop * tw);
      ctx.fillStyle = s.gold ? C.yellow : C.paper;
      ctx.fill();
    });

    // crumbs and burp rings
    for (let i = crumbs.length - 1; i >= 0; i--) {
      const c = crumbs[i];
      c.x += c.vx; c.y += c.vy; c.vy += 0.08; c.life -= 0.035;
      if (c.life <= 0) { crumbs.splice(i, 1); continue; }
      ctx.globalAlpha = c.life; ctx.fillStyle = c.c;
      ctx.beginPath(); ctx.arc(c.x, c.y, 2.4 * c.life + 0.8, 0, 6.29); ctx.fill();
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const g = rings[i]; g.life -= 0.025;
      if (g.life <= 0) { rings.splice(i, 1); continue; }
      ctx.globalAlpha = g.life; ctx.strokeStyle = C.yellow; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(m.x, m.y, R * (1.2 + (1 - g.life) * 2.4), 0, 6.29); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const { x, y, face } = m;
    const sq = reduce ? 0 : Math.min(0.18, Math.hypot(m.vx, m.vy) / 60); // stretch when it swims fast
    const mouthA = 0.12 + m.mouth * 0.62;                              // half-angle of the bite

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(face);
    const flip = Math.cos(face) < 0 ? -1 : 1;          // keep the eye on top when it swims left
    ctx.scale(1 + sq, (1 - sq * 0.7) * flip);

    // antennae (drawn behind the body), tipped in mustard
    const bob = reduce ? 0 : Math.sin(m.t / 9) * 0.12;
    [-1, 1].forEach((sd) => {
      const ax = -R * 0.35, ay = sd * R * 0.62;
      const tipx = -R * 1.15, tipy = sd * (R * 1.25 + Math.sin(m.t / 11 + sd) * 2);
      ctx.strokeStyle = C.pink; ctx.lineWidth = Math.max(3, R * 0.12); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(-R * 0.9, sd * R * (0.7 + bob), tipx, tipy); ctx.stroke();
      ctx.fillStyle = C.yellow; ctx.beginPath(); ctx.arc(tipx, tipy, R * 0.17, 0, 6.29); ctx.fill();
    });

    // body: a wobbly blob with a bite cut out at the front; a misregistered deep-blue plate sits under it
    function body(ox, oy) {
      const pts = 22;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      for (let i = 0; i <= pts; i++) {
        const a = mouthA + (i / pts) * (6.283 - mouthA * 2);
        const wob = reduce ? 0 : Math.sin(a * 3 + m.t / 7) * R * 0.035;
        ctx.lineTo(ox + Math.cos(a) * (R + wob), oy + Math.sin(a) * (R + wob));
      }
      ctx.closePath();
    }
    body(R * 0.12, R * 0.12); ctx.fillStyle = C.deep; ctx.fill();
    body(0, 0); ctx.fillStyle = C.pink; ctx.fill();
    ctx.strokeStyle = C.ink; ctx.lineWidth = Math.max(2.5, R * 0.08); ctx.lineJoin = "round"; ctx.stroke();

    // cheek freckles and teeth
    ctx.fillStyle = C.pinkLite;
    [[-0.45, 0.42], [-0.2, 0.58], [-0.62, 0.15]].forEach(([fx, fy]) => { ctx.beginPath(); ctx.arc(fx * R, fy * R, R * 0.07, 0, 6.29); ctx.fill(); });
    ctx.fillStyle = C.paper;
    [-1, 1].forEach((sd) => {
      const a = sd * mouthA, ex = Math.cos(a) * R * 0.92, ey = Math.sin(a) * R * 0.92;
      ctx.beginPath(); ctx.moveTo(ex, ey);
      ctx.lineTo(Math.cos(a) * R * 0.62, Math.sin(a) * R * 0.62 + sd * R * 0.02);
      ctx.lineTo(Math.cos(a - sd * 0.22) * R * 0.95, Math.sin(a - sd * 0.22) * R * 0.95);
      ctx.closePath(); ctx.fill();
    });

    // one big eye that tracks the nearest star
    const ex = R * 0.08, ey = -R * 0.38, er = R * 0.36;
    ctx.fillStyle = C.paper;
    ctx.beginPath(); ctx.ellipse(ex, ey, er, er * (1 - m.blink * 0.9), 0, 0, 6.29); ctx.fill();
    ctx.lineWidth = Math.max(2, R * 0.06); ctx.stroke();
    if (m.blink < 0.6) {
      const la = flip * (look - face), pr = er * 0.45;
      ctx.fillStyle = C.ink;
      ctx.beginPath(); ctx.arc(ex + Math.cos(la) * er * 0.42, ey + Math.sin(la) * er * 0.42, pr, 0, 6.29); ctx.fill();
      ctx.fillStyle = C.paper;
      ctx.beginPath(); ctx.arc(ex + Math.cos(la) * er * 0.42 - pr * 0.35, ey + Math.sin(la) * er * 0.42 - pr * 0.35, pr * 0.3, 0, 6.29); ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- only run while the top section is on screen and the tab is visible ---------- */
  let onScreen = true;
  function sync() {
    const want = onScreen && !document.hidden;
    if (want && !running) { running = true; last = 0; raf = requestAnimationFrame(step); }
    if (!want && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
  }
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }).observe(hero);
  document.addEventListener("visibilitychange", sync);
  sync();
})();
