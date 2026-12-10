import type { TenantPricingConfig } from "./types.js";

function requiereNumeroNoNegativo(campo: string, valor: unknown) {
  if (typeof valor !== "number" || Number.isNaN(valor) || valor < 0) {
    throw new Error(`"${campo}" tiene que ser un número mayor o igual a 0.`);
  }
}

function requiereNumeroPositivo(campo: string, valor: unknown) {
  if (typeof valor !== "number" || Number.isNaN(valor) || valor <= 0) {
    throw new Error(`"${campo}" tiene que ser un número mayor a 0.`);
  }
}

function requiereTextoNoVacio(campo: string, valor: unknown) {
  if (typeof valor !== "string" || valor.trim().length === 0) {
    throw new Error(`"${campo}" no puede estar vacío.`);
  }
}

/** Tira un Error con mensaje legible en español ante el primer problema encontrado. */
export function validarConfigTenant(config: TenantPricingConfig) {
  requiereTextoNoVacio("nombre", config.nombre);
  requiereTextoNoVacio("moneda", config.moneda);

  requiereNumeroPositivo("tarifaHoraria", config.tarifaHoraria);
  requiereNumeroNoNegativo("minimoEstudio", config.minimoEstudio);
  requiereNumeroNoNegativo("fijoPreparacion", config.fijoPreparacion);
}
