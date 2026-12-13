// Reglas del Track 3: avisos de datos, conflictos entre trabajos, listas de chequeo y cumplimiento.
import { ETAPAS_FLUJO, ZONAS, type Actividad, type ItemChecklist, type PlanMantenimiento } from '../types/metro';
import { aMinutos } from './fechas';

export const generarChecklist = (plan: PlanMantenimiento): ItemChecklist[] =>
  plan.items.map((i) => ({ ...i, resultado: 'pendiente' }));

/** Operación comercial aproximada: 05:30–23:00. */
const SERVICIO = { inicio: 5 * 60 + 30, fin: 23 * 60 };

/** Intervalo en minutos absolutos. Un turno nocturno (fecha D) puede continuar en la madrugada de D+1. */
function intervalo(a: Actividad): [number, number] | null {
  let ini = aMinutos(a.hora_inicio_plan ?? '');
  let fin = aMinutos(a.hora_fin_plan ?? '');
  const dia = Date.parse(`${a.fecha}T00:00Z`) / 60000;
  if (Number.isNaN(ini) || Number.isNaN(fin) || Number.isNaN(dia)) return null;
  if (fin <= ini) fin += 1440;
  const turnoNocturno = a.turno_horario.split('-')[0] > a.turno_horario.split('-')[1];
  if (turnoNocturno && ini < 12 * 60) {
    ini += 1440;
    fin += 1440;
  }
  return [dia + ini, dia + fin];
}

/** Minutos del intervalo [ini, fin) que caen dentro de la operación comercial de cualquier día. */
export function minutosEnServicio([ini, fin]: [number, number]): number {
  let total = 0;
  for (let dia = Math.floor(ini / 1440) - 1; dia <= Math.floor(fin / 1440); dia++) {
    const a = Math.max(ini, dia * 1440 + SERVICIO.inicio);
    const b = Math.min(fin, dia * 1440 + SERVICIO.fin);
    if (b > a) total += b - a;
  }
  return total;
}

/** Valores de operador_asignado que no representan a una persona. */
const SIN_PERSONA = new Set(['', 'IMPORTADO', 'POR-ASIGNAR']);

export interface Alerta {
  severidad: 'critica' | 'advertencia';
  actividades: string[];
  mensaje: string;
}

export function detectarConflictos(actividades: Actividad[]): Alerta[] {
  const alertas: Alerta[] = [];
  const vivas = actividades.filter((a) => a.estado === 'pendiente' || a.estado === 'en_progreso');

  // 1) Ocupación de vía que se cruza (aunque sea en parte) con la operación comercial 05:30–23:00.
  for (const a of vivas) {
    const t = intervalo(a);
    if (!t || !a.ocupa_via) continue;
    const cruce = minutosEnServicio(t);
    if (cruce > 0) {
      alertas.push({
        severidad: 'critica', actividades: [a.id_actividad],
        mensaje: `${a.nombre_pieza}: ocupa la vía ${cruce} min dentro de la operación comercial (05:30–23:00)`,
      });
    }
  }

  vivas.forEach((a, i) => {
    for (const b of vivas.slice(i + 1)) {
      const ta = intervalo(a);
      const tb = intervalo(b);
      if (!ta || !tb || ta[0] >= tb[1] || tb[0] >= ta[1]) continue;
      const ids = [a.id_actividad, b.id_actividad];
      const zona = a.zona && a.zona === b.zona ? ZONAS[a.zona] : null;
      if (zona && ((a.requiere_corte_energia && b.requiere_energia) || (b.requiere_corte_energia && a.requiere_energia))) {
        alertas.push({ severidad: 'critica', actividades: ids, mensaje: `${zona}: un trabajo corta la energía y otro la necesita a la misma hora` });
      } else if (zona && (a.ocupa_via || b.ocupa_via || a.requiere_corte_energia || b.requiere_corte_energia)) {
        alertas.push({ severidad: 'advertencia', actividades: ids, mensaje: `${zona}: trabajos simultáneos (${a.operadora} y ${b.operadora}), coordinar accesos` });
      }
      // 3) Doble asignación de la misma persona (las tareas aún sin asignar no cuentan).
      if (a.operador_asignado === b.operador_asignado && !SIN_PERSONA.has(a.operador_asignado)) {
        alertas.push({ severidad: 'advertencia', actividades: ids, mensaje: `Un mismo Operador o mantenedor tiene dos trabajos a la vez (${a.nombre_pieza} / ${b.nombre_pieza})` });
      }
    }
  });
  return alertas.sort((x, y) => (x.severidad === y.severidad ? 0 : x.severidad === 'critica' ? -1 : 1));
}

/** Avisos de datos incompletos o inconsistentes (formulario o filas de Excel). */
export function validarIntervencion(a: Partial<Actividad>): string[] {
  const avisos: string[] = [];
  const requeridos = ['operadora', 'operador_asignado', 'id_pieza', 'descripcion', 'fecha', 'zona', 'hora_inicio_plan', 'hora_fin_plan'] as const;
  requeridos.filter((k) => !a[k]).forEach((k) => avisos.push(`Falta el campo ${k}`));
  if (a.operadora && !/^[A-Z0-9][A-Z0-9 ._-]+$/.test(a.operadora)) avisos.push(`Código de operadora inválido: ${a.operadora}`);
  if (a.zona && !(a.zona in ZONAS)) avisos.push(`Zona desconocida: ${a.zona}`);
  if (a.fecha && (!/^\d{4}-\d{2}-\d{2}$/.test(a.fecha) || Number.isNaN(Date.parse(a.fecha)))) avisos.push('Fecha inválida (usar AAAA-MM-DD)');
  for (const k of ['hora_inicio_plan', 'hora_fin_plan'] as const) {
    if (a[k] && Number.isNaN(aMinutos(a[k]!))) avisos.push(`Hora inválida en ${k} (usar HH:mm)`);
  }
  if (a.hora_inicio_plan && a.hora_inicio_plan === a.hora_fin_plan) avisos.push('La hora de inicio y fin son iguales');
  return avisos;
}

export interface Cumplimiento {
  grupo: string;
  planificadas: number;
  completadas: number;
  aprobadas: number;
  hallazgos: number;
  noConformidades: number;
  porcentaje: number;
}

export const CRITERIO_CUMPLIMIENTO =
  'Cumplimiento = actividades completadas / actividades exigibles (fecha hasta hoy, sin canceladas). '
  + 'Hallazgo = ítem de chequeo "No cumple", "Observación" o con texto; no conformidad = ítem "No cumple"; '
  + 'aprobada = flujo entrega → recepción → verificación → aprobación completo.';

export function evaluarCumplimiento(actividades: Actividad[], hoy: string, agrupar: (a: Actividad) => string = (a) => a.operadora): Cumplimiento[] {
  const grupos = new Map<string, Cumplimiento>();
  for (const a of actividades) {
    if (a.estado === 'cancelada' || a.fecha > hoy) continue;
    const clave = agrupar(a);
    const g = grupos.get(clave)
      ?? { grupo: clave, planificadas: 0, completadas: 0, aprobadas: 0, hallazgos: 0, noConformidades: 0, porcentaje: 0 };
    g.planificadas++;
    if (a.estado === 'completada') g.completadas++;
    if (ETAPAS_FLUJO.every((e) => a.firmas?.some((f) => f.etapa === e && f.conforme))) g.aprobadas++;
    g.hallazgos += a.checklist?.filter((i) => i.resultado === 'nok' || i.resultado === 'observacion' || i.hallazgo).length ?? 0;
    g.noConformidades += a.checklist?.filter((i) => i.resultado === 'nok').length ?? 0;
    g.porcentaje = Math.round((g.completadas / g.planificadas) * 100);
    grupos.set(clave, g);
  }
  return [...grupos.values()];
}
