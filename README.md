# Cotizador (tatuadores)

Herramienta web para que cada tatuador tenga **su propio cotizador de precio**,
configurable a su fórmula y su mercado, más (en una fase posterior) una
**vista previa 3D** del diseño puesto sobre un cuerpo con peso y altura
ajustables, para mostrarle al cliente cómo quedaría antes de agendar.

No es un formulario de contacto genérico ni "otra calculadora de tatuajes" —
el diferencial es la combinación de un motor de precio con variables finas
que hoy nadie ofrece, más (a futuro) un preview 3D paramétrico que tampoco
existe integrado en ningún producto del mercado.

## Relación con otros proyectos (decidido 2026-09-20)

**Standalone**, sin depender de booking-saas ni capimenu — repo, base de
datos, autenticación y suscripción propios. Se descartó integrarlo como
módulo/tier dentro de booking-saas: ya existía una decisión cerrada de
no portar módulos a la carta ahí (evaluado como no rentable), y meter el
Cotizador como feature paga solo-para-tatuadores es el mismo patrón.
Verticalizar precio funciona mejor con marca y posicionamiento propios
("herramienta hecha para tatuadores") que como casilla en un SaaS genérico
de turnos. Cross-sell/integración liviana con booking-saas (API o embed)
queda como opción futura, sin fusionar backend ni facturación.

## Motor de precio (v1 — en definición, SUPERADO 2026-09-25)

> **Esta sección quedó superada.** El modelo de abajo (precio por cm, cantidad
> de tintas/agujas como variables de cotización) resultó estar construido
> sobre un supuesto que la industria misma considera un error de principiante
> — ver "Rediseño del motor de precio (2026-09-25)" más abajo para el modelo
> vigente (horas estimadas × tarifa horaria). Se deja esta sección como
> registro histórico de cómo se llegó hasta acá, no como referencia de
> implementación actual.

Precio **aproximado** en base a variables configurables por tatuador. El
precio final puede o no variar respecto al estimado (queda a criterio del
tatuador, no es un compromiso vinculante).

Variables previstas:

1. Tamaño
2. Zona del cuerpo (excluye zonas íntimas: pene, ano, paladar/interior de
   boca, esclerótica — párpados sí se incluyen)
3. Diseño (no es un input propio — se resuelve con las variables 4, 5, 6
   y 10: cantidad de insumos + técnica)
4. Cantidad de tintas
5. Cantidad de agujas
6. Técnica del diseño
7. Cantidad de gente capacitada para realizar ese mismo trabajo
8. Precio de oferta en la localidad
9. Horario en el que se concreta el turno
10. Calidad de los productos usados (o a usar)

De estas 10, la investigación de competencia (ver abajo) confirmó que
**tintas, agujas, gente capacitada, calidad de producto y horario** no
aparecen en ningún cotizador existente — son el terreno diferenciador más
claro dentro del propio motor de precio, además del preview 3D.

### Fórmula (decidida 2026-09-20, ajustada 2026-09-20)

Modelo híbrido: multiplicadores para lo que escala con tamaño/dificultad,
montos fijos para lo que es costo de insumo, recargo % final para horario.

```
base      = tamaño_cm × precio_por_cm[zona]
subtotal  = base × mult_técnica × mult_especialización
extras    = costo_insumo_tintas[técnica] + costo_agujas_extra + costo_calidad_producto
precio_final = (subtotal + extras) × (1 + recargo_%_horario)
```

- **Tamaño × zona** → precio base (precio por cm, distinto por zona; ahí
  vive la dificultad/tiempo de cada parte del cuerpo).
- **Técnica, nivel de especialización** → multiplicadores (escalan
  proporcional al tamaño).
- **Costo de insumo de tintas, agujas extra, calidad de producto** →
  montos fijos (costo de insumos, no de trabajo).
- **Horario del turno** → recargo/descuento % aplicado al final (fuera de
  horario, urgencia, etc.).
- **Zonas íntimas** (pene, ano, paladar/interior de boca, esclerótica)
  excluidas de forma dura, no seleccionables. Párpados sí se incluyen.

### Qué ve el TATUADOR vs. qué ve el CLIENTE (decidido 2026-09-20)

El formulario público de cotización no debe mostrar todo el modelo — solo
lo que el cliente final razonablemente elige. El resto es configuración
interna del tenant (`TenantPricingConfig`), invisible para el cliente.

| Campo | ¿Quién lo define? |
| --- | --- |
| Tamaño, zona, técnica, horario del turno | **Cliente** (obvio, describen lo que pide) |
| Calidad de producto, nivel de especialización, cantidad de agujas | **Cliente** (confirmado explícitamente — el cliente sí los elige en el formulario) |
| Cantidad de tintas | **Tatuador**, no el cliente — se deriva automáticamente de la técnica elegida (`costoInsumoTintas` por técnica en `TenantPricingConfig`), sin campo propio en `QuoteInput` |
| Precio por cm de cada zona, multiplicadores de técnica/especialización, costo de insumo de tintas por técnica, precio por aguja extra, costo de cada nivel de calidad, recargo por franja horaria | **Tatuador**, vía `TenantPricingConfig` (todavía sin pantalla propia — ver Próximos pasos) |

**Confirmado** — "diseño" (variable 3): no es un input ni un multiplicador
independiente. Se resuelve por completo con las variables que ya existen
en el modelo — cantidad de insumos (tintas, agujas, calidad de producto) +
técnica. No hay campo "estilo/diseño" separado en el formulario de
cotización.

**Confirmado** — "cantidad de gente capacitada": carga manual, no fórmula
automática (no hay conteo de gente). Es el dato que el tatuador usa para
cargar a mano el multiplicador de "nivel de especialización" (ej. "solo yo
hago esta técnica acá" → multiplicador más alto), porque cuantificar
"competidores reales" en la zona es un criterio subjetivo del propio
tatuador, no algo que el sistema pueda inferir solo.

**Confirmado** — "precio de oferta en la localidad": precarga el
`precio_por_cm` de cada zona como sugerencia inicial editable por el
tatuador, no es un valor fijo impuesto por el sistema.

### Modelo de datos (borrador)

Configuración por tenant (tatuador/estudio):

```
TenantPricingConfig {
  moneda: string                     // ej. "ARS"
  precioPorCmPorZona: [
    { zona: string, precioPorCm: number }   // precargado desde "precio de oferta en la localidad", editable
  ]
  zonasExcluidas: [pene, ano, paladar, esclerótica]   // hardcoded, no editable
  tecnicas:       [ { nombre: string, multiplicador: number, costoInsumoTintas: number } ]
  especializacion:[ { nivel: string, multiplicador: number } ]  // carga manual del tatuador
  agujas:         { incluidas: number, precioPorAgujaExtra: number }
  calidadProducto:[ { nivel: string, costoFijo: number } ]
  horarios:       [ { franja: string, recargoPorcentual: number } ]
}
```

Input de una cotización puntual (lo que completa el CLIENTE del tenant —
ver tabla de arriba, ya no incluye cantidad de tintas):

```
QuoteInput {
  tamanoCm: number
  zona: string              // enum, excluye zonas íntimas
  tecnica: string
  especializacion: string
  cantidadAgujas: number
  calidadProducto: string
  horario: string
}
```

## Rediseño del motor de precio (2026-09-25): horas × tarifa, no por tamaño

> **Esta sección también quedó parcialmente superada.** El modelo de abajo
> (horas = tamaño/cmPorHora × dificultad[zona] × multHoras[técnica], con
> calidad de producto y horario como extras) fue el paso intermedio correcto
> (tiempo, no tamaño, como unidad real) pero seguía siendo **estimado por
> multiplicadores abstractos**, no por tiempo medido del propio tatuador. El
> modelo vigente (ver "Quiz de calibración por estilo" y "Motor conectado al
> quiz" más abajo) reemplaza zona/técnica genéricas por minutos reales que el
> tatuador calibra, y sacó por completo calidad de producto y horario del
> motor. Se deja esta sección como registro de cómo se llegó hasta el modelo
> de horas × tarifa (esa parte sigue vigente), no como referencia de los
> inputs/campos actuales.

El usuario frenó el trabajo de cargar la config real de LusiTattoo con una
observación de fondo: el modelo de arriba (precio por cm) no refleja cómo
cotizan los tatuadores de verdad. Investigación de mercado antes de tocar
código.

### Cómo cotizan los tatuadores en la práctica

- **La unidad real es el TIEMPO, no el tamaño.** Casi ningún tatuador serio
  cobra por cm² — varias fuentes lo marcan explícitamente como el error más
  común de quien recién arranca en el negocio. La lógica real:
  `precio = tarifa_horaria × horas_estimadas`, con un **mínimo de estudio**
  (shop minimum) como piso aunque el trabajo sea de 15 minutos.
- **Por qué "por cm" está mal**: dos tatuajes del mismo tamaño pueden costar
  muy distinto. Ejemplo real citado en la investigación: una pieza de letras
  simples de 5" ronda USD 200, y un diseño botánico con sombreado fino y 3
  colores del mismo tamaño ronda USD 500 — más del doble, mismo tamaño. Lo
  que cambia el precio es la **densidad de detalle/complejidad**, que
  determina cuántas horas lleva — el tamaño es un input de esa estimación,
  no la variable directa de precio.
- **La tarifa horaria ya incluye reputación/demanda/experiencia.** Un
  tatuador muy solicitado no aplica un multiplicador sobre una base
  compartida — directamente cobra más por hora. Rangos reales 2026: artistas
  nuevos USD 100-150/h, mid-career USD 150-250/h, top artists USD 250-400+/h.
- **Cantidad de tintas y cantidad de agujas no aparecen en ninguna fuente**
  como variables que el cliente ve o que mueven el precio — son costo de
  insumos del artista (marginal, ya diluido en la tarifa horaria), no un
  ítem de cotización. Esto invalida dos de las 10 "variables diferenciadoras"
  originales del proyecto (ver sección superada arriba).
- **Zona del cuerpo importa por dificultad/tiempo** (curvas, movimiento de la
  piel) **y por dolor** (que puede forzar sesiones más cortas → más
  sesiones) — no por un precio fijo por cm de esa zona.
- **Piezas grandes se cobran por sesión** (medio día / día completo, ej.
  USD 600-800 la sesión de ~4h), no extendiendo linealmente un cálculo por
  cm. Señas de USD 100-300+ aplicadas al total son práctica estándar
  (confirmado también en Argentina).
- **Argentina**: mismo patrón — los tatuadores calculan horas de trabajo →
  costo; con la inflación de insumos algunos ya migraron a cobrar "por
  sesión" directamente porque el costo por cm dejó de tener sentido.

### Modelo de ese momento (horas × tarifa con multiplicadores — superado por el quiz)

```
horas_estimadas  = (tamaño_cm / cm_por_hora) × dificultad[zona] × mult_horas[técnica]
                    // redondeado hacia arriba en pasos de media hora
precio_base      = max(mínimo_estudio, tarifa_horaria × horas_estimadas)
precio_con_extras = precio_base + costo_fijo[calidad_producto]
precio_final     = precio_con_extras × (1 + recargo_%[horario])
```

> Nota (2026-09-25): esta fórmula ya refleja la eliminación de "nivel de
> especialización" — ver sección propia más abajo para el porqué. La tarifa
> horaria es única por tenant, sin multiplicador aparte.

Diferencias clave respecto al modelo superado:

- **Tamaño, zona y técnica ya no fijan un precio** — ajustan la ESTIMACIÓN DE
  HORAS. Zona pesa por dificultad (curvas/movimiento, no por precio de
  venta); técnica pesa por densidad de detalle/sombreado/color.
- **Mínimo de estudio nuevo**: piso de precio real que no existía antes.
- **Cantidad de tintas y cantidad de agujas se sacaron por completo** como
  variables de cotización — ni el cliente las elige ni el tatuador las
  configura acá. `TenantConfigForm` y `QuoteForm` ya no tienen esos campos.
- **Calidad de producto se mantuvo** como único extra fijo opcional — es un
  upsell real (ej. tinta premium/vegana), no un costo de insumo disfrazado.
- Redondeo de horas a pasos de media hora (`Math.ceil(horas*2)/2`) porque los
  estudios bloquean turnos en franjas de media hora, no minutos exactos.

### Modelo de datos de ese momento (superado — ver "Base de datos" abajo para el vigente)

```
TenantPricingConfig {
  nombre: string
  moneda: string
  tarifaHoraria: number        // $/hora base del estudio
  minimoEstudio: number        // piso de precio (shop minimum)
  cmPorHora: number            // velocidad de referencia, no un precio
  dificultadPorZona: [ { zona: string, multiplicador: number } ]   // >1 = más lento/difícil
  tecnicas:          [ { nombre: string, multiplicadorHoras: number } ]  // >1 = más horas
  calidadProducto:   [ { nivel: string, costoFijo: number } ]      // extra opcional real
  horarios:          [ { franja: string, recargoPorcentual: number } ]
}

QuoteInput {   // lo completa el CLIENTE — ya no incluye cantidadAgujas ni especializacion
  tamanoCm: number
  zona: string
  tecnica: string
  calidadProducto: string
  horario: string
}
```

Implementado en `server/src/pricing/{types,calculate,validateConfig,tenantConfig}.ts`,
`server/prisma/schema.prisma` (modelo `ZonaDificultad` reemplaza a
`ZonaPrecio`, se sacaron las columnas de agujas de `Tenant`), y espejado a
mano en `client/src/pricing/types.ts` + los formularios (`QuoteForm.tsx`,
`TenantConfigForm.tsx`). 8 tests de `calculate.test.ts` cubren el caso base,
el multiplicador de horas de la técnica, el redondeo de horas, el piso de
mínimo de estudio, el extra de calidad, el recargo de horario y el rechazo
de zonas inválidas.

**Gotcha encontrado al probar el formulario de configuración con números
reales** (no enteros redondos): los inputs de multiplicador tenían
`step={0.1}` o `step={0.05}` — un valor como `1.15` con `step={0.1}` viola la
validación HTML5 nativa (`1.15` no es múltiplo exacto de `0.1`) y el
navegador bloquea el submit **sin ningún error visible ni request de red**,
nada en consola. Se cambiaron todos los inputs de multiplicador/tarifa a
`step="any"`. El bug no se había notado antes porque los valores de ejemplo
originales (1.0, 1.1, 1.4, 1.3) coincidían por casualidad con múltiplos
limpios de 0.1.

**Verificado de punta a punta en navegador real con Playwright** (instalado
y desinstalado temporalmente, mismo patrón de siempre): cotización del
tenant `demo` con la fórmula nueva (10cm, brazo, líneas finas → 2.5h → ARS
62.500, coincide con el cálculo a mano), y el flujo completo de onboarding
de un tenant nuevo (`lusitattoo`) desde cero por la pantalla de
autoconfiguración: crear cuenta → completar las 6 categorías → guardar →
cerrar sesión → volver a entrar → los datos persistieron. Confirmado también
por API que `lusitattoo` cotiza igual que `demo` con los mismos inputs
(mismo estándar de números, ver Vault para el detalle de por qué se usó el
mismo estándar para ambos tenants).

### Zonas del cuerpo: de 5 genéricas a 28 granulares (2026-09-25)

El usuario pidió subdividir mucho las zonas del cuerpo para ganar precisión,
apuntando a que esto sea un diferenciador serio del producto. Investigación
adicional de pain charts / guías de placement de tatuajes confirmó que la
industria real ya distingue muchas más zonas de las que teníamos — incluso
dentro de una misma región general el precio varía fuerte: costillas cuesta
hasta el doble que antebrazo en algunas fuentes (la piel se mueve con la
respiración), codo/rodilla/esternón son los puntos más dolorosos y difíciles
de tatuar por lo óseo/fino de la piel y lo poco que se puede estirar.

**28 zonas nuevas** reemplazan las 5 genéricas anteriores
(brazo/espalda/pierna/pecho/cuello), con multiplicador de dificultad
grounded en esa investigación:

| Rango | Zonas | Por qué |
| --- | --- | --- |
| 0.85 – 0.95 (más rápido) | espalda alta, espalda media, muslo, glúteo, pantorrilla, zona lumbar | superficies grandes, planas, meaty — el terreno "fácil" clásico |
| 1.0 (ancla) | **brazo**, antebrazo, tríceps, hombro, abdomen | sin dificultad extra — `brazo` se mantiene en 1.0 a propósito, es la referencia histórica de `cmPorHora` y de los tests |
| 1.05 – 1.2 | pecho, nuca, muslo interno, cuello, cadera, muñeca, axila, espinilla | algo de sensibilidad/curvatura, sin llegar a hueso directo |
| 1.3 – 1.55 (más lento/doloroso) | clavícula, columna, tobillo, mano, pie, costillas, codo, rodilla, esternón | hueso pegado a la piel, poca almohadilla de grasa/músculo, o movimiento (costillas con la respiración) |

`brazo` deliberadamente NO se movió de 1.0 para no romper `calculate.test.ts`
(que ya asumía esa ancla desde el rediseño anterior).

**Nuevo: botón "Cargar plantilla estándar"** en `TenantConfigForm.tsx` — sin
esto, un tenant nuevo tendría que tipear 28 filas de zona a mano (más
técnicas/calidad/horarios) para tener un punto de partida
razonable. El botón carga `PLANTILLA_ESTANDAR` (nuevo export de
`client/src/pricing/fixtures.ts`, mismos valores que `EJEMPLO_CONFIG` del
server) completo, preservando `nombre`/`moneda` si el tenant ya los había
tipeado. Pensado como el flujo esperado para cualquier tenant nuevo, no solo
para pruebas internas.

**Límite conocido y aceptado**: la vista 3D (`clasificarZona` en
`preview3d/types.ts`) sigue clasificando solo en 3 baldes gruesos
(torso/brazo/pierna) — no tiene ni tendrá por ahora una zona por cada una de
estas 28 entradas de precio. Son dos sistemas distintos a propósito: el
preview 3D es una ayuda visual aproximada, no valida ni deriva la zona
elegida en el formulario de precio. Llevar el 3D a la misma granularidad
requeriría detectar regiones anatómicas reales sobre la malla (grupos de
vértices con nombre, no heurística de altura/X), un esfuerzo bastante mayor
que no se justifica todavía.

Verificado en navegador real con Playwright: el select de zona del cliente
muestra las 28 etiquetas legibles (no slugs crudos), cotizar con "Esternón"
(multiplicador 1.55) da el precio esperado calculado a mano, y "Cargar
plantilla estándar" en un tenant nuevo completa las 28 filas de zona (más
el resto de categorías) de un click, guardable sin errores.

### Técnicas/estilos: de 4 genéricas a 18 (2026-09-25)

Mismo criterio que con las zonas, aplicado a técnicas. Investigación de
comparativas de tiempo por estilo de tatuaje:

- **El color agrega tiempo real**: el realismo a color es "el estilo más
  demandante en tiempo para la mayoría de los artistas" — más que el
  realismo en blanco y negro, por la interacción entre colores adyacentes,
  el layering para saturación pareja y las transiciones suaves entre
  pigmentos.
- **Dotwork/puntillismo es de lo más lento que existe** — colocar miles de
  puntos individuales a mano, "requiere paciencia y precisión inmensas".
- **Aguja única (single needle) es notoriamente lento**: un ejemplo citado
  en la investigación — un área sólida negra del tamaño de una palma puede
  llevar 4 horas con aguja única, mucho más que con sombreado a máquina
  convencional (magnum).
- **Blackwork y tradicional son relativamente rápidos** pese a verse
  "pesados" — agujas de grupo grande (magnum) cubren área sólida rápido,
  son de los estilos más veloces por cm² pese al look denso.

**18 técnicas** reemplazan las 4 genéricas (líneas finas/blackwork/
realismo/acuarela), de 0.85 (lettering, el más simple/rápido) a 1.85
(realismo a color, el más demandante). `lineas_finas` (1.0), `blackwork`
(1.15), `acuarela` (1.4) y `realismo` (1.6) se mantuvieron en sus valores
originales a propósito — son el ancla histórica de `calculate.test.ts`, que
no se tocó y sigue en verde.

Verificado en navegador real: el select de técnica del cliente muestra las
18 etiquetas, cotizar con "Realismo a color" da el precio esperado a mano.

### "Nivel de especialización" eliminado del motor (2026-09-25)

El usuario cuestionó la variable: "soy el único que lo hace" es una
afirmación subjetiva y no verificable, y en el formulario público era el
**cliente** quien la elegía — raro, ¿por qué pedirle a un cliente que declare
"quiero el nivel donde sos el único que lo hace"? La investigación del
rediseño de horas×tarifa ya lo había anticipado sin que se sacara del todo:
*"un tatuador muy solicitado no aplica un multiplicador sobre una base
compartida — directamente cobra más por hora"*. Es decir, la
reputación/especialización del artista ya debería estar reflejada en su
única `tarifaHoraria`, no ser un multiplicador aparte elegible por
cotización.

**Sacado por completo**: `TenantPricingConfig.especializacion`,
`QuoteInput.especializacion`, el modelo `NivelEspecializacion` de Prisma, el
fieldset "Niveles de especialización" en `TenantConfigForm.tsx`, el select
"Nivel de especialización requerido" en `QuoteForm.tsx`, y
`multEspecializacion`/`tarifaEfectiva` de `QuoteResult.desglose` (ya no hace
falta esa distinción — `tarifaHoraria` es la única tarifa).

**Camino correcto si hace falta esto en el futuro**: un estudio con varios
tatuadores a tarifas distintas necesita soporte **multi-artista real** (cada
uno con su propia `tarifaHoraria`, el cliente elige o le asignan un artista)
— no un dropdown subjetivo sobre una tarifa compartida. No implementado,
fuera de alcance por ahora (LusiTattoo es un tenant de un solo artista).

`calculate.test.ts` se actualizó (el test que verificaba el multiplicador de
especialización se reescribió para verificar solo el multiplicador de horas
de la técnica) — sigue en 8/8 verde. `lusitattoo` también se actualizó vía
API para sacarle el campo.

## Quiz de calibración por estilo (2026-10-07/08): tiempo medido, no multiplicador abstracto

El modelo de "Rediseño del motor de precio" de arriba seguía pidiéndole al
tatuador calibrar **46 constantes abstractas a ciegas** (28 zonas ×
multiplicador + 18 técnicas × multiplicador) — "todo un día probando hasta
que dé algo parecido" a la realidad. La solución: el tatuador calibra **por
estilo**, en **minutos** (lenguaje que entiende), viendo una foto de
referencia — no multiplicadores sin unidad física.

- **ESTILO** = el *look* que el cliente elige y reconoce (lettering,
  neotribal, realismo, dotwork, etc. — 17 estilos reales de LusiTattoo, ver
  `ESTILOS` en `client/src/pricing/quizData.ts`).
- **TÉCNICA** = el *método de ejecución* donde vive el tiempo real (línea
  fina, relleno grande, puntillismo de arrastre, color, handpoke... 12
  técnicas con sus agujas reales, ver `TECNICAS` en `quizData.ts`). Un
  estilo combina una o más técnicas (ej. lettering = línea fina +
  puntillismo de arrastre) — el tatuador las declara por multi-select al
  calibrar el estilo.
- **3 niveles** por estilo (`sabe` / `practicando` / `se_anima`): la
  dificultad queda *aprendida de cada artista* por el tiempo que responda,
  no impuesta por un multiplicador genérico del sistema.
- **10 zonas** se preguntan en el quiz (no las 28 del motor viejo — calidad
  del dato > cantidad), elegidas para cubrir el espectro de dolor 3→9
  (`QUIZ_ZONAS`/`DOLOR_POR_ZONA` en `quizData.ts`, grounded en pain charts de
  tattooing101 + hyperinkers). El resto de zonas queda pendiente de
  interpolar por dolor (no implementado todavía — ver Próximos pasos).
- **Color no es estilo ni "técnica con color"**: es su propia técnica; la
  cantidad de colores queda como dimensión aparte a futuro.

Modelo de datos: `EstiloTenant` (estilo + nivel + técnicas) → `TiempoEstiloZona`
(minutos por zona, a un tamaño de referencia). Endpoints autenticados
`GET/PUT/DELETE /tenants/:slug/calibracion[/:estilo]` en
`server/src/pricing/quizCalibracion.ts`. Fotos de referencia por estilo:
assets estáticos en `client/public/estilos/<slug>.jpg`, con fallback a
placeholder si falta el archivo (`FotoReferencia` en `QuizCalibracion.tsx`).

## Variantes libres por tatuador + segundo tamaño por zona (2026-12-03)

El quiz básico asumía un único tamaño de referencia (10cm) por zona y no
dejaba declarar que algo (color, sombreado pesado, lo que sea) cambia el
tiempo dentro de un mismo estilo — y eso se decide distinto según cómo
trabaja cada tatuador, no por una lista que imponga el sistema.

- `TiempoEstiloZona` ahora acepta **más de un tamaño por zona** (opcional).
  Si el tatuador carga un segundo punto, el motor deriva el exponente de
  escala de SUS dos puntos reales (pendiente log-log de una ley potencial,
  `estimarMinutos` en `calculate.ts`); si no hay segundo punto, usa escala
  lineal neutra (exponente 1) — nunca le atribuye al tatuador una curvatura
  que no confirmó. Esto queda marcado en el desglose (`escalaDerivada`) para
  que el cliente sepa si el precio a ese tamaño es una extrapolación.
- **`VarianteEstilo`** nueva: nombre **libre, definido por el propio
  tatuador** (ej. "Con color" / "Sin color"), con sus propios minutos por
  zona. Cero variantes por defecto — no hay catálogo de variantes posibles
  ni de qué estilos "deberían" tenerlas. Si un estilo tiene variantes, el
  cliente final elige una para cotizar y la calibración base deja de usarse
  para ese estilo.
- Panel del tatuador: toggle "+ agregar otro tamaño" por zona dentro del
  quiz, y sección de variantes (crear/editar/quitar) dentro de cada estilo
  ya calibrado. Endpoints `PUT/DELETE /tenants/:slug/calibracion/:estilo/variantes[/:varianteId]`.

## Motor conectado al quiz: estilo como input del cliente (2026-12-03)

Hasta acá el quiz calibraba datos reales pero el formulario público seguía
cotizando con los multiplicadores manuales de `ZonaDificultad`/`Tecnica` del
"Rediseño del motor de precio" — dos sistemas en paralelo, sin conectar.
Ahora el motor lee **directo** los minutos calibrados.

- El cliente final elige **estilo** (no zona+técnica genéricas) — el estilo
  implica sus técnicas, el cliente no necesita saber de agujas. `QuoteInput`
  pasó a `{ estilo, zona, tamanoCm, varianteId? }`; técnica ya no es input
  del cliente.
- `TenantPublicOptions` expone los **estilos calibrados** con sus zonas y
  variantes (solo las zonas que el tatuador efectivamente calibró para ese
  estilo, no las 28 genéricas) — ya no expone zonas/técnicas genéricas.
- `resolverTiemposParaCotizar` (`quizCalibracion.ts`) resuelve la variante
  elegida o, si el estilo no tiene variantes, su calibración base.
- Las tablas viejas (`ZonaDificultad`/`Tecnica`, pantalla "Avanzado" del
  panel) quedan intactas en la DB sin tocar — simplemente dejaron de
  alimentar la cotización pública. No se borraron porque no hay garantía de
  que algún tenant no las esté usando todavía; limpiarlas del todo es una
  migración destructiva que no se justificó hacer todavía.
- `calidadProducto` y `horario` (el otro extra fijo + recargo % del modelo
  de "horas × tarifa") se sacaron por completo del motor en el mismo tramo:
  calidad de producto era decisión del tatuador, no del cliente, y
  capicotizador no maneja agenda/turnos — no correspondía que el horario
  del turno afectara el precio estimado. Las tablas `CalidadProducto`/
  `Horario` quedaron huérfanas en la DB (sin migración destructiva, mismo
  criterio que arriba).
- Fórmula vigente: `precio = max(mínimo_estudio, tarifa × horas + fijoPreparación)`,
  con `horas` derivadas de los minutos calibrados (ver sección anterior) en
  vez de `tamaño/cmPorHora × dificultad × multHoras`. El mínimo de estudio
  sigue siendo un piso duro.
- `calculate.test.ts` se reescribió para el modelo nuevo (zona/estilo
  calibrados en vez de multiplicadores), 10/10 verde, incluye el caso de
  piso duro y el de escala derivada vs. lineal neutra.

## Panel premium del tatuador + rediseño visual claro (2026-10-07/08)

Pasada grande de diseño sobre el panel, validada como v1 por el usuario bajo
el principio **"la estética lo es todo, intimida a la competencia"** y "la
minuciosidad es el moat" — no aguar el onboarding para hacerlo más rápido,
el que paga por un cotizador no le da fiaca configurarlo.

- **Tema claro editorial** (reemplaza el tema oscuro violeta/verde de la
  pasada anterior): fondo `#eeeae0`, tipografía Syne/Manrope reemplazada por
  Inter + Space Grotesk, marca "capicotizador", hero con reveals al entrar
  en viewport y marquee de estilos en `QuoteForm.tsx`.
- **Navegación por secciones** (`panel-nav`, segmented control, íconos SVG
  inline sin emoji — misma estética validada en otros proyectos del
  usuario): **Mi estudio** (identidad + tarifa, con los multiplicadores
  manuales viejos plegados en "Avanzado"), **Estilos & tiempos** (el quiz,
  con tarjetas agrupadas por nivel y barra de progreso), **Cotizaciones**
  (ver sección propia más abajo), **Cuenta**.
- **Sesión persistida en `localStorage`** (`cotizador_sesion`: slug + token)
  — resuelve el límite que quedaba documentado de "se pierde al recargar".
  Al montar, si hay sesión guardada se intenta recuperar la config con ese
  token; si el JWT venció (401), se limpia y se muestra el login normal.
  F5 ya no desloguea.
- Las secciones "Estilos & tiempos" y "Cotizaciones" se mantienen siempre
  montadas (ocultas con `display:none` vía CSS) al cambiar de pestaña — para
  no perder el quiz en curso ni re-fetchear la lista de cotizaciones cada
  vez, mismo patrón que ya se usaba para no perder la sesión entre "Cliente"
  y "Tatuador" en `App.tsx`.

## Cotizaciones con código (2026-12-08)

El quiz calibra con datos reales, pero no había ningún loop de vuelta: el
tatuador nunca sabía si una cotización concreta terminó siendo acertada
frente al trabajo real. Cada cotización del cliente final ahora queda
guardada con un **código corto único** (6 caracteres, alfabeto sin
`0/O/1/I/L` para que se lea y se dicte sin ambigüedad — `generarCodigo` en
`server/src/pricing/cotizaciones.ts`), que el cliente ve junto al precio y
le muestra al tatuador al reservar el turno.

- `POST /tenants/:slug/quote` ahora persiste un snapshot de la cotización
  (estilo, zona, tamaño, variante, desglose completo) y devuelve el
  `codigo` junto al precio. El snapshot es un registro histórico: si el
  tatuador cambia su tarifa después, la cotización vieja no cambia
  retroactivamente.
- Panel del tatuador, sección **Cotizaciones**: buscador por código +
  lista filtrable (Todas / Sin revisar / Acertadas / Para ajustar). Cada
  tarjeta tiene una nota libre y dos botones de feedback ("Estuvo bien
  calculada" / "Hay que ajustar la calibración") que escriben
  `estadoFeedback` (`sin_revisar` | `correcta` | `incorrecta`) +
  `comentarioTatuador`.
- Endpoints autenticados: `GET /tenants/:slug/cotizaciones` (lista,
  `?estado=` opcional), `GET /tenants/:slug/cotizaciones/:codigo` (búsqueda
  puntual), `PUT /tenants/:slug/cotizaciones/:codigo` (feedback). Un tenant
  no puede ver cotizaciones de otro: `requireAuthDeTenant` ya rechaza
  (401) un token emitido para otro slug antes de llegar a la lógica de
  búsqueda.
- Pensado como el insumo real para cerrar el loop de calibración: con
  suficientes cotizaciones marcadas, el tatuador (o el asistente en su
  nombre) puede ajustar los minutos calibrados del quiz con datos de
  trabajos reales, no solo con la estimación inicial.
- 15/15 tests (3 nuevos de `generarCodigo`: largo, alfabeto, no-colisión en
  500 tiradas). Verificado contra la DB real (Postgres, no mocks) vía API
  directa: cotizar → código → buscarlo → listar → filtrar por estado →
  dejar feedback → el filtro lo refleja; y verificado en navegador real con
  Playwright (instalado/desinstalado temporal, mismo patrón de siempre): el
  cliente final ve el código en `QuoteForm.tsx`, y en el panel la búsqueda
  por código, el botón de feedback y el filtro "Para ajustar" funcionan de
  punta a punta sin errores de consola.

## Vista 3D (mock v1 implementado, capa paramétrica de peso/altura sin iniciar)

Modelo humano 3D con peso y altura ajustables, sobre el que se superpone el
diseño elegido, es la visión completa. Lo implementado hasta ahora (ver
subsecciones abajo) es un v1 de validación barata: un solo cuerpo fijo
(exportado de MakeHuman) + drag/rotate/scale del diseño, sin peso/altura
ajustable todavía — esa capa paramétrica queda pendiente de si el v1
engancha con tatuadores reales (ver Próximos pasos).

**Stack técnico recomendado** (ver investigación completa más abajo):

- **MakeHuman** para el body base — gratis, export CC0, uso comercial libre,
  sliders nativos de peso/altura/musculatura.
- Export a **glTF/GLB** con solo 2-3 morph targets activos (peso, altura,
  opcionalmente musculatura).
- **React Three Fiber** (wrapper de Three.js) para el render en la web.
- **`@react-three/drei` Decal** para pegar el diseño sobre la piel — el
  usuario arrastra/rota/escala una "caja proyectora" y la imagen se adapta a
  la superficie que toca.

Se descartó Ready Player Me (sin slider continuo de peso/altura hoy, solo 4
presets) y SMPL-X quedó como alternativa más realista pero con fricción de
licencia comercial.

**Limitación conocida, sin solución perfecta**: el decal se distorsiona en
curvas fuertes del cuerpo (antebrazo, pantorrilla). Tolerable para una
preview, no serviría para manufactura.

**Esfuerzo estimado**: un v1 funcional (1 cuerpo con 2-3 morph targets +
decal en 2-3 zonas) es viable en 2-4 semanas para un dev con algo de 3D.
Pulir (piel realista, sin distorsión en toda curva, múltiples tonos de piel,
performance mobile fina) escala a meses.

**Validación barata sugerida antes de invertir en peso/altura**: mock con
UN cuerpo fijo de MakeHuman + solo drag/rotate/scale del diseño sobre 2-3
zonas. Si engancha a tatuadores reales, recién ahí se justifica la capa
paramétrica.

### Mock v1 implementado (2026-09-24)

Primera versión: cuerpo armado con primitivas de Three.js (cápsulas +
esfera), sin depender todavía de MakeHuman, para validar la mecánica de
drag/rotate/scale antes de invertir en un modelo realista.

### Cuerpo real de MakeHuman integrado (2026-09-24)

Se instaló MakeHuman Community 1.2.0 (instalador oficial, portable, bajado
de `download.tuxfamily.org/makehuman`) y se exportó un cuerpo en formato
**Wavefront OBJ** (el único formato nativo de MakeHuman sin pasar por
Blender/plugins) — reemplaza las cápsulas del mock v1 por una malla humana
real (~14.400 caras, piel + ojos como materiales separados).

- Export copiado a `client/public/models/human-body.{obj,mtl}` +
  `client/public/models/textures/brown_eye.png`. Cargado con los
  `OBJLoader`/`MTLLoader` que ya trae el paquete `three`
  (`three/examples/jsm/loaders/`), sin dependencias nuevas.
- `client/src/preview3d/useHumanoidModel.ts`: hook que carga el OBJ+MTL,
  separa la malla de piel (material `DefaultSkin`, único target de
  drag/decal) de la de ojos (material `Eye_brown`, no interactiva), calcula
  el bounding box crudo y normaliza el modelo a 1.75 unidades de alto,
  centrado en el origen con los pies en `y=0`.
- **Cambio de arquitectura de zonas**: al ser ahora UNA sola malla continua
  (no 5 mallas separadas como en el mock v1), la zona ("torso"/"brazo"/
  "pierna") ya no se deriva de qué mesh se tocó, sino de la posición del
  punto de click normalizada contra el bounding box (`clasificarZona` en
  `types.ts`) — corte simple por altura relativa + distancia al eje central.
  Verificado en navegador real: torso, pierna y brazo clasifican bien.
- **Gotcha de escala del `Decal`**: la geometría del decal se calcula en el
  espacio local CRUDO del OBJ (donde el cuerpo mide ~19.5 unidades de alto,
  no las 1.75 normalizadas) — el valor de tamaño del slider (pensado en la
  escala normalizada) hay que dividirlo por `modelo.escala` antes de
  pasarlo a `<Decal scale={...}>`, si no el diseño queda invisible de tan
  chico.
- **El export viene en T-pose** (brazos extendidos horizontalmente — pose
  de rigging estándar, no una pose relajada) porque Wavefront OBJ no tiene
  huesos: lo que se exporta es la malla ya deformada, en la pose que se
  ve en la pantalla de MakeHuman al momento de exportar. Para una pose más
  natural (brazos a los costados), se puede volver a exportar aplicando una
  pose desde la pestaña Pose/Animate de MakeHuman antes de exportar — no
  hecho todavía, la clasificación de zona por X asume brazos separados del
  torso (como en T-pose) y habría que revisar el umbral si se cambia la
  pose.
- Probado en navegador real con Playwright (instalado y desinstalado
  temporalmente, mismo patrón de siempre): drag sobre torso, pierna y
  brazo, cada uno clasificó la zona correcta y el decal se proyectó bien
  sobre la curvatura real de la malla — mejor wrap que con las cápsulas del
  mock v1. Sin errores de consola propios.
- Sigue pendiente: sin peso/altura ajustable (deliberado, próxima fase si
  el mock engancha), sin reposar el modelo a una postura natural.

### Conectado al flujo real del cotizador (2026-09-24)

Dejó de ser una pestaña "Vista 3D (beta)" aparte en `App.tsx` — ahora vive
dentro de `QuoteForm.tsx` (la página del cliente), debajo del
formulario/resultado de precio, detrás de un toggle "Mostrar vista previa
3D" que la monta recién al abrirla (evita cargar Three.js + el modelo de
1.3MB en cada visita de quien solo quiere el precio). Es puramente una
ayuda visual — no afecta ni se conecta al cálculo.

### Diseño persistido en el navegador (2026-09-24)

El diseño subido (imagen + zona + posición + rotación + tamaño) se guarda en
`localStorage`, namespaced por tenant (`cotizador3d:<slug>`) —
`client/src/preview3d/persistencia.ts`. Alcance elegido a propósito por el
usuario: **solo local al navegador**, no viaja al servidor ni es
compartible entre dispositivos (no hay todavía concepto de "pedido"/turno
guardado en este proyecto — es puramente un cotizador, no un sistema de
reservas).

- La imagen se comprime a máx. 900px de lado y se guarda como PNG en base64
  (`comprimirImagenADataUrl`) — PNG y no JPEG para no perder transparencia
  en diseños tipo stencil/línea con fondo transparente, a costa de un
  payload más grande que JPEG (aceptable para una sola imagen dentro del
  límite de `localStorage`, ~5-10MB por origen).
- Botón "Quitar diseño" junto al aviso "Guardado en este navegador" —
  limpia el estado y el `localStorage`, y resetea el `<input type="file">`
  (que si no, sigue mostrando el nombre del archivo viejo aunque el estado
  ya esté vacío).
- Verificado en navegador real con Playwright: subir diseño → ubicarlo →
  mover sliders → reload de la página → todo se restaura igual (zona,
  posición, rotación, tamaño) → "Quitar diseño" → reload → no queda nada.

**Nota:** lo de arriba describe el mock v1 de 2026-09-24. Entre el
2026-10-08 y el 2026-10-22 el 3D avanzó bastante más sin que esta sección
se actualizara (ver `git log -- client/src/preview3d` para el detalle real):
cuerpo separado por género (`masculino`/`femenino`, GLB con shape keys de
FORMA — hombros, panza, busto, glúteos), control de cámara "plato
giratorio" con enfoque por zona (28 zonas, con lado izq/der en las
bilaterales), recorte a lazo del diseño, controles de transparencia/
nitidez/contraste del decal, y un render premium tipo maniquí de yeso
(estudio de luces, sombra de contacto, tone mapping ACES) que reemplazó el
fondo oscuro original.

### Partes del cuerpo rotables en vez de poses (2026-12-09)

Se había dejado la arquitectura lista para exportar POSES de cuerpo
completo como shape keys (`pose_<id>`), pero nunca se llegó a exportar
ninguna — el selector de pose en la UI quedaba mostrando "Todavía no hay
poses para este género". Al retomarlo, el usuario cortó la idea: **el
objetivo real no es posar el cuerpo de forma realista, es poder ver una
zona tatuada puntual desde distintos ángulos — para eso sirve la prueba de
estencil.** Posar el cuerpo entero no resuelve eso.

Se reemplazó por rotación independiente de brazos y piernas (torso + cuello
+ cabeza quedan fijos como referencia). Implementado puramente en
JavaScript sobre la malla ya existente — **sin tocar Blender ni exportar
nada nuevo**:

- `client/src/preview3d/partesCuerpo.ts`: para cada parte (`brazo_izq`,
  `brazo_der`, `pierna_izq`, `pierna_der`) precalcula, una sola vez al
  cargar el modelo, un **peso por vértice** (0..1, con una banda de
  transición ancha para que la rotación se desvanezca suave hacia el torso
  en vez de cortar en una costura dura) y un **pivote + eje** de rotación.
- El pivote/eje usan los puntos anatómicos YA validados de `POSICION_ZONA`
  (hombro→mano para brazos, cadera→pie para piernas) en vez de derivarlos
  de un centroide ponderado de los propios vértices — el primer intento
  (centroide) daba un eje mal alineado con el hueso real y **desgarraba la
  malla visiblemente** en el hombro a ángulos grandes; con los puntos
  anatómicos no hay desgarro verificado hasta ±60° por separado.
- La rotación es una torsión de Rodrigues alrededor del eje largo de la
  parte (`rotarAlrededorDeEje` en el mismo archivo), aplicada en
  `useHumanoidModel.ts` DESPUÉS de los morphs de forma, en el mismo paso
  donde ya se aplanaba la geometría — reusa el mismo batching por
  `requestAnimationFrame` que los sliders de forma.
- Rango de los sliders: **-45° a 45°** por parte. Se probó hasta ±60° por
  separado sin problema, pero combinar las 4 partes en direcciones opuestas
  al mismo tiempo (ambas piernas abriéndose/cruzándose a la vez) sí puede
  pellizcar la malla cerca de la ingle — caso de uso irreal (se rota UNA
  parte por vez para ver SU tatuaje), se acotó el rango para no exponerlo.
- No se persiste en `localStorage` todavía (a diferencia de la posición del
  decal) — es un control de "mientras lo estás mirando", no parte del
  diseño guardado.
- Verificado en navegador real con Playwright (instalado/desinstalado
  temporal, mismo patrón de siempre) en ambos géneros, sin errores de
  consola ni desgarros visibles en el rango final.

## Investigación de competencia

- **Cotizadores de precio genéricos ya existen**: Tattoo Studio Pro,
  TattoosCalculator, y sobre todo **Formts.com**, que ya cubre 6/10 de las
  variables (tamaño, zona con dificultad, estilo, técnica, nivel del
  artista, extras) y es personalizable por tatuador. El cotizador solo, sin
  diferenciación, no es un océano azul.
- **Preview 3D/AR revisadas**: Tattoo Preview 3D&AR, Tatship, Inkjin, Try
  Tattoo 3D, Tatspark, INKHUNTER. Ninguna combina modelo 3D paramétrico de
  peso/altura continuo + overlay de diseño + precio integrado — es el gap
  de mercado real.
- **Cómo cotizan hoy los tatuadores sin herramienta**: Instagram DM,
  WhatsApp, o forms de booking genéricos (Vagaro, Paperform) que piden
  zona/tamaño/referencias, pero el precio lo pone el artista a mano.
- **Modelo de negocio de mercado**: suscripción mensual por tenant/estudio
  (~$30-70/mes), no por artista individual (cobrar por artista genera
  quejas, ej. en Vagaro).
- **Referencia directa señalada por el usuario**:
  [diaveltattoo.com/calculadora-tattoos](https://www.diaveltattoo.com/calculadora-tattoos/) —
  cotizador simple de 4 campos (estilo, tamaño en cm, zona, blanco/negro o
  color) → botón "Calcular Precio" → resultado numérico. Sirve como piso de
  referencia del v1.

## Stack (decidido 2026-09-20)

- **Backend**: Node.js + Express + TypeScript.
- **Frontend**: React + Vite + TypeScript.
- **Hosting**: Render (Web Service pago para evitar el cold start de ~30-50s
  del free tier tras 15 min sin tráfico, + Postgres — atención a que el
  free tier de Postgres expira a los 90 días).

Se descartaron Python (sin ventaja real hoy; solo pesaría a favor si más
adelante se suma IA/ML) y Java/Spring Boot (más pesado, sin sinergia ahora
que el proyecto es standalone y no se integra a booking-saas). Razón
principal de Node/TS: la capa 3D de v2 corre en el navegador con React
Three Fiber (JS/TS) sí o sí — mismo ecosistema evita mantener dos lenguajes
y permite compartir la forma de `TenantPricingConfig`/`QuoteInput` entre
cliente y servidor sin duplicarla. Mismo patrón que ya se usó en
`ai-site-auditor` (server/ + client/).

## Base de datos (decidido 2026-09-20)

Postgres + Prisma. **Local y separado del Postgres de booking-saas**
(ese corre en `:5432`; este proyecto usa `:5433` vía `docker-compose.yml`
propio en la raíz).

- `server/prisma/schema.prisma` — un modelo `Tenant` con relaciones 1-N a
  `ZonaDificultad`, `Tecnica`, `CalidadProducto` y `Horario` (las listas del
  modelo "horas × tarifa" viejo — ver nota de SUPERADO más arriba, quedaron
  huérfanas sin migración destructiva) y a `EstiloTenant` → `TiempoEstiloZona`
  + `VarianteEstilo` → `TiempoVarianteZona` (el quiz de calibración vigente,
  ver esa sección) y a `Cotizacion` (snapshot + feedback de cada cotización
  con código, ver esa sección). `tarifaHoraria`/`minimoEstudio`/`cmPorHora`/
  `fijoPreparacion` viven como columnas planas en `Tenant` (un único valor
  por tenant, no una lista). Las zonas íntimas excluidas siguen hardcodeadas
  en código (`ZONAS_EXCLUIDAS`), no en la DB.
- `server/prisma/seed.ts` — crea un tenant `demo` con los mismos valores
  que antes vivían en `fixtures.ts`.
- **Nota de Prisma**: se usa la v6.19.3, no la v7 (última estable). Prisma
  7 cambió el `datasource url` del schema por un `prisma.config.ts` +
  adapter — para no sumar esa complejidad todavía, se pisó a 6.19.3. Esa
  versión (y las 7.x probadas) traen una vulnerabilidad conocida en
  `deepmerge-ts` (solo afecta al CLI de Prisma en dev, no al cliente en
  runtime) — se resuelve con un `overrides` en `package.json` forzando
  `deepmerge-ts@^8.0.2`.

## Cómo correrlo

```bash
# levantar el Postgres del proyecto (una sola vez / cuando lo necesites)
docker compose up -d

# terminal 1
cd server
npm install
cp .env.example .env          # si no existe ya
npx prisma migrate dev        # aplica el schema a la DB local
npx tsx prisma/seed.ts        # crea el tenant "demo"
npm run dev                   # http://localhost:4000

# terminal 2
cd client
npm install
npm run dev                   # http://localhost:5173

# tests del motor de precio (no tocan la DB, usan un fixture en memoria)
cd server
npx vitest run
```

## Deploy (Render + Neon, 2026-12-08)

Deployado para poder probarlo desde el celular/tablet sin estar en la PC:

- **Server/API**: `https://cotizador-tatuajes.onrender.com` (Render Web
  Service, plan free).
- **Client (sitio público)**: `https://cotizador-tatuajes-1.onrender.com`
  (Render Static Site, plan free — el nombre quedó con sufijo `-1` porque
  el servicio del server se creó primero y se llevó el nombre "limpio").
- **DB**: Neon, proyecto `capicotizador`, branch `production`.

**`render.yaml` existe en el repo pero NO es el mecanismo real de deploy
usado** — queda como documentación de los build/start commands correctos.
Se descartó el flujo de Blueprint (`New → Blueprint`) porque **Render pide
tarjeta de crédito apenas se usa esa feature**, aunque el blueprint no
declare ninguna base de datos propia de Render — no es un recurso en
particular el que la pide, es el Blueprint en sí. Crear los dos servicios
**uno por uno** (`New → Web Service` / `New → Static Site`) no pidió
tarjeta. Tampoco se usó el Postgres propio de Render para la DB por el
mismo motivo (ese sí la pide siempre, hasta creándolo suelto) — se usó
**Neon** en su lugar (free, sin tarjeta), mismo proveedor que ya usa
booking-saas (otro proyecto del usuario).

- **`DATABASE_URL`** (env var manual en el Web Service del server): el
  connection string **directo** de Neon (sin `-pooler` en el host). Se vio
  en la migración de booking-saas que el pooler de Neon (PgBouncer) puede
  no ver todavía tablas recién creadas por otra conexión justo después de
  correr DDL — y el start command de este server corre `prisma migrate
  deploy` (DDL) en cada arranque.
- **`JWT_SECRET`**: generado a mano (random, 32 bytes hex) al crear el
  servicio — no hay `generateValue` automático sin blueprint.
- **`CLIENT_URL`** (en el server) y **`VITE_API_URL`** (en el client) son
  env vars manuales que apuntan a las URLs reales de arriba. `VITE_API_URL`
  lo "hornea" Vite en el build — si se cambia, hay que volver a deployar el
  client, no alcanza con solo cambiar la env var.
- **Start command del server**: `npx prisma migrate deploy && npm start`
  (aplica migraciones pendientes solo — nunca `migrate dev`, que pide
  confirmación interactiva y no sirve en prod).
- **SMTP sin configurar a propósito**: "olvidé mi contraseña" no va a
  mandar mail hasta que se agreguen `SMTP_HOST`/`SMTP_PORT` reales. El
  resto del producto no depende del mail.
- **El seed y la calibración de `demo` se corrieron a mano una sola vez**
  después del primer deploy (no corren solos en cada deploy, a propósito):
  `npx tsx prisma/seed.ts` apuntando `DATABASE_URL` a Neon crea el tenant
  (password `demo1234`, igual que en dev), y después se calibraron 2
  estilos (`lettering`, `realismo`) vía API directa contra el server
  deployado para que el formulario público tuviera algo real para cotizar.
- Plan **free** en ambos lados: el server duerme a los 15 min sin tráfico
  (cold start ~30-50s al despertar) y Neon free tiene límite de cómputo
  mensual — esperable para esta prueba, no para mostrarlo a un cliente real
  (ver nota de "Stack" más arriba sobre el plan pago de Render).

## Estado actual

Esqueleto funcional de punta a punta con persistencia real (Postgres, no
mocks), probado en navegador real (Playwright) y contra la DB real vía API.

- `server/` — Express + TypeScript + Prisma/Postgres (15/15 tests Vitest,
  no tocan la DB real — fixtures en memoria para la fórmula pura y para
  `generarCodigo`).
  - **Cuenta del tenant**: `POST /register` (crea la cuenta, solo
    password ≥8 caracteres; la config se completa después ya autenticado),
    `POST /login` (devuelve JWT, vence a las 12h; error genérico para no
    enumerar slugs), `PUT /account` (cambiar email/password con sesión
    activa, pide la password actual), `POST /forgot-password` +
    `POST /reset-password` (token de un solo uso por mail, vía MailHog en
    dev — ver detalle más abajo).
  - **Config de precio**: `GET /tenants/:slug/options` (público, sin auth
    — nombres de estilos/zonas/variantes calibrados, nunca precios; lo
    que consume `QuoteForm.tsx`) vs. `GET`/`PUT /tenants/:slug/config`
    (autenticado, `TenantPricingConfig` completa — hoy solo alimenta los
    campos de Identidad/Tarifa y el "Avanzado" con los multiplicadores
    viejos de zona/técnica, que ya no cotizan público, ver nota de
    SUPERADO más arriba).
  - **Quiz de calibración**: `GET/PUT/DELETE /tenants/:slug/calibracion[/:estilo]`
    y `PUT/DELETE /tenants/:slug/calibracion/:estilo/variantes[/:varianteId]`
    (autenticados) — ver sección "Quiz de calibración por estilo".
  - **Cotizar**: `POST /tenants/:slug/quote` — sin auth (flujo del cliente
    final), recibe `QuoteInput` (`{ estilo, zona, tamanoCm, varianteId? }`),
    resuelve los minutos calibrados y calcula (`src/pricing/calculate.ts`),
    persiste un snapshot y devuelve `{ ...resultado, codigo }`.
  - **Cotizaciones con código**: `GET /tenants/:slug/cotizaciones[?estado=]`,
    `GET /tenants/:slug/cotizaciones/:codigo`, `PUT /tenants/:slug/cotizaciones/:codigo`
    (autenticados) — ver sección propia.
  - `requireAuthDeTenant` (`src/auth.ts`) exige `Authorization: Bearer <token>`
    emitido para el **mismo slug** de la ruta en todos los endpoints
    autenticados — un token de otro tenant da 401 antes de llegar a
    cualquier lógica de negocio. Contraseñas con bcrypt (`bcryptjs`, 10
    salt rounds), tokens firmados con `JWT_SECRET` (`.env.example`).
- `client/` — React + Vite + TypeScript, dos vistas (switch arriba de
  todo, sin router — `App.tsx`), **ambas siempre montadas** (ocultas con
  CSS vía clase `.vista-oculta`, nunca desmontadas) para no perder sesión
  ni progreso al cambiar de pestaña:
  - **Cliente** (`src/pricing/QuoteForm.tsx`) — tema claro editorial, hero
    con reveals, marquee de estilos. El cliente elige estilo → zona
    (filtrada a las que ese estilo tiene calibradas) → variante (si el
    estilo tiene alguna) → tamaño, calcula, y ve el precio **más el código
    de la cotización** para mostrarle al tatuador al reservar. Debajo, un
    toggle "Mostrar vista previa 3D" monta `src/preview3d/Preview3D.tsx`
    recién al abrirlo (ayuda visual, no afecta el precio).
  - **Tatuador** (`src/pricing/TenantConfigForm.tsx`) — panel con
    navegación por secciones (`panel-nav`, íconos SVG inline): **Mi
    estudio** (identidad + tarifa, multiplicadores viejos plegados en
    "Avanzado"), **Estilos & tiempos** (`QuizCalibracion.tsx` — el quiz,
    con tarjetas agrupadas por nivel), **Cotizaciones** (`Cotizaciones.tsx`
    — buscador por código + lista filtrable + feedback), **Cuenta** (email
    de recuperación, cambio de password). Flujo de entrada: slug → chequea
    contra `/options` si existe → login o alta → sesión persistida en
    `localStorage` (`cotizador_sesion`: slug + token) — F5 no desloguea;
    si el token venció (401 al recuperar la config), se limpia y vuelve al
    login normal.
  - Probado de punta a punta en navegador real con Playwright (instalado y
    desinstalado temporalmente, mismo patrón en cada pasada grande):
    registro/login/reset de password, calibración de un estilo con
    variantes y segundo tamaño, cotizar y ver el código, buscar ese código
    en el panel y dejarle feedback, sin errores de consola.

## Limpieza de legacy + bugs de UI (2026-12-09)

El usuario reportó varios problemas de claridad en el panel del tatuador (confusión con
`cm por hora`, "dificultad del cuerpo", "técnicas" sin saber qué número usar) y un bug de
renderizado ("me pide mir y min"). Investigando a fondo:

- **El bloque "Avanzado" (`cmPorHora` + `dificultadPorZona` + `tecnicas`, en "Mi estudio")
  era 100% legacy muerto** desde el refactor "motor conectado al quiz" (2026-12-03):
  `calculate.ts` solo lee `tarifaHoraria`/`minimoEstudio`/`fijoPreparacion`, nunca esos tres
  campos — pero la UI seguía mostrándolos como obligatorios y con el texto "alimentan el
  motor viejo" (falso). Esa confusión no era de wording, era UI mostrando un sistema
  muerto. **Se retiró entero**: tipo `TenantPricingConfig` simplificado (sin esos 3
  campos), `validateConfig.ts` ya no los exige, `tenantConfig.ts` ya no los lee/escribe,
  `server/src/pricing/fixtures.ts` (huérfano, cero importadores) y
  `client/.../fixtures.ts`'s `PLANTILLA_ESTANDAR` borrados. Sin migración destructiva de
  DB — las columnas/tablas (`cmPorHora`, `ZonaDificultad`, `Tecnica`) quedan huérfanas,
  mismo criterio que `CalidadProducto`/`Horario`.
- **Bug real de renderizado encontrado y confirmado con zoom en Playwright**: los inputs
  angostos de minutos/segundo-tamaño en el quiz (`.quiz-zona__input input` 72px,
  `.quiz-zona__extra input` 56px) heredaban el padding pensado para inputs anchos
  (`.tenant-config input { padding: 0.75rem 1rem }`) — en una caja de 56-72px eso no deja
  lugar para el placeholder, que se veía literalmente recortado: "min" se leía "mir" y
  "cm" se leía apenas "c". Arreglado con padding propio más chico + ocultando las flechitas
  nativas del `<input type="number">` (que también comían ancho). Esto explicaba de raíz
  la confusión de "no se explica cuánto es el tamaño que dice" en el punto 5 del usuario.
- **"Elegir técnicas dentro de cada estilo" (no por defecto) ya existía** —
  `QuizCalibracion.tsx` tiene un checkbox grid propio por estilo, sin relación con el
  sistema legacy recién retirado. Probablemente la confusión era justamente por tener DOS
  sistemas de técnicas a la vez (el legacy plano + este por estilo); con uno solo debería
  quedar claro.
- **Botón "Enviar cotización al tatuador"** agregado en el resultado del cliente
  (`QuoteForm.tsx`): usa `navigator.share` (deja elegir WhatsApp/SMS/lo que sea en el
  celular) con fallback a copiar al portapapeles si el navegador no soporta Web Share —
  sin agregar backend ni pedir el teléfono del tatuador. Mensaje incluye estudio, estilo,
  zona, tamaño, precio y código.

Verificado con Playwright (instalado/desinstalado temporal, mismo patrón de siempre):
flujo completo de registro → guardar "Mi estudio" sin el bloque Avanzado → calibrar un
estilo con el placeholder "min"/"cm" legible → cotizar y copiar el mensaje al portapapeles,
sin errores de consola. Tests del server y typecheck de ambos paquetes en verde.

## Próximos pasos

1. ~~Autenticación/cuentas por tenant~~, ~~recuperación/cambio de
   password~~, ~~mock + conexión del 3D al flujo real~~, ~~persistir el
   diseño subido~~, ~~motor de precio grounded en tiempo real (horas ×
   tarifa)~~, ~~quiz de calibración por estilo~~, ~~motor conectado al
   quiz~~, ~~cotizaciones con código~~ — todos resueltos, ver las secciones
   correspondientes arriba.
2. ~~Limpiar 3 calibraciones de prueba de `lusitattoo`~~ — resuelto solo:
   el tenant `lusitattoo` no sobrevivió al crash de Docker Desktop del
   2026-12-02 (se perdió el volumen entero de Postgres local) y nunca se
   recreó, ni local ni en producción (confirmado 404 en
   `/tenants/lusitattoo/options`). No queda nada que borrar.
3. ~~Confirmar japonés y acuarela~~ — resuelto (2026-12-09): ninguno de
   los dos vuelve como estilo propio. Japonés sigue fundido dentro de
   tradicional/neotradicional; acuarela queda afuera. Se sacaron también
   del template legacy `PLANTILLA_ESTANDAR`/`EJEMPLO_CONFIG`/`seed.ts`
   (no afectaban el precio real desde el motor conectado al quiz, pero
   quedaban como ruido en la semilla de técnicas).
4. **Interpolar zonas no preguntadas por nivel de dolor**: el quiz solo
   pregunta 10 de las 28 zonas (`QUIZ_ZONAS`); queda pendiente derivar las
   18 restantes por cercanía de dolor a las ya calibradas (`DOLOR_POR_ZONA`
   ya existe, falta la lógica de interpolación) en vez de dejarlas sin
   cotizar hasta que el tatuador las calibre a mano.
5. **Reemplazar los números estándar de `lusitattoo` por sus datos
   reales** — hoy tiene el quiz calibrado con tiempos de ejemplo, no los
   suyos; requiere que ella (o el usuario en su nombre) responda el quiz
   de verdad.
6. **Validar el v1 completo con LusiTattoo en uso real** (quiz + motor
   conectado + código de cotización + vista 3D embebida) — recién con esa
   señal decidir si se invierte en: la capa paramétrica de peso/altura del
   3D, reposar el modelo 3D (hoy en T-pose), persistencia del diseño 3D del
   lado del servidor con link compartible, o usar el feedback de
   "cotizaciones con código" para ajustar la calibración con datos reales
   de trabajos terminados.
7. **Limpiar las tablas huérfanas** (`ZonaDificultad`, `Tecnica`,
   `CalidadProducto`, `Horario`) si el modelo basado en quiz termina de
   consolidarse y nadie las necesita como fallback — hoy se dejaron
   deliberadamente sin tocar (ver notas de SUPERADO arriba).
