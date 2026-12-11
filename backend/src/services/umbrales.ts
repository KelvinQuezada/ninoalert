/**
 * Umbrales del motor de riesgos. Se mantienen en un módulo independiente para
 * que el servicio de predicción pueda reutilizarlos sin crear dependencias
 * circulares con risk.service.ts.
 */
export interface Umbrales {
  lluvia_1h: [number, number, number];
  lluvia_24h: [number, number, number];
  nivel_rio: [number, number, number];
  humedad: [number, number, number];
  tendencia_nivel: [number, number, number];
}

export const UMBRALES_POR_DEFECTO: Umbrales = {
  lluvia_1h: [5, 15, 30],
  lluvia_24h: [30, 70, 120],
  nivel_rio: [80, 160, 240],
  humedad: [55, 70, 85],
  tendencia_nivel: [5, 15, 30],
};

export function normalizarUmbrales(entrada: unknown): Umbrales {
  const base: Umbrales = { ...UMBRALES_POR_DEFECTO };
  if (!entrada || typeof entrada !== 'object') return base;
  const obj = entrada as Record<string, unknown>;
  (Object.keys(base) as (keyof Umbrales)[]).forEach((clave) => {
    const valor = obj[clave];
    if (
      Array.isArray(valor) &&
      valor.length === 3 &&
      valor.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0) &&
      valor[0] <= valor[1] &&
      valor[1] <= valor[2]
    ) {
      base[clave] = [valor[0], valor[1], valor[2]];
    }
  });
  return base;
}
