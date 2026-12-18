/* Map | Muralla demo */
Muralla.page({ es: "Mapa | Demostración de Muralla", en: "Map | Muralla demo" }, ({ LANG, DEMO, L, FLAWS, bilingual }) => {
const EN = {
  "Volver al sitio": "Back to the site",
  "Principal": "Main",
  "Crédito": "Loan",
  "Mapa": "Map",
  "Incidentes": "Incidents",
  "Reparaciones": "Repairs",
  "Evidencia": "Evidence",
  "Ajustes": "Settings",
  "Entidad ficticia": "Fictional institution",
  "14 contraseñas fallidas": "14 failed passwords",
  "1.240 registros descargados": "1,240 records downloaded",
  "Cuenta suspendida": "Account suspended",
  "Créditos": "Loans",
  "Idioma": "Language",
  "Mapa de sistemas": "System map",
  "Actividad por sistema": "Activity by system",
  "Baja": "Low",
  "Alta": "High",
  "1.240 registros están saliendo de Créditos": "1,240 records are leaving Loans",
  "Suspendiendo la cuenta del proveedor.": "Suspending the supplier’s account.",
  "Detenido en 4 segundos. Avise a la SBS ahora.": "Stopped in 4 seconds. Notify the SBS now.",
  "Abrir incidente": "Open incident",
  "En vivo": "Live",
  "Ingresos en 24 horas": "Logins in 24 hours",
  "Los fallidos en coral": "Failed ones in coral",
  "Ingresos por hora; los fallidos suben a las 18 horas": "Logins per hour; failed ones rise at 18:00",
  "Reparar primero": "Repair first",
  "Cuentas sin segundo factor": "Accounts without a second factor",
  "Proveedores": "Suppliers",
  "12 días": "12 days",
  "Clave de fábrica sin cambiar": "Factory password unchanged",
  "Cámaras": "Cameras",
  "Créditos está bajo ataque": "Loans is under attack",
  "Ingreso tras los intentos fallidos": "Login after the failed attempts",
  "Restauración de prueba completa": "Test restore completed",
  "37 direcciones bloqueadas": "37 addresses blocked",
  "Ingreso de m.torres": "Login by m.torres",
  "Escaneo terminado": "Scan finished",
  "Segundo factor para 3 personas": "Second factor for 3 people",
  "Copias": "Backups",
  "Banca web": "Online banking",
  "Directorio": "Directory",
  "Ataque detenido": "Attack stopped",
  "Intentos inusuales en Proveedores": "Unusual attempts in Suppliers",
  "Todo en calma": "All calm",
  "Una cuenta de proveedor descarga datos de clientes.": "A supplier’s account is downloading customer data.",
  "La cuenta quedó suspendida. El incidente sigue abierto.": "The account is suspended. The incident is still open.",
  "La misma cuenta falló 14 veces en 40 segundos.": "The same account failed 14 times in 40 seconds.",
  "Simular un ataque": "Simulate an attack",
  "Simulación en curso": "Simulation running",
  "Empezar de nuevo": "Start again",
  "Media": "Medium",
  "Active el segundo factor en cada cuenta externa y cierre las que no tengan dueño interno.": "Turn on a second factor for every outside account and close those without an internal owner.",
  "Cambie la clave de cada cámara y sepárelas de la red de la entidad.": "Change the password on every camera and separate them from the institution’s network.",
  "Contraseña compartida en ventanilla": "Shared password at the counter",
  "Agencia Norte": "Norte branch",
  "Cree una cuenta por persona y retire la compartida.": "Create one account per person and remove the shared one.",
  "El certificado vence en 12 días": "Certificate expires in 12 days",
  "Renueve el certificado y deje activa la renovación automática.": "Renew the certificate and leave automatic renewal on.",
  "La intranet revela la versión del servidor": "The intranet reveals the server version",
  "Oculte la versión en la configuración del servidor web.": "Hide the version in the web server settings.",
  "Segundo factor": "Second factor",
  "Ver todas": "See all"
};
class Component extends bilingual(EN) {
  constructor(p) { super(p); this.state = { step: 0 };
    this.run = () => { clearInterval(this.t); if (this.state.step) return this.setState({ step: 0 }); this.setState({ step: 1 }); this.t = setInterval(() => { const n = this.state.step + 1; this.setState({ step: n }); if (n >= 6) clearInterval(this.t); }, 1700); }; }
  componentWillUnmount() { super.componentWillUnmount(); clearInterval(this.t); }
  renderVals() {
    const FX = DEMO.get().fixed, W = FLAWS.map((f, i) => [f, i]).filter(([, i]) => !FX.includes(i)), left = W.length;
    const n = this.state.step, C = '#ff5a36', B = '#6f88ff', G = '#5b658c', hot = n === 3 || n === 4;
    const all = [['18:42', 'Proveedores', '14 contraseñas fallidas', C], ['18:42', 'Proveedores', 'Ingreso tras los intentos fallidos', C], ['18:43', 'Créditos', '1.240 registros descargados', C], null, ['18:43', 'Créditos', 'Cuenta suspendida', B]];
    const calm = [['18:40', 'Copias', 'Restauración de prueba completa', G], ['18:31', 'Firewall', '37 direcciones bloqueadas', B], ['18:22', 'VPN', 'Ingreso de m.torres', G], ['18:00', 'Banca web', 'Escaneo terminado', G], ['17:52', 'Directorio', 'Segundo factor para 3 personas', G]];
    const rows = [...all.slice(0, n).filter(Boolean).reverse(), ...calm].slice(0, n >= 3 ? 4 : 6).map(([time, where, what, color]) => ({ time, where, what, color }));
    const v = [22, 14, 9, 6, 5, 4, 4, 5, 8, 14, 30, 58, 74, 82, 78, 70, 52, 60, 76, 80, 72, 66, 50, 38], f = [2, 0, 0, 3, 0, 0, 0, 0, 2, 0, 3, 4, 3, 2, 5, 3, 0, 3, 4, 2, 3, 2, 4, n ? 54 : 3];
    return { ...this.lang(), todo: W.slice(0, 2).map(([f]) => ({ k: f[0], s: f[1], d: L(`${f[3]} días`, `${f[3]} days`) })), run: this.run, rows, hot, held: n >= 5, breach: hot ? '14' : '', heldId: n >= 5 ? '14' : '', tilt: 1, ground: hot || n === 2 ? '#1d0d12' : '#10142a', fore: hot || n === 2 ? '#ffffff' : '#f1f3fa',
      bars: v.map((x, i) => ({ ok: x + 'px', bad: f[i] + 'px', fill: i === 23 ? '#6f88ff' : '#33417f' })),
      head: hot ? 'Créditos está bajo ataque' : n >= 5 ? 'Ataque detenido' : n ? 'Intentos inusuales en Proveedores' : 'Todo en calma',
      sub: hot ? 'Una cuenta de proveedor descarga datos de clientes.' : n >= 5 ? 'La cuenta quedó suspendida. El incidente sigue abierto.' : n ? 'La misma cuenta falló 14 veces en 40 segundos.' : L(`${24 + DEMO.get().systems.length} sistemas vigilados. ${left ? (left === 1 ? 'Una reparación pendiente.' : left + ' reparaciones pendientes.') : 'Todo reparado.'}`, `${24 + DEMO.get().systems.length} systems watched. ${left ? left + (left === 1 ? ' repair pending.' : ' repairs pending.') : 'Everything repaired.'}`),
      action: n === 0 ? 'Simular un ataque' : n < 6 ? 'Simulación en curso' : 'Empezar de nuevo' };
  }
}
return Component;
});
