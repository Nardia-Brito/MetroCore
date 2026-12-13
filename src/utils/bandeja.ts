// Bandeja de informes del Supervisor agrupada por semana (lunes a domingo).
//  · Por aprobar: los de la semana en curso («faltan N por aprobar esta semana») y los de semanas
//    anteriores marcados como atrasados: no desaparecen hasta que se aprueban.
//  · Aprobados: ventana móvil de 7 días según la hora de la firma de Aprobación. Fuera de la ventana
//    siguen existiendo en el historial, en los antecedentes y en Hermes; solo salen de la bandeja.
import type { Actividad, EtapaFlujo } from '../types/metro';
import { fechaLocal, sumarDias } from './fechas';

export const VENTANA_APROBADOS_DIAS = 7;

/** Lunes (YYYY-MM-DD) de la semana que contiene la fecha. */
export function inicioSemana(fecha: string): string {
  const [a, m, d] = fecha.split('-').map(Number);
  const dia = new Date(a, m - 1, d).getDay(); // 0 = domingo
  return sumarDias(fecha, dia === 0 ? -6 : 1 - dia);
}

export interface FilaInforme { a: Actividad; etapa: EtapaFlujo | null; atrasado: boolean; aprobado_en?: string }

export interface BandejaSemanal {
  semana: { desde: string; hasta: string };
  estaSemana: FilaInforme[];
  atrasados: FilaInforme[];
  aprobados: FilaInforme[];
}

/** `etapaDe` devuelve la siguiente firma pendiente (null = flujo completo). */
export function agruparBandejaSemanal(
  actividades: Actividad[], hoy: string, etapaDe: (a: Actividad) => EtapaFlujo | null, ahora = new Date(),
): BandejaSemanal {
  const desde = inicioSemana(hoy);
  const hasta = sumarDias(desde, 6);
  const limite = sumarDias(fechaLocal(ahora), -(VENTANA_APROBADOS_DIAS - 1));
  const estaSemana: FilaInforme[] = [];
  const atrasados: FilaInforme[] = [];
  const aprobados: FilaInforme[] = [];
  for (const a of actividades) {
    if (a.estado !== 'completada') continue;
    const etapa = etapaDe(a);
    if (etapa === null) {
      const firma = (a.firmas ?? []).find((f) => f.etapa === 'aprobacion' && f.conforme);
      const dia = firma ? fechaLocal(new Date(firma.fecha_hora)) : a.fecha;
      if (dia >= limite) aprobados.push({ a, etapa, atrasado: false, aprobado_en: firma?.fecha_hora });
    } else if (etapa !== 'entrega') {
      const atrasado = a.fecha < desde;
      (atrasado ? atrasados : estaSemana).push({ a, etapa, atrasado });
    }
  }
  const reciente = (x: FilaInforme, y: FilaInforme) => y.a.fecha.localeCompare(x.a.fecha);
  estaSemana.sort(reciente);
  atrasados.sort((x, y) => x.a.fecha.localeCompare(y.a.fecha)); // los más viejos primero
  aprobados.sort((x, y) => (y.aprobado_en ?? y.a.fecha).localeCompare(x.aprobado_en ?? x.a.fecha));
  return { semana: { desde, hasta }, estaSemana, atrasados, aprobados };
}
