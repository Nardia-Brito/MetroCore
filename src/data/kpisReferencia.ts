// Ficha «KPIs administrativos por empresa» del equipo: nombres, metas y decisiones de cada indicador.
// Versión pública: los valores reales que el equipo calculó con datos del Metro de Quito no se publican.
// La app recalcula cada KPI con los datos que se importen (ver utils/kpis.ts). Las metas son una propuesta.
// La ficha no define límites ±6σ: MetroCore los calcula con los datos cargados (ver utils/kpis.ts).

/** Ventana de datos de la ficha: con ella la app reproduce sus valores (C2–C9). */
export const PERIODO_FICHA = { desde: '2026-10-07', hasta: '2026-11-03', texto: 'corte de la ficha · 7 oct – 3 nov 2026' };

export const FUENTE_REFERENCIA =
  'Ficha «KPIs administrativos por empresa» del equipo (valores reales no publicados)';

export interface KpiReferencia {
  id: string;
  nombre: string;
  meta: string;
  valores: Partial<Record<'CAF' | 'ALSTOM' | 'CFMQ' | 'METRO', string>>;
  decision: string;
}

/** Indicador principal (se calcula una sola vez para todo el Metro). */
export const KPI_PRINCIPAL: KpiReferencia = {
  id: 'RAM', nombre: 'Disponibilidad RAM del Metro (EN 50126)', meta: '99 % (verde ≥ 99 · amarillo 98–99 · rojo < 98)',
  valores: { METRO: 'No publicado' }, decision: 'Bajar el MTTR acerca la disponibilidad a la meta',
};

/** 9 KPIs comunes: comparan a las tres empresas lado a lado. */
export const KPIS_COMUNES: KpiReferencia[] = [
  { id: 'C1', nombre: 'Cumplimiento del plan preventivo', meta: '95 %', valores: { CAF: 'Sin dato', ALSTOM: 'Sin dato', CFMQ: 'Sin dato' }, decision: 'Qué empresa necesita un plan de recuperación del preventivo' },
  { id: 'C2', nombre: 'Fallas resueltas a tiempo', meta: '90 %', valores: { CAF: 'No publicado', ALSTOM: 'No publicado', CFMQ: 'No publicado' }, decision: 'A qué empresa exigir más personal o guardias' },
  { id: 'C3', nombre: 'Tiempo de atención, mediana', meta: 'ALTA 4 h', valores: { CAF: 'No publicado', ALSTOM: 'No publicado', CFMQ: 'No publicado' }, decision: 'Informe gerencial de tiempos' },
  { id: 'C4', nombre: 'Avisos abiertos y su antigüedad', meta: '0 ALTA abiertos > 24 h', valores: { CAF: 'No publicado', ALSTOM: 'No publicado', CFMQ: 'No publicado' }, decision: 'Dónde se acumula trabajo sin resolver' },
  { id: 'C5', nombre: 'Reincidencia a 7 días', meta: '10 %', valores: { CAF: 'No publicado', ALSTOM: 'No publicado', CFMQ: 'No publicado' }, decision: 'Pedir análisis de causa raíz' },
  { id: 'C6', nombre: 'Concentración en activos recurrentes', meta: 'Bajar mes a mes', valores: { CAF: 'No publicado', ALSTOM: 'No publicado', CFMQ: 'No publicado' }, decision: 'Qué activos escalar a revisión profunda o reemplazo' },
  { id: 'C7', nombre: 'Fallas que afectan la operación', meta: 'Bajar mes a mes', valores: { CAF: 'Sin dato', ALSTOM: 'Sin dato', CFMQ: 'Sin dato' }, decision: 'Qué fallas pesan en el servicio al usuario' },
  { id: 'C8', nombre: 'No conformidades', meta: '5 %', valores: { CAF: 'Sin dato', ALSTOM: 'Sin dato', CFMQ: 'Sin dato' }, decision: 'Calidad del trabajo que entrega cada empresa' },
  { id: 'C9', nombre: 'Calidad del registro', meta: '95 %', valores: { CAF: 'No publicado', ALSTOM: 'No publicado', CFMQ: 'No publicado' }, decision: 'Qué empresa debe corregir cómo reporta' },
];

/** 16 KPIs propios de cada empresa. */
export const KPIS_EMPRESA: Record<'CAF' | 'ALSTOM' | 'CFMQ', KpiReferencia[]> = {
  CAF: [
    { id: 'CAF-K1', nombre: 'Fallas por tren', meta: 'Ningún tren con más de 10 avisos al mes', valores: { CAF: 'No publicado' }, decision: 'Qué tren retirar para revisión completa' },
    { id: 'CAF-K2', nombre: 'Kilómetros medios entre fallas (MKBF)', meta: 'Subir trimestre a trimestre', valores: { CAF: 'Sin dato' }, decision: 'Comparar la confiabilidad de cada tren' },
    { id: 'CAF-K3', nombre: 'Revisiones dentro de su ventana', meta: '100 %', valores: { CAF: 'Sin dato' }, decision: 'Si CAF está estirando los ciclos de mantenimiento' },
    { id: 'CAF-K4', nombre: 'Elementos faltantes o rotos', meta: 'Bajar mes a mes', valores: { CAF: 'No publicado' }, decision: 'Reforzar control de piezas y seguridad en cocheras' },
    { id: 'CAF-K5', nombre: 'Trenes retirados por correctivo', meta: 'Bajar mes a mes', valores: { CAF: 'Sin dato' }, decision: 'Impacto de las fallas en la flota disponible' },
  ],
  ALSTOM: [
    { id: 'ALS-K1', nombre: 'Fallas del ATC embarcado por tren', meta: 'Ningún tren con más de 10 al mes', valores: { ALSTOM: 'No publicado' }, decision: 'Pedir revisión o cambio de equipos de esos trenes' },
    { id: 'ALS-K2', nombre: 'Fallas de señalización en vía resueltas en 36 h', meta: '90 %', valores: { ALSTOM: 'No publicado' }, decision: 'Exigir que se atiendan primero (afectan toda la línea)' },
    { id: 'ALS-K3', nombre: 'Cobertura trimestral de activos de vía', meta: '100 % cada trimestre', valores: { ALSTOM: 'Sin dato' }, decision: 'Detectar a tiempo equipos de vía sin revisar' },
    { id: 'ALS-K4', nombre: 'Trabajos en vía reprogramados por el PCC', meta: '5 %', valores: { ALSTOM: 'Sin dato' }, decision: 'Separar atrasos de ALSTOM y de coordinación con operación' },
  ],
  CFMQ: [
    { id: 'CFMQ-K1', nombre: 'Fallas ALTA resueltas en 4 h, por subsistema', meta: '90 %', valores: { CFMQ: 'No publicado' }, decision: 'Qué subsistema necesita refuerzo' },
    { id: 'CFMQ-K2', nombre: 'Horas fuera de servicio de ascensores', meta: 'Bajar mes a mes', valores: { CFMQ: 'No publicado' }, decision: 'Qué ascensor reparar a fondo o reemplazar' },
    { id: 'CFMQ-K3', nombre: 'Horas fuera de servicio de escaleras mecánicas', meta: 'Bajar mes a mes', valores: { CFMQ: 'No publicado' }, decision: 'Flujo de pasajeros en horas pico' },
    { id: 'CFMQ-K4', nombre: 'Avisos abiertos de infraestructura', meta: '10 %', valores: { CFMQ: 'No publicado' }, decision: 'Priorizar el atraso en túnel y vía' },
    { id: 'CFMQ-K5', nombre: 'Fallas de bombas fecales', meta: 'Ninguna bomba con 3 o más al mes', valores: { CFMQ: 'No publicado' }, decision: 'Cambiar las bombas que fallan una y otra vez' },
    { id: 'CFMQ-K6', nombre: 'Fallas de bombas pluviales', meta: 'Ningún pozo con 3 o más al mes', valores: { CFMQ: 'No publicado' }, decision: 'Prevenir inundaciones en túnel y vía' },
    { id: 'CFMQ-K7', nombre: 'Cumplimiento del plan de PCI', meta: '100 %', valores: { CFMQ: 'Sin dato' }, decision: 'Seguridad de usuarios' },
  ],
};
