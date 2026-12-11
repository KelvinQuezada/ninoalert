import type { NivelRiesgo } from '../types';

export const NIVELES: NivelRiesgo[] = ['VERDE', 'AMARILLO', 'NARANJA', 'ROJO'];

export const RIESGO_COLOR: Record<NivelRiesgo, string> = {
  VERDE: '#16A34A',
  AMARILLO: '#EAB308',
  NARANJA: '#F97316',
  ROJO: '#DC2626',
};

export const RIESGO_BG: Record<NivelRiesgo, string> = {
  VERDE: 'rgba(22, 163, 74, 0.12)',
  AMARILLO: 'rgba(234, 179, 8, 0.16)',
  NARANJA: 'rgba(249, 115, 22, 0.14)',
  ROJO: 'rgba(220, 38, 38, 0.12)',
};

export const RIESGO_LABEL: Record<NivelRiesgo, string> = {
  VERDE: 'Riesgo bajo',
  AMARILLO: 'Precaución',
  NARANJA: 'Riesgo alto',
  ROJO: 'Riesgo crítico',
};

export const RIESGO_TEXTO: Record<NivelRiesgo, string> = {
  VERDE: '#0F7A3D',
  AMARILLO: '#8A6200',
  NARANJA: '#B44A0B',
  ROJO: '#B91C1C',
};

export function ordenRiesgo(nivel: NivelRiesgo): number {
  return NIVELES.indexOf(nivel);
}

export function fechaHora(valor?: string | null): string {
  if (!valor) return '—';
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(valor));
}

export function fechaCorta(valor?: string | null): string {
  if (!valor) return '—';
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: 'short',
  }).format(new Date(valor));
}

export function horaCorta(valor?: string | null): string {
  if (!valor) return '—';
  return new Intl.DateTimeFormat('es-EC', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(valor));
}

export function numero(valor: number | null | undefined, decimales = 1): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return '—';
  return valor.toLocaleString('es-EC', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  });
}

export function claseRiesgo(nivel: NivelRiesgo): string {
  return `riesgo-${nivel.toLowerCase()}`;
}

export const TIPOS_SENSOR: Record<string, string> = {
  LLUVIA: 'Lluvia',
  NIVEL_AGUA: 'Nivel de agua',
  HUMEDAD_SUELO: 'Humedad del suelo',
  TEMPERATURA: 'Temperatura',
  MULTISENSOR: 'Multisensor',
};

export const TIPOS_REPORTE: Record<string, string> = {
  INUNDACION: 'Inundación',
  DESBORDAMIENTO: 'Desbordamiento de río',
  DESLIZAMIENTO: 'Deslizamiento',
  CALLE_BLOQUEADA: 'Calle bloqueada',
  OTRO: 'Otro evento',
};

export const UMBRALES_LABEL: Record<string, { etiqueta: string; unidad: string }> = {
  lluvia_1h: { etiqueta: 'Lluvia última hora', unidad: 'mm' },
  lluvia_24h: { etiqueta: 'Lluvia acumulada 24 h', unidad: 'mm' },
  nivel_rio: { etiqueta: 'Nivel del río', unidad: 'cm' },
  humedad: { etiqueta: 'Humedad del suelo', unidad: '%' },
  tendencia_nivel: { etiqueta: 'Tendencia del río', unidad: 'cm/h' },
};
