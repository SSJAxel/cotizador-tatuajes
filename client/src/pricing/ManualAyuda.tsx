/**
 * Manual de uso para el tatuador/estudio — guía estática, sin estado ni
 * llamadas a la API. Pensado para que cualquier tenant nuevo entienda el
 * flujo completo sin depender de que el usuario se lo explique a mano.
 */
export function ManualAyuda() {
  return (
    <div className="manual-ayuda">
      <section className="card">
        <h2 className="card__title">Qué es capicotizador</h2>
        <p className="card__hint">
          Un cotizador de precio para tu estudio, calibrado con <strong>tus</strong> tiempos reales,
          no con una tabla genérica. El cliente elige estilo, zona y tamaño; el precio sale de{" "}
          <strong>horas estimadas × tu tarifa horaria</strong>, con un mínimo de estudio como piso.
          Vos lo configurás una vez y le mandás el link a tus clientes.
        </p>
      </section>

      <section className="card">
        <h2 className="card__title">1. Mi estudio</h2>
        <p className="card__hint">
          Cargá tu tarifa horaria, el mínimo de estudio (lo que nunca cobrás menos, sea cual sea el
          trabajo) y el fijo de preparación (limpieza + stencil, se suma aparte en cada tatuaje).
          Podés cambiar estos números cuando quieras — las cotizaciones ya hechas no se actualizan
          solas, quedan con el precio que tenían en el momento.
        </p>
      </section>

      <section className="card">
        <h2 className="card__title">2. Estilos & tiempos (el quiz)</h2>
        <p className="card__hint">
          Acá calibrás el cotizador con tu forma de trabajar. Por cada estilo que hacés:
        </p>
        <ol className="manual-pasos">
          <li>
            Elegí tu <strong>nivel</strong> con ese estilo (lo sabés hacer, lo estás practicando, o
            te animás) — no afecta el cálculo, es solo para que el cliente sepa qué esperar.
          </li>
          <li>
            Marcá las <strong>técnicas</strong> que combina ese estilo (línea fina, relleno, sombra,
            color, etc.).
          </li>
          <li>
            Respondé cuántos <strong>minutos</strong> te lleva un diseño de referencia de{" "}
            <strong>10 cm</strong> en cada zona que te pregunta. Contá solo el tiempo de tatuaje
            puro — sin preparación ni stencil, eso ya está en el fijo de preparación.
          </li>
        </ol>
        <p className="card__hint">
          Si para un mismo estilo tu tiempo cambia mucho según algo puntual (por ejemplo, "con
          color" vs "sin color"), agregá una <strong>variante</strong> con su propio nombre y sus
          propios tiempos — el cliente va a elegir entre tus variantes al cotizar.
        </p>
      </section>

      <section className="card">
        <h2 className="card__title">3. El link de tus clientes</h2>
        <p className="card__hint">
          La pestaña "Cliente" (arriba de todo) es la página pública — ahí tu cliente elige
          estilo, zona, tamaño y ve el precio al toque. También puede subir su diseño y ubicarlo
          sobre un cuerpo 3D de referencia para previsualizar cómo queda, sin que eso afecte el
          precio calculado.
        </p>
        <p className="card__hint">
          Una zona que todavía no calibraste en el quiz no se puede cotizar — el cliente va a ver
          un aviso de que falta esa combinación. Calibrala y queda disponible al toque.
        </p>
      </section>

      <section className="card">
        <h2 className="card__title">4. Cotizaciones</h2>
        <p className="card__hint">
          Cada cotización que hace un cliente queda guardada con un <strong>código</strong>. Buscalo
          acá para revisar qué calculó el sistema y marcar si acertó o no una vez que hiciste el
          trabajo real — eso te ayuda a ir ajustando tus tiempos calibrados con el tiempo.
        </p>
      </section>

      <section className="card">
        <h2 className="card__title">5. Cuenta</h2>
        <p className="card__hint">
          Cargá un email para poder recuperar tu contraseña si la perdés, y cambiala cuando
          quieras desde acá.
        </p>
      </section>
    </div>
  );
}
