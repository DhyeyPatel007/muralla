/* Repairs | Muralla demo */
Muralla.page({ es: "Reparaciones | Demostración de Muralla", en: "Repairs | Muralla demo" }, ({ LANG, DEMO, L, FLAWS, bilingual }) => {
const EN = {
  "Volver al sitio": "Back to the site",
  "Principal": "Main",
  "Mapa": "Map",
  "Incidentes": "Incidents",
  "Reparaciones": "Repairs",
  "Evidencia": "Evidence",
  "Ajustes": "Settings",
  "Entidad ficticia": "Fictional institution",
  "Idioma": "Language",
  "Baja": "Low",
  "Alta": "High",
  "Cuentas sin segundo factor": "Accounts without a second factor",
  "Proveedores": "Suppliers",
  "12 días": "12 days",
  "Clave de fábrica sin cambiar": "Factory password unchanged",
  "Cámaras": "Cameras",
  "Banca web": "Online banking",
  "Avance": "Progress",
  "Buscar falla o sistema": "Search flaw or system",
  "Gravedad": "Severity",
  "Todas": "All",
  "Media": "Medium",
  "Cómo repararla.": "How to fix it.",
  "Ninguna falla coincide con la búsqueda.": "No flaw matches your search.",
  "Active el segundo factor en cada cuenta externa y cierre las que no tengan dueño interno.": "Turn on a second factor for every outside account and close those without an internal owner.",
  "Cambie la clave de cada cámara y sepárelas de la red de la entidad.": "Change the password on every camera and separate them from the institution’s network.",
  "Contraseña compartida en ventanilla": "Shared password at the counter",
  "Agencia Norte": "Norte branch",
  "Cree una cuenta por persona y retire la compartida.": "Create one account per person and remove the shared one.",
  "El certificado vence en 12 días": "Certificate expires in 12 days",
  "Renueve el certificado y deje activa la renovación automática.": "Renew the certificate and leave automatic renewal on.",
  "La intranet revela la versión del servidor": "The intranet reveals the server version",
  "Oculte la versión en la configuración del servidor web.": "Hide the version in the web server settings."
};
class Component extends bilingual(EN) {
  constructor(p) { super(p); this.state = { q: '', lv: 'Todas' }; this.find = (e) => this.setState({ q: e.target.value }); }
  renderVals() {
    const { q, lv } = this.state, F = DEMO.get().fixed, plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), left = FLAWS.length - F.length, say = (s) => (LANG.get() === 'en' && EN[s]) || s;
    const rows = FLAWS.map(([title, sys, lvl, d, how], i) => ({ i, title, sys, lvl, how, done: F.includes(i), d })).filter((r) => (lv === 'Todas' || r.lvl === lv) && [r.title, r.sys, say(r.title), say(r.sys)].some((s) => plain(s).includes(plain(q.trim()))));
    rows.sort((a, b) => a.done - b.done || a.i - b.i);
    const high = FLAWS.filter((f, i) => f[2] === 'Alta' && !F.includes(i)).length;
    return { ...this.lang(), q, find: this.find, head: left ? L(left + (left === 1 ? ' reparación pendiente' : ' reparaciones pendientes'), left + (left === 1 ? ' repair pending' : ' repairs pending')) : L('Todo reparado', 'Everything repaired'),
      sub: high ? L(`Empiece por las de gravedad alta: ${high === 1 ? 'queda una' : 'quedan ' + high}.`, `Start with high severity: ${high} left.`) : L('No quedan fallas de gravedad alta.', 'No high-severity flaws left.'),
      count: L(`${F.length} de ${FLAWS.length}`, `${F.length} of ${FLAWS.length}`), pct: (F.length / FLAWS.length) * 100 + '%', none: !rows.length,
      levels: ['Todas', 'Alta', 'Media', 'Baja'].map((k) => ({ k, on: k === lv, bg: k === lv ? '#3d5aff' : '#1a2038', go: () => this.setState({ lv: k }) })),
      rows: rows.map((r) => ({ title: r.title, sys: r.sys, lvl: r.lvl, how: r.how, age: r.done ? L('reparada', 'repaired') : L(`hace ${r.d} días`, `${r.d} days ago`), fade: r.done ? 0.62 : 1, line: r.done ? 'line-through' : 'none', bar: r.done ? '#39426b' : { Alta: '#ff5a36', Media: '#8ea1ff', Baja: '#5b658c' }[r.lvl], act: r.done ? L('Deshacer', 'Undo') : L('Marcar reparada', 'Mark repaired'), go: () => DEMO.set({ fixed: r.done ? F.filter((x) => x !== r.i) : [...F, r.i] }) })) };
  }
}
return Component;
});
