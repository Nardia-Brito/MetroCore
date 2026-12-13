// Hermes · Inteligencia Operativa (ML ligero en el cliente, funciona sin conexión):
//  · Búsqueda en lenguaje natural (TF-IDF + sinónimos técnicos) sobre observaciones generales y sobre
//    cada ítem y hallazgo del checklist de todos los informes → Top-1 y Top-2 con % de similitud,
//    términos coincidentes, fragmento exacto y acceso directo al informe completo.
//  · Costo-beneficio y riesgo: ROI, ahorro preventivo frente a falla correctiva y riesgo operativo.
import { useDeferredValue, useMemo, useState } from 'react';
import { BrainCircuit, Cpu, FileSearch, Search, Sparkles } from 'lucide-react';
import type { Informe, Pieza, Usuario } from '../types/metro';
import { analizarCostoBeneficio, buscarInformes, capacidadesHermes, nivelRiesgo, rankingRiesgo } from '../utils/mlEngine';
import { comparativoPreventivoCorrectivo } from '../utils/analitica';
import { BarraVida, Kpi, Tarjeta, botonSecundario, campo, colorTextoOperadora } from './ui';
import InformeMantenimiento from './InformeMantenimiento';
import { useDetalle } from './DetalleIndicador';

const EJEMPLOS = [
  'falla o mantenimiento en frenos o bogie',
  'fallo ATP sin conexión en cabina',
  'bomba de pozo no arranca',
  'ocupación intempestiva circuito de vía',
  'hallazgo de fisuras en discos',
];

const usd = (n: number) => n.toLocaleString('es-EC', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/** Distintivo de marca de Hermes. Sin subtítulo en el inicio: solo «Hermes». */
export function MarcaHermes({ subtitulo }: { subtitulo?: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-marca-600 to-marca-700 text-white shadow-sm shadow-marca-600/30 ring-2 ring-acento-400">
        <Cpu className="size-4.5" />
      </span>
      <span className="leading-tight">
        <span className="block font-bold tracking-tight text-slate-900">Hermes</span>
        {subtitulo && <span className="block text-xs font-medium text-acento-700">{subtitulo}</span>}
      </span>
    </span>
  );
}

/** Qué datos y capacidades tiene cargados y entrenados Hermes en este momento. */
function CapacidadesCargadas({ informes, piezas }: { informes: Informe[]; piezas: Pieza[] }) {
  const c = useMemo(() => capacidadesHermes(informes, piezas), [informes, piezas]);
  const filas: [string, string][] = [
    ['Informes indexados', `${c.informes}${c.desde ? ` (${c.desde} a ${c.hasta})` : ''}`],
    ['Ítems de checklist', `${c.itemsChecklist} · ${c.hallazgos} con hallazgo escrito`],
    ['Vocabulario entrenado (TF-IDF)', `${c.vocabulario} términos`],
    ['Sinónimos técnicos', `${c.gruposSinonimos} grupos · ${c.terminosSinonimos} términos`],
    ['Modelo de riesgo', `${c.piezasRiesgo} piezas con vida útil y fallas`],
    ['Empresas', c.operadoras.join(', ') || '—'],
  ];
  return (
    <details className="mt-3 rounded-xl bg-white p-3 ring-1 ring-acento-200" open>
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800">
        <BrainCircuit className="size-4 text-acento-600" /> Lo que Hermes tiene cargado y entrenado
      </summary>
      <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
        {filas.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-2 border-b border-slate-100 py-1">
            <dt className="text-slate-500">{k}</dt><dd className="text-right font-semibold tabular-nums text-slate-800">{v}</dd>
          </div>
        ))}
      </dl>
      <ul className="mt-2 grid gap-1 text-xs text-slate-600 sm:grid-cols-3">
        <li>✔ Búsqueda Top-1 / Top-2 en informes</li>
        <li>✔ Búsqueda en ítems y hallazgos del checklist</li>
        <li>✔ Costo-beneficio y riesgo por pieza</li>
      </ul>
    </details>
  );
}

export default function Hermes({ informes, piezas, ambito, usuarios = [] }: {
  informes: Informe[]; piezas: Pieza[]; ambito?: string; usuarios?: Usuario[];
}) {
  const [consulta, setConsulta] = useState('');
  const [abierto, setAbierto] = useState<Informe | null>(null);
  const diferida = useDeferredValue(consulta);
  const resultados = useMemo(() => buscarInformes(diferida, informes, 2), [diferida, informes]);
  const piezaDe = (id: string) => piezas.find((p) => p.id_pieza === id);
  const itemsIndexados = useMemo(() => informes.reduce((s, i) => s + (i.checklist?.length ?? 0), 0), [informes]);

  if (abierto) {
    return <InformeMantenimiento informe={abierto} usuarios={usuarios} onCerrar={() => setAbierto(null)} />;
  }

  return (
    <div className="space-y-4">
      <Tarjeta acento decoracion="vagon" titulo={<MarcaHermes />}
        accion={<span className="hidden rounded-full bg-acento-100 px-2 py-0.5 text-[11px] font-semibold text-acento-700 sm:inline">Top-1 / Top-2{ambito ? ` · ${ambito}` : ''}</span>}>
        <form role="search" onSubmit={(e) => e.preventDefault()} className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-marca-600" />
          <input
            className={`${campo} pl-9 focus:border-acento-500 focus:ring-acento-100`}
            placeholder="Pregunta a Hermes: «¿dónde hubo chirrido al frenar?»"
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
            aria-label="Consultar a Hermes en lenguaje natural"
          />
        </form>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {EJEMPLOS.map((e) => (
            <button key={e} type="button" onClick={() => setConsulta(e)}
              className={`min-h-9 rounded-full border px-2.5 py-1 text-xs ${consulta === e
                ? 'border-marca-600 bg-marca-600 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:border-acento-200 hover:bg-acento-50 hover:text-acento-700'}`}>
              {e}
            </button>
          ))}
        </div>

        {!consulta.trim() && (
          <p className="mt-4 flex items-center gap-2 text-sm text-slate-500">
            <Sparkles className="size-4 text-acento-600" />
            Describe una falla o pregunta por un hallazgo: Hermes devuelve los dos informes más parecidos.
          </p>
        )}
        {consulta.trim() && resultados.length === 0 && (
          <p className="mt-4 text-sm text-slate-500">Hermes aún no tiene informes para comparar.</p>
        )}
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {resultados.map((r) => {
            const pieza = piezaDe(r.informe.id_pieza);
            const top1 = r.posicion === 1;
            return (
              <article key={r.informe.id_informe}
                className={`flex flex-col rounded-xl border bg-white p-3 ${top1 ? 'border-acento-300 ring-1 ring-acento-200' : 'border-slate-200'}`}>
                <header className="flex items-center gap-2">
                  <span className={`rounded-lg px-2 py-0.5 text-xs font-bold ${top1 ? 'bg-acento-400 text-slate-900' : 'bg-slate-200 text-slate-700'}`}>
                    Top-{r.posicion}
                  </span>
                  <span className="flex-1 truncate text-sm font-semibold">{r.informe.nombre_pieza}</span>
                  <strong className={`tabular-nums ${top1 ? 'text-marca-700' : 'text-slate-600'}`}>{r.porcentaje}%</strong>
                </header>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-label={`Similitud ${r.porcentaje}%`}>
                  <div className={`h-full rounded-full ${top1 ? 'bg-acento-500' : 'bg-slate-400'}`} style={{ width: `${r.porcentaje}%` }} />
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {r.informe.fecha} · <span className="font-semibold" style={{ color: colorTextoOperadora(r.informe.operadora) }}>{r.informe.operadora}</span>
                  {' · '}{r.informe.tipo_trabajo ?? 'trabajo'} · {r.informe.id_informe}
                </p>
                {r.fragmento ? (
                  <blockquote className="mt-2 rounded-lg border-l-4 border-acento-400 bg-acento-50 px-2 py-1.5 text-sm text-slate-700">
                    <span className="block text-[11px] font-semibold uppercase text-acento-700">{r.fragmento.etiqueta}</span>
                    {r.fragmento.texto}
                  </blockquote>
                ) : (
                  <p className="mt-1 line-clamp-3 text-sm text-slate-700">{r.informe.observaciones || 'Sin observaciones.'}</p>
                )}
                <p className="mt-1 text-xs italic text-acento-700">
                  {r.terminos.length ? `Términos coincidentes: ${r.terminos.join(', ')}` : r.motivo}
                  {r.terminos.length > 0 && r.motivo.includes('relacionados') ? ` · ${r.motivo.split(' · ').find((m) => m.includes('relacionados'))}` : ''}
                </p>
                {pieza && <div className="mt-2"><BarraVida pieza={pieza} compacta /></div>}
                <button type="button" className={`${botonSecundario} mt-3`} onClick={() => setAbierto(r.informe)}>
                  <FileSearch className="size-4" /> Ver informe completo
                </button>
              </article>
            );
          })}
        </div>
        <p className="mt-3 rounded-lg bg-acento-50 p-2 text-xs leading-snug text-acento-700 ring-1 ring-acento-200">
          <strong>Cómo busca Hermes:</strong> por palabras y sinónimos técnicos (TF-IDF + similitud coseno) sobre {informes.length} informes
          y {itemsIndexados} ítems de checklist con sus hallazgos, pieza, fecha y operadora. <strong>No es un modelo de lenguaje generativo:</strong> no
          inventa respuestas, solo encuentra el informe que más se parece. Corre en el dispositivo, también sin conexión.
        </p>
        <CapacidadesCargadas informes={informes} piezas={piezas} />
      </Tarjeta>
      <AnaliticaHermes informes={informes} piezas={piezas} />
    </div>
  );
}

/** ROI, ahorro preventivo frente a falla correctiva y riesgo operativo, con su fórmula a la vista. */
export function AnaliticaHermes({ informes, piezas }: { informes: Informe[]; piezas: Pieza[] }) {
  const cb = analizarCostoBeneficio(informes);
  const comp = comparativoPreventivoCorrectivo(informes);
  const ranking = rankingRiesgo(piezas, informes);
  const riesgoMedio = ranking.length ? Math.round(ranking.reduce((s, r) => s + r.puntaje, 0) / ranking.length) : 0;
  const top = ranking[0];
  const abrir = useDetalle();
  const prev = informes.filter((i) => i.tipo_trabajo !== 'correctivo');
  const corr = informes.filter((i) => i.tipo_trabajo === 'correctivo');
  const porFecha = (a: Informe, b: Informe) => b.fecha.localeCompare(a.fecha);
  return (
    <Tarjeta acento titulo={<MarcaHermes subtitulo="Costo-beneficio y riesgo" />}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi etiqueta="ROI del mantenimiento" valor={`${cb.roiPct}%`} tono={cb.roiPct >= 0 ? 'verde' : 'rojo'}
          detalle={`ahorro ${usd(cb.ahorro)} · costo ${usd(cb.costo)}`}
          onAbrir={() => abrir({
            titulo: 'ROI del mantenimiento', valor: `${cb.roiPct} %`, contexto: `${informes.length} informes · ahorro ${usd(cb.ahorro)} · costo ${usd(cb.costo)}`,
            grupos: [{ titulo: 'informes con su costo y ahorro', tono: 'azul', informes: [...informes].sort(porFecha),
              valorInforme: (i) => `${usd(i.costo_mantenimiento)} → ${usd(i.ahorro_estimado)}` }],
          })} />
        <Kpi etiqueta="Ahorro por cada preventivo" valor={usd(comp.ahorroPorPreventivo)} tono="verde"
          detalle={`${comp.preventivos} preventivos · ${comp.correctivos} correctivos`}
          onAbrir={() => abrir({
            titulo: 'Ahorro por cada preventivo', valor: usd(comp.ahorroPorPreventivo),
            contexto: `costo medio preventivo ${usd(comp.costoPreventivoMedio)} · correctivo con falla en servicio ${usd(comp.costoCorrectivoMedio)}`,
            grupos: [
              { titulo: 'preventivos', tono: 'verde', informes: [...prev].sort(porFecha), valorInforme: (i) => usd(i.costo_mantenimiento) },
              { titulo: 'correctivos', tono: 'rojo', informes: [...corr].sort(porFecha), valorInforme: (i) => usd(i.costo_mantenimiento) },
            ],
          })} />
        <Kpi etiqueta="Ahorro preventivo acumulado" valor={usd(comp.ahorroTotalEstimado)}
          onAbrir={() => abrir({
            titulo: 'Ahorro preventivo acumulado', valor: usd(comp.ahorroTotalEstimado),
            grupos: [{ titulo: 'preventivos con su ahorro estimado', tono: 'verde', informes: [...prev].sort((a, b) => b.ahorro_estimado - a.ahorro_estimado),
              valorInforme: (i) => usd(i.ahorro_estimado) }],
          })} />
        <Kpi etiqueta="Riesgo operativo medio" valor={`${riesgoMedio}/100`} tono={riesgoMedio >= 55 ? 'rojo' : riesgoMedio >= 35 ? 'ambar' : 'verde'}
          detalle={top ? `Mayor: ${top.pieza.nombre_visible} (${top.puntaje}, ${nivelRiesgo(top.puntaje)})` : undefined}
          onAbrir={() => abrir({
            titulo: 'Riesgo operativo medio', valor: `${riesgoMedio}/100`, contexto: `${ranking.length} piezas evaluadas`,
            grupos: [{ titulo: 'piezas por riesgo', tono: 'rojo', filas: ranking.map((r) => ({
              etiqueta: `${r.pieza.nombre_visible} · ${r.pieza.operadora}`, valor: `${r.puntaje}/100`, detalle: `${r.explicacion}${r.recurrente ? ' · falla recurrente' : ''}`,
            })) }],
          })} />
      </div>
    </Tarjeta>
  );
}
