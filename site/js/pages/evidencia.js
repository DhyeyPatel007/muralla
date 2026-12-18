/* Evidence | Muralla demo */
Muralla.page({ es: "Evidencia | Demostración de Muralla", en: "Evidence | Muralla demo" }, ({ LANG, DEMO, L, FLAWS, bilingual }) => {
const EN = {
  "Volver al sitio": "Back to the site",
  "Principal": "Main",
  "Mapa": "Map",
  "Incidentes": "Incidents",
  "Reparaciones": "Repairs",
  "Evidencia": "Evidence",
  "Ajustes": "Settings",
  "Entidad ficticia": "Fictional institution",
  "Cuenta suspendida": "Account suspended",
  "Incidente abierto": "Incident opened",
  "Idioma": "Language",
  "Lo que un auditor pide, listo para mostrar. Ayuda a reunir evidencia y no reemplaza la revisión legal.": "What an auditor asks for, ready to show. It helps collect evidence and does not replace legal review.",
  "Registro a prueba de cambios": "Tamper-evident log",
  "Cada fila lleva una huella calculada con la anterior. Si alguien cambia una, la cadena se rompe y se nota. Pruébelo.": "Each row carries a fingerprint calculated from the one before. If someone changes a row, the chain breaks and it shows. Try it.",
  "Verificar ahora": "Verify now",
  "Hora": "Time",
  "Acción": "Action",
  "Quién": "Who",
  "Huella": "Fingerprint",
  "Segundo factor activado": "Second factor turned on",
  "Aviso: ingreso inusual": "Alert: unusual login",
  "Aviso: descarga masiva": "Alert: mass download",
  "Descarga normal": "Normal download",
  "SBS avisada": "SBS notified",
  "Simulacro en los últimos 90 días": "Drill in the last 90 days",
  "Incidentes abiertos ya avisados a la SBS": "Open incidents already reported to the SBS",
  "Registro sin alteraciones": "Log without alterations",
  "Todo el equipo con segundo factor": "Whole team with a second factor",
  "Escaneo de fallas en los últimos 30 días": "Flaw scan in the last 30 days",
  "Cuentas de proveedores con segundo factor": "Supplier accounts with a second factor",
  "Segundo factor": "Second factor"
};
/* SHA-256, so the chain below is really calculated and really checked. */
const sha = (text) => {
  const b = [...new TextEncoder().encode(text)], n = b.length * 8, rr = (x, k) => (x >>> k) | (x << (32 - k)), pr = []; for (let i = 2; pr.length < 64; i++) if (pr.every((p) => i % p)) pr.push(i);
  const fr = (x) => ((x - Math.floor(x)) * 4294967296) | 0, K = pr.map((p) => fr(Math.cbrt(p))), H = pr.slice(0, 8).map((p) => fr(Math.sqrt(p)));
  b.push(128); while (b.length % 64 !== 56) b.push(0); for (let i = 7; i >= 0; i--) b.push(i > 3 ? 0 : (n >>> (i * 8)) & 255);
  for (let o = 0; o < b.length; o += 64) {
    const w = []; for (let i = 0; i < 64; i++) w[i] = i < 16 ? (b[o + i * 4] << 24) | (b[o + i * 4 + 1] << 16) | (b[o + i * 4 + 2] << 8) | b[o + i * 4 + 3] : ((rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10)) + w[i - 7] + (rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 16]) | 0;
    let [a, c, d, e, f, g, h, k] = H;
    for (let i = 0; i < 64; i++) { const x = (k + (rr(f, 6) ^ rr(f, 11) ^ rr(f, 25)) + ((f & g) ^ (~f & h)) + K[i] + w[i]) | 0, y = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0; k = h; h = g; g = f; f = (e + x) | 0; e = d; d = c; c = a; a = (x + y) | 0; }
    [a, c, d, e, f, g, h, k].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
  }
  return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
};
const LOG = [['17:52:10', 'Segundo factor activado', 'r.quispe'], ['18:42:51', 'Aviso: ingreso inusual', 'Muralla'], ['18:43:20', 'Aviso: descarga masiva', 'Muralla'], ['18:43:24', 'Cuenta suspendida', 'Muralla'], ['18:43:25', 'Incidente abierto', 'Muralla'], ['18:51:02', 'SBS avisada', 'm.torres']];
const CHAIN = []; LOG.forEach((r, i) => CHAIN.push(sha((CHAIN[i - 1] || '') + r.join('|'))));
class Component extends bilingual(EN) {
  constructor(p) { super(p); this.state = { bad: false, seen: 0, ok: null };
    this.rows = () => LOG.map((r, i) => (this.state.bad && i === 2 ? [r[0], 'Descarga normal', r[2]] : r));
    this.verify = () => { const R = this.rows(); let prev = '', at = -1; for (let i = 0; i < R.length; i++) { prev = sha(prev + R[i].join('|')); if (prev !== CHAIN[i]) { at = i; break; } } this.setState({ ok: at < 0, at }); };
    this.tamper = () => this.setState({ bad: !this.state.bad, ok: null }); }
  renderVals() {
    const { bad, ok, at } = this.state, D = DEMO.get(), T = 4 + D.people.length, two = 3 + (D.two ? 1 : 0), old = !D.fixed.includes(0);
    const C = [['Simulacro en los últimos 90 días', L('SBS 504-2021, art. 13 · hace 14 días', 'SBS 504-2021, art. 13 · 14 days ago'), true], ['Incidentes abiertos ya avisados a la SBS', 'SBS 504-2021, art. 15', true], ['Registro sin alteraciones', L('Control propio de Muralla', 'Muralla’s own control'), ok !== false], ['Todo el equipo con segundo factor', L(`Control propio de Muralla · ${two} de ${T}`, `Muralla’s own control · ${two} of ${T}`), two === T], ['Escaneo de fallas en los últimos 30 días', L('Control propio de Muralla · ayer', 'Muralla’s own control · yesterday'), true], ['Cuentas de proveedores con segundo factor', L('Control propio de Muralla', 'Muralla’s own control'), !old]];
    const n = C.filter((c) => c[2]).length;
    return { ...this.lang(), verify: this.verify, tamper: this.tamper, tamperLabel: bad ? L('Restaurar la fila', 'Restore the row') : L('Alterar una fila', 'Alter a row'), head: L(`${n} de ${C.length} controles con evidencia`, `${n} of ${C.length} controls have evidence`),
      checks: C.map(([k, note, y]) => ({ k, note, s: y ? L('Listo', 'Ready') : L('Falta', 'Missing'), col: y ? '#9fb0ff' : '#ff8163', d: y ? 'm5 12.5 4.500 4.500L19 7.500' : 'M6 6l12 12M18 6 6 18' })),
      msg: ok === null ? (bad ? L('Alguien cambió la fila de las 18:43:20. Verifique para ver si se nota.', 'Someone changed the 18:43:20 row. Verify to see if it shows.') : L('Sin verificar en esta visita.', 'Not verified in this visit.')) : ok ? L('6 filas verificadas. Nadie cambió nada.', '6 rows verified. Nothing was changed.') : L(`La cadena se rompe en la fila ${at + 1}. Alguien la modificó.`, `The chain breaks at row ${at + 1}. Someone modified it.`),
      msgBg: ok === false ? '#ff5a36' : ok ? '#3d5aff' : '#1a2038', msgFg: ok === false ? '#07080e' : '#ffffff',
      log: this.rows().map(([t, a, w], i) => ({ t, a, w, h: CHAIN[i].slice(0, 16), col: ok === false && i >= at ? '#ff8163' : '#f1f3fa' })) };
  }
}
return Component;
});
