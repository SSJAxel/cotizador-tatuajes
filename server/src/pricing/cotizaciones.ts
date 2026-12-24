import { prisma } from "../db.js";
import type { QuoteRequestBody, ResultadoCalculo } from "./types.js";

export const ESTADOS_FEEDBACK = ["sin_revisar", "correcta", "incorrecta"] as const;
export type EstadoFeedback = (typeof ESTADOS_FEEDBACK)[number];

/** Alfabeto sin 0/O/1/I/L — códigos que se leen y se dictan sin ambigüedad. */
const ALFABETO_CODIGO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const LARGO_CODIGO = 6;
const INTENTOS_MAX = 5;

export function generarCodigo(): string {
  let codigo = "";
  for (let i = 0; i < LARGO_CODIGO; i++) {
    codigo += ALFABETO_CODIGO[Math.floor(Math.random() * ALFABETO_CODIGO.length)];
  }
  return codigo;
}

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
  /** Lead real del cliente — quién pidió esta cotización. */
  clienteNombre: string;
  clienteEmail: string;
  clienteTelefono: string;
  clienteInstagram: string;
}

function aResumen(c: {
  codigo: string;
  estilo: string;
  zona: string;
  tamanoCm: number;
  varianteNombre: string | null;
  precioEstimado: number;
  estadoFeedback: string;
  comentarioTatuador: string | null;
  createdAt: Date;
  clienteNombre: string;
  clienteEmail: string;
  clienteTelefono: string;
  clienteInstagram: string;
}): CotizacionResumen {
  return {
    codigo: c.codigo,
    estilo: c.estilo,
    zona: c.zona,
    tamanoCm: c.tamanoCm,
    varianteNombre: c.varianteNombre,
    precioEstimado: c.precioEstimado,
    estadoFeedback: c.estadoFeedback as EstadoFeedback,
    comentarioTatuador: c.comentarioTatuador,
    createdAt: c.createdAt.toISOString(),
    clienteNombre: c.clienteNombre,
    clienteEmail: c.clienteEmail,
    clienteTelefono: c.clienteTelefono,
    clienteInstagram: c.clienteInstagram,
  };
}

/**
 * Guarda el snapshot de una cotización recién calculada y le asigna un
 * código único. Devuelve `null` solo si el tenant no existe (no debería
 * pasar si ya se calculó la cotización, pero por las dudas).
 */
export async function crearCotizacion(
  slug: string,
  input: QuoteRequestBody,
  resultado: ResultadoCalculo,
): Promise<string | null> {
  const tenant = await prisma.tenant.findUnique({ where: { slug }, select: { id: true } });
  if (!tenant) return null;

  const varianteNombre = input.varianteId
    ? (await prisma.varianteEstilo.findUnique({
        where: { id: input.varianteId },
        select: { nombre: true },
      }))?.nombre ?? null
    : null;

  for (let intento = 0; intento < INTENTOS_MAX; intento++) {
    const codigo = generarCodigo();
    try {
      await prisma.cotizacion.create({
        data: {
          tenantId: tenant.id,
          codigo,
          estilo: input.estilo,
          zona: input.zona,
          tamanoCm: input.tamanoCm,
          varianteId: input.varianteId ?? null,
          varianteNombre,
          horasEstimadas: resultado.desglose.horasEstimadas,
          tarifaHoraria: resultado.desglose.tarifaHoraria,
          costoTiempo: resultado.desglose.costoTiempo,
          fijoPreparacion: resultado.desglose.fijoPreparacion,
          minimoEstudio: resultado.desglose.minimoEstudio,
          aplicoMinimo: resultado.desglose.aplicoMinimo,
          escalaDerivada: resultado.desglose.escalaDerivada,
          precioEstimado: resultado.precioEstimado,
          clienteNombre: input.clienteNombre.trim(),
          clienteEmail: input.clienteEmail.trim(),
          clienteTelefono: input.clienteTelefono.trim(),
          clienteInstagram: input.clienteInstagram.trim(),
        },
      });
      return codigo;
    } catch (err) {
      // Choque de código único (extremadamente raro): probar con uno nuevo.
      const esChoqueDeCodigo =
        err instanceof Error && "code" in err && (err as { code?: string }).code === "P2002";
      if (!esChoqueDeCodigo || intento === INTENTOS_MAX - 1) throw err;
    }
  }
  throw new Error("No se pudo generar un código de cotización único.");
}

/** Busca una cotización por código, siempre acotado al tenant dueño (nunca cruza tenants). */
export async function buscarCotizacion(
  slug: string,
  codigo: string,
): Promise<CotizacionResumen | null> {
  const cotizacion = await prisma.cotizacion.findFirst({
    where: { codigo: codigo.toUpperCase(), tenant: { slug } },
  });
  return cotizacion ? aResumen(cotizacion) : null;
}

/** Últimas cotizaciones del tenant, opcionalmente filtradas por estado de feedback. */
export async function listarCotizaciones(
  slug: string,
  estado?: string,
  limite = 50,
): Promise<CotizacionResumen[]> {
  const cotizaciones = await prisma.cotizacion.findMany({
    where: {
      tenant: { slug },
      ...(estado ? { estadoFeedback: estado } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limite,
  });
  return cotizaciones.map(aResumen);
}

/**
 * El tatuador marca si el precio estimado tuvo sentido frente al trabajo
 * real — esto es el feedback que cierra el loop de calibración. Devuelve
 * `null` si el código no existe para este tenant.
 */
export async function actualizarFeedback(
  slug: string,
  codigo: string,
  estadoFeedback: string,
  comentarioTatuador: string | null,
): Promise<CotizacionResumen | null> {
  if (!(ESTADOS_FEEDBACK as readonly string[]).includes(estadoFeedback)) {
    throw new Error(`Estado de feedback inválido: "${estadoFeedback}".`);
  }

  const cotizacion = await prisma.cotizacion.findFirst({
    where: { codigo: codigo.toUpperCase(), tenant: { slug } },
    select: { id: true },
  });
  if (!cotizacion) return null;

  const actualizada = await prisma.cotizacion.update({
    where: { id: cotizacion.id },
    data: {
      estadoFeedback,
      comentarioTatuador,
      revisadaAt: estadoFeedback === "sin_revisar" ? null : new Date(),
    },
  });
  return aResumen(actualizada);
}

/**
 * Borra una cotización por código — sin importar su estado de feedback
 * (sin revisar, acertada o para ajustar): el tatuador puede querer sacar
 * una de prueba o una que ya no le sirve, en cualquier estado. Siempre
 * acotado al tenant dueño. Devuelve `false` si el código no existe para
 * este tenant (nada que borrar).
 */
export async function borrarCotizacion(slug: string, codigo: string): Promise<boolean> {
  const cotizacion = await prisma.cotizacion.findFirst({
    where: { codigo: codigo.toUpperCase(), tenant: { slug } },
    select: { id: true },
  });
  if (!cotizacion) return false;

  await prisma.cotizacion.delete({ where: { id: cotizacion.id } });
  return true;
}
