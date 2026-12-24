import { describe, expect, it } from "vitest";
import { calcularCotizacion, type ParametrosTenant, type TiempoCalibrado } from "./calculate.js";
import type { QuoteInput } from "./types.js";

// Tenant de ejemplo grounded en la investigación de mercado del README:
// tarifa horaria ~$25.000 ARS/h, mínimo de estudio ~$15.000.
const tenant: ParametrosTenant = {
  tarifaHoraria: 25000,
  minimoEstudio: 15000,
  fijoPreparacion: 5000,
};

// Lettering calibrado en antebrazo: 30 min a 10cm (sin segundo tamaño) y
// en costillas: 30 min a 10cm + 60 min a 20cm (con segundo tamaño, para
// probar la escala derivada).
const tiempos: TiempoCalibrado[] = [
  { zona: "antebrazo", minutos: 30, tamanoCm: 10 },
  { zona: "costillas", minutos: 30, tamanoCm: 10 },
  { zona: "costillas", minutos: 60, tamanoCm: 20 },
  { zona: "espalda_media", minutos: 30, tamanoCm: 10, origen: "estimado" },
];

const baseInput: QuoteInput = {
  estilo: "lettering",
  zona: "antebrazo",
  tamanoCm: 10,
};

describe("calcularCotizacion", () => {
  it("calcula el caso base: horas × tarifa + fijo de preparación", () => {
    const resultado = calcularCotizacion(tenant, tiempos, baseInput);
    // 30 min a 10cm, sin segundo tamaño -> 0.5h -> 0.5*25000 + 5000 = 17500
    expect(resultado.desglose.horasEstimadas).toBe(0.5);
    expect(resultado.desglose.costoTiempo).toBe(12500);
    expect(resultado.desglose.fijoPreparacion).toBe(5000);
    expect(resultado.precioEstimado).toBe(17500);
    expect(resultado.desglose.escalaDerivada).toBe(false);
    expect(resultado.desglose.origen).toBe("medido");
  });

  it("reporta origen medido por default cuando el punto no trae origen explícito", () => {
    const resultado = calcularCotizacion(tenant, tiempos, baseInput);
    expect(resultado.desglose.origen).toBe("medido");
  });

  it("reporta origen estimado cuando el punto calibrado base viene de una comparación", () => {
    const resultado = calcularCotizacion(tenant, tiempos, { ...baseInput, zona: "espalda_media" });
    expect(resultado.desglose.origen).toBe("estimado");
  });

  it("sin segundo tamaño, escala lineal (neutra) con el tamaño pedido", () => {
    const resultado = calcularCotizacion(tenant, tiempos, { ...baseInput, tamanoCm: 20 });
    // 30 min a 10cm, exponente 1 (lineal) -> 60 min a 20cm -> 1h -> 1*25000+5000=30000
    expect(resultado.desglose.horasEstimadas).toBe(1);
    expect(resultado.precioEstimado).toBe(30000);
    expect(resultado.desglose.escalaDerivada).toBe(false);
  });

  it("con segundo tamaño calibrado, deriva el exponente real del tatuador", () => {
    const resultado = calcularCotizacion(tenant, tiempos, {
      ...baseInput,
      zona: "costillas",
      tamanoCm: 20,
    });
    // 30min@10cm y 60min@20cm -> exponente 1 (coincide en este ejemplo), pero
    // viene marcado como derivado de datos reales, no asumido.
    expect(resultado.desglose.horasEstimadas).toBe(1);
    expect(resultado.desglose.escalaDerivada).toBe(true);
  });

  it("redondea las horas estimadas hacia arriba en pasos de media hora", () => {
    const resultado = calcularCotizacion(tenant, tiempos, { ...baseInput, tamanoCm: 15 });
    // 30min a 10cm, lineal -> 45min a 15cm -> 0.75h -> redondea a 1h -> 1*25000+5000=30000
    expect(resultado.desglose.horasEstimadas).toBe(1);
    expect(resultado.precioEstimado).toBe(30000);
  });

  it("aplica el mínimo de estudio como piso duro cuando el trabajo es muy chico", () => {
    const resultado = calcularCotizacion(tenant, tiempos, { ...baseInput, tamanoCm: 2 });
    // 30min a 10cm, lineal -> 6min a 2cm -> redondea a 0.5h -> 0.5*25000+5000=17500 > mínimo
    expect(resultado.desglose.aplicoMinimo).toBe(false);
    expect(resultado.precioEstimado).toBe(17500);
  });

  it("el mínimo de estudio nunca deja que el precio quede por debajo", () => {
    const tenantBarato: ParametrosTenant = { ...tenant, tarifaHoraria: 1000, fijoPreparacion: 0 };
    const resultado = calcularCotizacion(tenantBarato, tiempos, { ...baseInput, tamanoCm: 2 });
    // subtotal = 0.5h * 1000 + 0 = 500, pero el mínimo (15000) manda.
    expect(resultado.desglose.aplicoMinimo).toBe(true);
    expect(resultado.precioEstimado).toBe(15000);
  });

  it("rechaza zonas íntimas excluidas", () => {
    expect(() => calcularCotizacion(tenant, tiempos, { ...baseInput, zona: "pene" })).toThrow(
      /no está permitida/,
    );
  });

  it("rechaza una zona sin calibración", () => {
    expect(() => calcularCotizacion(tenant, tiempos, { ...baseInput, zona: "oreja" })).toThrow(
      /No hay calibración/,
    );
  });
});
