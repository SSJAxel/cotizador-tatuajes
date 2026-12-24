export const ZONAS_EXCLUIDAS = ["pene", "ano", "paladar", "esclerotica"] as const;

/**
 * "medido" = de un trabajo real que el tatuador cargó; "estimado" = derivado
 * por comparación relativa contra otra zona ya medida (ver quizCalibracion.ts
 * y el rediseño del quiz de calibración). Vive acá (no en quizCalibracion.ts)
 * para que calculate.ts lo pueda importar sin crear un ciclo.
 */
export const ORIGENES_VALIDOS = ["medido", "estimado"] as const;
export type OrigenTiempo = (typeof ORIGENES_VALIDOS)[number];

/**
 * Modelo de precio basado en TIEMPO, no en tamaño (ver investigación de
 * mercado 2026-09-24/25 en el README — casi ningún tatuador serio cobra por
 * cm²: cobran tarifa horaria × horas estimadas, con un mínimo de estudio
 * como piso). Tamaño, zona y técnica ajustan la ESTIMACIÓN DE HORAS, no un
 * precio directo. Cantidad de tintas/agujas no son variables de cotización
 * acá — son costo de insumos del tatuador, ya diluido en su tarifa horaria.
 *
 * Sin "nivel de especialización" (sacado 2026-09-25): la reputación/demanda
 * de un artista ya está reflejada en su ÚNICA tarifaHoraria — no es un
 * multiplicador aparte que el cliente elige por cotización. Un estudio con
 * varios tatuadores a tarifas distintas necesitaría soporte multi-artista
 * real (cada uno con su propia tarifa), no este campo.
 */
export interface TenantPricingConfig {
  nombre: string;
  moneda: string;
  /** $/hora del estudio — ya refleja reputación/experiencia, no hay multiplicador aparte. */
  tarifaHoraria: number;
  /** Piso de precio aunque el trabajo sea muy rápido (shop minimum). */
  minimoEstudio: number;
  /**
   * Costo fijo de arranque de CUALQUIER tatuaje: preparación del estudio +
   * colocación del stencil. Se suma aparte del tiempo variable del diseño —
   * el quiz de calibración mide tiempo de tatuaje PURO (sin prep ni stencil).
   */
  fijoPreparacion: number;
}

/**
 * Lo que ve el CLIENTE final para poblar el formulario público: solo
 * nombres/opciones, nunca precios ni minutos calibrados. Por estilo, solo
 * las zonas que el tatuador efectivamente calibró (no las 28 genéricas) y
 * sus variantes libres si definió alguna.
 */
export interface TenantPublicOptions {
  nombre: string;
  moneda: string;
  estilos: {
    estilo: string;
    zonas: string[];
    variantes: { id: string; nombre: string }[];
    /**
     * Foto destacada de un trabajo real de este estilo (data URL), si el
     * tatuador eligió una. `null`/ausente = usar la foto default del estilo
     * (asset estático en el cliente, ver fotoEstilo() en quizData.ts).
     */
    fotoDestacada?: string | null;
    /**
     * Técnicas que el tatuador marcó para este estilo — el cliente puede
     * elegir una (opcional) al cotizar, solo para que se le muestre una foto
     * más específica. Nunca afecta el precio.
     */
    tecnicas: string[];
  }[];
}

/**
 * Lo que completa el CLIENTE final en el formulario público de cotización.
 * El estilo (no la técnica) es el input principal — el motor lee
 * directamente los minutos que el tatuador calibró para ESE estilo en esa
 * zona, en vez de multiplicadores genéricos de zona/técnica. `varianteId`
 * es obligatorio solo si ese estilo tiene variantes definidas. No se
 * pregunta calidad de producto (decisión del tatuador) ni horario del
 * turno (capicotizador no maneja agenda).
 */
export interface QuoteInput {
  estilo: string;
  zona: string;
  tamanoCm: number;
  varianteId?: string;
  /**
   * Técnica preferida del cliente (opcional, sin default forzado en el
   * cálculo). Solo se usa para elegir qué foto mostrar — si no se manda,
   * se muestra la foto de la zona sin filtrar por técnica.
   */
  tecnica?: string;
}

/**
 * Datos de contacto del cliente final — obligatorios: sin esto el servidor
 * ni calcula ni guarda nada (ver POST /quote en index.ts). Filtro anti-bot
 * liviano (4 campos reales cuesta mucho más llenar que tirarle directo al
 * endpoint) + lead real para el tatuador, no solo un código anónimo.
 */
export interface ContactoCliente {
  clienteNombre: string;
  clienteEmail: string;
  clienteTelefono: string;
  clienteInstagram: string;
}

/**
 * Body real que manda el formulario público — separado de `QuoteInput`
 * (que sigue siendo solo lo que necesita el motor de precio puro en
 * calculate.ts) para no ensuciar ese tipo con campos de contacto que no
 * le importan al cálculo.
 */
export interface QuoteRequestBody extends QuoteInput, ContactoCliente {
  /**
   * Campo honeypot: invisible para una persona real, los bots que auto-
   * completan todos los inputs de un form suelen llenarlo igual. Si llega
   * con contenido, se rechaza la cotización sin guardar nada.
   */
  sitioWeb?: string;
}

export interface AuthResponse {
  token: string;
}

/** Lo que calcula el motor puro — sin el código, que se asigna recién al persistir. */
export interface ResultadoCalculo {
  precioEstimado: number;
  desglose: {
    horasEstimadas: number;
    tarifaHoraria: number;
    costoTiempo: number;
    fijoPreparacion: number;
    minimoEstudio: number;
    /** true si el precio quedó "pisado" por el mínimo de estudio. */
    aplicoMinimo: boolean;
    precioFinal: number;
    /**
     * true si el tatuador calibró un segundo tamaño para esta zona y el
     * exponente de escala salió de sus propios dos puntos; false si no hay
     * segundo punto y se usó una escala lineal neutra (sin curvatura
     * asumida) a falta de dato real.
     */
    escalaDerivada: boolean;
    /**
     * Origen del punto calibrado usado como base para esta zona — "medido"
     * (trabajo real) o "estimado" (comparación relativa). Se muestra al
     * cliente final para que la cotización se sienta basada en datos reales,
     * no en un número de catálogo.
     */
    origen: OrigenTiempo;
  };
}

/**
 * Lo que recibe el cliente final: el cálculo más el código corto único con
 * el que el tatuador la va a buscar y revisar después (ver cotizaciones.ts).
 */
export interface QuoteResult extends ResultadoCalculo {
  codigo: string;
  /**
   * Foto más específica disponible para lo que se cotizó: de la zona+técnica
   * exacta si matchea, si no de la zona, si no la destacada del estilo. Null
   * si no hay ninguna — el cliente cae a la foto default estática del estilo.
   */
  foto?: string | null;
}
