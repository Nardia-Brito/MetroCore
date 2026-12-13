// Formato numérico de la terminal de KPIs: español de Ecuador, coma decimal (97,2 %), fechas como 13-oct.
import type { DefKpi, Unidad } from '../../kpis/catalogo';
import type { Estado } from '../../kpis/series';

const nf = (dec: number) => new Intl.NumberFormat('es-EC', { minimumFractionDigits: dec, maximumFractionDigits: dec });
const N0 = nf(0);
const N1 = nf(1);
const N2 = nf(2);

export const decimales = (u: Unidad) => (u === 'n' || u === 'USD' ? 0 : 1);
export const numero = (v: number, dec = 1) => (dec === 0 ? N0 : dec === 2 ? N2 : N1).format(v);

/** «97,2 %» · «435 h» · «210» · «$1.250» */
export function valorConUnidad(v: number | null | undefined, u: Unidad): string {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  if (u === 'USD') return `$${N0.format(v)}`;
  if (u === 'n') return N0.format(v);
  if (u === 'h' && Number.isInteger(v)) return `${N0.format(v)} h`;
  return `${N1.format(v)} ${u}`;
}

/** Valor del encabezado: en BC es el Retorno (ahorro / costo preventivo). */
export const valorPrincipal = (def: DefKpi, v: number | null) => (def.codigo === 'BC' ? (v === null ? '—' : `${N2.format(v)}×`) : valorConUnidad(v, def.unidad));

/** Variación absoluta: pp si el KPI es un %, horas o unidades si no. */
export function variacion(delta: number, u: Unidad): string {
  const s = delta > 0 ? '+' : delta < 0 ? '−' : '';
  const a = Math.abs(delta);
  if (u === '%') return `${s}${N1.format(a)} pp`;
  if (u === 'h') return `${s}${N1.format(a)} h`;
  if (u === 'USD') return `${s}$${N0.format(a)}`;
  return `${s}${N0.format(a)}`;
}
export const porcentaje = (p: number | null, dec = 2) => (p === null ? '—' : `${p > 0 ? '+' : p < 0 ? '−' : ''}${(dec === 1 ? N1 : N2).format(Math.abs(p))} %`);
export const flecha = (d: number) => (d > 0 ? '▲' : d < 0 ? '▼' : '■');
/** Clase de color según lo que es bueno para el KPI (sentido −1: bajar es verde). */
export const tonoCambio = (d: number, sentido: 1 | -1) => (d === 0 ? 'tk-gris' : d * sentido > 0 ? 'tk-verde' : 'tk-rojo');

export const TEXTO_ESTADO: Record<Estado, string> = { verde: 'Cumple', amarillo: 'Cerca', rojo: 'Fuera de meta', gris: 'Sin meta' };
export const CLASE_ESTADO: Record<Estado, string> = { verde: 'tk-verde', amarillo: 'tk-ambar', rojo: 'tk-rojo', gris: 'tk-gris' };
export const PUNTO_ESTADO: Record<Estado, string> = { verde: '#15803d', amarillo: '#b45309', rojo: '#b91c1c', gris: '#94a3b8' };
