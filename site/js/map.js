/* The live 3D map of the client's systems. Canvas 2D, no dependencies. */
Muralla.view('Relief', `<canvas ref="{{ setCanvas }}" role="img" aria-label="Mapa de 24 sistemas; la altura y el color muestran la actividad" style="display: block; width: 100%; height: {{ height }}"></canvas>`, ({ View, LANG }) => {
const EN = {"Banca web": "Online banking", "App móvil": "Mobile app", "Correo": "Email", "Contabilidad": "Accounting", "Proveedores": "Suppliers", "Servidor central": "Core server", "Cajeros": "ATMs", "Agencia Centro": "Centro branch", "Agencia Norte": "Norte branch", "Agencia Sur": "Sur branch", "Red interna": "Internal network", "Base de clientes": "Customer database", "Créditos": "Loans", "Pagos": "Payments", "Copias": "Backups", "Directorio": "Directory", "API pagos": "Payments API", "Portal interno": "Internal portal", "Cámaras": "Cameras", "Nómina": "Payroll", "Wifi agencias": "Branch Wi-Fi", "Fuerza bruta bloqueada": "Brute force blocked", "Phishing bloqueado": "Phishing blocked", "Escaneo de puertos bloqueado": "Port scan blocked", "Ransomware bloqueado": "Ransomware blocked", "Credencial robada bloqueada": "Stolen credential blocked", "Inyección SQL bloqueada": "SQL injection blocked"}, say = (s) => (LANG.get() === 'en' && EN[s]) || s;
/* Relief: a live 3D map of the client's systems. Height and colour show activity.
   Flat and readable when calm; the camera tilts when something happens. Canvas 2D, no dependencies. */
class Relief {
  constructor(canvas, opts = {}) {
    this.cv = canvas; this.cx = canvas.getContext('2d');
    this.o = { theme: 'light', labels: true, idle: false, zoom: 1, shift: 0, head: 0, shield: false, rate: 520, lift: 1, tilt: 0, tags: false, onPick: () => {}, ...opts };
    this.blocks = []; this.waves = []; this.traces = []; this.hits = []; this.bits = []; this.tg = []; this.nextShot = 0; this.shot = 0;
    this.tilt = this.o.tilt; this.vt = 0; this.dark = 0; this.yaw = 0; this.px = 0; this.py = 0; this.mx = 0; this.my = 0;
    this.hover = null; this.selected = null; this.raf = 0; this.seen = true; this.born = performance.now();
    this.mq = matchMedia('(prefers-reduced-motion: reduce)');
    this.move = (e) => {
      const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) * (this.w / r.width), y = (e.clientY - r.top) * (this.h / r.height);
      this.mx = x / this.w - 0.5; this.my = y / this.h - 0.5;
      const b = this.at(x, y); this.hover = b ? b.id : null; canvas.style.cursor = b && this.o.labels ? 'pointer' : 'default'; this.wake();
    };
    this.leave = () => { this.hover = null; this.mx = this.my = 0; this.wake(); };
    this.click = (e) => { const r = canvas.getBoundingClientRect(), b = this.at((e.clientX - r.left) * (this.w / r.width), (e.clientY - r.top) * (this.h / r.height)); if (b) this.o.onPick(b.id); };
    canvas.addEventListener('pointermove', this.move); canvas.addEventListener('pointerleave', this.leave); canvas.addEventListener('click', this.click);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas);
    this.io = new IntersectionObserver((q) => { this.seen = q[q.length - 1].isIntersecting; if (this.seen) this.wake(); }); this.io.observe(canvas);
  }
  destroy() { cancelAnimationFrame(this.raf); this.raf = -1; this.ro.disconnect(); this.io.disconnect(); for (const [k, f] of [['pointermove', this.move], ['pointerleave', this.leave], ['click', this.click]]) this.cv.removeEventListener(k, f); }
  rnd(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
  /* list: [{id, label, level 0..4, state: 'calm'|'weak'|'breach'|'held'}] */
  set(list, selected = null, tilt = null) {
    this.selected = selected; if (tilt !== null) this.o.tilt = tilt;
    if (list.length !== this.blocks.length) {
      this.blocks = list.map((a, i) => ({ ...a, i, z: this.mq.matches ? 0 : -260, vz: 0, hot: a.state === 'breach' ? 1 : 0, hold: a.state === 'held' ? 1 : 0, lv: a.level || 0 }));
      this.born = performance.now(); this.layout();
    } else list.forEach((a, i) => {
      const b = this.blocks[i], was = b.state; Object.assign(b, a);
      if (was !== a.state && b.c && (a.state === 'breach' || was === 'breach')) { this.waves.push({ x: b.c.x, y: b.c.y, t: performance.now(), up: a.state === 'breach' ? 1 : -0.7, hit: new Set([i]) }); if (a.state === 'breach') b.vz += 420; }
    });
    this.wake();
  }
  resize() {
    const w = this.cv.clientWidth, h = this.cv.clientHeight; if (!w || !h) return;
    const d = Math.min(devicePixelRatio || 1, 2); this.w = w; this.full = h; this.hd = w < 600 ? this.o.head * 0.4 : this.o.head; this.h = h - this.hd; this.d = d; this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d);
    this.layout(); this.draw(performance.now()); this.wake();
  }
  layout() {
    const n = this.blocks.length; if (!n || !this.w) return;
    const { w, h } = this, per = n > 40 ? (w < 760 ? 6 : 9) : w < 520 ? 3 : w < 760 ? 4 : w < 1100 || n < 30 ? 6 : 8, rows = Math.max(2, Math.round(n / per));
    const cnt = Array(rows).fill(Math.floor(n / rows)); for (let i = 0; i < n % rows; i++) cnt[(i * 2 + 1) % rows]++;
    if (n % rows === 0 && per > 3) for (let i = 0; i + 1 < rows; i += 2) { cnt[i]--; cnt[i + 1]++; }
    const rh = h / rows, J = cnt.map((c, r) => [0, ...Array.from({ length: c - 1 }, (_, k) => (k + 1 + (this.rnd(r * 31 + k + 1) - 0.5) * 0.34) * (w / c)), w]);
    const edge = [], lean = (r, k) => (this.rnd(r * 17 + k * 5) - 0.5) * rh * 0.16;
    for (let r = 0; r <= rows; r++) {
      const xs = [], add = (x, key) => { const q = xs.find((v) => Math.abs(v.x - x) < w * 0.035); if (q) q.k.push(key); else xs.push({ x, k: [key] }); };
      if (r) J[r - 1].forEach((x, k) => add(x + (k && k < cnt[r - 1] ? lean(r - 1, k) : 0), 'b' + k));
      if (r < rows) J[r].forEach((x, k) => add(x - (k && k < cnt[r] ? lean(r, k) : 0), 't' + k));
      xs.sort((a, b) => a.x - b.x).forEach((q, i) => { q.y = r && r < rows ? r * rh + (this.rnd(r * 53 + i * 3) - 0.5) * rh * 0.2 : r * rh; }); edge.push(xs);
    }
    let i = 0;
    for (let r = 0; r < rows; r++) for (let k = 0; k < cnt[r]; k++, i++) {
      const T = edge[r], B = edge[r + 1], f = (e, key) => e.findIndex((q) => q.k.includes(key));
      const up = T.slice(f(T, 't' + k), f(T, 't' + (k + 1)) + 1), dn = B.slice(f(B, 'b' + k), f(B, 'b' + (k + 1)) + 1);
      const raw = [...up, ...[...dn].reverse()], b = this.blocks[i];
      b.p = this.round(this.inset(raw, 3), 9);
      b.c = { x: raw.reduce((a, q) => a + q.x, 0) / raw.length, y: raw.reduce((a, q) => a + q.y, 0) / raw.length };
      b.box = { x: Math.max(up[0].x, dn[0].x) + 16, y: Math.max(...up.map((q) => q.y)) + 14, r: Math.min(up[up.length - 1].x, dn[dn.length - 1].x) - 14, b: Math.min(...dn.map((q) => q.y)) - 13 };
      b.lines = null;
    }
  }
  inset(p, d) {
    const n = p.length, N = p.map((a, i) => { const b = p[(i + 1) % n], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l }; });
    return p.map((a, i) => { const u = N[(i + n - 1) % n], v = N[i], k = d / Math.max(0.5, 1 + u.x * v.x + u.y * v.y); return { x: a.x + (u.x + v.x) * k, y: a.y + (u.y + v.y) * k }; });
  }
  round(p, r) {
    const out = [], n = p.length;
    p.forEach((v, i) => {
      const a = p[(i + n - 1) % n], b = p[(i + 1) % n], la = Math.hypot(a.x - v.x, a.y - v.y), lb = Math.hypot(b.x - v.x, b.y - v.y), k = Math.min(r, la / 2.2, lb / 2.2);
      const s = { x: v.x + ((a.x - v.x) / la) * k, y: v.y + ((a.y - v.y) / la) * k }, e = { x: v.x + ((b.x - v.x) / lb) * k, y: v.y + ((b.y - v.y) / lb) * k };
      for (let t = 0; t <= 1.001; t += 0.25) out.push({ x: (1 - t) ** 2 * s.x + 2 * t * (1 - t) * v.x + t * t * e.x, y: (1 - t) ** 2 * s.y + 2 * t * (1 - t) * v.y + t * t * e.y });
    });
    return out;
  }
  cam() {
    const t = this.tilt, yaw = -0.42 * t + this.px * 0.12 * t, pitch = (0.92 + this.py * 0.1) * t, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), { w, h } = this;
    const fit = Math.min(w / (w * Math.abs(cy) + h * Math.abs(sy)), h / ((w * Math.abs(sy) + h * Math.abs(cy)) * cp + 110 * sp));
    const s = 1 + (fit * this.o.zoom - 1) * t;
    return { a: cy * s, b: sy * cp * s, c: -sy * s, d: cy * cp * s, z: sp * s, x: w / 2, y: this.hd + h / 2 + (this.o.shift + 22) * t };
  }
  at(x, y) {
    if (!this.w) return null; const m = this.m || this.cam(); let best = null;
    for (const b of this.order || []) { const z = b.z, det = m.a * m.d - m.b * m.c, X = x - m.x, Y = y - m.y + z * m.z, u = (m.d * X - m.c * Y) / det + this.w / 2, v = (-m.b * X + m.a * Y) / det + this.h / 2; let c = false; for (let i = 0, j = b.p.length - 1; i < b.p.length; j = i++) { const p = b.p[i], q = b.p[j]; if (p.y > v !== q.y > v && u < ((q.x - p.x) * (v - p.y)) / (q.y - p.y) + p.x) c = !c; } if (c) best = b; }
    return best;
  }
  wake() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame((t) => this.tick(t)); } }
  tick(t) {
    const dt = Math.min(0.033, (t - this.last) / 1000 || 0.016), still = this.mq.matches; this.last = t;
    const hotNow = this.blocks.some((b) => b.state === 'breach'); let busy = false;
    const ease = (v, g, k) => { const n = still ? g : v + (g - v) * (1 - Math.exp(-dt * k)); if (Math.abs(g - n) > 0.002) { busy = true; return n; } return g; };
    this.px = ease(this.px, this.mx, 5); this.py = ease(this.py, this.my, 5); this.dark = ease(this.dark, hotNow ? 1 : 0, 5);
    if (still) this.tilt = this.o.tilt; else { this.vt += ((this.o.tilt - this.tilt) * 38 - this.vt * 11) * dt; this.tilt += this.vt * dt; if (Math.abs(this.vt) + Math.abs(this.o.tilt - this.tilt) > 0.001) busy = true; }
    this.waves = this.waves.filter((v) => t - v.t < 1800);
    const hb = this.blocks.find((q) => q.id === this.hover && q.c);
      if (hb && hb.id !== this.popId && !still) { hb.vz += 320; for (const q of this.blocks) if (q.c && q !== hb) q.vz += 110 * Math.exp(-Math.hypot(q.c.x - hb.c.x, q.c.y - hb.c.y) / 90); }
      this.popId = hb ? hb.id : null; this.fc = ease(this.fc || 0, hb ? 1 : 0, 7);
    for (const b of this.blocks) {
      if (!b.c) continue;
      b.nb = ease(b.nb || 0, hb && b !== hb ? Math.exp(-Math.hypot(b.c.x - hb.c.x, b.c.y - hb.c.y) / 110) : 0, 8);
      b.hot = ease(b.hot, b.state === 'breach' ? 1 : 0, 7); b.hold = ease(b.hold, b.state === 'held' ? 1 : 0, 5); b.lv = ease(b.lv, b.level || 0, 4); b.hv = ease(b.hv || 0, b.id === this.hover ? 1 : 0, 12);
      let goal = 12 + b.lv * 15 * this.o.lift + b.hot * 92 + b.hv * 48 + b.nb * 14;
      if (this.o.idle && !still) { goal += Math.sin(t / 900 - (b.c.x + b.c.y * 1.4) / 210) * 13; busy = true; }
      if (still) { b.z = goal; continue; }
      if (t - this.born < 200 + (b.c.x / this.w + b.c.y / this.h) * 520) { busy = true; continue; }
      for (const v of this.waves) { const d = Math.hypot(b.c.x - v.x, b.c.y - v.y); if (!v.hit.has(b.i) && t - v.t > d * 1.15) { v.hit.add(b.i); b.vz += v.up * 330 * Math.exp(-d / 420); } }
      b.vz += ((goal - b.z) * 95 - b.vz * 11) * dt; b.z += b.vz * dt; if (Math.abs(b.vz) > 0.4 || Math.abs(goal - b.z) > 0.2) busy = true;
    }
    if (this.o.shield && !still) {
      busy = true;
      if (t > this.nextShot && t - this.born > 1500) { this.nextShot = t + this.o.rate * (0.5 + Math.random()); this.shoot(t); }
      this.traces = this.traces.filter((x) => { if (t - x.t < x.d) return true; this.hits.push({ ...x.to, t }); if (x.tag) this.tg.push({ ...x.to, t, s: x.tag }); for (let i = 0; i < 9; i++) this.bits.push({ x: x.to.x, y: x.to.y, z: x.to.z, vx: (Math.random() - 0.5) * 190 + x.nx * 120, vy: (Math.random() - 0.5) * 190 + x.ny * 120, vz: Math.random() * 190, l: 1 }); return false; });
      this.hits = this.hits.filter((x) => t - x.t < 1100); this.tg = this.tg.filter((x) => t - x.t < 1700);
      for (const g of this.bits) { g.vz -= 520 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.l -= dt * 1.25; } this.bits = this.bits.filter((g) => g.l > 0 && g.z > -60);
    }
    if (this.waves.length || (hotNow && !still)) busy = true;
    this.draw(t); this.raf = busy && this.seen && this.raf !== -1 && this.cv.isConnected ? requestAnimationFrame((q) => this.tick(q)) : 0;
  }
  mix(a, b, k) { return a.map((v, i) => v + (b[i] - v) * k); }
  css(c) { return `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v)))).join()})`; }
  tone(lv) {
    const S = this.o.theme === 'night' ? [[24, 29, 52], [34, 44, 96], [46, 70, 205], [98, 124, 255], [226, 232, 255]] : this.o.theme === 'cobalt' ? [[52, 82, 255], [84, 112, 255], [134, 154, 255], [190, 202, 255], [255, 255, 255]] : [[234, 238, 255], [209, 219, 255], [158, 178, 255], [64, 95, 255], [29, 59, 255]];
    const i = Math.min(3, Math.floor(lv)); return this.mix(S[i], S[i + 1], Math.min(1, lv - i));
  }
  draw(t) {
    const { cx: c, w, h, d } = this; if (!w || !this.blocks[0]?.p) return;
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, this.full);
    const m = (this.m = this.cam()), P = (p, z) => { const X = p.x - w / 2, Y = p.y - h / 2; return [m.x + X * m.a + Y * m.c, m.y + X * m.b + Y * m.d - z * m.z]; };
    const depth = (b) => (b.c.x - w / 2) * m.b + (b.c.y - h / 2) * m.d;
    this.order = [...this.blocks].sort((a, b) => depth(a) - depth(b));
    const coral = [255, 90, 54], cob = this.o.theme === 'cobalt', night = this.o.theme === 'night', still = this.mq.matches;
    if (this.o.shield) this.fence(t, P, m, false);
    for (const b of this.order) {
      if (b.z < -200) continue;
      let top = this.tone(b.lv); if (night) { const q = (b.c.x + b.c.y * 0.6 - ((t / 5.2) % ((w + h) * 1.7)) + 160) / 90; top = this.mix(top, [170, 186, 255], still ? 0 : 0.42 * Math.exp(-q * q)); } else if (!cob) top = this.mix(top, this.tone(Math.max(2.1, b.lv)), this.dark * 0.75);
      top = this.mix(top, [10, 12, 24], night ? (this.fc || 0) * 0.38 * (1 - b.hv) * (1 - b.nb * 0.7) : 0); top = this.mix(top, [11, 13, 23], b.hold); top = this.mix(top, coral, b.hot); top = this.mix(top, [255, 255, 255], b.hv * 0.32);
      const T = b.p.map((p) => P(p, b.z)), B = b.p.map((p) => P(p, -6)), n = T.length;
      if (m.z > 0.02) {
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n; if ((T[j][0] - T[i][0]) >= 0) continue;
          const l = Math.hypot(T[j][0] - T[i][0], T[j][1] - T[i][1]) || 1, nx = -(T[j][1] - T[i][1]) / l;
          const deep = this.mix(this.mix(night ? [14, 24, 96] : cob ? [18, 34, 190] : [26, 42, 168], [150, 28, 6], b.hot), [0, 0, 0], b.hold), side = this.css(this.mix(top, deep, 0.5 + 0.3 * (nx * 0.5 + 0.5)));
          c.beginPath(); c.moveTo(...T[i]); c.lineTo(...T[j]); c.lineTo(...B[j]); c.lineTo(...B[i]); c.closePath(); c.fillStyle = side; c.strokeStyle = side; c.lineWidth = 0.7; c.fill(); c.stroke();
        }
      }
      c.beginPath(); T.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); c.fillStyle = this.css(top); if (b.hv > 0.02) { c.save(); c.shadowColor = b.hot > 0.5 ? `rgba(255,90,54,${0.9 * b.hv})` : `rgba(120,146,255,${0.9 * b.hv})`; c.shadowBlur = 36 * b.hv; c.fill(); c.restore(); } else c.fill();
      c.strokeStyle = night ? `rgba(150,170,255,${Math.min(1, 0.34 + b.hot * 0.3 + b.hv * 0.6)})` : `rgba(255,255,255,${(cob ? 0.28 : 0.5) * Math.min(1, m.z * 2)})`; c.lineWidth = 1; c.stroke();
      if (b.id === this.selected) { c.strokeStyle = '#0b0d17'; c.lineWidth = 2; c.stroke(); }
      if (this.o.labels) this.label(b, m, top);
    }
    if (this.o.shield) { this.fence(t, P, m, true); this.fly(t, P); }
    if (this.o.tags) this.callouts(t, P);
    for (const v of this.waves) {
      const k = Math.max(0, t - v.t) / 1800, R = k * Math.max(w, h) * 1.05; c.save(); c.setTransform(d * m.a, d * m.b, d * m.c, d * m.d, d * m.x, d * (m.y - 60 * m.z));
      c.beginPath(); c.arc(v.x - w / 2, v.y - h / 2, R, 0, 7); c.strokeStyle = v.up > 0 ? `rgba(255,90,54,${0.55 * (1 - k)})` : `rgba(120,146,255,${0.6 * (1 - k)})`; c.lineWidth = 2.5; c.stroke(); c.restore();
    }
  }
  callouts(t, P) {
    const c = this.cx, w = this.w, fs = w < 520 ? 13 : 15, font = (s, z) => `${z} ${s}px "Host Grotesk",system-ui,sans-serif`;
    c.save(); c.textBaseline = 'middle'; c.shadowColor = 'rgba(7,8,14,.92)';
    for (const q of this.tg) {
      const k = (t - q.t) / 1700, a = k < 0.12 ? k / 0.12 : 1 - Math.max(0, (k - 0.55) / 0.45), p = P(q, q.z + 26 + k * 46);
      c.font = font(fs, 560); c.shadowBlur = 8; const tw = c.measureText(say(q.s)).width + 16, x = Math.max(8, Math.min(w - tw - 8, p[0] - tw / 2)), y = Math.max(this.hd + 14, p[1]);
      c.globalAlpha = Math.max(0, Math.min(1, a)); c.fillStyle = '#ff5a36'; c.fillRect(x, y - 3, 6, 6); c.fillStyle = '#ffffff'; c.fillText(say(q.s), x + 14, y);
    }
    for (const b of this.blocks) {
      if (b.hot < 0.05 || !b.c || !b.label) continue;
      const top = P(b.c, b.z), tip = P(b.c, b.z + 70), s = b.label + (LANG.get() === 'en' ? ' under attack' : ' bajo ataque');
      c.globalAlpha = Math.min(1, b.hot); c.shadowBlur = 0; c.strokeStyle = '#ff5a36'; c.lineWidth = 2; c.beginPath(); c.moveTo(...top); c.lineTo(...tip); c.stroke();
      c.font = font(fs + 4, 600); c.shadowBlur = 10; c.fillStyle = '#ffffff'; const tw = c.measureText(s).width; c.fillText(s, Math.max(8, Math.min(w - tw - 8, tip[0] - tw / 2)), Math.max(this.hd + 14, tip[1] - 14));
    }
    c.restore();
  }
  ring() {
    const g = 26, w = this.w, h = this.h, R = 34, key = w + 'x' + h; if (this.rk === key) return this.rp;
    const p = [], arc = (x, y, a) => { for (let i = 0; i <= 6; i++) { const q = a + (i / 6) * Math.PI / 2; p.push({ x: x + Math.cos(q) * R, y: y + Math.sin(q) * R }); } };
    arc(w + g - R, h + g - R, 0); arc(-g + R, h + g - R, Math.PI / 2); arc(-g + R, -g + R, Math.PI); arc(w + g - R, -g + R, Math.PI * 1.5);
    const out = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 17)); for (let k = 0; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }); });
    this.rk = key; return (this.rp = out);
  }
  shoot(t) {
    const R = this.ring(), i = Math.floor(Math.random() * R.length), a = R[i], cx = this.w / 2, cy = this.h / 2, l = Math.hypot(a.x - cx, a.y - cy) || 1, nx = (a.x - cx) / l, ny = (a.y - cy) / l, far = 300 + Math.random() * 380, s = (Math.random() - 0.5) * 260;
    this.traces.push({ t, d: 720 + Math.random() * 620, nx, ny, from: { x: a.x + nx * far - ny * s, y: a.y + ny * far + nx * s, z: 110 + Math.random() * 190 }, to: { x: a.x, y: a.y, z: 34 + Math.random() * 52 }, hot: Math.random() < 0.72, tag: this.o.tags && this.tg.length < 3 && Math.random() < 0.34 ? ['Fuerza bruta bloqueada', 'Phishing bloqueado', 'Escaneo de puertos bloqueado', 'Ransomware bloqueado', 'Credencial robada bloqueada', 'Inyección SQL bloqueada'][Math.floor(Math.random() * 6)] : '' });
  }
  fence(t, P, m, front) {
    if (m.z < 0.03) return;
    const c = this.cx, R = this.ring(), n = R.length, H = 104, mid = (q) => (q.x - this.w / 2) * m.b + (q.y - this.h / 2) * m.d;
    const rise = this.mq.matches ? 1 : Math.min(1, Math.max(0, (t - this.born - 700) / 900)), up = H * (1 - (1 - rise) ** 3);
    for (let i = 0; i < n; i++) {
      const a = R[i], b = R[(i + 1) % n]; if ((mid(a) + mid(b) > 0) !== front) continue;
      let glow = 0; for (const q of this.hits) { const d = Math.hypot((a.x + b.x) / 2 - q.x, (a.y + b.y) / 2 - q.y), k = (t - q.t) / 1100; glow += Math.exp(-(((d - k * 210) / 44) ** 2)) * (1 - k) * 0.95 + Math.exp(-((d / 46) ** 2)) * (1 - k) ** 2; }
      const A = P(a, 0), B = P(b, 0), C = P(b, up), D = P(a, up), g = c.createLinearGradient(A[0], A[1], D[0], D[1]), e = Math.min(1, glow);
      g.addColorStop(0, `rgba(84,112,255,${(front ? 0.3 : 0.4) + e * 0.5})`); g.addColorStop(1, `rgba(150,172,255,${0.015 + e * 0.5})`);
      c.beginPath(); c.moveTo(...A); c.lineTo(...B); c.lineTo(...C); c.lineTo(...D); c.closePath(); c.fillStyle = g; c.fill();
      c.beginPath(); c.moveTo(...D); c.lineTo(...C); c.strokeStyle = `rgba(190,204,255,${0.34 + e * 0.66})`; c.lineWidth = 1.2 + e * 1.8; c.stroke();
      c.beginPath(); c.moveTo(...A); c.lineTo(...B); c.strokeStyle = `rgba(110,138,255,0.75)`; c.lineWidth = 1.4; c.stroke();
    }
  }
  fly(t, P) {
    const c = this.cx; c.lineCap = 'round';
    for (const x of this.traces) {
      const k = (t - x.t) / x.d, at = (q) => { const u = Math.max(0, Math.min(1, q)), e = u * u * (3 - 2 * u); return P({ x: x.from.x + (x.to.x - x.from.x) * e, y: x.from.y + (x.to.y - x.from.y) * e }, x.from.z + (x.to.z - x.from.z) * e + Math.sin(u * Math.PI) * 60); };
      for (let i = 0; i < 20; i++) { const a = at(k - i * 0.018), b = at(k - (i + 1) * 0.018); c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.strokeStyle = x.hot ? `rgba(255,104,66,${(1 - i / 20) * 0.95})` : `rgba(214,222,255,${(1 - i / 20) * 0.7})`; c.lineWidth = 3 * (1 - i / 22); c.stroke(); }
      const p = at(k); c.beginPath(); c.arc(p[0], p[1], 2.8, 0, 7); c.fillStyle = '#fff'; c.fill();
    }
    for (const g of this.bits) { const p = P(g, g.z); c.globalAlpha = Math.max(0, g.l); c.fillStyle = g.l > 0.6 ? '#fff' : '#ff6842'; c.fillRect(p[0] - 1.3, p[1] - 1.3, 2.6, 2.6); } c.globalAlpha = 1;
  }
  label(b, m, top) {
    const c = this.cx, d = this.d, w = this.w, h = this.h, lum = (top[0] * 0.3 + top[1] * 0.59 + top[2] * 0.11) / 255, room = b.box.r - b.box.x, fs = w < 520 ? 13 : 14.5;
    c.save(); c.setTransform(d * m.a, d * m.b, d * m.c, d * m.d, d * m.x, d * (m.y - b.z * m.z)); c.translate(-w / 2, -h / 2);
    c.font = `560 ${fs}px "Host Grotesk",system-ui,sans-serif`; c.textBaseline = 'top'; c.fillStyle = lum > 0.5 ? '#0b0d17' : '#fff';
    if (!b.lines || b.was !== b.label) { const L = ['']; for (const x of (b.label || '').split(' ')) { const q = (L[L.length - 1] + ' ' + x).trim(); if (c.measureText(q).width > room && L[L.length - 1]) L.push(x); else L[L.length - 1] = q; } b.lines = L; b.was = b.label; }
    const wide = Math.max(...b.lines.map((x) => c.measureText(x).width)), sz = wide > room ? fs * Math.max(0.78, room / wide) : fs; if (sz < fs) c.font = `560 ${sz}px "Host Grotesk",system-ui,sans-serif`;
    b.lines.slice(0, 2).forEach((x, i) => c.fillText(x, b.box.x, b.box.y + i * fs * 1.18));
    c.font = `450 ${fs - 1.5}px "Host Grotesk",system-ui,sans-serif`;
    if (b.note && b.box.b - b.box.y > fs * (b.lines.length > 1 ? 4 : 2.9) && c.measureText(b.note).width < room) { c.globalAlpha = 0.78; c.textBaseline = 'bottom'; c.fillText(b.note, b.box.x, b.box.b); c.globalAlpha = 1; }
    if (b.state === 'weak') { c.beginPath(); c.arc(b.box.r - 3, b.box.b - 7, 4.5, 0, 7); c.fillStyle = '#ff5a36'; c.fill(); }
    c.restore();
  }
}

class Component extends View {
  constructor(p) { super(p); this.setCanvas = (el) => { if (!el || el === this.el) return; this.el = el; if (this.map) this.map.destroy(); const q = this.props; this.map = new Relief(el, { theme: q.theme ?? 'light', labels: (q.labels ?? 'si') === 'si', idle: (q.idle ?? 'no') === 'si', zoom: Number(q.zoom ?? 1), shift: Number(q.shift ?? 0), head: Number(q.head ?? 0), shield: (q.shield ?? 'no') === 'si', rate: Number(q.rate ?? 520), lift: Number(q.lift ?? 1), tilt: Number(q.tilt ?? 0), tags: (q.tags ?? 'no') === 'si' }); this.sync(); if (document.fonts) document.fonts.ready.then(() => this.map && this.map.resize()); }; }
  sync() {
    if (!this.map) return;
    const lv = [4, 3, 2, 1, 1, 3, 2, 1, 1, 2, 2, 3, 4, 2, 2, 3, 0, 2, 3, 1, 0, 0, 1, 0], n = [1328, 754, 346, 104, 111, 782, 374, 132, 139, 395, 402, 824, 1412, 423, 430, 852, 12, 451, 873, 216, 40, 47, 137, 61], hot = String(this.props.breach ?? ''), held = String(this.props.held ?? '');
    const N = Number(this.props.blocks ?? 24); if (N > 24) { const big = []; for (let i = 0; i < N; i++) { const q = Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1; big.push({ id: i, label: '', level: q > 0.9 ? 4 : q > 0.72 ? 3 : q > 0.42 ? 2 : q > 0.2 ? 1 : 0, state: String(i) === hot ? 'breach' : String(i) === held ? 'held' : 'calm' }); } this.map.set(big, null, Number(this.props.tilt ?? 0)); return; }
    this.map.set("Banca web|App móvil|Correo|Contabilidad|Proveedores|Servidor central|Cajeros|Agencia Centro|Agencia Norte|Agencia Sur|Red interna|VPN|Firewall|Base de clientes|Créditos|Pagos|Copias|Directorio|API pagos|Portal interno|Cámaras|Nómina|Intranet|Wifi agencias".split('|').map((label, i) => ({ id: i, label: say(label), level: lv[i], note: n[i].toLocaleString(LANG.get() === 'en' ? 'en-US' : 'de-DE'), state: String(i) === hot ? 'breach' : String(i) === held ? 'held' : i === 4 || i === 20 ? 'weak' : 'calm' })), null, Number(this.props.tilt ?? 0));
  }
  componentDidMount() { this.off = LANG.on(() => this.sync()); this.sync(); }
  componentDidUpdate() { this.sync(); }
  componentWillUnmount() { this.off && this.off(); if (this.map) this.map.destroy(); }
  renderVals() { return { setCanvas: this.setCanvas, height: this.props.height ?? '480px' }; }
}
return Component;
});
