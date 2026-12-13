// Cadena obligatoria de antecedentes: cada informe nuevo arrastra los últimos 4 informes
// relacionados con la misma pieza, sistema o estación. Al cerrarse, el informe pasa a ser
// el antecedente más reciente del siguiente (la ventana nunca supera 4).
import { ETIQUETA_RESULTADO, MAX_ANTECEDENTES, type Actividad, type Antecedente, type Informe } from '../types/metro';

/** Clave de orden: fecha del turno y, a igualdad, el instante de cierre (o la hora de fin). */
const claveOrden = (i: Informe) => `${i.fecha}|${i.cerrado_en ?? `0000-${i.hora_fin}`}`;

export const masRecientePrimero = (a: Informe, b: Informe) => claveOrden(b).localeCompare(claveOrden(a));

type Objetivo = Pick<Actividad, 'id_actividad' | 'id_pieza' | 'zona'> & { sistema?: string };

function relacion(i: Informe, o: Objetivo): Antecedente['relacion'] | null {
  if (i.id_pieza === o.id_pieza) return 'pieza';
  if (o.sistema && i.sistema && i.sistema.toLowerCase() === o.sistema.toLowerCase()) return 'sistema';
  if (o.zona && i.zona === o.zona) return 'zona';
  return null;
}

/** Hallazgos legibles de un informe: ítems «No cumple» u «Observación» con su texto. */
export function hallazgosDe(i: Informe): string[] {
  return (i.checklist ?? [])
    .filter((c) => c.resultado === 'nok' || c.resultado === 'observacion' || c.hallazgo?.trim())
    .map((c) => `${c.descripcion}: ${ETIQUETA_RESULTADO[c.resultado]}${c.hallazgo?.trim() ? ` — ${c.hallazgo.trim()}` : ''}`);
}

export function resumirInforme(i: Informe, rel: Antecedente['relacion']): Antecedente {
  const obs = i.observaciones.trim();
  return {
    id_informe: i.id_informe,
    fecha: i.fecha,
    operador: i.operador_asignado,
    nombre_pieza: i.nombre_pieza,
    relacion: rel,
    resumen: obs.length > 280 ? `${obs.slice(0, 277)}…` : obs || 'Sin observaciones.',
    hallazgos: hallazgosDe(i).slice(0, 6),
  };
}

/**
 * Últimos 4 antecedentes de la actividad, del más reciente al más antiguo.
 * Prioridad de relación: misma pieza > mismo sistema > misma estación; dentro de cada nivel, el más reciente.
 * Se toman primero los de la misma pieza para no perder la historia del equipo intervenido.
 */
export function antecedentesDe(objetivo: Objetivo, informes: Informe[], max = MAX_ANTECEDENTES): Antecedente[] {
  const candidatos = informes
    .filter((i) => i.id_actividad !== objetivo.id_actividad)
    .map((i) => ({ i, rel: relacion(i, objetivo) }))
    .filter((x): x is { i: Informe; rel: Antecedente['relacion'] } => x.rel !== null);
  const peso = { pieza: 0, sistema: 1, zona: 2 } as const;
  const elegidos = [...candidatos]
    .sort((a, b) => peso[a.rel] - peso[b.rel] || masRecientePrimero(a.i, b.i))
    .slice(0, max);
  // La ventana elegida se presenta siempre del más reciente al más antiguo.
  return elegidos.sort((a, b) => masRecientePrimero(a.i, b.i)).map(({ i, rel }) => resumirInforme(i, rel));
}

export const ETIQUETA_RELACION: Record<Antecedente['relacion'], string> = {
  pieza: 'misma pieza', sistema: 'mismo sistema', zona: 'misma estación',
};
