import type { TenantPricingConfig } from "./types.js";

/**
 * Config de ejemplo para desarrollo local y tests — no son valores reales de
 * ningún tenant. Números grounded en investigación de mercado 2026-09-24
 * (ver README): tarifa horaria ~$25.000 ARS/h, mínimo de estudio ~$15.000,
 * dificultad por zona y horas por técnica en vez de precio directo.
 */
export const EJEMPLO_CONFIG: TenantPricingConfig = {
  nombre: "Estudio Demo",
  moneda: "ARS",
  tarifaHoraria: 25000,
  minimoEstudio: 15000,
  fijoPreparacion: 5000,
  cmPorHora: 4,
  // 28 zonas (2026-09-25) en vez de 5 genéricas — ver README "Rediseño del
  // motor de precio" para la investigación detrás de cada multiplicador.
  // "brazo" se mantiene en 1.0 a propósito: es el ancla histórica de
  // cmPorHora y de los tests de calculate.test.ts, no cambiar sin actualizar
  // esos tests también.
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
  // queda como semilla de dev/tests. "acuarela" y "japones" se sacaron
  // (2026-12-09): no estaban en la lista real de LusiTattoo y ya viven
  // como estilos propios distintos en quizData.ts (tradicional/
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
