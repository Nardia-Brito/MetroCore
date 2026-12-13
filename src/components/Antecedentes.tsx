// Cadena de los últimos 4 antecedentes (del más reciente al más antiguo).
import { History } from 'lucide-react';
import { MAX_ANTECEDENTES, type Antecedente } from '../types/metro';
import { ETIQUETA_RELACION } from '../utils/antecedentes';

export default function ListaAntecedentes({ antecedentes, nombreDe, impresion = false }: {
  antecedentes: Antecedente[]; nombreDe?: (id: string) => string | undefined; impresion?: boolean;
}) {
  if (!antecedentes.length) {
    return <p className="text-sm text-slate-500">Sin antecedentes relacionados: este será el primer informe de la cadena.</p>;
  }
  return (
    <ol className={impresion ? 'space-y-1.5' : 'relative space-y-3 border-l-2 border-acento-200 pl-4'}>
      {antecedentes.map((a, n) => (
        <li key={a.id_informe} className={impresion ? 'border-b border-slate-200 pb-1.5' : 'relative'}>
          {!impresion && <span className="absolute -left-[1.4rem] top-1 size-3 rounded-full bg-acento-400 ring-2 ring-white" />}
          <p className="text-xs text-slate-500">
            <strong className="text-slate-700">#{n + 1}{n === 0 ? ' · más reciente' : ''}</strong>
            {' · '}{a.fecha} · {ETIQUETA_RELACION[a.relacion]} · {a.nombre_pieza}
            {' · '}{nombreDe?.(a.operador) ?? a.operador} · <span className="font-mono">{a.id_informe}</span>
          </p>
          <p className="text-sm text-slate-700">{a.resumen}</p>
          {a.hallazgos.length > 0 && (
            <ul className="mt-0.5 list-disc pl-5 text-xs text-red-700">
              {a.hallazgos.map((h) => <li key={h}>{h}</li>)}
            </ul>
          )}
        </li>
      ))}
      <li className="list-none text-[11px] text-slate-400">
        Ventana de {MAX_ANTECEDENTES} antecedentes: al cerrar, este informe pasa a ser el #1 del siguiente.
      </li>
    </ol>
  );
}

export const IconoAntecedentes = History;
