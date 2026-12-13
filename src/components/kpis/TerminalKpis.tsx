// Sección KPIs con formato de terminal de gráficos: selector por categoría (izquierda), un KPI a la vez en el
// gráfico grande (centro) y panel de comparación (derecha). Solo cambia cómo se ven los KPIs: los valores salen de
// las mismas funciones de la app (ver src/kpis/series.ts).
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { Actividad, Informe, Pieza } from '../../types/metro';
import { PERIODO_FICHA } from '../../data/kpisReferencia';
import { avisosDe, datosParaIndicadores, hayDatosReales, esRegistroDemo } from '../../utils/kpis';
import { fechaTurno } from '../../utils/fechas';
import { CATEGORIAS, COLORES_SERIE, DEF, ESTILO_SERIE, KPIS, MAX_COMPARADOS, type Categoria, type CodigoKpi } from '../../kpis/catalogo';
import {
  corteSel, escribirUrl, etiquetaLarga, fechaCorta, leerUrl, masReciente, tramo, type Corte, type Seleccion, type TipoPeriodo,
} from '../../kpis/periodos';
import { construirSeries, fechasConDatos, resumir } from '../../kpis/series';
import { useDetalle } from '../DetalleIndicador';
import KpiChart, { type SerieDibujo, type TipoGrafico, type Zoom } from './KpiChart';
import KpiSelector, { EtiquetaSim, KpiDesplegable } from './KpiSelector';
import PanelComparacion from './PanelComparacion';
import SelectorPeriodo from './SelectorPeriodo';
import { CLASE_ESTADO, flecha, porcentaje, valorConUnidad, valorPrincipal, variacion } from './formato';
import { textoEstado } from './KpiSelector';

const CATEGORIA_TEXTO = Object.fromEntries(CATEGORIAS.map((c) => [c.id, c.titulo])) as Record<Categoria, string>;
const FRECUENCIA = { dia: 'diario', semana: 'semanal', mes: 'mensual' } as const;

/** Observa el modo nocturno y el tamaño de letra (clase y estilo de <html>). */
function useTema(): string {
  const leer = () => `${document.documentElement.classList.contains('oscuro') ? 'oscuro' : 'claro'}-${document.documentElement.style.fontSize}`;
  const [tema, setTema] = useState(leer);
  useEffect(() => {
    const obs = new MutationObserver(() => setTema(leer()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
    return () => obs.disconnect();
  }, []);
  return tema;
}

export default function TerminalKpis({ informes: informesEntrada, actividades: actividadesEntrada, piezas, operadoras, operadora, onOperadora, onRango }: {
  informes: Informe[]; actividades: Actividad[]; piezas: Pieza[];
  /** Operadoras que se pueden elegir: las 3 (Administrativo) o solo la del Supervisor. */
  operadoras: string[];
  /** '' = Todas (solo Administrativo). */
  operadora: string;
  onOperadora?: (op: string) => void;
  /** Avisa el periodo elegido (para el histograma ±6σ de abajo). */
  onRango?: (r: { desde: string; hasta: string; soloAvisosConHora: boolean; texto: string }) => void;
}) {
  const hoy = fechaTurno();
  const tema = useTema();
  const abrir = useDetalle();
  // Con el Excel real cargado se excluye la semilla de demostración (igual que la tabla de KPIs de antes).
  const base = useMemo(() => datosParaIndicadores({ actividades: actividadesEntrada, informes: informesEntrada }), [actividadesEntrada, informesEntrada]);
  const reales = hayDatosReales(base.actividades);
  const datos = useMemo(() => ({
    actividades: operadora ? base.actividades.filter((a) => a.operadora === operadora) : base.actividades,
    informes: operadora ? base.informes.filter((i) => i.operadora === operadora) : base.informes,
    piezas: operadora ? piezas.filter((p) => p.operadora === operadora) : piezas,
  }), [base, piezas, operadora]);
  const fechas = useMemo(() => fechasConDatos(datos, hoy), [datos, hoy]);
  // Por defecto, el periodo más reciente con avisos (p. ej. Mes → el último mes con avisos).
  // Con el Excel del Metro cargado, cuentan sus avisos (no los correctivos registrados en la app).
  const fechasAviso = useMemo(() => {
    const xls = datos.actividades.filter((a) => a.id_actividad.startsWith('XLS-')).map((a) => (a.aviso_en ?? a.fecha).slice(0, 10));
    const todas = xls.length ? xls : avisosDe(datos).map((a) => a.fecha);
    return [...new Set(todas.filter((f) => f <= hoy))].sort();
  }, [datos, hoy]);
  // «sim.»: los KPIs del historial de la app usan registros del escenario simulado de la demo.
  const simulado = useMemo(() => datos.informes.some((i) => esRegistroDemo(i.id_informe)) || datos.actividades.some((a) => esRegistroDemo(a.id_actividad)), [datos]);

  // Cortes: la ficha de avisos del Metro, toda la carga de avisos y el historial de MetroCore.
  const cortes = useMemo<Corte[]>(() => {
    const lista: Corte[] = [];
    const avisos = avisosDe(datos);
    if (reales) {
      const enFicha = avisos.filter((a) => a.conHora && a.fecha >= PERIODO_FICHA.desde && a.fecha <= PERIODO_FICHA.hasta).length;
      lista.push({ ...PERIODO_FICHA, nombre: 'Ficha de avisos del Metro', detalle: `${enFicha.toLocaleString('es-EC')} avisos`, conDatos: enFicha > 0, soloAvisosConHora: true });
      const xls = datos.actividades.filter((a) => a.id_actividad.startsWith('XLS-')).map((a) => (a.aviso_en ?? a.fecha).slice(0, 10)).sort();
      if (xls.length && (xls[0] !== PERIODO_FICHA.desde || xls[xls.length - 1] !== PERIODO_FICHA.hasta)) {
        lista.push({ desde: xls[0], hasta: xls[xls.length - 1], nombre: 'Carga completa de avisos del Metro', detalle: `${xls.length.toLocaleString('es-EC')} registros`, conDatos: true, soloAvisosConHora: false });
      }
    }
    const app = [...datos.informes.filter((i) => !i.id_informe.startsWith('XLS-')).map((i) => i.fecha), ...datos.actividades.filter((a) => !a.id_actividad.startsWith('XLS-')).map((a) => a.fecha)]
      .filter((f) => f <= hoy).sort();
    const demo = datos.informes.some((i) => esRegistroDemo(i.id_informe));
    lista.push(app.length
      ? { desde: app[0], hasta: app[app.length - 1], nombre: 'Historial de MetroCore', detalle: demo ? 'informes y órdenes · escenario simulado' : 'informes y órdenes de la app', conDatos: true, soloAvisosConHora: false }
      : { desde: hoy, hasta: hoy, nombre: 'Historial de MetroCore', detalle: 'sin registros', conDatos: false, soloAvisosConHora: false });
    return lista;
  }, [datos, reales, hoy]);

  const porDefecto = useCallback((tipo: TipoPeriodo): Seleccion => {
    if (tipo !== 'corte') return masReciente(tipo, fechasAviso.length ? fechasAviso : fechas, hoy);
    const c = cortes.find((x) => x.conDatos) ?? cortes[0];
    return corteSel(c.desde, c.hasta);
  }, [fechas, fechasAviso, cortes, hoy]);
  const [seleccion, setSeleccion] = useState<Seleccion>(() => leerUrl() ?? (reales ? corteSel(PERIODO_FICHA.desde, PERIODO_FICHA.hasta) : masReciente('mes', fechasAviso.length ? fechasAviso : fechas, hoy)));
  useEffect(() => { escribirUrl(seleccion); }, [seleccion]);
  const corteActual = seleccion.tipo === 'corte' ? cortes.find((c) => c.desde === seleccion.desde && c.hasta === seleccion.hasta) : undefined;
  const rango = useMemo(() => ({ desde: seleccion.desde, hasta: seleccion.hasta, soloAvisosConHora: corteActual?.soloAvisosConHora ?? false }),
    [seleccion.desde, seleccion.hasta, corteActual?.soloAvisosConHora]);
  const resultado = useMemo(() => construirSeries(datos, rango, hoy), [datos, rango, hoy]);
  const textoPeriodo = etiquetaLarga(seleccion, hoy);
  useEffect(() => { onRango?.({ ...rango, texto: textoPeriodo }); }, [rango, textoPeriodo]); // eslint-disable-line react-hooks/exhaustive-deps

  const [categoria, setCategoria] = useState<Categoria | 'todas'>('todas');
  const [codigo, setCodigo] = useState<CodigoKpi>('RAM');
  const [comparados, setComparados] = useState<CodigoKpi[]>([]);
  const [tipo, setTipo] = useState<TipoGrafico>('area');
  const [zoom, setZoom] = useState<Zoom>('todo');
  const [visible, setVisible] = useState<{ desde: string; hasta: string } | null>(null);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const fuera = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('pointerdown', fuera);
    return () => document.removeEventListener('pointerdown', fuera);
  }, [menu]);

  const def = DEF[codigo];
  const serie = resultado.series[codigo];
  const elegir = (c: CodigoKpi) => { setCodigo(c); setComparados((xs) => xs.filter((x) => x !== c)); };
  const alternarComparado = (c: CodigoKpi) => setComparados((xs) => (xs.includes(c) ? xs.filter((x) => x !== c)
    : xs.length >= MAX_COMPARADOS || c === codigo || !DEF[c].comparable ? xs : [...xs, c]));
  const comparables = def.comparable ? comparados : [];

  // Colores fijos por posición: principal + 1.º, 2.º y 3.º (nunca se reciclan).
  const principal = useMemo<SerieDibujo>(() => ({ def, puntos: serie.puntos, color: COLORES_SERIE[0], estilo: ESTILO_SERIE[0] }), [def, serie]);
  const dibujos = useMemo<SerieDibujo[]>(() => comparables.map((c, i) => ({
    def: DEF[c], puntos: resultado.series[c].puntos, color: COLORES_SERIE[i + 1], estilo: ESTILO_SERIE[i + 1],
  })), [comparables.join(), resultado]); // eslint-disable-line react-hooks/exhaustive-deps
  const volumen = def.fuente === 'avisos' ? resultado.volumen : null;
  const muyCorto = serie.puntos.length < 2;
  const comparar = dibujos.length > 0;
  const tipoEfectivo: TipoGrafico = tipo === 'velas' && def.frecuencia !== 'dia' ? 'area' : tipo;

  const alVisible = useCallback((desde: string, hasta: string) => {
    setVisible((v) => (v && v.desde === desde && v.hasta === hasta ? v : { desde, hasta }));
  }, []);
  useEffect(() => { setVisible(null); }, [codigo, rango]);

  const r = resumir(serie.puntos, visible?.desde, visible?.hasta);
  const ambito = operadora || 'Todas las operadoras';
  const periodoTxt = etiquetaLarga(seleccion, hoy);
  const fuenteTxt = def.fuente === 'avisos' ? 'avisos reales' : 'historial de la app';

  const abrirDetalle = () => {
    const lista = datos.actividades.filter((a) => a.fecha >= rango.desde && a.fecha <= rango.hasta && a.estado !== 'cancelada')
      .sort((a, b) => b.fecha.localeCompare(a.fecha));
    const corr = lista.filter((a) => a.tipo_trabajo === 'correctivo');
    const prev = lista.filter((a) => a.tipo_trabajo !== 'correctivo');
    abrir({
      titulo: `${def.codigo} · ${def.nombre}`, valor: valorPrincipal(def, serie.actual), contexto: `${ambito} · ${periodoTxt}`,
      grupos: [
        { titulo: 'correctivos cerrados', tono: 'verde', actividades: corr.filter((a) => a.estado === 'completada') },
        { titulo: 'correctivos abiertos', tono: 'rojo', actividades: corr.filter((a) => a.estado !== 'completada'), vacio: 'Ningún correctivo abierto.' },
        { titulo: 'preventivos del periodo', tono: 'azul', actividades: prev, vacio: 'Sin preventivos en el periodo.' },
      ],
    });
  };

  const opcionesOperadora = onOperadora ? ['', ...operadoras] : operadoras;
  const segmento = (activo: boolean) => `min-h-8 rounded-lg px-2.5 text-xs font-semibold ${activo ? 'bg-[#C8102E] text-white' : 'text-[var(--tk-suave)] hover:text-[var(--tk-texto)]'}`;

  const cabecera = (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-3 pt-3">
      <div className="min-w-0 flex-1 basis-56">
        <h2 className="flex flex-wrap items-baseline gap-x-2 text-xl font-extrabold text-[var(--tk-texto)]">
          <span className="tk-mono text-sm font-bold text-[var(--tk-azul)]">{def.codigo}</span>
          <span className="min-w-0">{def.nombre}</span>
          {def.fuente === 'app' && simulado && <EtiquetaSim />}
        </h2>
        <p className="text-xs text-[var(--tk-suave)]">{ambito} · {CATEGORIA_TEXTO[def.categoria]} · {periodoTxt} · {FRECUENCIA[def.frecuencia]} · {fuenteTxt}</p>
      </div>
      <div className="text-right">
        <p className="tk-mono text-[28px] font-bold leading-tight text-[var(--tk-texto)]">{valorPrincipal(def, muyCorto || def.codigo === 'BC' ? serie.actual : r?.ultimo.v ?? serie.actual)}</p>
        {r && !muyCorto && def.codigo !== 'BC' && (
          <p className={`tk-mono text-sm font-semibold ${r.delta === 0 ? 'tk-gris' : r.delta * def.sentido > 0 ? 'tk-verde' : 'tk-rojo'}`}>
            {flecha(r.delta)} {variacion(r.delta, def.unidad)} ({porcentaje(r.deltaPct)})
          </p>
        )}
        <p className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${CLASE_ESTADO[serie.estado]} tk-pastilla-${serie.actual === null ? 'gris' : serie.estado}`}>
          <span aria-hidden className="size-2 rounded-full bg-current" />
          {textoEstado(serie)}{def.meta !== null || def.codigo === 'C4' || def.codigo === 'BC' ? ` · meta ${def.metaTexto}` : ''}
        </p>
      </div>
    </div>
  );

  const herramientas = (
    <div className="flex flex-wrap items-center gap-2 px-3 py-2">
      <div role="group" aria-label="Rango del gráfico" className="flex rounded-xl p-0.5 ring-1 ring-[var(--tk-borde)]">
        {(['1S', '2S', 'todo'] as const).map((z) => (
          <button key={z} type="button" onClick={() => setZoom(z)} aria-pressed={zoom === z} className={segmento(zoom === z)}>{z === 'todo' ? 'Todo' : z}</button>
        ))}
      </div>
      <div role="group" aria-label="Tipo de gráfico" className="flex rounded-xl p-0.5 ring-1 ring-[var(--tk-borde)]">
        {(['area', 'linea', 'velas'] as const).map((t) => {
          const sinVelas = t === 'velas' && (def.frecuencia !== 'dia' || comparar);
          return (
            <button key={t} type="button" onClick={() => setTipo(t)} aria-pressed={tipoEfectivo === t && !(comparar && t !== 'linea')} disabled={sinVelas || (comparar && t === 'area')}
              title={sinVelas ? 'Velas solo en KPIs diarios y sin comparar' : undefined}
              className={`${segmento(comparar ? t === 'linea' : tipoEfectivo === t)} disabled:cursor-not-allowed disabled:opacity-40`}>
              {t === 'area' ? 'Área' : t === 'linea' ? 'Línea' : 'Velas'}
            </button>
          );
        })}
      </div>
      <div ref={menuRef} className="relative">
        <button type="button" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} disabled={!def.comparable}
          title={!def.comparable ? 'Ahorro mensual no se compara: está en USD y es mensual' : undefined}
          className="inline-flex min-h-9 items-center gap-1 rounded-xl px-3 text-xs font-bold text-[var(--tk-azul)] ring-1 ring-[var(--tk-borde)] hover:bg-[var(--tk-sel)] disabled:opacity-40">
          <Plus className="size-4" /> Comparar
        </button>
        {menu && (
          <div role="menu" className="absolute left-0 top-full z-30 mt-1 max-h-80 w-64 overflow-y-auto rounded-xl bg-[var(--tk-tarjeta)] p-2 shadow-xl ring-1 ring-[var(--tk-borde)]">
            {CATEGORIAS.map((g) => (
              <div key={g.id}>
                <p className="px-2 pt-2 text-[11px] font-extrabold uppercase text-[var(--tk-rojo)]">{g.titulo}</p>
                {KPIS.filter((k) => k.categoria === g.id).map((k) => {
                  const marcado = comparables.includes(k.codigo);
                  const no = k.codigo === codigo || !k.comparable || (!marcado && comparables.length >= MAX_COMPARADOS);
                  return (
                    <button key={k.codigo} type="button" role="menuitemcheckbox" aria-checked={marcado} disabled={no}
                      onClick={() => alternarComparado(k.codigo)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-[var(--tk-texto)] hover:bg-[var(--tk-sel)] disabled:cursor-not-allowed disabled:opacity-40">
                      <span className="tk-mono w-10 text-[11px] font-bold text-[var(--tk-azul)]">{k.codigo}</span>
                      <span className="min-w-0 flex-1 truncate">{k.nombre}</span>
                      {marcado && <span aria-hidden>✓</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
      {r && <span className="tk-mono ml-auto text-xs text-[var(--tk-suave)]">Δ desde {fechaCorta(r.primero.t)}</span>}
    </div>
  );

  const comparando = comparar && (
    <div className="flex flex-wrap items-center gap-1.5 px-3 pb-1.5 text-xs">
      <span className="text-[var(--tk-suave)]">Comparando con:</span>
      {dibujos.map((s) => (
        <span key={s.def.codigo} className="inline-flex items-center gap-1.5 rounded-full py-0.5 pl-2 pr-1 font-semibold text-[var(--tk-texto)] ring-1 ring-[var(--tk-borde)]">
          <svg aria-hidden width="16" height="6"><line x1="0" y1="3" x2="16" y2="3" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.estilo === 2 ? '5 3' : s.estilo === 1 ? '1.5 2.5' : undefined} /></svg>
          {s.def.codigo} · {s.def.nombre}
          <button type="button" onClick={() => alternarComparado(s.def.codigo)} aria-label={`Quitar ${s.def.codigo}`} className="flex size-6 items-center justify-center rounded-full hover:bg-[var(--tk-sel)]">
            <X className="size-3.5" />
          </button>
        </span>
      ))}
    </div>
  );

  const resumen = r && !muyCorto && (
    <p className="tk-mono flex flex-wrap gap-x-4 gap-y-0.5 border-y border-[var(--tk-borde)] px-3 py-1.5 text-xs text-[var(--tk-suave)]">
      <span>Máx <b className="text-[var(--tk-texto)]">{valorConUnidad(r.max.v, def.unidad)}</b> {fechaCorta(r.max.t)}</span>
      <span>Mín <b className="text-[var(--tk-texto)]">{valorConUnidad(r.min.v, def.unidad)}</b> {fechaCorta(r.min.t)}</span>
      <span>Actual <b className="text-[var(--tk-texto)]">{valorConUnidad(r.ultimo.v, def.unidad)}</b> {fechaCorta(r.ultimo.t)}</span>
      {comparar && <span className="font-sans font-semibold text-[var(--tk-azul)]">Escala: % de cambio desde el inicio</span>}
    </p>
  );

  const grafico = muyCorto ? (
    <div className="flex h-full min-h-48 flex-col items-center justify-center gap-1 p-6 text-center">
      <p className="tk-mono text-3xl font-bold text-[var(--tk-texto)]">{valorPrincipal(def, serie.actual)}</p>
      <p className="text-sm font-semibold text-[var(--tk-texto)]">{serie.actual === null ? 'Sin datos en este periodo' : 'Periodo muy corto para este KPI'}</p>
      <p className="max-w-sm text-xs text-[var(--tk-suave)]">
        {def.codigo} es {FRECUENCIA[def.frecuencia]}: elige un periodo más largo (Mes, Trimestre o un corte) para ver su evolución.
      </p>
    </div>
  ) : (
    <KpiChart principal={principal} costos={def.codigo === 'BC' ? serie.costos : undefined} comparados={dibujos} volumen={volumen}
      tipo={tipoEfectivo} zoom={zoom} tema={tema} onVisible={alVisible} />
  );

  const comparacion = (
    <PanelComparacion principal={principal} comparados={dibujos} visible={visible} resultado={resultado} actual={serie.actual}
      contexto={`${ambito} · ${periodoTxt}`} onDetalle={abrirDetalle} />
  );

  return (
    <div className="terminal-kpi @container rounded-2xl bg-[var(--tk-fondo)] p-2 text-[var(--tk-texto)] sm:p-3">
      {/* Barra superior: título, periodo exacto y operadora */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-2xl font-extrabold">KPIs</h1>
        <SelectorPeriodo seleccion={seleccion} onCambiar={setSeleccion} onTipo={(t) => setSeleccion(porDefecto(t))} fechas={fechas} cortes={cortes} hoy={hoy} />
        <div role="group" aria-label="Operadora" className="flex flex-wrap gap-0.5 rounded-xl bg-[var(--tk-tarjeta)] p-1 ring-1 ring-[var(--tk-borde)]">
          {opcionesOperadora.map((o) => (
            <button key={o || 'todas'} type="button" onClick={() => onOperadora?.(o)} aria-pressed={operadora === o} disabled={!onOperadora}
              className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${operadora === o ? 'bg-[var(--tk-azul-fondo)] text-white' : 'text-[var(--tk-suave)] hover:text-[var(--tk-texto)]'} disabled:cursor-default`}>
              {o || 'Todas'}
            </button>
          ))}
        </div>
        {corteActual && <span className="ml-auto hidden rounded-lg bg-[var(--tk-tarjeta)] px-2.5 py-1.5 text-xs text-[var(--tk-suave)] ring-1 ring-[var(--tk-borde)] @3xl:inline">{corteActual.nombre} · {tramo(corteActual.desde, corteActual.hasta)}</span>}
      </div>

      {/* Escritorio: 262px | gráfico | 300px dentro de un panel de 680 px. Tablet/celular: una columna. */}
      <div className="tk-panel overflow-hidden rounded-2xl bg-[var(--tk-tarjeta)] ring-1 ring-[var(--tk-borde)]">
        <aside className="tk-col-lista min-h-0 border-r border-[var(--tk-borde)]">
          <KpiSelector series={resultado.series} simulado={simulado} principal={codigo} comparados={comparables} categoria={categoria}
            onCategoria={setCategoria} onElegir={elegir} onComparar={alternarComparado} />
        </aside>
        <section aria-label="Gráfico del KPI" className="flex min-h-0 min-w-0 flex-col">
          <div className="tk-desplegable px-3 pt-3"><KpiDesplegable series={resultado.series} simulado={simulado} principal={codigo} onElegir={elegir} /></div>
          {cabecera}
          {herramientas}
          {comparando}
          {resumen}
          <div className="tk-grafico min-h-0">{grafico}</div>
        </section>
        <aside className="tk-col-comparacion min-h-0 border-[var(--tk-borde)]">{comparacion}</aside>
      </div>

      <p className="mt-2 text-xs text-[var(--tk-suave)]">
        Selecciona un KPI en la lista o por categoría; con «＋ Comparar» o el botón ＋ de cada fila se superponen hasta 3 KPIs, en escala de
        variación % desde el inicio del rango. Fuente: avisos reales del Metro (RAM, MTBF, MTTR, C2–C6, C9) e historial de la app (C1, C8,
        eficiencia y costos{simulado ? ', escenario simulado' : ''}).{' '}
        <a href="https://www.tradingview.com/lightweight-charts/" target="_blank" rel="noopener noreferrer" className="underline">Gráficos con Lightweight Charts</a>, licencia Apache 2.0.
      </p>
    </div>
  );
}
