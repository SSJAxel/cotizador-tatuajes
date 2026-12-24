import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { ETIQUETAS } from "./fixtures";
import { TECNICAS, fotoEstilo } from "./quizData";
import type { QuoteRequestBody, QuoteResult, TenantPublicOptions } from "./types";
import { Preview3D } from "../preview3d/Preview3D";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
// Único tenant hoy — cuando exista selección/auth de tenant real, esto deja
// de estar hardcodeado.
const TENANT_SLUG = "demo";

/**
 * Foto del estilo cotizado: la destacada (trabajo real del tatuador) si
 * eligió una, si no la default curada por nosotros, y si esa tampoco carga,
 * no se muestra nada (sin placeholder de texto acá — es un refuerzo visual
 * opcional, no un campo obligatorio del resultado).
 */
function FotoEstiloResultado({ estilo, foto }: { estilo: string; foto?: string | null }) {
  const [falloDefault, setFalloDefault] = useState(false);
  useEffect(() => setFalloDefault(false), [estilo, foto]);

  if (foto) {
    return (
      <figure className="quote-foto">
        <img src={foto} alt={`Trabajo real de ${ETIQUETAS[estilo] ?? estilo}`} />
        <figcaption>Así quedó un trabajo real de este estilo acá</figcaption>
      </figure>
    );
  }
  if (falloDefault) return null;
  return (
    <figure className="quote-foto">
      <img
        src={fotoEstilo(estilo)}
        alt={`Ejemplo de ${ETIQUETAS[estilo] ?? estilo}`}
        onError={() => setFalloDefault(true)}
      />
      <figcaption>Así se ve este estilo</figcaption>
    </figure>
  );
}

export function QuoteForm() {
  const [config, setConfig] = useState<TenantPublicOptions | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [input, setInput] = useState<QuoteRequestBody | null>(null);
  const [resultado, setResultado] = useState<QuoteResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [mostrarVista3D, setMostrarVista3D] = useState(false);
  const [precioAnim, setPrecioAnim] = useState(0);
  const [envioEstado, setEnvioEstado] = useState<"idle" | "copiado" | "enviado" | "fallo">("idle");
  const [textoEnvio, setTextoEnvio] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/tenants/${TENANT_SLUG}/options`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "No se pudo cargar la configuración.");
        return data as TenantPublicOptions;
      })
      .then((cfg) => {
        setConfig(cfg);
        const primerEstilo = cfg.estilos[0];
        if (primerEstilo) {
          setInput({
            estilo: primerEstilo.estilo,
            zona: primerEstilo.zonas[0],
            tamanoCm: 10,
            varianteId: primerEstilo.variantes[0]?.id,
            clienteNombre: "",
            clienteEmail: "",
            clienteTelefono: "",
            clienteInstagram: "",
            sitioWeb: "",
          });
        }
      })
      .catch(() => setConfigError("No pudimos cargar el cotizador en este momento."));
  }, []);

  function cambiarEstilo(estilo: string) {
    if (!config) return;
    const estiloCfg = config.estilos.find((e) => e.estilo === estilo);
    if (!estiloCfg) return;
    setInput((prev) =>
      prev
        ? {
            ...prev,
            estilo,
            zona: estiloCfg.zonas[0],
            varianteId: estiloCfg.variantes[0]?.id,
            tecnica: undefined,
          }
        : prev,
    );
  }

  // Reveal al entrar en viewport. Se re-corre cuando ya hay config (el
  // contenido real recién existe en el DOM en ese momento). Sin librerías.
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>("[data-reveal]:not(.is-in)");
    if (!("IntersectionObserver" in window) || els.length === 0) {
      els.forEach((el) => el.classList.add("is-in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [config]);

  // Count-up del precio: el momento clave de la herramienta merece "aparecer".
  useEffect(() => {
    const destino = resultado?.precioEstimado;
    if (destino == null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPrecioAnim(destino);
      return;
    }
    const duracion = 650;
    const inicio = performance.now();
    let raf = 0;
    const tick = (ahora: number) => {
      const p = Math.min(1, (ahora - inicio) / duracion);
      const eased = 1 - Math.pow(1 - p, 3);
      setPrecioAnim(Math.round(destino * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [resultado?.precioEstimado]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!input) return;
    setCargando(true);
    setError(null);
    setResultado(null);
    setEnvioEstado("idle");

    try {
      const res = await fetch(`${API_URL}/tenants/${TENANT_SLUG}/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Error desconocido calculando la cotización.");
        return;
      }

      setResultado(data as QuoteResult);
    } catch {
      setError("No pudimos calcular el precio. Probá de nuevo en un minuto.");
    } finally {
      setCargando(false);
    }
  }

  function actualizar<K extends keyof QuoteRequestBody>(campo: K, valor: QuoteRequestBody[K]) {
    setInput((prev) => (prev ? { ...prev, [campo]: valor } : prev));
  }

  if (configError) {
    return (
      <div className="quote-page">
        <section className="state-screen">
          <p className="hero__eyebrow">
            <span className="dot" />
            Sin conexión
          </p>
          <h1>No pudimos cargar el cotizador.</h1>
          <p className="state-screen__msg">{configError}</p>
          <p className="state-screen__hint">
            Probá de nuevo en un minuto, o pedile el precio directo al estudio mientras tanto.
          </p>
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
            Reintentar
          </button>
        </section>
      </div>
    );
  }

  if (config && config.estilos.length === 0) {
    return (
      <div className="quote-page">
        <section className="state-screen">
          <p className="hero__eyebrow">
            <span className="dot" />
            Sin estilos calibrados
          </p>
          <h1>Este estudio todavía no calibró ningún estilo.</h1>
          <p className="state-screen__msg">
            Todavía no hay información suficiente para cotizar. Volvé a probar más tarde.
          </p>
        </section>
      </div>
    );
  }

  if (!config || !input) {
    return (
      <div className="quote-page">
        <header className="hero">
          <p className="hero__eyebrow">
            <span className="dot" />
            Cargando
          </p>
          <div className="skel skel--title" />
          <div className="skel skel--title skel--short" />
        </header>
        <div className="section">
          <div className="quote-grid">
            <div className="quote-panel">
              <div className="skel skel--field" />
              <div className="skel skel--field" />
              <div className="skel skel--field" />
              <div className="skel skel--field" />
              <div className="skel skel--button" />
            </div>
            <div className="quote-summary">
              <div className="skel skel--label" />
              <div className="skel skel--price" />
              <div className="skel skel--line" />
              <div className="skel skel--line" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const estiloActual = config.estilos.find((e) => e.estilo === input.estilo) ?? config.estilos[0];

  async function enviarATatuador() {
    if (!resultado) return;
    const texto =
      `Hola! Cotizé un tatuaje con ${config?.nombre ?? "capicotizador"}.\n` +
      `${ETIQUETAS[input!.estilo] ?? input!.estilo} en ${ETIQUETAS[input!.zona] ?? input!.zona}, ` +
      `${input!.tamanoCm} cm. Precio estimado: ${config?.moneda} ${resultado.precioEstimado.toLocaleString("es-AR")}.\n` +
      `Código: ${resultado.codigo}`;

    if (navigator.share) {
      try {
        await navigator.share({ text: texto });
        setEnvioEstado("enviado");
        return;
      } catch {
        // el usuario canceló el share nativo — no es un error, no hacemos nada más
        return;
      }
    }

    try {
      await navigator.clipboard.writeText(texto);
      setEnvioEstado("copiado");
    } catch {
      // Ni share ni clipboard disponibles (navegador viejo, permisos, contexto
      // no-seguro) — dejamos el texto a la vista para copiar a mano en vez de
      // volver a "idle" como si nada hubiese pasado.
      setTextoEnvio(texto);
      setEnvioEstado("fallo");
    }
  }

  return (
    <div className="quote-page">
      <header className="hero" id="top">
        <p className="hero__eyebrow" data-reveal>
          <span className="dot" />
          {config.nombre}
        </p>
        <h1 className="hero__title">
          <span className="line" data-reveal>
            ¿Cuánto cuesta
          </span>
          <span className="line line--accent" data-reveal style={{ "--reveal-delay": "90ms" } as CSSProperties}>
            tu próximo tatuaje?
          </span>
        </h1>
        <div className="hero__foot" data-reveal style={{ "--reveal-delay": "180ms" } as CSSProperties}>
          <p className="hero__sub">
            Un precio estimado en segundos. Después lo confirma el tatuador según
            tu diseño.
          </p>
          <a href="#cotiza" className="hero__link">
            Cotizar <i>↓</i>
          </a>
        </div>
      </header>

      <section className="marquee" aria-hidden="true">
        <div className="marquee__track">
          {Array.from({ length: 2 }).flatMap((_, rep) =>
            ["Líneas finas", "Lettering", "Realismo", "Tradicional", "Blackwork", "Color"].map(
              (palabra) => (
                <span key={`${rep}-${palabra}`}>
                  {palabra}
                  <i className="marquee__sep">✦</i>
                </span>
              ),
            ),
          )}
        </div>
      </section>

      <section className="section" id="cotiza">
        <div className="section__head" data-reveal>
          <span className="section__index">(01) — Tu presupuesto</span>
          <h2 className="section__title">Armá tu cotización</h2>
        </div>

        <div className="quote-grid">
        <section className="quote-panel" data-reveal>
          <form className="quote-form-fields" onSubmit={onSubmit}>
            <label>
              Estilo
              <select value={input.estilo} onChange={(e) => cambiarEstilo(e.target.value)}>
                {config.estilos.map(({ estilo }) => (
                  <option key={estilo} value={estilo}>
                    {ETIQUETAS[estilo] ?? estilo}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Zona del cuerpo
              <select value={input.zona} onChange={(e) => actualizar("zona", e.target.value)}>
                {estiloActual.zonas.map((zona) => (
                  <option key={zona} value={zona}>
                    {ETIQUETAS[zona] ?? zona}
                  </option>
                ))}
              </select>
            </label>

            {estiloActual.variantes.length > 0 && (
              <label>
                Variante
                <select
                  value={input.varianteId ?? ""}
                  onChange={(e) => actualizar("varianteId", e.target.value)}
                >
                  {estiloActual.variantes.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nombre}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {estiloActual.tecnicas.length > 0 && (
              <label>
                Técnica (opcional)
                <select
                  value={input.tecnica ?? ""}
                  onChange={(e) => actualizar("tecnica", e.target.value || undefined)}
                >
                  <option value="">Sin preferencia</option>
                  {estiloActual.tecnicas.map((slug) => (
                    <option key={slug} value={slug}>
                      {TECNICAS.find((t) => t.slug === slug)?.label ?? slug}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label>
              Tamaño (cm)
              <input
                type="number"
                min={1}
                value={input.tamanoCm}
                onChange={(e) => actualizar("tamanoCm", Number(e.target.value))}
                required
              />
            </label>

            <div className="quote-form-divisor">
              <span>Tus datos, para que el tatuador te pueda contactar</span>
            </div>

            <label>
              Nombre completo
              <input
                type="text"
                autoComplete="off"
                value={input.clienteNombre}
                onChange={(e) => actualizar("clienteNombre", e.target.value)}
                required
              />
            </label>

            <label>
              Email
              <input
                type="email"
                autoComplete="off"
                placeholder="tu@email.com"
                value={input.clienteEmail}
                onChange={(e) => actualizar("clienteEmail", e.target.value)}
                required
              />
            </label>

            <label>
              Teléfono
              <input
                type="tel"
                autoComplete="off"
                placeholder="11 2345 6789"
                value={input.clienteTelefono}
                onChange={(e) => actualizar("clienteTelefono", e.target.value)}
                required
              />
            </label>

            <label>
              Instagram
              <input
                type="text"
                autoComplete="off"
                placeholder="@tu_usuario"
                value={input.clienteInstagram}
                onChange={(e) => actualizar("clienteInstagram", e.target.value)}
                required
              />
            </label>

            {/* Honeypot: invisible para una persona real. Un bot que auto-
                completa todos los inputs de un form suele llenarlo igual —
                si llega con contenido, el servidor lo rechaza sin guardar
                nada. No usamos display:none (algunos bots lo detectan y lo
                saltean) sino que lo sacamos de la vista y del tab order. */}
            <label className="quote-honeypot" aria-hidden="true">
              Dejar vacío
              <input
                type="text"
                name="website"
                autoComplete="off"
                tabIndex={-1}
                value={input.sitioWeb ?? ""}
                onChange={(e) => actualizar("sitioWeb", e.target.value)}
              />
            </label>

            <button type="submit" className="btn-primary" disabled={cargando}>
              {cargando ? "Calculando..." : "Calcular precio"}
            </button>
          </form>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </section>

        <aside
          className="quote-summary"
          data-reveal
          style={{ "--reveal-delay": "120ms" } as CSSProperties}
        >
          {resultado ? (
            <div className="quote-summary-result" key={resultado.precioEstimado}>
              <span className="quote-summary-label">Precio estimado</span>
              <p className="quote-summary-price">
                {config.moneda} {precioAnim.toLocaleString("es-AR")}
              </p>
              <p className={`quote-origen quote-origen--${resultado.desglose.origen}`}>
                {resultado.desglose.origen === "medido"
                  ? "Basado en un trabajo real de esta zona"
                  : "Estimado por comparación con otra zona que el tatuador ya calibró"}
              </p>
              <FotoEstiloResultado estilo={input.estilo} foto={resultado.foto} />
              <p className="quote-summary-codigo">
                Código de esta cotización: <strong>{resultado.codigo}</strong>
                <br />
                Guardalo y mostráselo al tatuador cuando reserves tu turno.
              </p>
              <button
                type="button"
                className="btn-secundario quote-summary-enviar"
                onClick={enviarATatuador}
              >
                {envioEstado === "enviado" && "¡Enviado!"}
                {envioEstado === "copiado" && "Copiado — pegalo en el chat"}
                {envioEstado === "fallo" && "No se pudo copiar — copialo abajo"}
                {envioEstado === "idle" && "Enviar cotización al tatuador"}
              </button>
              {envioEstado === "fallo" && textoEnvio && (
                <textarea
                  className="quote-summary-copiar-manual"
                  readOnly
                  value={textoEnvio}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Texto de la cotización para copiar a mano"
                />
              )}
              <details className="quote-breakdown">
                <summary>Ver desglose</summary>
                <ul>
                  <li>
                    <span>Horas estimadas</span>
                    <span>{resultado.desglose.horasEstimadas} h</span>
                  </li>
                  <li>
                    <span>Tarifa horaria</span>
                    <span>
                      {config.moneda} {resultado.desglose.tarifaHoraria.toLocaleString("es-AR")}/h
                    </span>
                  </li>
                  <li>
                    <span>Tiempo (horas × tarifa)</span>
                    <span>
                      {config.moneda} {resultado.desglose.costoTiempo.toLocaleString("es-AR")}
                    </span>
                  </li>
                  <li>
                    <span>Fijo de preparación (prep + stencil)</span>
                    <span>
                      {config.moneda} {resultado.desglose.fijoPreparacion.toLocaleString("es-AR")}
                    </span>
                  </li>
                  {resultado.desglose.aplicoMinimo && (
                    <li>
                      <span>Mínimo de estudio aplicado</span>
                      <span>
                        {config.moneda}{" "}
                        {resultado.desglose.minimoEstudio.toLocaleString("es-AR")}
                      </span>
                    </li>
                  )}
                </ul>
                {!resultado.desglose.escalaDerivada && input.tamanoCm !== 10 && (
                  <p className="quote-breakdown__nota">
                    Estimación aproximada para este tamaño — el tatuador todavía no calibró
                    cómo escala su tiempo con el tamaño en esta zona.
                  </p>
                )}
              </details>
            </div>
          ) : (
            <div className="quote-summary-empty">
              <span className="quote-summary-label">Presupuesto estimado</span>
              <p>Completá el formulario y calculá tu precio para ver el detalle acá.</p>
            </div>
          )}
        </aside>
        </div>
      </section>

      <section className="section" id="preview">
        <div className="section__head" data-reveal>
          <span className="section__index">(02) — Previsualización</span>
          <h2 className="section__title">Mirá cómo quedaría</h2>
        </div>

        <div className="quote-3d-toggle" data-reveal>
          <div>
            <h3>Probalo sobre un cuerpo en 3D</h3>
            <p className="disclaimer">
              Subí tu diseño de referencia y probalo sobre un cuerpo en 3D antes
              de agendar. Es una vista aproximada, no afecta el precio.
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setMostrarVista3D((v) => !v)}
          >
            {mostrarVista3D ? "Ocultar vista previa 3D" : "Mostrar vista previa 3D"}
          </button>
        </div>

        {mostrarVista3D && <Preview3D tenantSlug={TENANT_SLUG} />}
      </section>
    </div>
  );
}
