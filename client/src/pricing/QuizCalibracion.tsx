import { useEffect, useState } from "react";
import {
  DOLOR_POR_ZONA,
  ESTILOS,
  NIVELES,
  QUIZ_ZONAS,
  REFERENCIA_CM,
  TECNICAS,
  etiqueta,
  fotoEstilo,
  type CalibracionEstilo,
  type NivelEstilo,
  type VarianteCalibrada,
} from "./quizData";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

interface Props {
  slug: string;
  token: string;
}

interface SegundoTamano {
  cm: string;
  minutos: string;
}

/** Edición en curso de un estilo: nivel + minutos por zona (como texto mientras se tipea). */
interface Edicion {
  estilo: string;
  nivel: NivelEstilo;
  tecnicas: string[];
  minutos: Record<string, string>;
  /** Segundo tamaño opcional por zona, para derivar cómo escala el tiempo de ESTE tatuador. */
  segundoTamano: Record<string, SegundoTamano>;
}

/** Edición en curso de una variante (nombre libre + minutos por zona). */
interface EdicionVariante {
  id: string | null; // null = todavía no se guardó ninguna vez
  nombre: string;
  minutos: Record<string, string>;
}

function zonasVacias(): Record<string, string> {
  return Object.fromEntries(QUIZ_ZONAS.map((z) => [z, ""]));
}

function segundoTamanoVacio(): Record<string, SegundoTamano> {
  return Object.fromEntries(QUIZ_ZONAS.map((z) => [z, { cm: "", minutos: "" }]));
}

/** Foto de referencia del estilo, con fallback a un placeholder si todavía no hay archivo. */
function FotoReferencia({ estilo }: { estilo: string }) {
  const [fallo, setFallo] = useState(false);
  useEffect(() => setFallo(false), [estilo]);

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

function claseDolor(dolor: number): string {
  if (dolor >= 8) return "dolor--alto";
  if (dolor >= 6) return "dolor--medio";
  return "dolor--bajo";
}

export function QuizCalibracion({ slug, token }: Props) {
  const [calibraciones, setCalibraciones] = useState<CalibracionEstilo[]>([]);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [segundoTamanoAbierto, setSegundoTamanoAbierto] = useState<Set<string>>(new Set());
  const [varianteEdicion, setVarianteEdicion] = useState<EdicionVariante | null>(null);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [guardandoVariante, setGuardandoVariante] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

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
  // El estilo en edición, ya guardado al menos una vez (recién ahí tiene sentido
  // mostrarle la sección de variantes — necesitan un EstiloTenant existente).
  const estiloGuardado = edicion ? calibraciones.find((c) => c.estilo === edicion.estilo) : undefined;
  const variantesDelEstilo = estiloGuardado?.variantes ?? [];

  function empezarNuevo(estilo: string) {
    setError(null);
    setMensaje(null);
    setVarianteEdicion(null);
    setSegundoTamanoAbierto(new Set());
    setEdicion({
      estilo,
      nivel: "sabe",
      tecnicas: [],
      minutos: zonasVacias(),
      segundoTamano: segundoTamanoVacio(),
    });
  }

  function editarExistente(cal: CalibracionEstilo) {
    setError(null);
    setMensaje(null);
    setVarianteEdicion(null);

    // La calibración base vive en las filas con tamanoCm 10 (o sin tamanoCm,
    // que default a 10) — el resto son segundos tamaños opcionales por zona.
    const porZonaBase = new Map(
      cal.tiempos.filter((t) => (t.tamanoCm ?? 10) === 10).map((t) => [t.zona, t.minutos]),
    );
    const extraPorZona = new Map<string, SegundoTamano>();
    for (const t of cal.tiempos) {
      const cm = t.tamanoCm ?? 10;
      if (cm !== 10 && !extraPorZona.has(t.zona)) {
        extraPorZona.set(t.zona, { cm: String(cm), minutos: String(t.minutos) });
      }
    }

    setSegundoTamanoAbierto(new Set(extraPorZona.keys()));
    setEdicion({
      estilo: cal.estilo,
      nivel: cal.nivel,
      tecnicas: cal.tecnicas ?? [],
      minutos: Object.fromEntries(
        QUIZ_ZONAS.map((z) => [z, porZonaBase.has(z) ? String(porZonaBase.get(z)) : ""]),
      ),
      segundoTamano: Object.fromEntries(
        QUIZ_ZONAS.map((z) => [z, extraPorZona.get(z) ?? { cm: "", minutos: "" }]),
      ),
    });
  }

  async function guardar() {
    if (!edicion) return;
    setError(null);
    setMensaje(null);

    const base = QUIZ_ZONAS.map((z) => ({ zona: z, minutos: Number(edicion.minutos[z]) })).filter(
      (t) => Number.isInteger(t.minutos) && t.minutos > 0,
    );

    if (base.length === 0) {
      setError("Cargá al menos una zona con minutos (entero mayor a 0).");
      return;
    }

    // Segundos tamaños: solo los que tienen AMBOS campos completos y válidos.
    const extra = QUIZ_ZONAS.flatMap((z) => {
      const { cm, minutos } = edicion.segundoTamano[z];
      if (!cm || !minutos) return [];
      const cmNum = Number(cm);
      const minNum = Number(minutos);
      if (!Number.isInteger(cmNum) || cmNum <= 0 || !Number.isInteger(minNum) || minNum <= 0) {
        return [];
      }
      return [{ zona: z, minutos: minNum, tamanoCm: cmNum }];
    });

    setGuardando(true);
    try {
      const res = await fetch(`${API_URL}/tenants/${slug}/calibracion/${edicion.estilo}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          nivel: edicion.nivel,
          tecnicas: edicion.tecnicas,
          tiempos: [...base, ...extra],
        }),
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

  function toggleSegundoTamano(zona: string) {
    const copia = new Set(segundoTamanoAbierto);
    if (copia.has(zona)) {
      copia.delete(zona);
      if (edicion) {
        setEdicion({
          ...edicion,
          segundoTamano: { ...edicion.segundoTamano, [zona]: { cm: "", minutos: "" } },
        });
      }
    } else {
      copia.add(zona);
    }
    setSegundoTamanoAbierto(copia);
  }

  function empezarVarianteNueva() {
    setError(null);
    setMensaje(null);
    setVarianteEdicion({ id: null, nombre: "", minutos: zonasVacias() });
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
          return {
            ...c,
            variantes: [...resto, guardada].sort((a, b) => a.nombre.localeCompare(b.nombre)),
          };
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

  const completadas = edicion
    ? QUIZ_ZONAS.filter((z) => Number(edicion.minutos[z]) > 0).length
    : 0;

  return (
    <section className="quiz-calibracion">
      <header className="quiz-calibracion__head">
        <h2>Calibración por estilo</h2>
        <p className="disclaimer">
          Decinos qué estilos hacés y cuánto tiempo te lleva cada uno en distintas zonas.
          Así el cotizador usa <strong>tu</strong> realidad, no un promedio genérico — tu
          línea fina puede ser rapidísima y tu realismo lento, o al revés.
        </p>
      </header>

      {cargando && <p className="disclaimer">Cargando calibración…</p>}
      {error && <p className="error">{error}</p>}
      {mensaje && <p className="mensaje">{mensaje}</p>}

      {/* Estilos ya calibrados, agrupados por nivel */}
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
                    const completo = cal.tiempos.length >= QUIZ_ZONAS.length;
                    return (
                      <div className="estilo-card" key={cal.estilo}>
                        <div className="estilo-card__top">
                          <strong>{etiqueta(cal.estilo)}</strong>
                          <span
                            className={`estilo-card__estado ${completo ? "ok" : "parcial"}`}
                          >
                            {cal.tiempos.length}/{QUIZ_ZONAS.length} zonas
                          </span>
                        </div>
                        <div className="estilo-card__barra" aria-hidden="true">
                          <span
                            style={{
                              width: `${(cal.tiempos.length / QUIZ_ZONAS.length) * 100}%`,
                            }}
                          />
                        </div>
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
                          <button
                            type="button"
                            className="btn-quitar"
                            onClick={() => quitar(cal.estilo)}
                          >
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

      {/* Agregar estilo nuevo */}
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

      {/* Quiz del estilo en edición */}
      {edicion && (
        <div className="quiz-form">
          <div className="quiz-form__head">
            <h3>{etiqueta(edicion.estilo)}</h3>
            <span className="quiz-form__progreso">
              {completadas}/{QUIZ_ZONAS.length} zonas
            </span>
          </div>

          <div className="quiz-ref">
            <FotoReferencia estilo={edicion.estilo} />
            <p className="disclaimer">
              Imaginá un diseño típico de <strong>{etiqueta(edicion.estilo)}</strong> de
              ~{REFERENCIA_CM} cm.
            </p>
          </div>

          <label className="quiz-nivel">
            Tu nivel con este estilo
            <select
              value={edicion.nivel}
              onChange={(e) =>
                setEdicion({ ...edicion, nivel: e.target.value as NivelEstilo })
              }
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
              El método de ejecución. Un estilo puede llevar varias (ej. lettering =
              línea fina + puntillismo de arrastre).
            </p>
            <div className="quiz-tecnicas__grid">
              {TECNICAS.map((tec) => {
                const marcada = edicion.tecnicas.includes(tec.slug);
                return (
                  <label
                    key={tec.slug}
                    className={`tecnica-chip ${marcada ? "activa" : ""}`}
                  >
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

          <p className="disclaimer">
            Por cada zona: <strong>¿cuántos minutos</strong> te lleva tatuar ese diseño ahí,
            <strong> sin contar</strong> preparación del estudio ni colocación del stencil?
          </p>

          <div className="quiz-zonas">
            {QUIZ_ZONAS.map((zona) => {
              const dolor = DOLOR_POR_ZONA[zona] ?? 5;
              const abierto = segundoTamanoAbierto.has(zona);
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
                        value={edicion.minutos[zona]}
                        onChange={(e) =>
                          setEdicion({
                            ...edicion,
                            minutos: { ...edicion.minutos, [zona]: e.target.value },
                          })
                        }
                      />
                      <span>min</span>
                    </div>
                  </div>

                  {abierto ? (
                    <div className="quiz-zona__extra">
                      <span className="quiz-zona__extra-label">Otro tamaño, para medir la escala:</span>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        inputMode="numeric"
                        placeholder="cm"
                        value={edicion.segundoTamano[zona].cm}
                        onChange={(e) =>
                          setEdicion({
                            ...edicion,
                            segundoTamano: {
                              ...edicion.segundoTamano,
                              [zona]: { ...edicion.segundoTamano[zona], cm: e.target.value },
                            },
                          })
                        }
                      />
                      <span>cm →</span>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        inputMode="numeric"
                        placeholder="min"
                        value={edicion.segundoTamano[zona].minutos}
                        onChange={(e) =>
                          setEdicion({
                            ...edicion,
                            segundoTamano: {
                              ...edicion.segundoTamano,
                              [zona]: { ...edicion.segundoTamano[zona], minutos: e.target.value },
                            },
                          })
                        }
                      />
                      <span>min</span>
                      <button
                        type="button"
                        className="btn-link-chico"
                        onClick={() => toggleSegundoTamano(zona)}
                      >
                        Quitar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn-link-chico"
                      onClick={() => toggleSegundoTamano(zona)}
                    >
                      + agregar otro tamaño
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="quiz-form__acciones">
            <button type="button" onClick={guardar} disabled={guardando}>
              {guardando ? "Guardando…" : "Guardar estilo"}
            </button>
            <button
              type="button"
              className="btn-secundario"
              onClick={() => {
                setEdicion(null);
                setVarianteEdicion(null);
              }}
            >
              Cancelar
            </button>
          </div>

          {/* Variantes: SOLO si el tatuador siente que algo (color, sombreado,
              lo que sea) le cambia mucho el tiempo en este estilo específico.
              Nunca se le impone una lista — él decide si aplica y cómo se llama. */}
          {estiloGuardado && (
            <div className="quiz-variantes">
              <div className="quiz-variantes__head">
                <h4>Variantes de este estilo (opcional)</h4>
                <p className="disclaimer">
                  ¿Hay algo —el color, el sombreado, lo que sea— que a VOS te cambie bastante
                  cuánto tardás en {etiqueta(edicion.estilo)}? Declaralo con el nombre que
                  quieras; si no aplica, no agregues nada.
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
                        <button
                          type="button"
                          className="btn-quitar"
                          onClick={() => quitarVariante(v.id)}
                        >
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
                      onChange={(e) =>
                        setVarianteEdicion({ ...varianteEdicion, nombre: e.target.value })
                      }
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
                              <span
                                className={`dolor-badge ${claseDolor(dolor)}`}
                                title="Nivel de dolor"
                              >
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
                    <button
                      type="button"
                      onClick={guardarVarianteActual}
                      disabled={guardandoVariante}
                    >
                      {guardandoVariante ? "Guardando…" : "Guardar variante"}
                    </button>
                    <button
                      type="button"
                      className="btn-secundario"
                      onClick={() => setVarianteEdicion(null)}
                    >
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
