import { useEffect, useState } from "react";
import { comprimirImagenADataUrl } from "../shared/comprimirImagen";
import {
  DOLOR_POR_ZONA,
  ESTILOS,
  NIVELES,
  QUIZ_ZONAS,
  TECNICAS,
  etiqueta,
  fotoEstilo,
  type CalibracionEstilo,
  type NivelEstilo,
  type OrigenTiempo,
  type TiempoZona,
  type VarianteCalibrada,
} from "./quizData";

/** Fotos de trabajos reales: chicas y en JPEG (son fotos opacas, no diseños
 *  con transparencia) — se guardan como texto en Postgres, conviene que
 *  pesen poco. */
const OPCIONES_COMPRESION_FOTO = { dimensionMaxima: 900, formato: "image/jpeg" as const, calidad: 0.75 };

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

interface Props {
  slug: string;
  token: string;
}

/** Estado de UNA de las 10 zonas ancla dentro del quiz en curso. */
type EstadoZona = "pendiente" | "medido" | "estimado";

interface ZonaCalib {
  zona: string;
  estado: EstadoZona;
  minutos: number | null;
  tamanoCm: number | null;
  /** Segundo trabajo real cargado a OTRO tamaño en la misma zona — permite
   *  derivar cómo escala el tiempo (ver estimarMinutos en calculate.ts). */
  segundo: { tamanoCm: number; minutos: number } | null;
  /** Foto del trabajo real (data URL), si el tatuador subió una. Opcional. */
  foto: string | null;
  /** Técnica (de las marcadas para el estilo) que usó este trabajo real. Opcional. */
  tecnica: string | null;
}

/** Qué pantalla del quiz se está mostrando ahora mismo. */
type Etapa = "real" | "comparar" | "resumen";

interface Edicion {
  estilo: string;
  nivel: NivelEstilo;
  tecnicas: string[];
  zonas: ZonaCalib[];
  etapa: Etapa;
  /** Zona que se está cargando (en "real") o estimando (en "comparar"). */
  zonaObjetivo: string | null;
}

interface EdicionVariante {
  id: string | null;
  nombre: string;
  minutos: Record<string, string>;
}

/** Factor relativo de cada opción de la escala de comparación. */
const ESCALA_COMPARACION: { valor: number; label: string; factor: number }[] = [
  { valor: -2, label: "Mucho menos", factor: 0.6 },
  { valor: -1, label: "Un poco menos", factor: 0.8 },
  { valor: 0, label: "Similar", factor: 1.0 },
  { valor: 1, label: "Un poco más", factor: 1.25 },
  { valor: 2, label: "Mucho más", factor: 1.6 },
];

function zonasVacias(): ZonaCalib[] {
  return QUIZ_ZONAS.map((z) => ({
    zona: z,
    estado: "pendiente",
    minutos: null,
    tamanoCm: null,
    segundo: null,
    foto: null,
    tecnica: null,
  }));
}

function dolorDe(zona: string): number {
  return DOLOR_POR_ZONA[zona] ?? 5;
}

function claseDolor(dolor: number): string {
  if (dolor >= 8) return "dolor--alto";
  if (dolor >= 6) return "dolor--medio";
  return "dolor--bajo";
}

/** Minutos normalizados a una referencia de 10cm, solo para comparar entre zonas. */
function equiv10(z: ZonaCalib): number {
  if (z.minutos === null) return 0;
  const tamano = z.tamanoCm ?? 10;
  return (z.minutos / tamano) * 10;
}

/** La zona ya conocida más parecida en dolor a `target` — el ancla de comparación. */
function zonaMasParecida(zonas: ZonaCalib[], target: ZonaCalib): ZonaCalib | null {
  const conocidas = zonas.filter((z) => z.estado !== "pendiente");
  if (conocidas.length === 0) return null;
  return conocidas.reduce((mejor, z) =>
    Math.abs(dolorDe(z.zona) - dolorDe(target.zona)) < Math.abs(dolorDe(mejor.zona) - dolorDe(target.zona))
      ? z
      : mejor,
  );
}

/** Entre las zonas pendientes, la que tiene una zona conocida más cercana en dolor. */
function elegirSiguientePendiente(zonas: ZonaCalib[]): ZonaCalib | null {
  const pendientes = zonas.filter((z) => z.estado === "pendiente");
  if (pendientes.length === 0) return null;
  const conocidas = zonas.filter((z) => z.estado !== "pendiente");
  if (conocidas.length === 0) return pendientes[0];

  let mejor = pendientes[0];
  let mejorDistancia = Infinity;
  for (const p of pendientes) {
    for (const k of conocidas) {
      const distancia = Math.abs(dolorDe(p.zona) - dolorDe(k.zona));
      if (distancia < mejorDistancia) {
        mejorDistancia = distancia;
        mejor = p;
      }
    }
  }
  return mejor;
}

function construirTiempos(zonas: ZonaCalib[]): TiempoZona[] {
  const out: TiempoZona[] = [];
  for (const z of zonas) {
    if (z.estado === "pendiente" || z.minutos === null || z.tamanoCm === null) continue;
    out.push({
      zona: z.zona,
      minutos: Math.round(z.minutos),
      tamanoCm: z.tamanoCm,
      origen: z.estado as OrigenTiempo,
      foto: z.foto ?? undefined,
      tecnica: z.tecnica ?? undefined,
    });
    if (z.segundo) {
      out.push({
        zona: z.zona,
        minutos: Math.round(z.segundo.minutos),
        tamanoCm: z.segundo.tamanoCm,
        origen: "medido",
      });
    }
  }
  return out;
}

/** Reconstruye el estado del quiz a partir de la calibración ya guardada. */
function zonasDesdeCalibracion(tiempos: TiempoZona[]): ZonaCalib[] {
  const porZona = new Map<string, TiempoZona[]>();
  for (const t of tiempos) {
    if (!porZona.has(t.zona)) porZona.set(t.zona, []);
    porZona.get(t.zona)!.push(t);
  }
  return QUIZ_ZONAS.map((zona) => {
    const puntos = porZona.get(zona) ?? [];
    if (puntos.length === 0) {
      return {
        zona,
        estado: "pendiente",
        minutos: null,
        tamanoCm: null,
        segundo: null,
        foto: null,
        tecnica: null,
      };
    }
    const principal = puntos.find((p) => (p.tamanoCm ?? 10) === 10) ?? puntos[0];
    const extra = puntos.find((p) => p !== principal);
    return {
      zona,
      estado: (principal.origen ?? "medido") as EstadoZona,
      minutos: principal.minutos,
      tamanoCm: principal.tamanoCm ?? 10,
      segundo: extra ? { tamanoCm: extra.tamanoCm ?? 10, minutos: extra.minutos } : null,
      foto: principal.foto ?? null,
      tecnica: principal.tecnica ?? null,
    };
  });
}

/**
 * Foto del estilo: la destacada por el propio tatuador (un trabajo real
 * suyo) si eligió una, si no la default curada por nosotros, y si esa
 * tampoco carga, un placeholder de texto.
 */
function FotoReferencia({ estilo, fotoPersonalizada }: { estilo: string; fotoPersonalizada?: string | null }) {
  const [fallo, setFallo] = useState(false);
  useEffect(() => setFallo(false), [estilo, fotoPersonalizada]);

  if (fotoPersonalizada) {
    return (
      <img className="quiz-ref__img" src={fotoPersonalizada} alt={`Trabajo real de ${etiqueta(estilo)}`} />
    );
  }

  if (fallo) {
    return (
      <div className="quiz-ref__img quiz-ref__img--placeholder">
        <span aria-hidden="true">{etiqueta(estilo)}</span>
        <small>Sin foto de referencia todavía</small>
      </div>
    );
  }
  return (
    <img
      className="quiz-ref__img"
      src={fotoEstilo(estilo)}
      alt={`Ejemplo de ${etiqueta(estilo)}`}
      onError={() => setFallo(true)}
    />
  );
}

export function QuizCalibracion({ slug, token }: Props) {
  const [calibraciones, setCalibraciones] = useState<CalibracionEstilo[]>([]);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [varianteEdicion, setVarianteEdicion] = useState<EdicionVariante | null>(null);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [guardandoVariante, setGuardandoVariante] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  // Campos del form de "tatuaje real" (texto mientras se tipea).
  const [formZona, setFormZona] = useState("");
  const [formTamano, setFormTamano] = useState("");
  const [formHoras, setFormHoras] = useState("");
  const [formMin, setFormMin] = useState("");
  const [formFoto, setFormFoto] = useState<string | null>(null);
  const [comprimiendoFoto, setComprimiendoFoto] = useState(false);
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const [formTecnica, setFormTecnica] = useState<string>("");

  // Selección en curso del paso de comparación.
  const [comparacionElegida, setComparacionElegida] = useState<number | null>(null);

  useEffect(() => {
    let vivo = true;
    setCargando(true);
    fetch(`${API_URL}/tenants/${slug}/calibracion`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "No se pudo cargar la calibración.");
        if (vivo) setCalibraciones(data as CalibracionEstilo[]);
      })
      .catch((err) => vivo && setError((err as Error).message))
      .finally(() => vivo && setCargando(false));
    return () => {
      vivo = false;
    };
  }, [slug, token]);

  const estilosCalibrados = new Set(calibraciones.map((c) => c.estilo));
  const estilosDisponibles = ESTILOS.filter((e) => !estilosCalibrados.has(e));
  const estiloGuardado = edicion ? calibraciones.find((c) => c.estilo === edicion.estilo) : undefined;
  const variantesDelEstilo = estiloGuardado?.variantes ?? [];
  const fotoDestacadaResuelta =
    estiloGuardado?.fotoDestacadaZona && estiloGuardado?.fotoDestacadaTamanoCm != null
      ? (estiloGuardado.tiempos.find(
          (t) =>
            t.zona === estiloGuardado.fotoDestacadaZona &&
            (t.tamanoCm ?? 10) === estiloGuardado.fotoDestacadaTamanoCm,
        )?.foto ?? null)
      : null;

  /** Foto YA GUARDADA en el servidor para esta zona (no la del draft en curso
   *  sin guardar) — "destacar" solo tiene sentido sobre lo que ya persiste. */
  function fotoGuardadaDe(zona: string): { tamanoCm: number } | undefined {
    const punto = estiloGuardado?.tiempos.find((t) => t.zona === zona && t.foto);
    return punto ? { tamanoCm: punto.tamanoCm ?? 10 } : undefined;
  }

  /** `zona: null` quita la destacada (vuelve a la foto default del estilo). */
  async function destacarFoto(zona: string | null, tamanoCm: number | null) {
    if (!edicion) return;
    setError(null);
    try {
      const res = await fetch(
        `${API_URL}/tenants/${slug}/calibracion/${edicion.estilo}/foto-destacada`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ zona, tamanoCm }),
        },
      );
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "No se pudo actualizar la foto destacada.");
      }
      setCalibraciones((prev) =>
        prev.map((c) =>
          c.estilo === edicion.estilo
            ? { ...c, fotoDestacadaZona: zona, fotoDestacadaTamanoCm: tamanoCm }
            : c,
        ),
      );
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function abrirFormReal(zona: string) {
    setComparacionElegida(null);
    setErrorFoto(null);
    setFormZona(zona);
    const actual = edicion?.zonas.find((z) => z.zona === zona);
    if (actual && actual.estado !== "pendiente" && actual.minutos !== null) {
      setFormTamano(String(actual.tamanoCm ?? 10));
      setFormHoras(String(Math.floor(actual.minutos / 60)));
      setFormMin(String(Math.round(actual.minutos % 60)));
      setFormFoto(actual.foto ?? null);
      setFormTecnica(actual.tecnica ?? "");
    } else {
      setFormTamano("");
      setFormHoras("");
      setFormMin("");
      setFormFoto(null);
      setFormTecnica("");
    }
    setEdicion((prev) => (prev ? { ...prev, etapa: "real", zonaObjetivo: zona } : prev));
  }

  async function elegirFotoReal(file: File | undefined) {
    if (!file) return;
    setErrorFoto(null);
    setComprimiendoFoto(true);
    try {
      const dataUrl = await comprimirImagenADataUrl(file, OPCIONES_COMPRESION_FOTO);
      setFormFoto(dataUrl);
    } catch (err) {
      setErrorFoto((err as Error).message);
    } finally {
      setComprimiendoFoto(false);
    }
  }

  /** Cambia la foto de una zona directamente desde el resumen, sin reabrir
   *  el form completo (no toca minutos/tamaño/técnica). Se persiste recién
   *  al apretar "Guardar estilo", igual que el resto de la edición. */
  async function editarFotoDeZona(zona: string, file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await comprimirImagenADataUrl(file, OPCIONES_COMPRESION_FOTO);
      setEdicion((prev) =>
        prev
          ? { ...prev, zonas: prev.zonas.map((z) => (z.zona === zona ? { ...z, foto: dataUrl } : z)) }
          : prev,
      );
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function quitarFotoDeZona(zona: string) {
    setEdicion((prev) =>
      prev
        ? { ...prev, zonas: prev.zonas.map((z) => (z.zona === zona ? { ...z, foto: null } : z)) }
        : prev,
    );
  }

  function avanzar(zonas: ZonaCalib[]) {
    const siguiente = elegirSiguientePendiente(zonas);
    if (!siguiente) {
      setEdicion((prev) => (prev ? { ...prev, zonas, etapa: "resumen", zonaObjetivo: null } : prev));
      return;
    }
    setComparacionElegida(null);
    setEdicion((prev) =>
      prev ? { ...prev, zonas, etapa: "comparar", zonaObjetivo: siguiente.zona } : prev,
    );
  }

  function empezarNuevo(estilo: string) {
    setError(null);
    setMensaje(null);
    setVarianteEdicion(null);
    const zonas = zonasVacias();
    setEdicion({ estilo, nivel: "sabe", tecnicas: [], zonas, etapa: "real", zonaObjetivo: zonas[0].zona });
    setFormZona(zonas[0].zona);
    setFormTamano("");
    setFormHoras("");
    setFormMin("");
  }

  function editarExistente(cal: CalibracionEstilo) {
    setError(null);
    setMensaje(null);
    setVarianteEdicion(null);
    const zonas = zonasDesdeCalibracion(cal.tiempos);
    const hayPendientes = zonas.some((z) => z.estado === "pendiente");
    setEdicion({
      estilo: cal.estilo,
      nivel: cal.nivel,
      tecnicas: cal.tecnicas ?? [],
      zonas,
      etapa: hayPendientes ? "resumen" : "resumen",
      zonaObjetivo: null,
    });
  }

  async function guardar(zonasFinales?: ZonaCalib[]) {
    if (!edicion) return;
    const zonas = zonasFinales ?? edicion.zonas;
    setError(null);
    setMensaje(null);

    const tiempos = construirTiempos(zonas);
    if (tiempos.length === 0) {
      setError("Cargá al menos un tatuaje real para empezar.");
      return;
    }

    setGuardando(true);
    try {
      const res = await fetch(`${API_URL}/tenants/${slug}/calibracion/${edicion.estilo}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ nivel: edicion.nivel, tecnicas: edicion.tecnicas, tiempos }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo guardar.");

      const guardado = data as CalibracionEstilo;
      setCalibraciones((prev) => {
        const resto = prev.filter((c) => c.estilo !== guardado.estilo);
        return [...resto, guardado].sort((a, b) => a.estilo.localeCompare(b.estilo));
      });
      setMensaje(`Calibración de "${etiqueta(guardado.estilo)}" guardada.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  async function quitar(estilo: string) {
    setError(null);
    setMensaje(null);
    try {
      const res = await fetch(`${API_URL}/tenants/${slug}/calibracion/${estilo}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "No se pudo quitar el estilo.");
      }
      setCalibraciones((prev) => prev.filter((c) => c.estilo !== estilo));
      if (edicion?.estilo === estilo) {
        setEdicion(null);
        setVarianteEdicion(null);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function confirmarFormReal() {
    if (!edicion) return;
    const tamanoNum = Math.round(Number(formTamano));
    const totalMin = Math.round((Number(formHoras) || 0) * 60 + (Number(formMin) || 0));
    if (!(tamanoNum > 0) || !(totalMin > 0)) return;

    const zonas = edicion.zonas.map((z) => {
      if (z.zona !== formZona) return z;
      if (z.estado !== "pendiente" && z.tamanoCm !== null && z.tamanoCm !== tamanoNum) {
        // Ya había un punto real a otro tamaño: éste queda como segundo punto,
        // para que el motor derive cómo escala el tiempo de ESTA zona. La foto
        // sigue viviendo en el punto principal, pero se puede actualizar igual.
        return {
          ...z,
          segundo: { tamanoCm: tamanoNum, minutos: totalMin },
          foto: formFoto,
          tecnica: formTecnica || null,
        };
      }
      return {
        ...z,
        estado: "medido" as EstadoZona,
        minutos: totalMin,
        tamanoCm: tamanoNum,
        segundo: null,
        foto: formFoto,
        tecnica: formTecnica || null,
      };
    });

    avanzar(zonas);
  }

  function confirmarComparacion() {
    if (!edicion || !edicion.zonaObjetivo || comparacionElegida === null) return;
    const target = edicion.zonas.find((z) => z.zona === edicion.zonaObjetivo)!;
    const anchor = zonaMasParecida(edicion.zonas, target);
    if (!anchor) return;
    const opcion = ESCALA_COMPARACION.find((o) => o.valor === comparacionElegida)!;
    const estimado = equiv10(anchor) * opcion.factor;

    const zonas = edicion.zonas.map((z) =>
      z.zona === target.zona
        ? { ...z, estado: "estimado" as EstadoZona, minutos: estimado, tamanoCm: 10, segundo: null }
        : z,
    );
    avanzar(zonas);
  }

  function empezarVarianteNueva() {
    setError(null);
    setMensaje(null);
    setVarianteEdicion({ id: null, nombre: "", minutos: Object.fromEntries(QUIZ_ZONAS.map((z) => [z, ""])) });
  }

  function editarVariante(v: VarianteCalibrada) {
    setError(null);
    setMensaje(null);
    const porZona = new Map(
      v.tiempos.filter((t) => (t.tamanoCm ?? 10) === 10).map((t) => [t.zona, t.minutos]),
    );
    setVarianteEdicion({
      id: v.id,
      nombre: v.nombre,
      minutos: Object.fromEntries(
        QUIZ_ZONAS.map((z) => [z, porZona.has(z) ? String(porZona.get(z)) : ""]),
      ),
    });
  }

  async function guardarVarianteActual() {
    if (!varianteEdicion || !edicion) return;
    setError(null);
    setMensaje(null);

    if (!varianteEdicion.nombre.trim()) {
      setError('Ponele un nombre a la variante (ej. "Con color").');
      return;
    }

    const tiempos = QUIZ_ZONAS.map((z) => ({
      zona: z,
      minutos: Number(varianteEdicion.minutos[z]),
    })).filter((t) => Number.isInteger(t.minutos) && t.minutos > 0);

    if (tiempos.length === 0) {
      setError("Cargá al menos una zona con minutos para la variante.");
      return;
    }

    setGuardandoVariante(true);
    try {
      const res = await fetch(
        `${API_URL}/tenants/${slug}/calibracion/${edicion.estilo}/variantes`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ nombre: varianteEdicion.nombre.trim(), tiempos }),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo guardar la variante.");

      const guardada = data as VarianteCalibrada;
      setCalibraciones((prev) =>
        prev.map((c) => {
          if (c.estilo !== edicion.estilo) return c;
          const resto = c.variantes.filter((v) => v.id !== guardada.id);
          return { ...c, variantes: [...resto, guardada].sort((a, b) => a.nombre.localeCompare(b.nombre)) };
        }),
      );
      setVarianteEdicion(null);
      setMensaje(`Variante "${guardada.nombre}" guardada.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGuardandoVariante(false);
    }
  }

  async function quitarVariante(varianteId: string) {
    if (!edicion) return;
    setError(null);
    setMensaje(null);
    try {
      const res = await fetch(
        `${API_URL}/tenants/${slug}/calibracion/${edicion.estilo}/variantes/${varianteId}`,
        { method: "DELETE", headers: { Authorization: `Bearer ${token}` } },
      );
      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "No se pudo quitar la variante.");
      }
      setCalibraciones((prev) =>
        prev.map((c) =>
          c.estilo === edicion.estilo
            ? { ...c, variantes: c.variantes.filter((v) => v.id !== varianteId) }
            : c,
        ),
      );
      if (varianteEdicion?.id === varianteId) setVarianteEdicion(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const zonasCubiertas = (cal: CalibracionEstilo) => new Set(cal.tiempos.map((t) => t.zona)).size;

  return (
    <section className="quiz-calibracion">
      <header className="quiz-calibracion__head">
        <h2>Calibración por estilo</h2>
        <p className="disclaimer">
          Contanos de trabajos reales que ya hiciste — tamaño y tiempo tal cual pasaron, nada
          inventado. Para lo que todavía no mediste, te preguntamos cómo se compara con algo que
          ya sabemos de vos.
        </p>
      </header>

      {cargando && <p className="disclaimer">Cargando calibración…</p>}
      {error && <p className="error">{error}</p>}
      {mensaje && <p className="mensaje">{mensaje}</p>}

      {calibraciones.length > 0 && (
        <div className="quiz-grupos">
          {NIVELES.map((nivel) => {
            const delNivel = calibraciones.filter((c) => c.nivel === nivel.value);
            if (delNivel.length === 0) return null;
            return (
              <div className="quiz-grupo" key={nivel.value}>
                <h3 className="quiz-grupo__titulo">
                  {nivel.label}
                  <span className="quiz-grupo__count">{delNivel.length}</span>
                </h3>
                <div className="quiz-cards">
                  {delNivel.map((cal) => {
                    const cubiertas = zonasCubiertas(cal);
                    const completo = cubiertas >= QUIZ_ZONAS.length;
                    const medidos = cal.tiempos.filter((t) => (t.origen ?? "medido") === "medido").length;
                    const estimados = cubiertas - medidos > 0 ? cubiertas - medidos : 0;
                    return (
                      <div className="estilo-card" key={cal.estilo}>
                        <div className="estilo-card__top">
                          <strong>{etiqueta(cal.estilo)}</strong>
                          <span className={`estilo-card__estado ${completo ? "ok" : "parcial"}`}>
                            {cubiertas}/{QUIZ_ZONAS.length} zonas
                          </span>
                        </div>
                        <div className="estilo-card__barra" aria-hidden="true">
                          <span style={{ width: `${(cubiertas / QUIZ_ZONAS.length) * 100}%` }} />
                        </div>
                        {cubiertas > 0 && (
                          <p className="estilo-card__origen">
                            <span className="origen-dot medido" /> {medidos} medidas
                            {estimados > 0 && (
                              <>
                                {" · "}
                                <span className="origen-dot estimado" /> {estimados} estimadas
                              </>
                            )}
                          </p>
                        )}
                        {cal.tecnicas && cal.tecnicas.length > 0 && (
                          <div className="estilo-card__tecnicas">
                            {cal.tecnicas.map((t) => (
                              <span key={t} className="tec-tag">
                                {etiqueta(t)}
                              </span>
                            ))}
                          </div>
                        )}
                        {cal.variantes.length > 0 && (
                          <div className="estilo-card__tecnicas">
                            {cal.variantes.map((v) => (
                              <span key={v.id} className="tec-tag tec-tag--variante">
                                {v.nombre}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="estilo-card__acciones">
                          <button type="button" onClick={() => editarExistente(cal)}>
                            Editar
                          </button>
                          <button type="button" className="btn-quitar" onClick={() => quitar(cal.estilo)}>
                            Quitar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!edicion && estilosDisponibles.length > 0 && (
        <div className="quiz-agregar">
          <label>
            ¿Qué estilo querés calibrar?
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) empezarNuevo(e.target.value);
                e.target.value = "";
              }}
            >
              <option value="" disabled>
                Elegí un estilo…
              </option>
              {estilosDisponibles.map((e) => (
                <option key={e} value={e}>
                  {etiqueta(e)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {!edicion && estilosDisponibles.length === 0 && calibraciones.length > 0 && (
        <p className="disclaimer">Ya calibraste todos los estilos disponibles.</p>
      )}

      {edicion && (
        <div className="quiz-form">
          <div className="quiz-form__head">
            <h3>{etiqueta(edicion.estilo)}</h3>
            <button
              type="button"
              className="btn-link-chico"
              onClick={() => {
                setEdicion(null);
                setVarianteEdicion(null);
              }}
            >
              Cerrar
            </button>
          </div>

          <div className="quiz-ref">
            <FotoReferencia estilo={edicion.estilo} fotoPersonalizada={fotoDestacadaResuelta} />
            <p className="disclaimer">
              {fotoDestacadaResuelta ? (
                <>
                  Tu foto destacada de <strong>{etiqueta(edicion.estilo)}</strong> — la ven tus
                  clientes al cotizar. Cambiala desde "Destacar esta foto" en cualquier zona.
                </>
              ) : (
                <>
                  Foto de referencia de <strong>{etiqueta(edicion.estilo)}</strong> — no hace falta
                  que el trabajo real que cargues abajo se parezca, es solo para ubicarte. En
                  cuanto destaques una foto tuya, reemplaza a esta.
                </>
              )}
            </p>
          </div>

          <label className="quiz-nivel">
            Tu nivel con este estilo
            <select
              value={edicion.nivel}
              onChange={(e) => setEdicion({ ...edicion, nivel: e.target.value as NivelEstilo })}
            >
              {NIVELES.map((n) => (
                <option key={n.value} value={n.value}>
                  {n.label} — {n.desc}
                </option>
              ))}
            </select>
          </label>

          <fieldset className="quiz-tecnicas">
            <legend>¿Qué técnicas combina este estilo?</legend>
            <p className="disclaimer">
              El método de ejecución. Un estilo puede llevar varias (ej. lettering = línea fina +
              puntillismo de arrastre).
            </p>
            <div className="quiz-tecnicas__grid">
              {TECNICAS.map((tec) => {
                const marcada = edicion.tecnicas.includes(tec.slug);
                return (
                  <label key={tec.slug} className={`tecnica-chip ${marcada ? "activa" : ""}`}>
                    <input
                      type="checkbox"
                      checked={marcada}
                      onChange={() =>
                        setEdicion({
                          ...edicion,
                          tecnicas: marcada
                            ? edicion.tecnicas.filter((t) => t !== tec.slug)
                            : [...edicion.tecnicas, tec.slug],
                        })
                      }
                    />
                    <span className="tecnica-chip__label">{tec.label}</span>
                    <span className="tecnica-chip__agujas">{tec.agujas}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* ===== Workspace de calibración: rail + etapa activa ===== */}
          <div className="calib-workspace">
            <aside className="calib-rail">
              <div className="calib-dial">
                <svg className="calib-dial__ring" width="56" height="56" viewBox="0 0 56 56">
                  <circle cx="28" cy="28" r="24" fill="none" stroke="var(--color-border)" strokeWidth="5" />
                  <circle
                    cx="28"
                    cy="28"
                    r="24"
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray="150.8"
                    strokeDashoffset={
                      150.8 - (150.8 * edicion.zonas.filter((z) => z.estado !== "pendiente").length) / QUIZ_ZONAS.length
                    }
                    transform="rotate(-90 28 28)"
                  />
                </svg>
                <div className="calib-dial__count">
                  <span>
                    {edicion.zonas.filter((z) => z.estado !== "pendiente").length}/{QUIZ_ZONAS.length}
                  </span>
                  <small>zonas listas</small>
                </div>
              </div>
              <div className="calib-zona-list">
                {edicion.zonas.map((z) => (
                  <button
                    type="button"
                    key={z.zona}
                    className={`calib-zona-row ${edicion.zonaObjetivo === z.zona ? "current" : ""}`}
                    onClick={() => abrirFormReal(z.zona)}
                    title="Cargar o corregir un trabajo real de esta zona"
                  >
                    <span className="calib-zona-row__name">{etiqueta(z.zona)}</span>
                    <span className="calib-zona-row__min">{z.minutos !== null ? `${Math.round(z.minutos)} min` : "—"}</span>
                    <span className={`calib-status-dot ${z.estado}`} />
                  </button>
                ))}
              </div>
            </aside>

            <div className="calib-stage">
              {edicion.etapa === "real" && (
                <div className="calib-step">
                  <div className="calib-step__eyebrow">Trabajo real</div>
                  <h4>Contanos de un tatuaje que ya hiciste</h4>
                  <p className="disclaimer">
                    {etiqueta(formZona)} — pensá en uno concreto, no en un promedio. Tiempo de
                    tatuaje puro, sin contar preparación ni stencil.
                  </p>

                  <div className="calib-real-form">
                    <label className="calib-field calib-field--full">
                      <span>Zona del cuerpo</span>
                      <select value={formZona} onChange={(e) => abrirFormReal(e.target.value)}>
                        {edicion.zonas.map((z) => (
                          <option key={z.zona} value={z.zona}>
                            {etiqueta(z.zona)} — dolor {dolorDe(z.zona)}/10
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="calib-field">
                      <span>Tamaño real</span>
                      <div className="calib-field-input">
                        <input
                          type="number"
                          min={1}
                          step={1}
                          inputMode="numeric"
                          placeholder="14"
                          value={formTamano}
                          onChange={(e) => setFormTamano(e.target.value)}
                        />
                        <span>cm</span>
                      </div>
                    </label>
                    <label className="calib-field">
                      <span>Tiempo que te llevó</span>
                      <div className="calib-time-pair">
                        <div className="calib-field-input">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            inputMode="numeric"
                            placeholder="2"
                            value={formHoras}
                            onChange={(e) => setFormHoras(e.target.value)}
                          />
                          <span>h</span>
                        </div>
                        <div className="calib-field-input">
                          <input
                            type="number"
                            min={0}
                            max={59}
                            step={1}
                            inputMode="numeric"
                            placeholder="30"
                            value={formMin}
                            onChange={(e) => setFormMin(e.target.value)}
                          />
                          <span>min</span>
                        </div>
                      </div>
                    </label>
                    {edicion.tecnicas.length > 0 && (
                      <label className="calib-field calib-field--full">
                        <span>Técnica de este trabajo (opcional)</span>
                        <select value={formTecnica} onChange={(e) => setFormTecnica(e.target.value)}>
                          <option value="">Sin especificar (queda default)</option>
                          {edicion.tecnicas.map((slug) => {
                            const tec = TECNICAS.find((t) => t.slug === slug);
                            return (
                              <option key={slug} value={slug}>
                                {tec?.label ?? slug}
                              </option>
                            );
                          })}
                        </select>
                      </label>
                    )}
                    <label className="calib-field calib-field--full">
                      <span>Foto de este trabajo (opcional)</span>
                      <div className="calib-foto-input">
                        {formFoto && (
                          <img className="calib-foto-preview" src={formFoto} alt="Foto del trabajo real" />
                        )}
                        <div className="calib-foto-input__acciones">
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => elegirFotoReal(e.target.files?.[0])}
                            disabled={comprimiendoFoto}
                          />
                          {comprimiendoFoto && <span className="disclaimer">Procesando…</span>}
                          {formFoto && !comprimiendoFoto && (
                            <button type="button" className="btn-link-chico" onClick={() => setFormFoto(null)}>
                              Quitar foto
                            </button>
                          )}
                        </div>
                      </div>
                      {errorFoto && <p className="error">{errorFoto}</p>}
                    </label>
                  </div>

                  <div className="calib-actions">
                    <button type="button" onClick={confirmarFormReal}>
                      Guardar y seguir
                    </button>
                    {edicion.zonas.some((z) => z.estado !== "pendiente") && (
                      <button
                        type="button"
                        className="btn-secundario"
                        onClick={() => avanzar(edicion.zonas)}
                      >
                        Volver a comparar en vez de esto
                      </button>
                    )}
                  </div>
                </div>
              )}

              {edicion.etapa === "comparar" &&
                edicion.zonaObjetivo &&
                (() => {
                  const target = edicion.zonas.find((z) => z.zona === edicion.zonaObjetivo)!;
                  const anchor = zonaMasParecida(edicion.zonas, target);
                  if (!anchor) return null;
                  const opcionElegida =
                    comparacionElegida !== null
                      ? ESCALA_COMPARACION.find((o) => o.valor === comparacionElegida)
                      : undefined;
                  const estimadoPreview = opcionElegida ? equiv10(anchor) * opcionElegida.factor : null;
                  return (
                    <div className="calib-step">
                      <div className="calib-step__eyebrow">Comparación rápida</div>
                      <h4>¿{etiqueta(target.zona)} te lleva más o menos tiempo?</h4>
                      <p className="disclaimer">
                        La comparamos contra <b>{etiqueta(anchor.zona)}</b>, la zona más parecida en
                        dificultad de las que ya sabemos de vos.
                      </p>

                      <div className="calib-versus">
                        <div className="versus-card known">
                          <div className="vc-label">Ya sabemos — dolor {dolorDe(anchor.zona)}/10</div>
                          <div className="vc-zona">{etiqueta(anchor.zona)}</div>
                          <div className="vc-time">{Math.round(equiv10(anchor))} min / 10cm</div>
                        </div>
                        <div className="versus-vs">vs</div>
                        <div className="versus-card">
                          <div className="vc-label">A estimar — dolor {dolorDe(target.zona)}/10</div>
                          <div className="vc-zona">{etiqueta(target.zona)}</div>
                          <div className="vc-time">
                            {estimadoPreview !== null ? `≈ ${Math.round(estimadoPreview)} min / 10cm` : "—"}
                          </div>
                        </div>
                      </div>

                      <div className="calib-scale">
                        {ESCALA_COMPARACION.map((o) => (
                          <button
                            key={o.valor}
                            type="button"
                            className={comparacionElegida === o.valor ? "picked" : ""}
                            onClick={() => setComparacionElegida(o.valor)}
                          >
                            {o.label}
                          </button>
                        ))}
                      </div>

                      <div className="calib-actions">
                        <button type="button" onClick={confirmarComparacion} disabled={comparacionElegida === null}>
                          Confirmar y seguir
                        </button>
                        <button type="button" className="btn-text" onClick={() => abrirFormReal(target.zona)}>
                          o cargar un trabajo real de {etiqueta(target.zona)} en vez de comparar
                        </button>
                      </div>
                    </div>
                  );
                })()}

              {edicion.etapa === "resumen" && (
                <div className="calib-step calib-resumen">
                  <div className="calib-step__eyebrow">Resumen</div>
                  <h4>
                    {edicion.zonas.filter((z) => z.estado !== "pendiente").length}/{QUIZ_ZONAS.length} zonas
                    listas
                  </h4>

                  <div className="calib-resumen-list">
                    {edicion.zonas.map((z) => (
                      <div className="calib-resumen-row" key={z.zona}>
                        <span className="calib-resumen-row__name">
                          {etiqueta(z.zona)}
                          <span className={`dolor-badge ${claseDolor(dolorDe(z.zona))}`}>
                            dolor {dolorDe(z.zona)}/10
                          </span>
                          {z.tecnica && (
                            <span className="tec-tag">
                              {TECNICAS.find((t) => t.slug === z.tecnica)?.label ?? z.tecnica}
                            </span>
                          )}
                        </span>
                        <span className={`origen-chip ${z.estado}`}>
                          {z.estado === "medido" ? "Medida" : z.estado === "estimado" ? "Estimada" : "Pendiente"}
                        </span>
                        <span className="calib-resumen-row__min">
                          {z.minutos !== null ? `${Math.round(z.minutos)} min` : "—"}
                        </span>
                        <span className="calib-resumen-row__acciones">
                          {(() => {
                            const guardada = fotoGuardadaDe(z.zona);
                            if (!guardada) return null;
                            const esDestacada =
                              estiloGuardado?.fotoDestacadaZona === z.zona &&
                              estiloGuardado?.fotoDestacadaTamanoCm === guardada.tamanoCm;
                            return esDestacada ? (
                              <span className="calib-destacada-grupo">
                                <span className="foto-destacada-badge">★ Destacada</span>
                                <button
                                  type="button"
                                  className="btn-link-chico"
                                  onClick={() => destacarFoto(null, null)}
                                >
                                  Quitar
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="btn-link-chico"
                                onClick={() => destacarFoto(z.zona, guardada.tamanoCm)}
                              >
                                Destacar esta foto
                              </button>
                            );
                          })()}
                          {z.estado !== "pendiente" && (
                            <>
                              <label className="btn-link-chico calib-foto-edit-label">
                                {z.foto ? "Cambiar foto" : "Agregar foto"}
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => editarFotoDeZona(z.zona, e.target.files?.[0])}
                                />
                              </label>
                              {z.foto && (
                                <button
                                  type="button"
                                  className="btn-link-chico"
                                  onClick={() => quitarFotoDeZona(z.zona)}
                                >
                                  Quitar foto
                                </button>
                              )}
                            </>
                          )}
                          <button type="button" className="btn-link-chico" onClick={() => abrirFormReal(z.zona)}>
                            {z.estado === "pendiente" ? "Cargar" : "Corregir"}
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="calib-actions">
                    {edicion.zonas.some((z) => z.estado === "pendiente") ? (
                      <button type="button" onClick={() => avanzar(edicion.zonas)}>
                        Seguir calibrando
                      </button>
                    ) : (
                      <button type="button" onClick={() => guardar()} disabled={guardando}>
                        {guardando ? "Guardando…" : "Guardar estilo"}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {estiloGuardado && (
            <div className="quiz-variantes">
              <div className="quiz-variantes__head">
                <h4>Variantes de este estilo (opcional)</h4>
                <p className="disclaimer">
                  ¿Hay algo —el color, el sombreado, lo que sea— que a VOS te cambie bastante cuánto
                  tardás en {etiqueta(edicion.estilo)}? Declaralo con el nombre que quieras; si no
                  aplica, no agregues nada.
                </p>
              </div>

              {variantesDelEstilo.length > 0 && (
                <div className="quiz-cards">
                  {variantesDelEstilo.map((v) => (
                    <div className="estilo-card" key={v.id}>
                      <div className="estilo-card__top">
                        <strong>{v.nombre}</strong>
                        <span className="estilo-card__estado ok">
                          {v.tiempos.length}/{QUIZ_ZONAS.length} zonas
                        </span>
                      </div>
                      <div className="estilo-card__acciones">
                        <button type="button" onClick={() => editarVariante(v)}>
                          Editar
                        </button>
                        <button type="button" className="btn-quitar" onClick={() => quitarVariante(v.id)}>
                          Quitar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!varianteEdicion && (
                <button type="button" className="btn-secundario" onClick={empezarVarianteNueva}>
                  + Agregar variante
                </button>
              )}

              {varianteEdicion && (
                <div className="quiz-form quiz-form--variante">
                  <label className="quiz-nombre-variante">
                    Nombre de la variante
                    <input
                      type="text"
                      placeholder='ej. "Con color", "Solo línea"…'
                      value={varianteEdicion.nombre}
                      onChange={(e) => setVarianteEdicion({ ...varianteEdicion, nombre: e.target.value })}
                    />
                  </label>

                  <div className="quiz-zonas">
                    {QUIZ_ZONAS.map((zona) => {
                      const dolor = DOLOR_POR_ZONA[zona] ?? 5;
                      return (
                        <div className="quiz-zona" key={zona}>
                          <div className="quiz-zona__fila">
                            <div className="quiz-zona__label">
                              <span>{etiqueta(zona)}</span>
                              <span className={`dolor-badge ${claseDolor(dolor)}`} title="Nivel de dolor">
                                dolor {dolor}/10
                              </span>
                            </div>
                            <div className="quiz-zona__input">
                              <input
                                type="number"
                                min={1}
                                step={1}
                                inputMode="numeric"
                                placeholder="min"
                                value={varianteEdicion.minutos[zona]}
                                onChange={(e) =>
                                  setVarianteEdicion({
                                    ...varianteEdicion,
                                    minutos: { ...varianteEdicion.minutos, [zona]: e.target.value },
                                  })
                                }
                              />
                              <span>min</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="quiz-form__acciones">
                    <button type="button" onClick={guardarVarianteActual} disabled={guardandoVariante}>
                      {guardandoVariante ? "Guardando…" : "Guardar variante"}
                    </button>
                    <button type="button" className="btn-secundario" onClick={() => setVarianteEdicion(null)}>
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
