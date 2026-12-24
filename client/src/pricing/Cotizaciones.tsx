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

/** Link de Instagram a partir de lo que haya tipeado el cliente (con o sin @, con o sin URL). */
function linkInstagram(valor: string): string {
  const limpio = valor.trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "");
  return `https://instagram.com/${limpio}`;
}

/** Una cotización guardada: su resumen + los controles para dejarle feedback. */
function CotizacionCard({
  cotizacion,
  onFeedback,
  onBorrar,
  guardando,
  borrando,
}: {
  cotizacion: CotizacionResumen;
  onFeedback: (codigo: string, estado: EstadoFeedback, comentario: string) => void;
  onBorrar: (codigo: string) => void;
  guardando: boolean;
  borrando: boolean;
}) {
  const [comentario, setComentario] = useState(cotizacion.comentarioTatuador ?? "");

  return (
    <div className="cotiz-card">
      <div className="cotiz-card__head">
        <div className="cotiz-card__titulo">
          <h4>
            {ETIQUETAS[cotizacion.estilo] ?? cotizacion.estilo}
            <span className="cotiz-card__zona"> · {ETIQUETAS[cotizacion.zona] ?? cotizacion.zona}</span>
          </h4>
          <span className={`cotiz-card__estado estado-${cotizacion.estadoFeedback}`}>
            {ETIQUETA_ESTADO[cotizacion.estadoFeedback]}
          </span>
        </div>
        <button
          type="button"
          className="btn-quitar cotiz-card__borrar"
          disabled={guardando || borrando}
          onClick={() => onBorrar(cotizacion.codigo)}
          title="Borrar esta cotización"
        >
          {borrando ? "Borrando…" : "Borrar"}
        </button>
      </div>

      <p className="cotiz-card__meta">
        <strong>{cotizacion.codigo}</strong>
        <span>{cotizacion.tamanoCm} cm</span>
        {cotizacion.varianteNombre && <span>{cotizacion.varianteNombre}</span>}
        <span>
          {cotizacion.precioEstimado.toLocaleString("es-AR", { style: "currency", currency: "ARS" }).replace("ARS", "$")}
        </span>
        <span>{formatearFecha(cotizacion.createdAt)}</span>
      </p>

      <div className="cotiz-card__contacto">
        <strong>{cotizacion.clienteNombre}</strong>
        <a href={`mailto:${cotizacion.clienteEmail}`}>{cotizacion.clienteEmail}</a>
        <a href={`tel:${cotizacion.clienteTelefono}`}>{cotizacion.clienteTelefono}</a>
        <a href={linkInstagram(cotizacion.clienteInstagram)} target="_blank" rel="noopener noreferrer">
          {cotizacion.clienteInstagram}
        </a>
      </div>

      <label className="cotiz-card__nota">
        Nota sobre esta cotización (opcional)
        <textarea
          rows={2}
          placeholder="ej. tardó media hora más de lo estimado por el sombreado"
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
        />
      </label>

      <div className="cotiz-card__acciones">
        <button
          type="button"
          className="btn-ok"
          disabled={guardando || borrando}
          onClick={() => onFeedback(cotizacion.codigo, "correcta", comentario)}
        >
          Estuvo bien calculada
        </button>
        <button
          type="button"
          className="btn-ajustar"
          disabled={guardando || borrando}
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
  const [borrandoCodigo, setBorrandoCodigo] = useState<string | null>(null);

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

  async function borrarCotizacion(codigo: string) {
    setBorrandoCodigo(codigo);
    setErrorLista(null);
    try {
      const res = await fetch(`${API_URL}/tenants/${slug}/cotizaciones/${codigo}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "No se pudo borrar la cotización.");
      }
      setLista((prev) => prev.filter((c) => c.codigo !== codigo));
      setResultadoBusqueda((prev) => (prev?.codigo === codigo ? null : prev));
    } catch (err) {
      setErrorLista((err as Error).message);
    } finally {
      setBorrandoCodigo(null);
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
            onBorrar={borrarCotizacion}
            guardando={guardandoCodigo === resultadoBusqueda.codigo}
            borrando={borrandoCodigo === resultadoBusqueda.codigo}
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

      <div className="cotiz-grid">
        {lista.map((c) => (
          <CotizacionCard
            key={c.codigo}
            cotizacion={c}
            onFeedback={dejarFeedback}
            onBorrar={borrarCotizacion}
            guardando={guardandoCodigo === c.codigo}
            borrando={borrandoCodigo === c.codigo}
          />
        ))}
      </div>
    </section>
  );
}
