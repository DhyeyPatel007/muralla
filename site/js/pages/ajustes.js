/* Settings | Muralla demo */
Muralla.page({ es: "Ajustes | Demostración de Muralla", en: "Settings | Muralla demo" }, ({ LANG, DEMO, L, FLAWS, bilingual }) => {
const EN = {
  "Volver al sitio": "Back to the site",
  "Principal": "Main",
  "Confirmar": "Confirm",
  "Mapa": "Map",
  "Incidentes": "Incidents",
  "Reparaciones": "Repairs",
  "Evidencia": "Evidence",
  "Ajustes": "Settings",
  "Entidad ficticia": "Fictional institution",
  "Idioma": "Language",
  "Los cambios de esta demostración se guardan solo en este navegador.": "Changes in this demo are saved only in this browser.",
  "Conexiones": "Connections",
  "Alertas de servidores, equipos y accesos": "Alerts from servers, computers and logins",
  "Fallas en sistemas expuestos a internet": "Flaws in systems exposed to the internet",
  "Sistema de créditos": "Loans system",
  "Avisa por API cuando alguien exporta datos": "Reports through the API when someone exports data",
  "Sistema de accesos": "Login system",
  "Recibe la orden de suspender una cuenta": "Receives the order to suspend an account",
  "Conectado": "Connected",
  "Simulado": "Simulated",
  "Probar": "Test",
  "Contener automáticamente": "Contain automatically",
  "Segundo factor": "Second factor",
  "Código de 6 dígitos": "6-digit code",
  "Agregar sistema": "Add system",
  "Nombre": "Name",
  "Agregar": "Add",
  "Equipo": "Team",
  "Rol": "Role",
  "Analista": "Analyst",
  "Auditor": "Auditor",
  "Administrador": "Administrator",
  "Agregar persona": "Add person",
  "Reiniciar la demostración": "Reset the demo"
};
const TEAM = [['R. Quispe', 'Administrador'], ['M. Torres', 'Analista'], ['J. Salas', 'Analista'], ['D. Huamán', 'Auditor']];
const LINKS = [['Wazuh', 'Alertas de servidores, equipos y accesos', 'Conectado'], ['Nuclei', 'Fallas en sistemas expuestos a internet', 'Conectado'], ['Sistema de créditos', 'Avisa por API cuando alguien exporta datos', 'Conectado'], ['Sistema de accesos', 'Recibe la orden de suspender una cuenta', 'Simulado']];
class Component extends bilingual(EN) {
  constructor(p) { super(p); this.state = { test: {}, asking: false, code: '', sys: '', who: '', role: 'Analista', bad: false }; const set = (k) => (e) => this.setState({ [k]: e.target.value });
    this.typeSys = set('sys'); this.typeWho = set('who'); this.pickRole = set('role'); this.typeCode = (e) => this.setState({ code: e.target.value.replace(/\D/g, '').slice(0, 6), bad: false }); this.tm = [];
    this.flip = () => DEMO.set({ auto: !DEMO.get().auto }); this.ask = () => (DEMO.get().two ? DEMO.set({ two: false }) : this.setState({ asking: true, code: '', bad: false }));
    this.confirm = () => { if (this.state.code.length < 6) return this.setState({ bad: true }); DEMO.set({ two: true }); this.setState({ asking: false }); };
    this.addSys = (e) => { e.preventDefault(); const n = this.state.sys.trim(); if (!n) return; DEMO.set({ systems: [...DEMO.get().systems, n] }); this.setState({ sys: '' }); };
    this.addOne = (e) => { e.preventDefault(); const n = this.state.who.trim(); if (!n) return; DEMO.set({ people: [...DEMO.get().people, [n, this.state.role]] }); this.setState({ who: '' }); };
    this.wipe = () => { DEMO.reset(); this.setState({ test: {}, asking: false, code: '', sys: '', who: '' }); };
    this.probe = (i) => { this.setState({ test: { ...this.state.test, [i]: 1 } }); this.tm.push(setTimeout(() => this.setState({ test: { ...this.state.test, [i]: 2 } }), 900)); }; }
  componentWillUnmount() { super.componentWillUnmount(); this.tm.forEach(clearTimeout); }
  renderVals() {
    const s = this.state, D = DEMO.get(), N = D.systems.length;
    return { ...this.lang(), flip: this.flip, auto: D.auto, swBg: D.auto ? '#3d5aff' : '#39426b', swX: D.auto ? '27px' : '3px', autoText: D.auto ? L('Activado. Ante una cuenta tomada o una descarga masiva, Muralla pide suspender la cuenta.', 'On. After an account takeover or a mass download, Muralla asks for the account to be suspended.') : L('Desactivado. Muralla avisa y espera que una persona decida.', 'Off. Muralla alerts and waits for a person to decide.'),
      ask: this.ask, asking: s.asking, idle: !s.asking, code: s.code, typeCode: this.typeCode, confirm: this.confirm, twoAct: D.two ? L('Desactivar', 'Turn off') : L('Activar', 'Turn on'), twoText: s.asking ? (s.bad ? L('Faltan dígitos: el código tiene seis.', 'Digits missing: the code has six.') : L('En esta demostración sirve cualquier código de seis dígitos.', 'In this demo any six-digit code works.')) : D.two ? L('Activado en su cuenta.', 'On for your account.') : L('Su cuenta es la única del equipo que no lo tiene.', 'Yours is the only account on the team without it.'),
      sys: s.sys, typeSys: this.typeSys, addSys: this.addSys, sysText: N ? L(`${24 + N} sistemas vigilados. Último: ${D.systems[N - 1]}.`, `${24 + N} systems watched. Latest: ${D.systems[N - 1]}.`) : L('24 sistemas vigilados.', '24 systems watched.'),
      who: s.who, typeWho: this.typeWho, role: s.role, pickRole: this.pickRole, addOne: this.addOne, team: [...TEAM, ...D.people].map(([n, r]) => ({ n, r })), wipe: this.wipe,
      links: LINKS.map(([k, d, w], i) => ({ k, d, s: s.test[i] === 1 ? L('Enviando…', 'Sending…') : s.test[i] === 2 ? L('Evento de prueba recibido', 'Test event received') : w, col: s.test[i] === 2 ? '#9fb0ff' : '#aab1c8', go: () => this.probe(i) })) };
  }
}
return Component;
});
