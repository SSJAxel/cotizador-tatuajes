import {
  ZONAS_EXCLUIDAS,
  type OrigenTiempo,
  type QuoteInput,
  type ResultadoCalculo,
} from "./types.js";

/** Tarifa/piso/fijo del tenant — ya no se usan dificultadPorZona/tecnicas acá. */
export interface ParametrosTenant {
  tarifaHoraria: number;
  minimoEstudio: number;
  fijoPreparacion: number;
}

/** Un minuto calibrado real del tatuador para una zona a un tamaño dado. */
export interface TiempoCalibrado {
  zona: string;
  minutos: number;
  tamanoCm: number;
  /** "medido" (trabajo real) o "estimado" (comparación) — default "medido". */
  origen?: OrigenTiempo;
}

/** Los estudios bloquean turnos en franjas de media hora, no minutos exactos. */
function redondearHorasArribaAMedia(horas: number): number {
  return Math.ceil(horas * 2) / 2;
}

/**
 * Minutos calibrados en cm→minutos no son directos: hace falta derivar
 * cuánto escala el tiempo con el tamaño. Si el tatuador calibró un segundo
 * tamaño para esta zona, el exponente sale de SUS dos puntos reales
 * (pendiente log-log de una ley potencial). Si no, no se asume ninguna
 * curva propia del sistema — se usa exponente 1 (escala lineal neutra),
 * la única opción que no le atribuye al tatuador una curvatura que nunca
 * confirmó.
 */
function estimarMinutos(
  puntos: TiempoCalibrado[],
  tamanoCm: number,
): { minutos: number; escalaDerivada: boolean; origenBase: OrigenTiempo } {
  const base = puntos.find((p) => p.tamanoCm === 10) ?? puntos[0];
  const extra = puntos.find((p) => p !== base && p.tamanoCm !== base.tamanoCm);

  let exponente = 1;
  let escalaDerivada = false;
  if (extra) {
    exponente = Math.log(extra.minutos / base.minutos) / Math.log(extra.tamanoCm / base.tamanoCm);
    escalaDerivada = true;
  }

  const minutos = base.minutos * Math.pow(tamanoCm / base.tamanoCm, exponente);
  return { minutos, escalaDerivada, origenBase: base.origen ?? "medido" };
}

/**
 * `tiempos` ya viene resuelto por el llamador (quizCalibracion.ts): son los
 * minutos de la variante elegida, o los de la calibración base del estilo
 * si no tiene ninguna variante.
 */
export function calcularCotizacion(
  tenant: ParametrosTenant,
  tiempos: TiempoCalibrado[],
  input: QuoteInput,
): ResultadoCalculo {
  if ((ZONAS_EXCLUIDAS as readonly string[]).includes(input.zona)) {
    throw new Error(`La zona "${input.zona}" no está permitida.`);
  }
  if (!Number.isFinite(input.tamanoCm) || input.tamanoCm <= 0) {
    throw new Error("El tamaño tiene que ser un número mayor a 0.");
  }

  const puntosDeLaZona = tiempos.filter((t) => t.zona === input.zona);
  if (puntosDeLaZona.length === 0) {
    throw new Error(`No hay calibración para la zona "${input.zona}" en este estilo todavía.`);
  }

  const { minutos: minutosEstimados, escalaDerivada, origenBase } = estimarMinutos(
    puntosDeLaZona,
    input.tamanoCm,
  );
  const horasEstimadas = redondearHorasArribaAMedia(minutosEstimados / 60);

  // La tarifa horaria ya refleja reputación/experiencia del tatuador — sin
  // multiplicador aparte de "especialización" (sacado 2026-09-25). El fijo de
  // preparación (limpieza + stencil) se suma aparte del tiempo variable.
  const costoTiempo = tenant.tarifaHoraria * horasEstimadas;
  const subtotal = costoTiempo + tenant.fijoPreparacion;
  // El mínimo de estudio es un PISO DURO: el cliente nunca ve menos que esto.
  const precioFinal = Math.max(tenant.minimoEstudio, subtotal);

  return {
    precioEstimado: Math.round(precioFinal * 100) / 100,
    desglose: {
      horasEstimadas,
      tarifaHoraria: tenant.tarifaHoraria,
      costoTiempo: Math.round(costoTiempo * 100) / 100,
      fijoPreparacion: tenant.fijoPreparacion,
      minimoEstudio: tenant.minimoEstudio,
      aplicoMinimo: precioFinal > subtotal,
      precioFinal: Math.round(precioFinal * 100) / 100,
      escalaDerivada,
      origen: origenBase,
    },
  };
}
