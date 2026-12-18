/* Incident | Muralla demo */
Muralla.page({ es: "Incidente | Demostración de Muralla", en: "Incident | Muralla demo" }, ({ LANG, DEMO, L, FLAWS, bilingual }) => {
const EN = {
  "Volver al sitio": "Back to the site",
  "Principal": "Main",
  "Crédito": "Loan",
  "Confirmar": "Confirm",
  "Avisar": "Notify",
  "Mapa": "Map",
  "Incidentes": "Incidents",
  "Reparaciones": "Repairs",
  "Evidencia": "Evidence",
  "Ajustes": "Settings",
  "Entidad ficticia": "Fictional institution",
  "← Mapa": "← Map",
  "Descarga masiva en Créditos": "Mass download in Loans",
  "para notificar a la autoridad de datos personales": "to notify the personal data authority",
  "Cómo ocurrió": "How it happened",
  "14 contraseñas fallidas": "14 failed passwords",
  "Cuenta del proveedor externo": "Outside supplier’s account",
  "Ingreso correcto": "Successful login",
  "Misma cuenta y misma dirección": "Same account and same address",
  "1.240 registros descargados": "1,240 records downloaded",
  "Sistema de Créditos": "Loans system",
  "Cuenta suspendida": "Account suspended",
  "Regla de contención": "Containment rule",
  "Incidente abierto": "Incident opened",
  "Evidencia guardada": "Evidence saved",
  "Cerrar incidente": "Close incident",
  "Reporte": "Report",
  "Borrador": "Draft",
  "Reporte de incidente 1": "Incident report 1",
  "Hecho": "Event",
  "Descarga no autorizada con la cuenta de un proveedor.": "Unauthorized download using a supplier’s account.",
  "Datos": "Data",
  "1.240 registros de clientes del sistema de Créditos.": "1,240 customer records from the Loans system.",
  "Contención": "Containment",
  "Cuenta suspendida a las 18:43:24.": "Account suspended at 18:43:24.",
  "Copiar reporte": "Copy report",
  "Avisar a la SBS": "Notify the SBS",
  "Confirmar qué datos salieron": "Confirm what data got out",
  "Notificar a la autoridad de datos personales": "Notify the personal data authority",
  "Informar a los clientes afectados": "Tell the affected customers",
  "Activar segundo factor en la cuenta": "Turn on a second factor for the account",
  "Créditos": "Loans",
  "Idioma": "Language"
};
class Component extends bilingual(EN) {
  constructor(p) { super(p); this.state = { done: [0, 1], shut: false, copied: 0 }; this.shut = () => this.setState({ shut: !this.state.shut });
    this.copy = async () => { const text = L('BORRADOR DE REPORTE DE INCIDENTE\nEntidad: Caja Valle Claro (ficticia)\nNúmero: 1\nHecho: descarga no autorizada con la cuenta de un proveedor\nDatos: 1.240 registros de clientes del sistema de Créditos\nContención: cuenta suspendida a las 18:43:24\n\nSIMULACRO. NO ES UN INCIDENTE REAL.', 'DRAFT INCIDENT REPORT\nInstitution: Caja Valle Claro (fictional)\nNumber: 1\nEvent: unauthorized download using a supplier’s account\nData: 1,240 customer records from the Loans system\nContainment: account suspended at 18:43:24\n\nDRILL. NOT A REAL INCIDENT.'); let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch { const a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); try { ok = document.execCommand('copy'); } catch { /* not allowed here */ } a.remove(); }
      this.setState({ copied: ok ? 1 : 2 }); clearTimeout(this.tc); this.tc = setTimeout(() => this.setState({ copied: 0 }), 2600); }; }
  renderVals() {
    const d = this.state.done, names = ['Avisar a la SBS', 'Confirmar qué datos salieron', 'Notificar a la autoridad de datos personales', 'Informar a los clientes afectados', 'Activar segundo factor en la cuenta'];
    const n = names.length - d.length, s = this.state; return { ...this.lang(), shut: this.shut, copy: this.copy, shutLabel: s.shut ? L('Reabrir incidente', 'Reopen incident') : L('Cerrar incidente', 'Close incident'), stage: s.shut ? L('Cerrado', 'Closed') : L('Borrador', 'Draft'), leftText: s.shut ? L('Incidente cerrado', 'Incident closed') : n === 0 ? L('Listo para cerrar', 'Ready to close') : n === 1 ? L('Falta 1 paso', '1 step left') : L(`Faltan ${n} pasos`, `${n} steps left`), copyLabel: s.copied === 1 ? L('Copiado', 'Copied') : s.copied === 2 ? L('No se pudo copiar aquí', 'Could not copy here') : L('Copiar reporte', 'Copy report'), left: names.length - d.length, locked: d.length < names.length, fade: d.length < names.length ? 0.4 : 1, tasks: names.map((x, i) => ({ x, on: d.includes(i), color: d.includes(i) ? '#aab1c8' : '#f1f3fa', flip: () => this.setState({ shut: false, done: d.includes(i) ? d.filter((q) => q !== i) : [...d, i] }) })) };
  }
}
return Component;
});
