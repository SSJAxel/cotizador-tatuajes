import { prisma } from "../db.js";
import type { TiempoCalibrado } from "./calculate.js";
import { ORIGENES_VALIDOS, type OrigenTiempo } from "./types.js";

/**
 * Niveles de relación del tatuador con un estilo. El quiz es el mismo para
 * los tres — el nivel queda guardado y los tiempos que responda reflejan
 * naturalmente la diferencia (practicando = más lento). Más adelante el
 * nivel sirve para mostrarle distinto al cliente ("especialidad" vs "también
 * lo hago").
 */
export const NIVELES_VALIDOS = ["sabe", "practicando", "se_anima"] as const;
export type Nivel = (typeof NIVELES_VALIDOS)[number];

/** ESTILOS (look que elige el cliente). Lista real de LusiTattoo (2026-10-07). */
export const ESTILOS_VALIDOS = [
  "lettering",
  "neotribal",
  "cybersigilism",
  "tradicional",
  "neotradicional",
  "blackwork",
  "new_school",
  "chicano",
  "blackout",
  "bodysuit",
  "trash_polka",
  "maori",
  "geometrico",
  "ornamental",
  "realismo",
  "microrealismo",
  "dotwork",
] as const;

/** TÉCNICAS (método de ejecución, donde vive el tiempo). Lista real de LusiTattoo. */
export const TECNICAS_VALIDAS = [
  "linea_hiperfina",
  "linea_fina",
  "linea_gruesa",
  "relleno_chico",
  "relleno_mediano",
  "relleno_grande",
  "sombra_chica",
  "sombra_mediana",
  "sombra_grande",
  "puntillismo_arrastre",
  "color",
  "handpoke",
] as const;

/** Zonas válidas para el quiz (las 28 del sistema). */
export const ZONAS_VALIDAS = [
  "brazo",
  "antebrazo",
  "triceps",
  "hombro",
  "abdomen",
  "pantorrilla",
  "espalda_alta",
  "espalda_media",
  "muslo",
  "gluteo",
  "zona_lumbar",
  "pecho",
  "nuca",
  "muslo_interno",
  "cuello",
  "cadera",
  "muneca",
  "axila",
  "espinilla",
  "clavicula",
  "columna",
  "tobillo",
  "mano",
  "pie",
  "costillas",
  "codo",
  "rodilla",
  "esternon",
] as const;

export interface TiempoZona {
  zona: string;
  minutos: number;
  /**
   * Tamaño del diseño de referencia, en cm. Default 10 (REFERENCIA_CM del
   * quiz básico). El tatuador puede agregar un SEGUNDO tamaño para la misma
   * zona si quiere que el motor derive cómo escala SU tiempo con el
   * tamaño, en vez de que el sistema le imponga un exponente genérico.
   */
  tamanoCm?: number;
  /**
   * "medido" (de un trabajo real que el tatuador cargó) o "estimado"
   * (derivado por comparación relativa contra otra zona ya medida). Default
   * "medido" si no se manda — mantiene compatibilidad con cargas directas.
   */
  origen?: OrigenTiempo;
  /** Foto del trabajo real que generó este punto (data URL comprimido), si subió una. */
  foto?: string;
  /**
   * Técnica (slug de TECNICAS_VALIDAS) que usó ESTE trabajo real en
   * particular, si el tatuador la especificó. Nunca afecta el precio —
   * solo sirve para elegir qué foto mostrarle al cliente cuando pregunta
   * por una técnica puntual al cotizar.
   */
  tecnica?: string;
}

/**
 * Variante DEFINIDA POR EL TATUADOR, nunca por el sistema: una condición
 * dentro de un estilo que, según cómo trabaja ESE artista, cambia cuánto
 * tarda (ej. "Con color" / "Sin color", "Solo línea" / "Con sombreado
 * pesado"). El nombre es texto libre — no hay catálogo de qué estilos
 * "deberían" tener variante ni de qué eje aplica.
 */
export interface VarianteCalibrada {
  id: string;
  nombre: string;
  tiempos: TiempoZona[];
}

export interface CalibracionEstilo {
  estilo: string;
  nivel: Nivel;
  /** Técnicas (método de ejecución) que combina este estilo. */
  tecnicas: string[];
  tiempos: TiempoZona[];
  variantes: VarianteCalibrada[];
  /** Qué (zona, tamanoCm) tiene la foto destacada de este estilo, si eligió alguna. */
  fotoDestacadaZona: string | null;
  fotoDestacadaTamanoCm: number | null;
}

/** Valida zona, minutos y tamanoCm de una lista de tiempos (base o de una variante). */
function validarTiempos(tiempos: TiempoZona[]): void {
  for (const t of tiempos) {
    if (!(ZONAS_VALIDAS as readonly string[]).includes(t.zona)) {
      throw new Error(`Zona desconocida: "${t.zona}".`);
    }
    if (!Number.isFinite(t.minutos) || !Number.isInteger(t.minutos) || t.minutos <= 0) {
      throw new Error(`Los minutos de "${t.zona}" tienen que ser un entero mayor a 0.`);
    }
    const tamanoCm = t.tamanoCm ?? 10;
    if (!Number.isInteger(tamanoCm) || tamanoCm <= 0) {
      throw new Error(`El tamaño de referencia de "${t.zona}" tiene que ser un entero mayor a 0.`);
    }
    if (t.origen && !(ORIGENES_VALIDOS as readonly string[]).includes(t.origen)) {
      throw new Error(`Origen inválido para "${t.zona}": tiene que ser "medido" o "estimado".`);
    }
    if (t.tecnica && !(TECNICAS_VALIDAS as readonly string[]).includes(t.tecnica)) {
      throw new Error(`Técnica desconocida para "${t.zona}": "${t.tecnica}".`);
    }
  }
}

/** Devuelve todos los estilos calibrados de un tenant, con sus tiempos por zona y sus variantes. */
export async function cargarCalibracion(slug: string): Promise<CalibracionEstilo[] | null> {
  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: {
      estilos: {
        include: {
          tiempos: true,
          variantes: { include: { tiempos: true }, orderBy: { nombre: "asc" } },
        },
        orderBy: { estilo: "asc" },
      },
    },
  });

  if (!tenant) return null;

  return tenant.estilos.map((e) => ({
    estilo: e.estilo,
    nivel: e.nivel as Nivel,
    tecnicas: e.tecnicas,
    tiempos: e.tiempos.map((t) => ({
      zona: t.zona,
      minutos: t.minutos,
      tamanoCm: t.tamanoCm,
      origen: t.origen as OrigenTiempo,
      foto: t.foto ?? undefined,
      tecnica: t.tecnica ?? undefined,
    })),
    variantes: e.variantes.map((v) => ({
      id: v.id,
      nombre: v.nombre,
      tiempos: v.tiempos.map((t) => ({ zona: t.zona, minutos: t.minutos, tamanoCm: t.tamanoCm })),
    })),
    fotoDestacadaZona: e.fotoDestacadaZona,
    fotoDestacadaTamanoCm: e.fotoDestacadaTamanoCm,
  }));
}

/** Busca el EstiloTenant de un tenant+estilo ya calibrado, o null si no existe. */
async function buscarEstiloTenant(
  slug: string,
  estilo: string,
): Promise<{ estiloTenantId: string } | null> {
  const tenant = await prisma.tenant.findUnique({ where: { slug }, select: { id: true } });
  if (!tenant) return null;
  const estiloTenant = await prisma.estiloTenant.findUnique({
    where: { tenantId_estilo: { tenantId: tenant.id, estilo } },
    select: { id: true },
  });
  return estiloTenant ? { estiloTenantId: estiloTenant.id } : null;
}

/**
 * Guarda (crea o reemplaza) la calibración de UN estilo de un tenant: su
 * nivel + los minutos por zona respondidos en el quiz. Valida estilo, nivel
 * y zonas contra las listas conocidas. Reemplaza por completo los tiempos
 * anteriores de ese estilo.
 */
export async function guardarCalibracionEstilo(
  slug: string,
  estilo: string,
  nivel: string,
  tecnicas: string[],
  tiempos: TiempoZona[],
): Promise<CalibracionEstilo> {
  if (!(ESTILOS_VALIDOS as readonly string[]).includes(estilo)) {
    throw new Error(`Estilo desconocido: "${estilo}".`);
  }
  if (!(NIVELES_VALIDOS as readonly string[]).includes(nivel)) {
    throw new Error(`Nivel inválido: "${nivel}". Debe ser sabe, practicando o se_anima.`);
  }
  for (const tec of tecnicas) {
    if (!(TECNICAS_VALIDAS as readonly string[]).includes(tec)) {
      throw new Error(`Técnica desconocida: "${tec}".`);
    }
  }
  validarTiempos(tiempos);

  const tenant = await prisma.tenant.findUnique({ where: { slug }, select: { id: true } });
  if (!tenant) throw new Error(`No existe el tenant "${slug}".`);

  await prisma.$transaction(async (tx) => {
    const estiloTenant = await tx.estiloTenant.upsert({
      where: { tenantId_estilo: { tenantId: tenant.id, estilo } },
      create: { tenantId: tenant.id, estilo, nivel, tecnicas },
      update: { nivel, tecnicas },
    });
    await tx.tiempoEstiloZona.deleteMany({ where: { estiloTenantId: estiloTenant.id } });
    if (tiempos.length > 0) {
      await tx.tiempoEstiloZona.createMany({
        data: tiempos.map((t) => ({
          estiloTenantId: estiloTenant.id,
          zona: t.zona,
          tamanoCm: t.tamanoCm ?? 10,
          minutos: t.minutos,
          origen: t.origen ?? "medido",
          foto: t.foto ?? null,
          tecnica: t.tecnica ?? null,
        })),
      });
    }
  });

  const calibracion = await cargarCalibracion(slug);
  const guardado = calibracion?.find((c) => c.estilo === estilo);
  if (!guardado) throw new Error("No se pudo leer la calibración recién guardada.");
  return guardado;
}

/**
 * Marca qué (zona, tamanoCm) tiene la foto que se destaca como la foto
 * principal de un estilo — reemplaza la foto default en el panel y en la
 * cotización pública. Pasar `zona: null` quita la destacada (vuelve a la
 * default). Valida que esa combinación exista y tenga `foto` cargada.
 */
export async function marcarFotoDestacada(
  slug: string,
  estilo: string,
  zona: string | null,
  tamanoCm: number | null,
): Promise<void> {
  const ref = await buscarEstiloTenant(slug, estilo);
  if (!ref) throw new Error(`No existe el estilo "${estilo}" calibrado para este tenant.`);

  if (zona === null) {
    await prisma.estiloTenant.update({
      where: { id: ref.estiloTenantId },
      data: { fotoDestacadaZona: null, fotoDestacadaTamanoCm: null },
    });
    return;
  }

  if (tamanoCm === null) {
    throw new Error("Falta el tamaño de la foto a destacar.");
  }

  const punto = await prisma.tiempoEstiloZona.findUnique({
    where: { estiloTenantId_zona_tamanoCm: { estiloTenantId: ref.estiloTenantId, zona, tamanoCm } },
    select: { foto: true },
  });
  if (!punto || !punto.foto) {
    throw new Error("Esa zona no tiene una foto cargada para destacar.");
  }

  await prisma.estiloTenant.update({
    where: { id: ref.estiloTenantId },
    data: { fotoDestacadaZona: zona, fotoDestacadaTamanoCm: tamanoCm },
  });
}

/** Borra la calibración de un estilo (el tatuador dejó de hacerlo). Se lleva sus variantes. */
export async function borrarCalibracionEstilo(slug: string, estilo: string): Promise<void> {
  const tenant = await prisma.tenant.findUnique({ where: { slug }, select: { id: true } });
  if (!tenant) throw new Error(`No existe el tenant "${slug}".`);
  await prisma.estiloTenant.deleteMany({ where: { tenantId: tenant.id, estilo } });
}

/**
 * Guarda (crea o reemplaza, según `nombre`) una variante del tatuador dentro
 * de un estilo ya calibrado. El nombre lo define libremente el tatuador —
 * no hay catálogo de variantes posibles ni de qué estilos deberían tenerlas.
 */
export async function guardarVariante(
  slug: string,
  estilo: string,
  nombre: string,
  tiempos: TiempoZona[],
): Promise<VarianteCalibrada> {
  if (!nombre || !nombre.trim()) {
    throw new Error("La variante necesita un nombre.");
  }
  validarTiempos(tiempos);

  const ref = await buscarEstiloTenant(slug, estilo);
  if (!ref) {
    throw new Error(`Calibrá primero el estilo "${estilo}" antes de agregarle variantes.`);
  }

  const nombreLimpio = nombre.trim();

  const variante = await prisma.$transaction(async (tx) => {
    const v = await tx.varianteEstilo.upsert({
      where: { estiloTenantId_nombre: { estiloTenantId: ref.estiloTenantId, nombre: nombreLimpio } },
      create: { estiloTenantId: ref.estiloTenantId, nombre: nombreLimpio },
      update: {},
    });
    await tx.tiempoVarianteZona.deleteMany({ where: { varianteId: v.id } });
    if (tiempos.length > 0) {
      await tx.tiempoVarianteZona.createMany({
        data: tiempos.map((t) => ({
          varianteId: v.id,
          zona: t.zona,
          tamanoCm: t.tamanoCm ?? 10,
          minutos: t.minutos,
        })),
      });
    }
    return v;
  });

  const tiemposGuardados = await prisma.tiempoVarianteZona.findMany({
    where: { varianteId: variante.id },
  });
  return {
    id: variante.id,
    nombre: variante.nombre,
    tiempos: tiemposGuardados.map((t) => ({ zona: t.zona, minutos: t.minutos, tamanoCm: t.tamanoCm })),
  };
}

/** Borra una variante por id (el tatuador dejó de necesitar esa distinción). */
export async function borrarVariante(
  slug: string,
  estilo: string,
  varianteId: string,
): Promise<void> {
  const ref = await buscarEstiloTenant(slug, estilo);
  if (!ref) throw new Error(`No existe el estilo "${estilo}" calibrado para este tenant.`);
  await prisma.varianteEstilo.deleteMany({
    where: { id: varianteId, estiloTenantId: ref.estiloTenantId },
  });
}

/**
 * Resuelve qué lista de tiempos usar para cotizar un estilo: si tiene
 * variantes definidas, exige elegir una y usa SUS tiempos; si no tiene
 * ninguna, usa la calibración base del estilo. Devuelve `null` solo si el
 * tenant no existe; si el estilo o la variante no existen, lanza error
 * (para que la ruta HTTP responda 400 con un mensaje claro).
 */
export async function resolverTiemposParaCotizar(
  slug: string,
  estilo: string,
  varianteId: string | undefined,
): Promise<TiempoCalibrado[] | null> {
  const tenant = await prisma.tenant.findUnique({ where: { slug }, select: { id: true } });
  if (!tenant) return null;

  const estiloTenant = await prisma.estiloTenant.findUnique({
    where: { tenantId_estilo: { tenantId: tenant.id, estilo } },
    include: { tiempos: true, variantes: { include: { tiempos: true } } },
  });
  if (!estiloTenant) {
    throw new Error(`Este estudio todavía no calibró el estilo "${estilo}".`);
  }

  if (estiloTenant.variantes.length > 0) {
    if (!varianteId) {
      throw new Error(`El estilo "${estilo}" tiene variantes — elegí una para cotizar.`);
    }
    const variante = estiloTenant.variantes.find((v) => v.id === varianteId);
    if (!variante) {
      throw new Error(`La variante elegida no existe para el estilo "${estilo}".`);
    }
    // Las variantes no tienen el campo origen (siempre es un número directo
    // del tatuador, sin el concepto medido/estimado) — se reporta "medido".
    return variante.tiempos.map((t) => ({
      zona: t.zona,
      minutos: t.minutos,
      tamanoCm: t.tamanoCm,
      origen: "medido" as const,
    }));
  }

  return estiloTenant.tiempos.map((t) => ({
    zona: t.zona,
    minutos: t.minutos,
    tamanoCm: t.tamanoCm,
    origen: (t.origen as OrigenTiempo) ?? "medido",
  }));
}

/**
 * Resuelve la foto MÁS ESPECÍFICA disponible para lo que el cliente está
 * cotizando — nunca afecta el precio, solo qué imagen mostrarle:
 *
 * 1. Un trabajo real de esa misma zona CON esa técnica exacta (si el
 *    cliente especificó una).
 * 2. Cualquier trabajo real de esa zona (sin filtrar por técnica).
 * 3. La foto destacada del estilo entero (la que el tatuador eligió a mano).
 * 4. `null` — el cliente cae a la foto default estática del estilo.
 *
 * Las variantes no tienen fotos propias (ver VarianteCalibrada) — esta
 * búsqueda siempre mira la calibración base del estilo, sea cual sea el
 * origen de los minutos usados para el precio.
 */
export async function resolverFotoParaCotizar(
  slug: string,
  estilo: string,
  zona: string,
  tecnica: string | undefined,
): Promise<string | null> {
  const tenant = await prisma.tenant.findUnique({ where: { slug }, select: { id: true } });
  if (!tenant) return null;

  const estiloTenant = await prisma.estiloTenant.findUnique({
    where: { tenantId_estilo: { tenantId: tenant.id, estilo } },
    select: { tiempos: true, fotoDestacadaZona: true, fotoDestacadaTamanoCm: true },
  });
  if (!estiloTenant) return null;

  const puntosDeLaZona = estiloTenant.tiempos.filter((t) => t.zona === zona && t.foto);

  if (tecnica) {
    const conTecnica = puntosDeLaZona.find((t) => t.tecnica === tecnica);
    if (conTecnica?.foto) return conTecnica.foto;
  }
  if (puntosDeLaZona.length > 0 && puntosDeLaZona[0].foto) return puntosDeLaZona[0].foto;

  if (estiloTenant.fotoDestacadaZona && estiloTenant.fotoDestacadaTamanoCm != null) {
    const destacado = estiloTenant.tiempos.find(
      (t) =>
        t.zona === estiloTenant.fotoDestacadaZona &&
        t.tamanoCm === estiloTenant.fotoDestacadaTamanoCm,
    );
    if (destacado?.foto) return destacado.foto;
  }

  return null;
}
