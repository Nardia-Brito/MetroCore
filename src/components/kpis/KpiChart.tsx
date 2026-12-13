// Gráfico grande de la terminal de KPIs con lightweight-charts v5 (Apache 2.0): un KPI a la vez, Máx/Mín del
// rango visible, valor actual en el eje, línea de meta, panel de avisos por día y modo comparar en % de cambio.
import { useEffect, useRef } from 'react';
import {
  AreaSeries, CandlestickSeries, ColorType, CrosshairMode, HistogramSeries, LineSeries, LineStyle, PriceScaleMode, TickMarkType,
  createChart, createSeriesMarkers,
  type IChartApi, type ISeriesApi, type LineWidth, type SeriesType, type Time,
} from 'lightweight-charts';
import type { DefKpi } from '../../kpis/catalogo';
import { MESES_CORTOS, fechaCorta } from '../../kpis/periodos';
import { resumir, type DiaAvisos, type Punto } from '../../kpis/series';
import { sumarDias } from '../../utils/fechas';
import { numero, porcentaje, valorConUnidad } from './formato';

export interface SerieDibujo { def: DefKpi; puntos: Punto[]; color: string; estilo: number }
export type TipoGrafico = 'area' | 'linea' | 'velas';
export type Zoom = '1S' | '2S' | 'todo';

const AZUL_CRUZ = '#0B3D91';
const ROJO = '#C8102E';
const MONO = "'JetBrains Mono Variable', ui-monospace, monospace";

/** Las fechas llegan como 'YYYY-MM-DD', como día hábil {year, month, day} o como marca de tiempo. */
export function aFecha(t: Time): string {
  if (typeof t === 'string') return t;
  if (typeof t === 'number') return new Date(t * 1000).toISOString().slice(0, 10);
  return `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
}

function paleta(el: HTMLElement) {
  const cs = getComputedStyle(el);
  const v = (n: string, def: string) => cs.getPropertyValue(n).trim() || def;
  const raiz = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return {
    tarjeta: v('--tk-tarjeta', '#ffffff'), texto: v('--tk-texto', '#0f172a'), suave: v('--tk-suave', '#5b6573'),
    borde: v('--tk-borde', '#DDE1E6'), cuadricula: v('--tk-cuadricula', '#F0F2F5'), fuente: Math.round(11 * (raiz / 17) * 10) / 10 + 0.5,
  };
}

export default function KpiChart({ principal, costos, comparados, volumen, tipo, zoom, tema, onVisible }: {
  principal: SerieDibujo;
  /** Solo BC: costo preventivo mensual (barras). */
  costos?: Punto[];
  comparados: SerieDibujo[];
  volumen: DiaAvisos[] | null;
  tipo: TipoGrafico;
  zoom: Zoom;
  /** Cambia con el modo nocturno y el tamaño de letra: se pasan los colores del tema a applyOptions. */
  tema: string;
  onVisible: (desde: string, hasta: string) => void;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const leyenda = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const visibleRef = useRef(onVisible);
  visibleRef.current = onVisible;
  const aplicarZoomRef = useRef<() => void>(() => undefined);
  const marcasRef = useRef<() => void>(() => undefined);
  const comparar = comparados.length > 0;
  const { def } = principal;
  const fmt = (v: number) => valorConUnidad(v, def.unidad);

  // Se crea el gráfico de nuevo al cambiar de KPI, de comparados, de tipo o de datos (y se destruye al desmontar).
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const c = paleta(el);
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: c.tarjeta }, textColor: c.suave, fontFamily: MONO, fontSize: c.fuente,
        attributionLogo: false, panes: { separatorColor: c.borde, enableResize: false },
      },
      grid: { vertLines: { color: c.cuadricula }, horzLines: { color: c.cuadricula } },
      rightPriceScale: { borderColor: c.borde, mode: comparar ? PriceScaleMode.Percentage : PriceScaleMode.Normal, scaleMargins: { top: 0.12, bottom: 0.1 } },
      timeScale: {
        borderColor: c.borde, fixLeftEdge: false, rightOffset: 1, lockVisibleTimeRangeOnResize: true,
        tickMarkFormatter: (t: Time, tipoMarca: TickMarkType) => {
          const f = aFecha(t);
          if (tipoMarca === TickMarkType.Year) return f.slice(0, 4);
          if (tipoMarca === TickMarkType.Month) return MESES_CORTOS[+f.slice(5, 7) - 1];
          return String(+f.slice(8, 10));
        },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { labelBackgroundColor: AZUL_CRUZ, color: c.suave, style: LineStyle.Dashed },
        horzLine: { labelBackgroundColor: AZUL_CRUZ, color: c.suave, style: LineStyle.Dashed },
      },
      localization: {
        locale: 'es-EC',
        timeFormatter: (t: Time) => { const f = aFecha(t); return `${+f.slice(8, 10)} ${MESES_CORTOS[+f.slice(5, 7) - 1]} ${f.slice(2, 4)}`; },
        percentageFormatter: (p: number) => porcentaje(p),
      },
    });
    chartRef.current = chart;

    const formato = (u: DefKpi['unidad']) => ({ type: 'custom' as const, minMove: u === 'n' || u === 'USD' ? 1 : 0.01, formatter: (v: number) => valorConUnidad(v, u) });
    const datos = (pts: Punto[]) => pts.map((p) => ({ time: p.t as Time, value: p.v }));
    const comun = {
      priceFormat: formato(def.unidad), lastValueVisible: true, priceLineVisible: true, priceLineStyle: LineStyle.Dotted,
      title: comparar ? def.codigo : '',
    };

    // Escala Y: mínimo y máximo de la serie más la meta, con 12 % de margen (solo fuera del modo comparar).
    const valores = [...principal.puntos.map((p) => p.v), ...(costos ?? []).map((p) => p.v)];
    if (def.meta !== null) valores.push(def.meta);
    if (def.metaAmbar !== undefined) valores.push(def.metaAmbar);
    const lo = Math.min(...valores);
    const hi = Math.max(...valores);
    const margen = (hi - lo || Math.abs(hi) * 0.05 || 1) * 0.12;
    // Si todos los valores son positivos, la escala no baja de 0.
    const autoescala = comparar ? undefined : () => ({ priceRange: { minValue: lo >= 0 ? Math.max(0, lo - margen) : lo - margen, maxValue: hi + margen } });

    let serie: ISeriesApi<SeriesType>;
    const velas = tipo === 'velas' && def.frecuencia === 'dia' && !comparar;
    if (def.codigo === 'BC') {
      const barras = chart.addSeries(HistogramSeries, { color: '#9AA3AF', priceFormat: formato('USD'), title: 'Costo prev.', lastValueVisible: true, priceLineVisible: false, autoscaleInfoProvider: autoescala });
      barras.setData(datos(costos ?? []));
      serie = chart.addSeries(LineSeries, { ...comun, color: ROJO, lineWidth: 3, title: 'Ahorro', autoscaleInfoProvider: autoescala });
      serie.setData(datos(principal.puntos));
    } else if (velas) {
      // Cada vela es la variación diaria: apertura = valor del día anterior, cierre = valor del día.
      const bueno = '#15803d';
      const malo = '#b91c1c';
      const [sube, baja] = def.sentido === 1 ? [bueno, malo] : [malo, bueno];
      serie = chart.addSeries(CandlestickSeries, {
        ...comun, upColor: sube, downColor: baja, borderUpColor: sube, borderDownColor: baja, wickUpColor: sube, wickDownColor: baja, autoscaleInfoProvider: autoescala,
      });
      serie.setData(principal.puntos.map((p, i) => {
        const open = i ? principal.puntos[i - 1].v : p.v;
        return { time: p.t as Time, open, close: p.v, high: Math.max(open, p.v), low: Math.min(open, p.v) };
      }));
    } else if (tipo === 'area' && !comparar) {
      serie = chart.addSeries(AreaSeries, {
        ...comun, lineColor: principal.color, topColor: 'rgba(36,86,181,.26)', bottomColor: 'rgba(36,86,181,.02)', lineWidth: 2.5 as LineWidth,
        autoscaleInfoProvider: autoescala,
      });
      serie.setData(datos(principal.puntos));
    } else {
      serie = chart.addSeries(LineSeries, { ...comun, color: principal.color, lineWidth: 2.5 as LineWidth, autoscaleInfoProvider: autoescala });
      serie.setData(datos(principal.puntos));
    }

    // Meta (verde punteada) y, en RAM, alerta ámbar en 98 %. En modo comparar no tienen sentido (escala en %).
    if (!comparar && def.meta !== null && def.codigo !== 'BC') {
      serie.createPriceLine({ price: def.meta, color: '#15803d', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'Meta' });
      if (def.metaAmbar !== undefined) serie.createPriceLine({ price: def.metaAmbar, color: '#b45309', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: '' });
    }

    const otras = comparados.map((s) => {
      const x = chart.addSeries(LineSeries, {
        color: s.color, lineWidth: 2, lineStyle: s.estilo as LineStyle, title: s.def.codigo, priceFormat: formato(s.def.unidad),
        lastValueVisible: true, priceLineVisible: false,
      });
      x.setData(datos(s.puntos));
      return { s, x };
    });

    // Panel inferior: avisos por día (rojo si hubo alguna falla ALTA). Escala normal, no hereda el modo %.
    let barrasVol: ISeriesApi<'Histogram'> | null = null;
    const inicio = principal.puntos[0]?.t;
    if (volumen && volumen.length && inicio) {
      barrasVol = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'custom', minMove: 1, formatter: (v: number) => numero(v, 0) }, lastValueVisible: false, priceLineVisible: false, title: 'Avisos/día',
      }, 1);
      barrasVol.setData(volumen.filter((d) => d.t >= inicio).map((d) => ({ time: d.t as Time, value: d.avisos, color: d.altas ? ROJO : '#C5CAD1' })));
      barrasVol.priceScale().applyOptions({ mode: PriceScaleMode.Normal, scaleMargins: { top: 0.18, bottom: 0 }, borderColor: c.borde });
      chart.panes()[1]?.setHeight(70);
    }

    // Máx y Mín del rango visible sobre la serie principal; se recalculan al hacer zoom o arrastrar.
    const marcas = createSeriesMarkers(serie, []);
    let pendiente = 0;
    const actualizar = () => {
      pendiente = 0;
      const vr = chart.timeScale().getVisibleRange();
      if (!vr) return;
      const desde = aFecha(vr.from);
      const hasta = aFecha(vr.to);
      const r = resumir(principal.puntos, desde, hasta);
      const color = paleta(el).texto;
      marcas.setMarkers(!r ? [] : [
        { time: r.max.t as Time, position: 'aboveBar' as const, shape: 'arrowDown' as const, color, text: `Máx ${fmt(r.max.v)}`, size: 1.2 },
        { time: r.min.t as Time, position: 'belowBar' as const, shape: 'arrowUp' as const, color, text: `Mín ${fmt(r.min.v)}`, size: 1.2 },
      ].sort((a, b) => String(a.time).localeCompare(String(b.time))));
      visibleRef.current(desde, hasta);
    };
    const alCambiarRango = () => { if (!pendiente) pendiente = requestAnimationFrame(actualizar); };
    chart.timeScale().subscribeVisibleLogicalRangeChange(alCambiarRango);
    marcasRef.current = actualizar;

    // Mini leyenda arriba a la izquierda: fecha y valor de cada serie visible ese día.
    const dibujarLeyenda = (t?: string) => {
      const caja2 = leyenda.current;
      if (!caja2) return;
      const ultimo = principal.puntos[principal.puntos.length - 1]?.t;
      const dia = t ?? ultimo;
      if (!dia) { caja2.textContent = ''; return; }
      const val = (pts: Punto[]) => pts.find((p) => p.t === dia)?.v;
      const fila = (color: string, cod: string, v: number | undefined, u: DefKpi['unidad']) =>
        `<span style="color:${color}">●</span> ${cod} <b>${v === undefined ? '—' : valorConUnidad(v, u)}</b>`;
      caja2.innerHTML = [`<span>${fechaCorta(dia)}</span>`, fila(principal.color, def.codigo, val(principal.puntos), def.unidad),
        ...comparados.map((s) => fila(s.color, s.def.codigo, val(s.puntos), s.def.unidad))].join('&nbsp;&nbsp;');
    };
    chart.subscribeCrosshairMove((p) => dibujarLeyenda(p.time ? aFecha(p.time) : undefined));
    dibujarLeyenda();

    const n = new Set([...principal.puntos.map((p) => p.t), ...otras.flatMap(({ s }) => s.puntos.map((p) => p.t)), ...(costos ?? []).map((p) => p.t)]).size;
    aplicarZoomRef.current = () => {
      const ts = chart.timeScale();
      const ultimo = principal.puntos[principal.puntos.length - 1]?.t;
      if (zoomRef.current === 'todo' || !ultimo) {
        // Margen a la izquierda para que el texto del Máx o del Mín no se corte.
        // En pantallas angostas cada barra es más delgada: se deja más margen para las etiquetas.
        const angosto = el.clientWidth < 560;
        ts.setVisibleLogicalRange({ from: angosto ? -3.4 : -1.6, to: n + (angosto ? 2.2 : 1) });
      } else {
        const desde = sumarDias(ultimo, zoomRef.current === '1S' ? -6 : -13);
        ts.setVisibleRange({ from: (principal.puntos.find((p) => p.t >= desde)?.t ?? desde) as Time, to: ultimo as Time });
      }
      alCambiarRango();
    };
    aplicarZoomRef.current();

    return () => {
      if (pendiente) cancelAnimationFrame(pendiente);
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(alCambiarRango);
      chart.remove();
      chartRef.current = null;
      marcasRef.current = () => undefined;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [principal, comparados, costos, volumen, tipo]);

  // 1S | 2S | Todo solo hacen zoom dentro del periodo elegido.
  useEffect(() => { aplicarZoomRef.current(); }, [zoom]);

  // Modo nocturno y tamaño de letra: colores y fuente del tema, sin rehacer el gráfico.
  useEffect(() => {
    const el = caja.current;
    const chart = chartRef.current;
    if (!el || !chart) return;
    const c = paleta(el);
    chart.applyOptions({
      layout: { background: { type: ColorType.Solid, color: c.tarjeta }, textColor: c.suave, fontSize: c.fuente, panes: { separatorColor: c.borde } },
      grid: { vertLines: { color: c.cuadricula }, horzLines: { color: c.cuadricula } },
      rightPriceScale: { borderColor: c.borde },
      timeScale: { borderColor: c.borde },
    });
    marcasRef.current(); // las flechas de Máx/Mín toman el color de texto del tema
  }, [tema]);

  return (
    <div className="relative h-full min-h-0 w-full">
      <div ref={leyenda} aria-hidden
        className="tk-mono pointer-events-none absolute left-2 top-1 z-10 max-w-[calc(100%-5rem)] truncate rounded bg-[var(--tk-tarjeta)]/90 px-1.5 text-[11px] text-[var(--tk-suave)]" />
      <div ref={caja} className="h-full w-full" role="img"
        aria-label={`Gráfico de ${def.nombre}${comparar ? ` comparado con ${comparados.map((s) => s.def.codigo).join(', ')}` : ''}. Arrastra o pellizca para mover y hacer zoom.`} />
    </div>
  );
}
