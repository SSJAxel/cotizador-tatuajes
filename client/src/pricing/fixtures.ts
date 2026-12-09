import type { TenantPricingConfig } from "./types";

/** Traducciones de los valores internos (slug) a texto legible en el formulario. */
export const ETIQUETAS: Record<string, string> = {
  // Zonas del cuerpo — ver "Rediseño del motor de precio" en el README para
  // la investigación detrás de cada multiplicador de dificultad.
  brazo: "Brazo",
  antebrazo: "Antebrazo",
  triceps: "Tríceps",
  hombro: "Hombro",
  abdomen: "Abdomen",
  pantorrilla: "Pantorrilla",
  espalda_alta: "Espalda alta (omóplato)",
  espalda_media: "Espalda media",
  muslo: "Muslo",
  gluteo: "Glúteo",
  zona_lumbar: "Zona lumbar",
  pecho: "Pecho",
  nuca: "Nuca",
  muslo_interno: "Muslo interno",
  cuello: "Cuello",
  cadera: "Cadera",
  muneca: "Muñeca",
  axila: "Axila",
  espinilla: "Espinilla",
  clavicula: "Clavícula",
  columna: "Columna",
  tobillo: "Tobillo",
  mano: "Mano",
  pie: "Pie",
  costillas: "Costillas",
  codo: "Codo",
  rodilla: "Rodilla",
  esternon: "Esternón",

  // ESTILOS (el look que elige el cliente) — lista real de LusiTattoo.
  lettering: "Lettering / caligrafía",
  neotribal: "Neotribal",
  cybersigilism: "Cybersigilism",
  tradicional: "Tradicional (americano / japonés)",
  neotradicional: "Neotradicional (americano / japonés)",
  blackwork: "Blackwork",
  new_school: "New school",
  chicano: "Chicano",
  blackout: "Blackout",
  bodysuit: "Bodysuit (proyecto de cuerpo completo)",
  trash_polka: "Trash polka",
  maori: "Maorí",
  geometrico: "Geométrico / mandala",
  ornamental: "Ornamental",
  realismo: "Realismo",
  microrealismo: "Microrealismo",
  dotwork: "Dotwork",

  // TÉCNICAS (método de ejecución, donde vive el tiempo).
  linea_hiperfina: "Línea hiperfina",
  linea_fina: "Línea fina",
  linea_gruesa: "Línea gruesa",
  relleno_chico: "Relleno chico",
  relleno_mediano: "Relleno mediano",
  relleno_grande: "Relleno grande",
  sombra_chica: "Sombra chica",
  sombra_mediana: "Sombra mediana",
  sombra_grande: "Sombra grande",
  puntillismo_arrastre: "Puntillismo de arrastre",
  color: "Color",
  handpoke: "Handpoke (a mano)",

  // Legacy (datos viejos de tenants anteriores al rediseño estilo/técnica):
  lineas_finas: "Líneas finas",
  tribal: "Tribal",
  tradicional_americano: "Tradicional americano",
  stick_and_poke: "Stick and poke",
  acuarela: "Acuarela",
  japones: "Japonés (irezumi)",
  aguja_unica: "Aguja única (single needle)",
  puntillismo: "Puntillismo (dotwork)",
  realismo_color: "Realismo a color",
};

/**
 * Plantilla estándar de referencia (2026-09-25) — números grounded en
 * investigación de mercado (ver README), no los precios reales de ningún
 * tenant en particular. Pensada para dar un punto de partida profesional a
 * un tenant nuevo en vez de que tenga que tipear ~28 zonas a mano fila por
 * fila. `brazo` se mantiene como ancla en multiplicador 1.0 (referencia de
 * "sin dificultad extra" para `cmPorHora`).
 */
export const PLANTILLA_ESTANDAR: TenantPricingConfig = {
  nombre: "",
  moneda: "ARS",
  tarifaHoraria: 25000,
  minimoEstudio: 15000,
  fijoPreparacion: 5000,
  cmPorHora: 4,
  dificultadPorZona: [
    { zona: "espalda_alta", multiplicador: 0.85 },
    { zona: "espalda_media", multiplicador: 0.85 },
    { zona: "muslo", multiplicador: 0.85 },
    { zona: "gluteo", multiplicador: 0.85 },
    { zona: "pantorrilla", multiplicador: 0.9 },
    { zona: "zona_lumbar", multiplicador: 0.95 },
    { zona: "brazo", multiplicador: 1.0 },
    { zona: "antebrazo", multiplicador: 1.0 },
    { zona: "triceps", multiplicador: 1.0 },
    { zona: "hombro", multiplicador: 1.0 },
    { zona: "abdomen", multiplicador: 1.0 },
    { zona: "pecho", multiplicador: 1.05 },
    { zona: "nuca", multiplicador: 1.05 },
    { zona: "muslo_interno", multiplicador: 1.1 },
    { zona: "cuello", multiplicador: 1.15 },
    { zona: "cadera", multiplicador: 1.15 },
    { zona: "muneca", multiplicador: 1.15 },
    { zona: "axila", multiplicador: 1.2 },
    { zona: "espinilla", multiplicador: 1.2 },
    { zona: "clavicula", multiplicador: 1.3 },
    { zona: "columna", multiplicador: 1.3 },
    { zona: "tobillo", multiplicador: 1.3 },
    { zona: "mano", multiplicador: 1.35 },
    { zona: "pie", multiplicador: 1.4 },
    { zona: "costillas", multiplicador: 1.4 },
    { zona: "codo", multiplicador: 1.5 },
    { zona: "rodilla", multiplicador: 1.5 },
    { zona: "esternon", multiplicador: 1.55 },
  ],
  // 18 técnicas (2026-09-25), legacy: desde el motor conectado al quiz
  // (2026-12-03) este bloque ya no participa del cálculo de precio, solo
  // queda como semilla del editor "Avanzado". "acuarela" y "japones" se
  // sacaron (2026-12-09): no estaban en la lista real de LusiTattoo y ya
  // viven como estilos propios distintos en quizData.ts (tradicional/
  // neotradicional cubren el look japonés; acuarela no se trae de vuelta).
  tecnicas: [
    { nombre: "lineas_finas", multiplicadorHoras: 1.0 },
    { nombre: "lettering", multiplicadorHoras: 0.85 },
    { nombre: "tribal", multiplicadorHoras: 0.95 },
    { nombre: "tradicional_americano", multiplicadorHoras: 1.1 },
    { nombre: "blackwork", multiplicadorHoras: 1.15 },
    { nombre: "new_school", multiplicadorHoras: 1.2 },
    { nombre: "stick_and_poke", multiplicadorHoras: 1.3 },
    { nombre: "chicano", multiplicadorHoras: 1.3 },
    { nombre: "blackout", multiplicadorHoras: 1.3 },
    { nombre: "neotradicional", multiplicadorHoras: 1.35 },
    { nombre: "trash_polka", multiplicadorHoras: 1.35 },
    { nombre: "geometrico", multiplicadorHoras: 1.45 },
    { nombre: "realismo", multiplicadorHoras: 1.6 },
    { nombre: "aguja_unica", multiplicadorHoras: 1.7 },
    { nombre: "puntillismo", multiplicadorHoras: 1.75 },
    { nombre: "realismo_color", multiplicadorHoras: 1.85 },
  ],
};
