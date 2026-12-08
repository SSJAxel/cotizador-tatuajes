import { useEffect, useState, type FormEvent } from "react";
import { ETIQUETAS } from "./fixtures";
import type { CotizacionResumen, EstadoFeedback } from "./types";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

interface Props {
  slug: string;
  token: string;
}

type Filtro = "todas" | EstadoFeedback;

const FILTROS: { id: Filtro; label: string }[] = [
  { id: "todas", label: "Todas" },
  { id: "sin_revisar", label: "Sin revisar" },
  { id: "correcta", label: "Acertadas" },
  { id: "incorrecta", label: "Para ajustar" },
];

const ETIQUETA_ESTADO: Record<EstadoFeedback, string> = {
  sin_revisar: "Sin revisar",
  correcta: "Acertada",
  incorrecta: "Para ajustar",
};

function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Una cotización guardada: su resumen + los controles para dejarle feedback. */
function CotizacionCard({
  cotizacion,
  onFeedback,
  guardando,
}: {
  cotizacion: CotizacionResumen;
  onFeedback: (codigo: string, estado: EstadoFeedback, comentario: string) => void;
  guardando: boolean;
}) {
  const [comentario, setComentario] = useState(cotizacion.comentarioTatuador ?? "");

  return (
    <div className="estilo-card cotizacion-card">
      <div className="estilo-card__top">
        <h4>
          {ETIQUETAS[cotizacion.estilo] ?? cotizacion.estilo} · {ETIQUETAS[cotizacion.zona] ?? cotizacion.zona}
        </h4>
        <span className={`estilo-card__estado estado-${cotizacion.estadoFeedback}`}>
          {ETIQUETA_ESTADO[cotizacion.estadoFeedback]}
        </span>
      </div>

      <p className="cotizacion-card__meta">
        <strong>{cotizacion.codigo}</strong> · {cotizacion.tamanoCm} cm
        {cotizacion.varianteNombre ? ` · ${cotizacion.varianteNombre}` : ""} · ${" "}
        {cotizacion.precioEstimado.toLocaleString("es-AR")} · {formatearFecha(cotizacion.createdAt)}
      </p>

      <label className="cotizacion-card__comentario">
        Nota sobre esta cotización (opcional)
        <textarea
          rows={2}
          placeholder="ej. tardó media hora más de lo estimado por el sombreado"
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
        />
      </label>

      <div className="estilo-card__acciones">
        <button
          type="button"
          className="btn-secundario"
          disabled={guardando}
          onClick={() => onFeedback(cotizacion.codigo, "correcta", comentario)}
        >
          Estuvo bien calculada
        </button>
        <button
          type="button"
          className="btn-secundario"
          disabled={guardando}
          onClick={() => onFeedback(cotizacion.codigo, "incorrecta", comentario)}
        >
          Hay que ajustar la calibración
        </button>
      </div>
    </div>
  );
}

export function Cotizaciones({ slug, token }: Props) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [lista, setLista] = useState<CotizacionResumen[]>([]);
  const [cargandoLista, setCargandoLista] = useState(false);
  const [errorLista, setErrorLista] = useState<string | null>(null);

  const [codigoBuscado, setCodigoBuscado] = useState("");
  const [resultadoBusqueda, setResultadoBusqueda] = useState<CotizacionResumen | null>(null);
  const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);

  const [guardandoCodigo, setGuardandoCodigo] = useState<string | null>(null);

  async function cargarLista(f: Filtro) {
    setCargandoLista(true);
    setErrorLista(null);
    try {
      const url = new URL(`${API_URL}/tenants/${slug}/cotizaciones`);
      if (f !== "todas") url.searchParams.set("estado", f);
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudieron cargar las cotizaciones.");
      setLista(data as CotizacionResumen[]);
    } catch (err) {
      setErrorLista((err as Error).message);
    } finally {
      setCargandoLista(false);
    }
  }

  useEffect(() => {
    cargarLista(filtro);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtro, slug, token]);

  async function buscar(e: FormEvent) {
    e.preventDefault();
    if (!codigoBuscado.trim()) return;
    setBuscando(true);
    setErrorBusqueda(null);
    setResultadoBusqueda(null);
    try {
      const res = await fetch(
        `${API_URL}/tenants/${slug}/cotizaciones/${codigoBuscado.trim()}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se encontró esa cotización.");
      setResultadoBusqueda(data as CotizacionResumen);
    } catch (err) {
      setErrorBusqueda((err as Error).message);
    } finally {
      setBuscando(false);
    }
  }

  async function dejarFeedback(codigo: string, estado: EstadoFeedback, comentario: string) {
    setGuardandoCodigo(codigo);
    try {
      const res = await fetch(`${API_URL}/tenants/${slug}/cotizaciones/${codigo}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          estadoFeedback: estado,
          comentarioTatuador: comentario.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo guardar el feedback.");

      const actualizada = data as CotizacionResumen;
      setLista((prev) => prev.map((c) => (c.codigo === codigo ? actualizada : c)));
      setResultadoBusqueda((prev) => (prev?.codigo === codigo ? actualizada : prev));
    } catch (err) {
      setErrorLista((err as Error).message);
    } finally {
      setGuardandoCodigo(null);
    }
  }

  return (
    <section className="cotizaciones">
      <header className="quiz-calibracion__head">
        <h2>Cotizaciones</h2>
        <p className="disclaimer">
          Cada vez que un cliente cotiza en tu página pública, queda un código. Buscalo acá
          después del trabajo real y marcá si el precio estimado tuvo sentido — así se ajusta tu
          calibración con datos reales, no solo con el quiz.
        </p>
      </header>

      <form className="cotizaciones-buscar" onSubmit={buscar}>
        <input
          placeholder="Código de la cotización (ej. XK7Q9M)"
          value={codigoBuscado}
          onChange={(e) => setCodigoBuscado(e.target.value.toUpperCase())}
        />
        <button type="submit" disabled={buscando}>
          {buscando ? "Buscando..." : "Buscar"}
        </button>
      </form>
      {errorBusqueda && <p className="error">{errorBusqueda}</p>}
      {resultadoBusqueda && (
        <div className="cotizaciones-resultado">
          <CotizacionCard
            cotizacion={resultadoBusqueda}
            onFeedback={dejarFeedback}
            guardando={guardandoCodigo === resultadoBusqueda.codigo}
          />
        </div>
      )}

      <div className="panel-nav panel-nav--chica" role="tablist" aria-label="Filtrar cotizaciones">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filtro === f.id}
            className={filtro === f.id ? "activo" : ""}
            onClick={() => setFiltro(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {cargandoLista && <p className="disclaimer">Cargando…</p>}
      {errorLista && <p className="error">{errorLista}</p>}
      {!cargandoLista && lista.length === 0 && (
        <p className="disclaimer">No hay cotizaciones {filtro !== "todas" ? "en este filtro" : "todavía"}.</p>
      )}

      <div className="quiz-cards">
        {lista.map((c) => (
          <CotizacionCard
            key={c.codigo}
            cotizacion={c}
            onFeedback={dejarFeedback}
            guardando={guardandoCodigo === c.codigo}
          />
        ))}
      </div>
    </section>
  );
}
