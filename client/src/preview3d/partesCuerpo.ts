import * as THREE from "three";
import type { ParteCuerpo } from "./poses";
import { POSICION_ZONA } from "./types";

/**
 * Para cada parte rotable (brazo/pierna × izq/der) se precomputa, UNA sola
 * vez al cargar el modelo (sobre la pose neutral, sin morphs de forma
 * aplicados):
 *   - `pesos`: cuánto "pertenece" cada vértice a esa parte (0..1). Un vértice
 *     cerca de la articulación tiene peso intermedio — así la rotación se
 *     desvanece suave hacia el torso en vez de cortar en una costura dura.
 *   - `pivote`/`eje`: punto de la articulación (hombro/cadera) y dirección
 *     del hueso largo (hacia mano/pie), para GIRAR el miembro sobre su
 *     propio eje (torsión) — el control que más importa para ver un
 *     tatuaje envolvente (antebrazo, pantorrilla) desde otro ángulo.
 *
 * Primer intento (descartado): derivar pivote/eje de un centroide ponderado
 * de los propios vértices de la parte. Producía un eje mal alineado con el
 * hueso real (sesgado por la forma del hombro/axila) y una banda de
 * transición angosta — con ángulos grandes el hombro se desgarraba
 * visiblemente. Reemplazado por los puntos anatómicos de `POSICION_ZONA`
 * (hombro/mano, cadera/pie) — ya están tuneados y validados contra esta
 * misma malla para el enfoque de cámara por zona.
 */
export type DatosParte = {
  pesos: Float32Array;
  pivote: THREE.Vector3;
  eje: THREE.Vector3;
};

function smoothstep(borde0: number, borde1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - borde0) / (borde1 - borde0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Convierte un punto normalizado de POSICION_ZONA a espacio local crudo (sin escalar/centrar). */
function denormalizar(
  [nx, ny, nz]: readonly [number, number, number],
  bbox: THREE.Box3,
  lado: 1 | -1,
): THREE.Vector3 {
  const anchoRaw = bbox.max.x - bbox.min.x;
  const altoRaw = bbox.max.y - bbox.min.y;
  const profRaw = bbox.max.z - bbox.min.z;
  const centroX = (bbox.min.x + bbox.max.x) / 2;
  const centroZ = (bbox.min.z + bbox.max.z) / 2;
  return new THREE.Vector3(
    centroX + nx * lado * (anchoRaw / 2),
    bbox.min.y + ny * altoRaw,
    centroZ + nz * (profRaw / 2),
  );
}

// Bandas de transición más anchas que las de `clasificarZona` (que solo
// necesita decidir un balde para el click) — acá hace falta más recorrido
// para que la rotación se desvanezca sin crear una costura dura.
const UMBRAL_PIERNA = [0.4, 0.52] as const; // yNorm: por debajo = pierna, por arriba = torso
const UMBRAL_BRAZO = [0.14, 0.34] as const; // xNorm: por arriba = brazo, por debajo = torso
const BANDA_LADO = 0.08; // mitad del ancho de la transición izq/der alrededor de x=0

export function calcularPartes(
  posicionBase: Float32Array,
  bbox: THREE.Box3,
): Record<ParteCuerpo, DatosParte> {
  const numVerts = posicionBase.length / 3;
  const alturaTotal = bbox.max.y - bbox.min.y || 1;
  const anchoMedio = Math.max(bbox.max.x - bbox.min.x, bbox.max.z - bbox.min.z) / 2 || 1;

  const pesosPiernaDer = new Float32Array(numVerts);
  const pesosPiernaIzq = new Float32Array(numVerts);
  const pesosBrazoDer = new Float32Array(numVerts);
  const pesosBrazoIzq = new Float32Array(numVerts);

  for (let i = 0; i < numVerts; i++) {
    const x = posicionBase[i * 3];
    const y = posicionBase[i * 3 + 1];
    const yNorm = (y - bbox.min.y) / alturaTotal;
    const xNorm = Math.abs(x) / anchoMedio;
    const xSigno = x / anchoMedio;

    const pesoPierna = 1 - smoothstep(UMBRAL_PIERNA[0], UMBRAL_PIERNA[1], yNorm);
    const pesoBrazo = smoothstep(UMBRAL_BRAZO[0], UMBRAL_BRAZO[1], xNorm) * (1 - pesoPierna);
    const ladoDer = smoothstep(-BANDA_LADO, BANDA_LADO, xSigno);
    const ladoIzq = 1 - ladoDer;

    pesosPiernaDer[i] = pesoPierna * ladoDer;
    pesosPiernaIzq[i] = pesoPierna * ladoIzq;
    pesosBrazoDer[i] = pesoBrazo * ladoDer;
    pesosBrazoIzq[i] = pesoBrazo * ladoIzq;
  }

  function datosDeParte(
    pesos: Float32Array,
    puntoPivote: readonly [number, number, number],
    puntoLejano: readonly [number, number, number],
    lado: 1 | -1,
  ): DatosParte {
    const pivote = denormalizar(puntoPivote, bbox, lado);
    const lejano = denormalizar(puntoLejano, bbox, lado);
    const eje = lejano.clone().sub(pivote).normalize();
    return { pesos, pivote, eje };
  }

  return {
    pierna_der: datosDeParte(pesosPiernaDer, POSICION_ZONA.cadera, POSICION_ZONA.pie, 1),
    pierna_izq: datosDeParte(pesosPiernaIzq, POSICION_ZONA.cadera, POSICION_ZONA.pie, -1),
    brazo_der: datosDeParte(pesosBrazoDer, POSICION_ZONA.hombro, POSICION_ZONA.mano, 1),
    brazo_izq: datosDeParte(pesosBrazoIzq, POSICION_ZONA.hombro, POSICION_ZONA.mano, -1),
  };
}

/** Rotación de Rodrigues: `v` rotado `angulo` radianes alrededor de `eje` (unitario). */
export function rotarAlrededorDeEje(
  vx: number,
  vy: number,
  vz: number,
  eje: THREE.Vector3,
  angulo: number,
): [number, number, number] {
  const cosA = Math.cos(angulo);
  const sinA = Math.sin(angulo);
  const dot = vx * eje.x + vy * eje.y + vz * eje.z;
  const crossX = eje.y * vz - eje.z * vy;
  const crossY = eje.z * vx - eje.x * vz;
  const crossZ = eje.x * vy - eje.y * vx;
  const unMenosCos = 1 - cosA;
  return [
    vx * cosA + crossX * sinA + eje.x * dot * unMenosCos,
    vy * cosA + crossY * sinA + eje.y * dot * unMenosCos,
    vz * cosA + crossZ * sinA + eje.z * dot * unMenosCos,
  ];
}
