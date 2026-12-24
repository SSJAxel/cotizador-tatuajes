// Duplicado a mano del server (server/src/pricing/types.ts) hasta que el
// proyecto tenga un paquete compartido cliente/servidor.

/**
 * Modelo de precio basado en TIEMPO, no en tamaño (ver investigación de
 * mercado 2026-09-24/25 en el README del server). Tamaño, zona y técnica
 * ajustan la ESTIMACIÓN DE HORAS. Sin "nivel de especialización" (sacado
 * 2026-09-25): la reputación/demanda de un artista ya está reflejada en su
 * única tarifaHoraria, no es un multiplicador aparte elegible por cotización.
 */
export interface TenantPricingConfig {
  nombre: string;
  moneda: string;
  tarifaHoraria: number;
  minimoEstudio: number;
  /** Costo fijo de arranque (preparación del estudio + colocación del stencil). */
  fijoPreparacion: number;
}

/**
 * Lo que ve el CLIENTE final para poblar el formulario público: solo
 * nombres/opciones, nunca minutos calibrados. Por estilo, solo las zonas
 * que el tatuador efectivamente calibró y sus variantes libres si definió
 * alguna.
 */
export interface TenantPublicOptions {
  nombre: string;
  moneda: string;
  estilos: {
    estilo: string;
    zonas: string[];
    variantes: { id: string; nombre: string }[];
    /** Foto destacada de un trabajo real (data URL), si el tatuador eligió una. */
    fotoDestacada?: string | null;
    /** Técnicas que el tatuador marcó para este estilo — elegible opcional al cotizar. */
    tecnicas: string[];
  }[];
}

/**
 * Lo que completa el CLIENTE final en el formulario público. El estilo es
 * el input principal — el motor lee los minutos que el tatuador calibró
 * para ESE estilo en esa zona. `varianteId` es obligatorio solo si ese
 * estilo tiene variantes definidas.
 */
export interface QuoteInput {
  estilo: string;
  zona: string;
  tamanoCm: number;
  varianteId?: string;
  /** Opcional — solo sirve para elegir qué foto mostrar, no afecta el precio. */
  tecnica?: string;
}

/**
 * Datos de contacto obligatorios para que la cotización se calcule y se
 * guarde — filtro anti-bot liviano + lead real para el tatuador.
 */
export interface ContactoCliente {
  clienteNombre: string;
  clienteEmail: string;
  clienteTelefono: string;
  clienteInstagram: string;
}

/** Body real que se manda a POST /quote — QuoteInput + contacto + honeypot. */
export interface QuoteRequestBody extends QuoteInput, ContactoCliente {
  /** Honeypot: invisible para una persona real, se rechaza si llega con contenido. */
  sitioWeb?: string;
}

export interface AuthResponse {
  token: string;
}

export type OrigenTiempo = "medido" | "estimado";

export interface QuoteResult {
  /** Código corto con el que el tatuador busca esta cotización y deja feedback. */
  codigo: string;
  /** Foto más específica disponible (zona+técnica > zona > destacada del estilo). */
  foto?: string | null;
  precioEstimado: number;
  desglose: {
    horasEstimadas: number;
    tarifaHoraria: number;
    costoTiempo: number;
    fijoPreparacion: number;
    minimoEstudio: number;
    aplicoMinimo: boolean;
    precioFinal: number;
    escalaDerivada: boolean;
    /** "medido" (trabajo real) o "estimado" (comparación) — ver origen-chip en App.css. */
    origen: OrigenTiempo;
  };
}

export type EstadoFeedback = "sin_revisar" | "correcta" | "incorrecta";

/** Cotización guardada que el tatuador busca/revisa en el panel ("Cotizaciones"). */
export interface CotizacionResumen {
  codigo: string;
  estilo: string;
  zona: string;
  tamanoCm: number;
  varianteNombre: string | null;
  precioEstimado: number;
  estadoFeedback: EstadoFeedback;
  comentarioTatuador: string | null;
  createdAt: string;
  clienteNombre: string;
  clienteEmail: string;
  clienteTelefono: string;
  clienteInstagram: string;
}
