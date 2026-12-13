// Selector de KPIs por categoría (columna izquierda): chips de categoría, lista agrupada con valor, estado,
// variación del periodo y botón ＋ para superponer en la comparación. En pantallas angostas, desplegable.
import { Check, Plus } from 'lucide-react';
import { CATEGORIAS, DEF, KPIS, MAX_COMPARADOS, type Categoria, type CodigoKpi } from '../../kpis/catalogo';
import { resumir, type SerieKpi } from '../../kpis/series';
import { CLASE_ESTADO, PUNTO_ESTADO, TEXTO_ESTADO, flecha, porcentaje, tonoCambio, valorPrincipal } from './formato';

export function textoEstado(s: SerieKpi) {
  return s.actual === null ? 'Sin datos en el periodo' : TEXTO_ESTADO[s.estado];
}

export function EtiquetaSim() {
  return <span className="shrink-0 rounded bg-amber-100 px-1 text-[10px] font-bold text-amber-800" title="Datos del escenario simulado de MetroCore">sim.</span>;
}

export default function KpiSelector({ series, simulado, principal, comparados, categoria, onCategoria, onElegir, onComparar }: {
  series: Record<CodigoKpi, SerieKpi>;
  simulado: boolean;
  principal: CodigoKpi;
  comparados: CodigoKpi[];
  categoria: Categoria | 'todas';
  onCategoria: (c: Categoria | 'todas') => void;
  onElegir: (c: CodigoKpi) => void;
  onComparar: (c: CodigoKpi) => void;
}) {
  const grupos = CATEGORIAS.filter((c) => categoria === 'todas' || c.id === categoria);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between border-b border-[var(--tk-borde)] px-3 py-2.5 text-xs font-bold uppercase tracking-wide text-[var(--tk-suave)]">
        <span>Indicadores</span><span>Actual · Δ</span>
      </div>
      <div role="group" aria-label="Categoría de KPIs" className="flex flex-wrap gap-1.5 border-b border-[var(--tk-borde)] px-3 py-2.5">
        {(['todas', ...CATEGORIAS.map((c) => c.id)] as const).map((id) => {
          const activa = categoria === id;
          return (
            <button key={id} type="button" onClick={() => onCategoria(id)} aria-pressed={activa}
              className={`min-h-8 rounded-full px-3 text-xs font-semibold ${activa ? 'bg-[var(--tk-azul-fondo)] text-white' : 'text-[var(--tk-texto)] ring-1 ring-[var(--tk-borde)] hover:bg-[var(--tk-sel)]'}`}>
              {id === 'todas' ? 'Todas' : CATEGORIAS.find((c) => c.id === id)!.chip}
            </button>
          );
        })}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {grupos.map((g) => (
          <section key={g.id} aria-label={g.titulo}>
            <h3 className="px-3 pb-1 pt-3 text-xs font-extrabold uppercase tracking-wide text-[var(--tk-rojo)]">{g.titulo}</h3>
            <ul>
              {KPIS.filter((k) => k.categoria === g.id).map((def) => {
                const s = series[def.codigo];
                const r = resumir(s.puntos);
                const activa = principal === def.codigo;
                const agregado = comparados.includes(def.codigo);
                const bloqueado = activa || !def.comparable || (!agregado && comparados.length >= MAX_COMPARADOS);
                return (
                  <li key={def.codigo} className={`flex items-center gap-1 border-b border-[var(--tk-borde)] border-l-4 ${activa ? 'border-l-[var(--tk-azul)] bg-[var(--tk-sel)]' : 'border-l-transparent'}`}>
                    <button type="button" onClick={() => onElegir(def.codigo)} aria-pressed={activa}
                      className="grid min-w-0 flex-1 grid-cols-[2.3rem_minmax(0,1fr)_auto] items-start gap-x-1.5 py-2 pl-2 text-left">
                      <span className="tk-mono pt-0.5 text-[11px] font-bold text-[var(--tk-azul)]">{def.codigo}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-[var(--tk-texto)]" title={def.nombre}>{def.nombre}</span>
                        <span className={`mt-0.5 flex items-center gap-1 text-xs ${CLASE_ESTADO[s.estado]}`}>
                          <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: PUNTO_ESTADO[s.actual === null ? 'gris' : s.estado] }} />
                          <span className="min-w-0 text-[var(--tk-suave)]">{textoEstado(s)}</span>
                          {def.fuente === 'app' && simulado && <EtiquetaSim />}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="tk-mono block whitespace-nowrap text-[13px] font-bold text-[var(--tk-texto)]">{valorPrincipal(def, s.actual)}</span>
                        {r && r.deltaPct !== null && s.puntos.length > 1
                          ? <span className={`tk-mono block whitespace-nowrap text-[11px] font-semibold ${tonoCambio(r.delta, def.sentido)}`}>{flecha(r.delta)} {porcentaje(Math.abs(r.deltaPct), 1).replace('+', '')}</span>
                          : <span className="tk-mono block text-[11px] text-[var(--tk-suave)]">—</span>}
                      </span>
                    </button>
                    <button type="button" onClick={() => onComparar(def.codigo)} disabled={bloqueado && !agregado}
                      aria-pressed={agregado} aria-label={agregado ? `Quitar ${def.codigo} de la comparación` : `Comparar ${def.codigo}`}
                      title={!def.comparable ? 'No se compara: está en USD y es mensual' : activa ? 'Es el KPI del gráfico' : undefined}
                      className={`mr-2 flex size-7 shrink-0 items-center justify-center rounded-md ring-1 ${agregado ? 'bg-[var(--tk-texto)] text-[var(--tk-tarjeta)] ring-[var(--tk-texto)]' : 'text-[var(--tk-texto)] ring-[var(--tk-borde)] hover:bg-[var(--tk-sel)] disabled:cursor-not-allowed disabled:opacity-30'}`}>
                      {agregado ? <Check className="size-4" /> : <Plus className="size-4" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

/** En tablet y celular la lista pasa a ser un desplegable sobre el gráfico. */
export function KpiDesplegable({ series, simulado, principal, onElegir }: { series: Record<CodigoKpi, SerieKpi>; simulado: boolean; principal: CodigoKpi; onElegir: (c: CodigoKpi) => void }) {
  return (
    <label className="block text-xs font-bold uppercase tracking-wide text-[var(--tk-suave)]">
      Indicador
      <select value={principal} onChange={(e) => onElegir(e.target.value as CodigoKpi)}
        className="mt-1 block min-h-11 w-full rounded-xl bg-[var(--tk-tarjeta)] px-3 text-sm font-semibold normal-case tracking-normal text-[var(--tk-texto)] ring-1 ring-[var(--tk-borde)]">
        {CATEGORIAS.map((g) => (
          <optgroup key={g.id} label={g.titulo}>
            {KPIS.filter((k) => k.categoria === g.id).map((k) => (
              <option key={k.codigo} value={k.codigo}>
                {k.codigo} · {k.nombre} — {valorPrincipal(DEF[k.codigo], series[k.codigo].actual)} · {textoEstado(series[k.codigo])}{k.fuente === 'app' && simulado ? ' (sim.)' : ''}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
