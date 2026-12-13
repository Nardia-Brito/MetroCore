// Panel de comparación (derecha): Actual, Δ %, Máx y Mín del rango visible por serie, correlación con el
// KPI principal y la ficha del KPI (meta, mejor sentido, MTBF/MTTR, avisos y fallas ALTA, fórmula).
import { ListTree } from 'lucide-react';
import type { DefKpi } from '../../kpis/catalogo';
import { correlacion, resumir, type ResultadoSeries } from '../../kpis/series';
import type { SerieDibujo } from './KpiChart';
import { numero, porcentaje, tonoCambio, valorConUnidad, valorPrincipal } from './formato';

export default function PanelComparacion({ principal, comparados, visible, resultado, actual, contexto, onDetalle }: {
  principal: SerieDibujo;
  comparados: SerieDibujo[];
  visible: { desde: string; hasta: string } | null;
  resultado: ResultadoSeries;
  /** Valor del periodo del KPI principal (el de la tabla). */
  actual: number | null;
  /** Periodo y operadora, para el encabezado. */
  contexto: string;
  onDetalle: () => void;
}) {
  const todas = [principal, ...comparados];
  const v = visible ?? { desde: undefined, hasta: undefined };
  const { def } = principal;
  const f = resultado.ficha;
  const linea = (s: SerieDibujo) => (
    <svg aria-hidden width="18" height="6" className="shrink-0"><line x1="0" y1="3" x2="18" y2="3" stroke={s.color} strokeWidth="2.5"
      strokeDasharray={s.estilo === 2 ? '5 3' : s.estilo === 1 ? '1.5 2.5' : undefined} strokeLinecap="round" /></svg>
  );
  const fila = (k: string, val: string) => (
    <div className="flex items-baseline justify-between gap-2 py-1"><dt className="text-[var(--tk-suave)]">{k}</dt><dd className="tk-mono text-right font-bold text-[var(--tk-texto)]">{val}</dd></div>
  );
  const correl = comparados.map((s) => ({ s, r: correlacion(principal.puntos, s.puntos, v.desde, v.hasta) }));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-[var(--tk-borde)] px-3 py-2.5">
        <p className="text-xs font-bold uppercase tracking-wide text-[var(--tk-suave)]">Comparación · rango visible</p>
        <p className="truncate text-xs text-[var(--tk-suave)]" title={contexto}>{contexto}</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-[var(--tk-suave)]">
              <tr><th className="py-1 text-left font-semibold">KPI</th><th className="text-right font-semibold">Actual</th><th className="text-right font-semibold">Δ %</th><th className="text-right font-semibold">Máx</th><th className="text-right font-semibold">Mín</th></tr>
            </thead>
            <tbody className="tk-mono">
              {todas.map((s) => {
                const r = resumir(s.puntos, v.desde, v.hasta);
                const u = s.def.unidad;
                return (
                  <tr key={s.def.codigo} className="border-t border-[var(--tk-borde)]">
                    <td className="py-1.5"><span className="flex items-center gap-1.5 font-bold text-[var(--tk-texto)]">{linea(s)}{s.def.codigo}</span></td>
                    <td className="whitespace-nowrap pl-1 text-right font-bold text-[var(--tk-texto)]">{r ? valorConUnidad(r.ultimo.v, u) : '—'}</td>
                    <td className={`whitespace-nowrap pl-1 text-right font-semibold ${r ? tonoCambio(r.delta, s.def.sentido) : ''}`}>{r ? porcentaje(r.deltaPct, 1) : '—'}</td>
                    <td className="whitespace-nowrap pl-1 text-right text-[var(--tk-texto)]">{r ? valorConUnidad(r.max.v, u) : '—'}</td>
                    <td className="whitespace-nowrap pl-1 text-right text-[var(--tk-texto)]">{r ? valorConUnidad(r.min.v, u) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {comparados.length > 0 ? (
          <p className="mt-2 text-xs text-[var(--tk-texto)]">
            <strong>Correlación con {def.codigo}:</strong>{' '}
            {correl.map(({ s, r }, i) => <span key={s.def.codigo} className="tk-mono">{i ? ' · ' : ''}{s.def.codigo} {r === null ? '—' : numero(r, 2)}</span>)}
            <span className="mt-0.5 block text-[var(--tk-suave)]">1 = se mueven juntos, −1 = opuestos, 0 = sin relación.</span>
          </p>
        ) : (
          <p className="mt-2 text-xs text-[var(--tk-suave)]">Toca <strong>＋</strong> en la lista o <strong>＋ Comparar</strong> para superponer hasta 3 KPIs.</p>
        )}

        <p className="mt-4 text-xs font-bold uppercase tracking-wide text-[var(--tk-suave)]">Ficha de {def.codigo}</p>
        <dl className="mt-1 text-sm">
          {fila(def.codigo === 'BC' ? 'Retorno' : 'Valor del periodo', valorPrincipal(def, actual))}
          {fila('Meta', def.metaTexto)}
          {fila('Mejor sentido', def.sentido === 1 ? 'subir ▲' : 'bajar ▼')}
          {def.codigo === 'RAM' && fila('MTBF', valorConUnidad(f.mtbf, 'h'))}
          {def.codigo === 'RAM' && fila('MTTR', valorConUnidad(f.mttr, 'h'))}
          {def.fuente === 'avisos' && fila('Avisos (periodo)', numero(f.avisos, 0))}
          {def.fuente === 'avisos' && fila('Fallas ALTA', numero(f.fallasAlta, 0))}
          {def.codigo === 'BC' && fila('Costo preventivo', valorConUnidad(f.costoPreventivo, 'USD'))}
          {def.codigo === 'BC' && fila('Ahorro estimado', valorConUnidad(f.ahorro, 'USD'))}
        </dl>
        <button type="button" onClick={onDetalle}
          className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[var(--tk-azul)] ring-1 ring-[var(--tk-borde)] hover:bg-[var(--tk-sel)]">
          <ListTree className="size-4" /> Ver los registros que lo forman
        </button>
      </div>
      <p className="border-t border-[var(--tk-borde)] px-3 py-2 text-xs text-[var(--tk-suave)]">{formulaDe(def)}</p>
    </div>
  );
}

const formulaDe = (d: DefKpi) => d.formula;
