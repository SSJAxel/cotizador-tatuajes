import { describe, expect, it } from "vitest";
import { ESTADOS_FEEDBACK, generarCodigo } from "./cotizaciones.js";

describe("generarCodigo", () => {
  it("genera códigos de 6 caracteres", () => {
    expect(generarCodigo()).toHaveLength(6);
  });

  it("solo usa el alfabeto sin 0/O/1/I/L (para que se lean/dicten sin ambigüedad)", () => {
    for (let i = 0; i < 200; i++) {
      expect(generarCodigo()).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
    }
  });

  it("no repite el mismo código en tiradas sucesivas (sanity check de aleatoriedad)", () => {
    const codigos = new Set(Array.from({ length: 500 }, generarCodigo));
    // Con un alfabeto de 32 símbolos y 6 posiciones hay ~1e9 combinaciones:
    // 500 tiradas casi seguro no colisionan nunca.
    expect(codigos.size).toBe(500);
  });
});

describe("ESTADOS_FEEDBACK", () => {
  it("incluye sin_revisar como estado inicial", () => {
    expect(ESTADOS_FEEDBACK).toContain("sin_revisar");
    expect(ESTADOS_FEEDBACK).toContain("correcta");
    expect(ESTADOS_FEEDBACK).toContain("incorrecta");
  });
});
