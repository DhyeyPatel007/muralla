/* Logbook | Muralla */
Muralla.page({ es: "Bitácora | Muralla", en: "Logbook | Muralla" }, ({ LANG, DEMO, L, FLAWS, bilingual }) => {
const EN = {
  "Muralla, inicio": "Muralla, home",
  "Principal": "Main",
  "Cómo responde": "How it responds",
  "Informe 2026": "2026 report",
  "Consola": "Console",
  "Pedir una demo": "Request a demo",
  "minutos": "minutes",
  "29 minutos": "29 minutes",
  "Leer el informe": "Read the report",
  "El proveedor es la nueva puerta principal": "Your supplier is the new front door",
  "Tres ataques recientes a entidades financieras empezaron fuera de ellas.": "Three recent attacks on financial institutions started outside them.",
  "Lectura de 6 min": "6 min read",
  "Qué hacer en cada uno de los 29 minutos": "What to do in each of the 29 minutes",
  "Un plan por minutos para equipos de tres personas.": "A minute-by-minute plan for teams of three.",
  "Lectura de 5 min": "5 min read",
  "Lo que cambió en Perú el 1 de diciembre": "What changed in Peru on 1 December",
  "Callar un incidente ya es una infracción grave ante la SBS.": "Staying silent about an incident is now a serious violation before the SBS, Peru’s financial regulator.",
  "Lectura de 4 min": "4 min read",
  "Defensa para cajas, financieras y cooperativas.": "Defense for savings banks, lenders and cooperatives.",
  "Inicio": "Home",
  "[SU CORREO]": "[YOUR EMAIL]",
  "Perú": "Peru",
  "Bitácora": "Logbook",
  "Ataques reales, explicados para quien tiene que defender una entidad con un equipo pequeño.": "Real attacks, explained for people who defend an institution with a small team.",
  "Los datos detrás, en un solo informe": "The data behind it, in one report",
  "Idioma": "Language"
};
class Component extends bilingual(EN) { renderVals() { return { ...this.lang(),}; } }
return Component;
});
