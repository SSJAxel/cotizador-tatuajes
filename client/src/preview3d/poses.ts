/**
 * Catálogo de modelos 3D: un único GLB por género. El GLB trae morph
 * targets (shape keys) exportados desde MakeHuman vía Blender/MPFB2 para
 * FORMA (peso, busto, glúteos, hombro) — se combinan en `morphTargetInfluences`
 * y el tatuaje (decal) se recoloca después de fijarlos.
 *
 * Para agregar un atributo de forma nuevo: exportar el shape key con ese
 * nombre (snake_case) en el GLB y agregar la entrada en SLIDERS.
 *
 * Se evaluó (y se descartó, 2026-12-09) exportar POSES de cuerpo completo
 * como shape keys: no resuelve el problema real, que es poder ver una zona
 * puntual tatuada desde distintos ángulos para la prueba de estencil — ver
 * ParteCuerpo más abajo, que lo resuelve rotando brazos/piernas por
 * separado en vez de posar el cuerpo entero.
 */

export type Genero = "masculino" | "femenino";

export const GENEROS: { id: Genero; label: string; disponible: boolean }[] = [
  { id: "masculino", label: "Masculino", disponible: true },
  { id: "femenino", label: "Femenino", disponible: true },
];

/** Único archivo GLB por género (ya no uno por pose). */
export function rutaModeloGLB(genero: Genero): string {
  return `/models/${genero}/cuerpo.glb`;
}

/**
 * Un slider de la UI. Unidireccional: controla un solo morph (`nombre`),
 * rango 0..100 → influencia 0..1. Bidireccional: controla un PAR de morphs
 * (`nombrePositivo`/`nombreNegativo`), rango -100..100 — evita depender de
 * que MakeHuman/Blender soporten bien una influencia "negativa" de un único
 * shape key.
 */
export type SliderMorph =
  | { tipo: "unico"; nombre: string; label: string }
  | { tipo: "par"; nombrePositivo: string; nombreNegativo: string; label: string };

// Alcance v1 (2026-10-14, recortado otra vez): Altura, Glúteos y Pecho se
// sacaron del masculino — la combinación de varios sliders seguía
// deformando demasiado la figura. Masculino: Hombros + Panza (cintura, no
// el peso de todo el cuerpo). Femenino: Busto + Glúteos + Hombros.
export const SLIDERS: Record<Genero, SliderMorph[]> = {
  masculino: [
    { tipo: "par", nombrePositivo: "hombro_musculo", nombreNegativo: "hombro_caido", label: "Hombros" },
    { tipo: "unico", nombre: "panza", label: "Panza" },
  ],
  femenino: [
    { tipo: "unico", nombre: "busto_tamano", label: "Busto" },
    { tipo: "unico", nombre: "gluteo_volumen", label: "Glúteos" },
    { tipo: "par", nombrePositivo: "hombro_musculo", nombreNegativo: "hombro_caido", label: "Hombros" },
  ],
};

/**
 * Partes rotables por separado (2026-12-09, reemplaza el intento de poses de
 * cuerpo completo). Lo que hace falta para ubicar un stencil no es ver el
 * cuerpo en otra postura realista, sino poder girar la zona puntual tatuada
 * para verla desde distintos ángulos — el torso (con cuello y cabeza) queda
 * fijo como referencia, y cada brazo/pierna gira por separado alrededor de
 * su propio eje largo (hombro/cadera como pivote). Ver `calcularPartes` en
 * `useHumanoidModel.ts` para cómo se calculan pivote/eje/peso por vértice.
 */
export type ParteCuerpo = "brazo_izq" | "brazo_der" | "pierna_izq" | "pierna_der";

export const PARTES_CUERPO: { id: ParteCuerpo; label: string }[] = [
  { id: "brazo_izq", label: "Brazo izquierdo" },
  { id: "brazo_der", label: "Brazo derecho" },
  { id: "pierna_izq", label: "Pierna izquierda" },
  { id: "pierna_der", label: "Pierna derecha" },
];
