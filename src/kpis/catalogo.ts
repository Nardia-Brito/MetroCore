// Catálogo de KPIs de la terminal: código, categoría, unidad, meta, sentido y fuente.
// Los valores salen de las funciones que la app ya usa (calcularKpis, indiceEficiencia, analizarCostoBeneficio);
// aquí solo se describen para agruparlos, colorearlos y dibujarlos.

export type CodigoKpi = 'RAM' | 'MTBF' | 'MTTR' | 'C1' | 'C2' | 'C8' | 'C3' | 'C4' | 'C5' | 'C6' | 'C9' | 'EF' | 'BC';
export type Categoria = 'ram' | 'cumplimiento' | 'tiempos' | 'calidad' | 'eficiencia';
export type Unidad = '%' | 'h' | 'n' | 'USD';

export interface DefKpi {
  codigo: CodigoKpi;
  nombre: string;
  categoria: Categoria;
  unidad: Unidad;
  /** Meta numérica para la línea del gráfico y el estado; null = sin meta numérica (C6: «bajar mes a mes»). */
  meta: number | null;
  metaTexto: string;
  /** Línea de alerta ámbar (solo RAM: 98 %). */
  metaAmbar?: number;
  /** 1 = subir es bueno · −1 = bajar es bueno. */
  sentido: 1 | -1;
  /** avisos = avisos reales del Metro · app = historial de MetroCore (escenario simulado en la demo). */
  fuente: 'avisos' | 'app';
  frecuencia: 'dia' | 'semana' | 'mes';
  formula: string;
  /** false = no se superpone en «Comparar» (Ahorro mensual: USD y mensual). */
  comparable: boolean;
}

export const CATEGORIAS: { id: Categoria; chip: string; titulo: string }[] = [
  { id: 'ram', chip: 'RAM', titulo: 'Confiabilidad RAM' },
  { id: 'cumplimiento', chip: 'Cumplimiento', titulo: 'Cumplimiento' },
  { id: 'tiempos', chip: 'Tiempos', titulo: 'Tiempos y pendientes' },
  { id: 'calidad', chip: 'Calidad', titulo: 'Calidad y recurrencia' },
  { id: 'eficiencia', chip: 'Eficiencia', titulo: 'Eficiencia y costos' },
];

export const KPIS: DefKpi[] = [
  { codigo: 'RAM', nombre: 'Disponibilidad RAM', categoria: 'ram', unidad: '%', meta: 99, metaTexto: '≥ 99,0 %', metaAmbar: 98, sentido: 1, fuente: 'avisos', frecuencia: 'dia', comparable: true,
    formula: 'MTBF / (MTBF + MTTR), fallas ALTA.' },
  { codigo: 'MTBF', nombre: 'Tiempo medio entre fallas', categoria: 'ram', unidad: 'h', meta: 400, metaTexto: '≥ 400 h', sentido: 1, fuente: 'avisos', frecuencia: 'dia', comparable: true,
    formula: 'Horas del periodo × activos con falla ALTA / fallas ALTA.' },
  { codigo: 'MTTR', nombre: 'Tiempo medio de reparación', categoria: 'ram', unidad: 'h', meta: 4, metaTexto: '≤ 4 h', sentido: -1, fuente: 'avisos', frecuencia: 'dia', comparable: true,
    formula: 'Promedio de horas de atención (entrega − aviso) de las fallas ALTA.' },
  { codigo: 'C1', nombre: 'Cumplimiento del plan preventivo', categoria: 'cumplimiento', unidad: '%', meta: 95, metaTexto: '≥ 95 %', sentido: 1, fuente: 'app', frecuencia: 'semana', comparable: true,
    formula: 'Preventivos completados / preventivos programados vencidos.' },
  { codigo: 'C2', nombre: 'Fallas resueltas a tiempo', categoria: 'cumplimiento', unidad: '%', meta: 90, metaTexto: '≥ 90 %', sentido: 1, fuente: 'avisos', frecuencia: 'dia', comparable: true,
    formula: 'Avisos atendidos dentro del tiempo meta (ALTA 4 h · MEDIA 48 h · BAJA 96 h) / avisos con tiempos válidos.' },
  { codigo: 'C8', nombre: 'No conformidades', categoria: 'cumplimiento', unidad: '%', meta: 5, metaTexto: '≤ 5 %', sentido: -1, fuente: 'app', frecuencia: 'semana', comparable: true,
    formula: 'Informes con no conformidad o ítem del checklist en NOK / informes del periodo.' },
  { codigo: 'C3', nombre: 'Atención ALTA, mediana', categoria: 'tiempos', unidad: 'h', meta: 4, metaTexto: '≤ 4 h', sentido: -1, fuente: 'avisos', frecuencia: 'dia', comparable: true,
    formula: 'Mediana de horas entre el aviso y la entrega de las fallas ALTA.' },
  { codigo: 'C4', nombre: 'Avisos abiertos', categoria: 'tiempos', unidad: 'n', meta: null, metaTexto: '0 ALTA abiertos > 24 h', sentido: -1, fuente: 'avisos', frecuencia: 'dia', comparable: true,
    formula: 'Avisos sin cerrar al corte; el estado depende de los ALTA con más de 24 h.' },
  { codigo: 'C5', nombre: 'Reincidencia a 7 días', categoria: 'calidad', unidad: '%', meta: 10, metaTexto: '≤ 10 %', sentido: -1, fuente: 'avisos', frecuencia: 'dia', comparable: true,
    formula: 'Fallas cerradas cuya misma falla vuelve en el mismo activo en 7 días o menos / fallas cerradas.' },
  { codigo: 'C6', nombre: 'Concentración en activos recurrentes', categoria: 'calidad', unidad: '%', meta: null, metaTexto: 'Bajar mes a mes', sentido: -1, fuente: 'avisos', frecuencia: 'dia', comparable: true,
    formula: 'Avisos de activos con 3 o más avisos en 30 días / avisos del periodo.' },
  { codigo: 'C9', nombre: 'Calidad del registro', categoria: 'calidad', unidad: '%', meta: 95, metaTexto: '≥ 95 %', sentido: 1, fuente: 'avisos', frecuencia: 'dia', comparable: true,
    formula: 'Avisos con aviso, inicio y entrega en orden y < 60 días / avisos del periodo.' },
  { codigo: 'EF', nombre: 'Índice de eficiencia', categoria: 'eficiencia', unidad: '%', meta: 85, metaTexto: '≥ 85 %', sentido: 1, fuente: 'app', frecuencia: 'semana', comparable: true,
    formula: 'Índice de eficiencia de MetroCore: cumplimiento, puntualidad (duración planificada / real) y calidad.' },
  { codigo: 'BC', nombre: 'Ahorro mensual vs costo preventivo', categoria: 'eficiencia', unidad: 'USD', meta: null, metaTexto: 'Retorno > 1', sentido: 1, fuente: 'app', frecuencia: 'mes', comparable: false,
    formula: 'Barras: costo preventivo del mes · línea: ahorro estimado del mes · Retorno = ahorro / costo preventivo.' },
];

export const DEF: Record<CodigoKpi, DefKpi> = Object.fromEntries(KPIS.map((k) => [k.codigo, k])) as Record<CodigoKpi, DefKpi>;

/** Colores fijos por posición en la comparación: principal + 1.º, 2.º y 3.º (nunca se reciclan). */
export const COLORES_SERIE = ['#2456B5', '#C8102E', '#D97706', '#059669'] as const;
/** Estilo de línea por posición (0 sólida, 2 guiones, 1 puntos), para quien no distingue bien los colores. */
export const ESTILO_SERIE = [0, 0, 2, 1] as const;
export const MAX_COMPARADOS = 3;
