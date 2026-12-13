// Vista Administrativo: «Mapa de la línea» con las alertas (estaciones en alerta, la más crítica, clima,
// envío de prioridades y radio a supervisores), bandeja única de lo que debe atender, KPIs abribles por empresa
// con histograma y límites ±6σ, filtros Semana / Mes / Trimestre / Año, planificaciones maestras, importación
// de Excel/CSV/PDF, Power BI (enlace + iframe + dataset limpio), «Cómo funciona MetroCore» y Hermes.
import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart as GraficoLineas, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  ChartColumn, Database, Download, ExternalLink, FileLock2, FileSpreadsheet, Flame, Inbox, Map as IconoMapa, MonitorPlay,
  RotateCcw, Send, Sparkles, Timer, TrainFront, TriangleAlert, Upload, Waves, Workflow,
} from 'lucide-react';
import AppLayout, { type Seccion } from '../components/AppLayout';
import Hermes from '../components/Hermes';
import BandejaAdmin, { useTotalBandejaAdmin } from '../components/BandejaAdmin';
import CuadrillaRadio from '../components/CuadrillaRadio';
import FlujoMetroCore from '../components/FlujoMetroCore';
import { detalleCumplimiento, useDetalle } from '../components/DetalleIndicador';
import ComparadorEmergencias, { exportarComparador } from '../components/ComparadorEmergencias';
import { AlertasPorValidar, AvisoEmergencia, PanelClima } from '../components/Emergencia';
import { PlanificacionesAdmin } from '../components/Planificaciones';
import MapaMetro from '../components/MapaMetro';
import PanelKpis, { FichaReferenciaKpis } from '../components/PanelKpis';
import { EstadoChip, GRAFICO, Kpi, Tarjeta, botonPrimario, botonSecundario, campo, colorOperadora, colorTextoOperadora } from '../components/ui';
import { useClima, useColeccion, useEscenario, type EstadoClima } from '../hooks/useDatos';
import { despacharTarea, listarOperadoras, reiniciarDemo } from '../services/metroService';
import {
  ZONAS, nombreOperadora, type Actividad, type Escenario, type Informe, type Pieza, type Usuario, type Zona,
} from '../types/metro';
import {
  caudalEstacionLs, criticidadEstaciones, estacionMasCritica, probabilidadIncidente, type CriticidadEstacion,
} from '../utils/emergencia';
import { COLOR_SEMAFORO } from '../utils/piezas';
import { fechaTurno } from '../utils/fechas';
import { datasetPowerBI, descargarTexto, historialCSV, importarArchivo, type ResultadoImportacion } from '../utils/importador';
import {
  PARAMETROS, analizarCostoBeneficio, indiceEficiencia, nivelRiesgo, proyectar, rankingRiesgo,
} from '../utils/mlEngine';
import { evaluarCumplimiento } from '../utils/supervision';
import { datosParaIndicadores, fechaReferencia } from '../utils/kpis';
import {
  PERIODOS, desgloseCumplimiento, filtrarPeriodo, puntosCriticos, rangoPeriodo, serieHistorica, type Periodo,
} from '../utils/analitica';

type SeccionAdmin = 'mapa' | 'bandeja' | 'dashboard' | 'comparador' | 'planificaciones' | 'datos' | 'flujo' | 'analisis';

const usd = (n: number) => n.toLocaleString('es-EC', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const COLOR_NIVEL = { bajo: 'bg-emerald-100 text-emerald-800', medio: 'bg-amber-100 text-amber-800', alto: 'bg-orange-100 text-orange-800', critico: 'bg-red-100 text-red-800' };

export default function AdminView({ usuario, onSalir }: { usuario: Usuario; onSalir: () => void }) {
  const actividadesTodas = useColeccion('actividades');
  const informesTodos = useColeccion('informes');
  const piezasTodas = useColeccion('piezas');
  const operadoras = useMemo(() => listarOperadoras(), [actividadesTodas, informesTodos, piezasTodas]);

  const [seccion, setSeccion] = useState<SeccionAdmin>('mapa');
  const [filtro, setFiltro] = useState<string>(''); // '' = todas
  const [periodo, setPeriodo] = useState<Periodo>('anio');
  const pendientesBandeja = useTotalBandejaAdmin();

  const op = operadoras.includes(filtro) ? filtro : '';
  const actividades = useMemo(() => (op ? actividadesTodas.filter((a) => a.operadora === op) : actividadesTodas), [actividadesTodas, op]);
  const informes = useMemo(() => (op ? informesTodos.filter((i) => i.operadora === op) : informesTodos), [informesTodos, op]);
  const piezas = useMemo(() => (op ? piezasTodas.filter((p) => p.operadora === op) : piezasTodas), [piezasTodas, op]);
  // Contadores del tablero: con el Excel real cargado no cuentan los registros sintéticos de demostración.
  const indicadores = useMemo(
    () => datosParaIndicadores({ actividades: actividadesTodas, informes: informesTodos }),
    [actividadesTodas, informesTodos],
  );
  const actividadesInd = useMemo(() => (op ? indicadores.actividades.filter((a) => a.operadora === op) : indicadores.actividades), [indicadores, op]);
  const informesInd = useMemo(() => (op ? indicadores.informes.filter((i) => i.operadora === op) : indicadores.informes), [indicadores, op]);
  const hoyIndicadores = useMemo(
    () => fechaReferencia(indicadores.actividades, indicadores.informes, fechaTurno()),
    [indicadores],
  );

  const escenario = useEscenario();
  const clima = useClima(escenario);
  const usuarios = useColeccion('usuarios');
  const hoy = fechaTurno();
  const estacionesRed = useMemo(
    () => criticidadEstaciones(piezasTodas, informesTodos, actividadesTodas, clima.vigente, escenario, hoy),
    [piezasTodas, informesTodos, actividadesTodas, clima.vigente, escenario, hoy],
  );
  const rojas = estacionesRed.filter((e) => e.estado === 'rojo').length;

  const secciones: Seccion<SeccionAdmin>[] = [
    { id: 'mapa', etiqueta: 'Mapa de la línea', corta: 'Mapa', icono: <IconoMapa />, insignia: escenario ? rojas || 1 : rojas },
    { id: 'bandeja', etiqueta: 'Bandeja', icono: <Inbox />, insignia: pendientesBandeja },
    { id: 'dashboard', etiqueta: 'KPIs y dashboard', corta: 'KPIs', icono: <ChartColumn /> },
    { id: 'comparador', etiqueta: 'Comparador', corta: 'Tiempos', icono: <Timer /> },
    { id: 'planificaciones', etiqueta: 'Planificaciones', corta: 'Planes', icono: <FileLock2 /> },
    { id: 'datos', etiqueta: 'Datos y Power BI', corta: 'Datos', icono: <Database /> },
    { id: 'flujo', etiqueta: 'Cómo funciona', corta: 'Flujo', icono: <Workflow /> },
    { id: 'analisis', etiqueta: 'Hermes', icono: <Sparkles />, hermes: true },
  ];

  const selector = (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium text-slate-600">Operadora:</span>
      {['', ...operadoras].map((o) => (
        <button key={o || 'todas'} type="button" onClick={() => setFiltro(o)}
          className={`rounded-full px-3 py-1 text-xs font-semibold ${op === o ? 'text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}
          style={op === o ? { background: o ? colorOperadora(o) : GRAFICO.marca } : undefined}>
          {o || 'Todas'}
        </button>
      ))}
    </div>
  );

  let contenido: ReactNode;
  if (seccion === 'mapa') {
    contenido = (
      <MapaLinea estaciones={estacionesRed} escenario={escenario} usuario={usuario} clima={clima}
        probabilidad={probabilidadIncidente(clima.vigente, piezasTodas, escenario)} piezas={piezasTodas} informes={informesTodos}
        actividades={actividadesTodas} usuarios={usuarios} operadoras={operadoras} hoy={hoy} />
    );
  } else if (seccion === 'bandeja') {
    contenido = <BandejaAdmin usuario={usuario} />;
  } else if (seccion === 'flujo') {
    contenido = <FlujoMetroCore />;
  } else if (seccion === 'planificaciones') {
    contenido = <PlanificacionesAdmin usuario={usuario} />;
  } else if (seccion === 'dashboard') {
    contenido = (
      <div className="space-y-6">
        <PanelKpis informes={informesTodos} actividades={actividadesTodas} piezas={piezasTodas} empresas={operadoras} consolidado operadora={op} onOperadora={setFiltro} conFicha={false} />
        <Dashboard actividades={actividadesInd} informes={informesInd} piezas={piezas} todasActividades={indicadores.actividades} todosInformes={indicadores.informes}
          operadoras={operadoras} filtro={op} periodo={periodo} onPeriodo={setPeriodo} hoy={hoyIndicadores} />
        <FichaReferenciaKpis empresas={operadoras} consolidado />
      </div>
    );
  } else if (seccion === 'comparador') {
    contenido = <ComparadorEmergencias escenario={escenario} />;
  } else if (seccion === 'datos') {
    contenido = (
      <div className="space-y-4">
        <Datos informes={informes} actividades={actividades} piezas={piezas} filtro={op} escenario={escenario}
          totales={{ actividades: actividadesTodas.length, informes: informesTodos.length, piezas: piezasTodas.length }} />
        <PowerBI informes={informes} actividades={actividades} piezas={piezas} filtro={op} />
      </div>
    );
  } else {
    contenido = (
      <div className="space-y-4">
        <Hermes informes={informes} piezas={piezas} usuarios={usuarios} />
        <AnalisisRiesgo piezas={piezas} informes={informes} />
      </div>
    );
  }

  return (
    <AppLayout usuario={usuario} secciones={secciones} activa={seccion} onCambiar={setSeccion} onSalir={onSalir}>
      {seccion !== 'bandeja' && <AlertasPorValidar usuario={usuario} />}
      <AvisoEmergencia escenario={escenario}
        detalle={seccion !== 'mapa' ? 'Abre «Mapa de la línea» para ver la estación más crítica y enviar la prioridad a los supervisores.' : undefined} />
      {/* En KPIs la operadora se elige en la barra de la terminal (y filtra también el tablero de abajo). */}
      {!['comparador', 'mapa', 'planificaciones', 'bandeja', 'flujo', 'dashboard'].includes(seccion) && selector}
      {contenido}
    </AppLayout>
  );
}

// ---------------------------------------------------------------------
// Dashboard histórico y costo-beneficio
// ---------------------------------------------------------------------

function Dashboard({ actividades, informes, piezas, todasActividades, todosInformes, operadoras, filtro, periodo, onPeriodo, hoy }: {
  actividades: Actividad[]; informes: Informe[]; piezas: Pieza[];
  todasActividades: Actividad[]; todosInformes: Informe[];
  operadoras: string[]; filtro: string; periodo: Periodo; onPeriodo: (p: Periodo) => void;
  /** Fecha de referencia de los periodos: hoy, o el último dato cargado si el Excel real termina antes. */
  hoy: string;
}) {
  const rango = rangoPeriodo(periodo, hoy);
  // Todo el tablero responde al periodo elegido (Semana / Mes / Trimestre / Año).
  const actP = useMemo(() => filtrarPeriodo(actividades, periodo, hoy), [actividades, periodo, hoy]);
  const infP = useMemo(() => filtrarPeriodo(informes, periodo, hoy), [informes, periodo, hoy]);
  const eficiencia = indiceEficiencia(actP, infP, hoy);
  const cumplimiento = desgloseCumplimiento(actP, hoy);
  const cb = analizarCostoBeneficio(infP);
  const proyCosto = proyectar(informes, 'costo', hoy.slice(0, 7));
  const [vistaPuntos, setVistaPuntos] = useState<'estaciones' | 'subsistemas'>('estaciones');
  const puntos = useMemo(() => puntosCriticos(piezas, infP), [piezas, infP]);

  const porOperadora = useMemo(() => {
    const acts = filtrarPeriodo(todasActividades, periodo, hoy);
    const infs = filtrarPeriodo(todosInformes, periodo, hoy);
    const cumpl = new Map(evaluarCumplimiento(acts, hoy).map((c) => [c.grupo, c]));
    return operadoras.map((o) => {
      const r = analizarCostoBeneficio(infs.filter((i) => i.operadora === o));
      const c = cumpl.get(o);
      return {
        operadora: o, cumplimiento: c?.porcentaje ?? 0, completadas: c?.completadas ?? 0, planificadas: c?.planificadas ?? 0,
        hallazgos: c?.hallazgos ?? 0, costo: Math.round(r.costo), ahorro: Math.round(r.ahorro),
      };
    });
  }, [todasActividades, todosInformes, operadoras, hoy, periodo]);

  const serie = useMemo(() => serieHistorica(informes, periodo, hoy), [informes, periodo, hoy]);
  const abrir = useDetalle();
  // El detalle respeta el filtro activo: operadora y periodo (Semana / Mes / Trimestre / Año).
  const contexto = `${filtro || 'Todas las operadoras'} · ${rango.texto}`;
  const abrirCumplimiento = (op = filtro) => abrir(detalleCumplimiento(
    `Cumplimiento del plan${op ? ` · ${op}` : ''}`,
    op ? filtrarPeriodo(todasActividades, periodo, hoy).filter((a) => a.operadora === op) : actP, hoy,
    `${op || 'Todas las operadoras'} · ${rango.texto}`,
  ));
  const informesDe = (op: string) => (op ? filtrarPeriodo(todosInformes, periodo, hoy).filter((i) => i.operadora === op) : infP);
  const abrirCostos = (op = filtro, titulo = 'Costo de mantenimiento') => {
    const lista = [...informesDe(op)].sort((a, b) => b.costo_mantenimiento - a.costo_mantenimiento);
    const r = analizarCostoBeneficio(lista);
    abrir({
      titulo: `${titulo}${op && op !== filtro ? ` · ${op}` : ''}`, valor: titulo === 'ROI' ? `${r.roiPct} %` : usd(titulo === 'Ahorro estimado' ? r.ahorro : r.costo),
      contexto: `${op || 'Todas las operadoras'} · ${rango.texto} · costo ${usd(r.costo)} · ahorro ${usd(r.ahorro)}`,
      grupos: [
        { titulo: 'correctivos', tono: 'rojo', informes: lista.filter((i) => i.tipo_trabajo === 'correctivo'), valorInforme: (i) => `${usd(i.costo_mantenimiento)} · ahorro ${usd(i.ahorro_estimado)}` },
        { titulo: 'preventivos', tono: 'verde', informes: lista.filter((i) => i.tipo_trabajo !== 'correctivo'), valorInforme: (i) => `${usd(i.costo_mantenimiento)} · ahorro ${usd(i.ahorro_estimado)}` },
      ],
    });
  };
  const abrirEficiencia = () => {
    const porActividad = new Map(infP.map((i) => [i.id_actividad, i]));
    const exigibles = actP.filter((a) => a.estado !== 'cancelada' && a.fecha <= hoy);
    const hechas = exigibles.filter((a) => a.estado === 'completada');
    const conProblema = hechas.filter((a) => ['no_conformidad', 'riesgo_seguridad'].includes(porActividad.get(a.id_actividad)?.tipo_observacion ?? ''));
    abrir({
      titulo: 'Índice de eficiencia', valor: eficiencia.indice, contexto,
      grupos: [
        { titulo: 'completadas sin no conformidad', tono: 'verde', actividades: hechas.filter((a) => !conProblema.includes(a)) },
        { titulo: 'completadas con no conformidad o riesgo', tono: 'ambar', actividades: conProblema },
        { titulo: 'que faltan', tono: 'rojo', actividades: exigibles.filter((a) => a.estado !== 'completada') },
      ],
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Periodo de los indicadores">
        <span className="text-sm font-medium text-slate-600">Periodo:</span>
        {PERIODOS.map((p) => (
          <button key={p.id} type="button" onClick={() => onPeriodo(p.id)} aria-pressed={periodo === p.id}
            className={`min-h-9 rounded-full px-3 py-1 text-xs font-semibold ${periodo === p.id ? 'bg-marca-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>
            {p.etiqueta}
          </button>
        ))}
        <span className="text-xs text-slate-500">{rango.texto}{hoy !== fechaTurno() && ' · hasta el último dato cargado'}</span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Kpi etiqueta="Cumplimiento del plan" valor={`${cumplimiento.porcentaje}%`} tono={cumplimiento.porcentaje >= 80 ? 'verde' : cumplimiento.porcentaje >= 50 ? 'ambar' : 'rojo'}
          detalle={`${cumplimiento.completadas} de ${cumplimiento.exigibles} actividades`} onAbrir={() => abrirCumplimiento()} />
        <Kpi etiqueta="Índice de eficiencia" valor={`${eficiencia.indice}`} tono="azul"
          detalle={`cumplimiento ${eficiencia.cumplimiento} · puntualidad ${eficiencia.puntualidad} · calidad ${eficiencia.calidad}`} onAbrir={abrirEficiencia} />
        <Kpi etiqueta="Costo de mantenimiento" valor={usd(cb.costo)} detalle={`${infP.length} intervenciones`} onAbrir={() => abrirCostos()} />
        <Kpi etiqueta="Ahorro estimado" valor={usd(cb.ahorro)} tono="verde" detalle={`relación B/C ${cb.relacionBC}`}
          onAbrir={() => abrirCostos(filtro, 'Ahorro estimado')} />
        <Kpi etiqueta="ROI" valor={`${cb.roiPct}%`} tono={cb.roiPct >= 0 ? 'verde' : 'rojo'} detalle={`ahorro ${usd(cb.ahorro)} · costo ${usd(cb.costo)}`}
          onAbrir={() => abrirCostos(filtro, 'ROI')} />
      </div>

      <PuntosCriticos puntos={puntos} vista={vistaPuntos} onVista={setVistaPuntos} periodo={rango.texto} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta titulo="Cumplimiento del plan por operadora" icono={<ChartColumn className="size-5" />}>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={porOperadora} margin={{ left: -16, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="operadora" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => [`${v}%`, 'Cumplimiento']} />
                <Bar dataKey="cumplimiento" radius={[10, 10, 10, 10]} maxBarSize={64} fill={GRAFICO.marca} className="cursor-pointer"
                  onClick={(d) => abrirCumplimiento((d as unknown as { operadora: string }).operadora)} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {porOperadora.map((r) => (
              <button key={r.operadora} type="button" onClick={() => abrirCumplimiento(r.operadora)}
                className="min-h-10 rounded-xl bg-white px-3 text-sm font-semibold ring-1 ring-slate-200 hover:ring-marca-200">
                <span style={{ color: colorTextoOperadora(r.operadora) }}>{r.operadora}</span> {r.cumplimiento} % · {r.completadas}/{r.planificadas} ›
              </button>
            ))}
          </div>
        </Tarjeta>

        <Tarjeta titulo="Costos vs. ahorros por operadora (USD)" icono={<ChartColumn className="size-5" />}>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={porOperadora} margin={{ left: 0, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="operadora" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => usd(Number(v))} />
                <Legend />
                <Bar dataKey="costo" name="Costo" fill={GRAFICO.marca} radius={[10, 10, 10, 10]} maxBarSize={48} className="cursor-pointer"
                  onClick={(d) => abrirCostos((d as unknown as { operadora: string }).operadora)} />
                <Bar dataKey="ahorro" name="Ahorro estimado" fill={GRAFICO.acento} radius={[10, 10, 10, 10]} maxBarSize={48} className="cursor-pointer"
                  onClick={(d) => abrirCostos((d as unknown as { operadora: string }).operadora, 'Ahorro estimado')} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs text-slate-500">Toca una barra para ver los informes que la forman.</p>
        </Tarjeta>
      </div>

      <Tarjeta titulo={`Histórico · ${PERIODOS.find((p) => p.id === periodo)!.etiqueta} ${filtro ? `· ${filtro}` : '· todas las operadoras'}`} icono={<ChartColumn className="size-5" />}
        accion={<span className="text-xs text-slate-500">Próximo mes: {usd(proyCosto.valor)} ({proyCosto.tendencia}, confianza {proyCosto.confianza})</span>}>
        <div className="h-72">
          <ResponsiveContainer>
            <GraficoLineas data={serie} margin={{ left: 0, right: 8 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="etiqueta" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="usd" tick={{ fontSize: 12 }} />
              <YAxis yAxisId="n" orientation="right" allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Line yAxisId="usd" type="monotone" dataKey="costo" name="Costo (USD)" stroke={GRAFICO.neutroOscuro} strokeWidth={2} />
              <Line yAxisId="usd" type="monotone" dataKey="ahorro" name="Ahorro (USD)" stroke={GRAFICO.acento} strokeWidth={2} />
              <Line yAxisId="n" type="monotone" dataKey="correctivos" name="Correctivos" stroke={GRAFICO.marca} strokeDasharray="4 3" />
            </GraficoLineas>
          </ResponsiveContainer>
        </div>
        <p className="mt-1 text-[11px] text-slate-400">
          Agrupación: {periodo === 'semana' ? 'por día' : periodo === 'anio' ? 'por mes' : 'por semana'} · proyección por regresión lineal de los meses cerrados.
        </p>
      </Tarjeta>

      <Tarjeta titulo="Resumen por operadora" accion={<span className="text-xs text-slate-500">Toca una fila para ver sus actividades</span>}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr><th className="py-2">Operadora</th><th>Completadas</th><th>Cumplimiento</th><th>Hallazgos</th><th>Costo</th><th>Ahorro</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {porOperadora.map((r) => (
                <tr key={r.operadora} className="cursor-pointer hover:bg-white" onClick={() => abrirCumplimiento(r.operadora)}>
                  <td className="py-2">
                    <span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: colorOperadora(r.operadora) }} />
                    <strong>{r.operadora}</strong> <span className="text-xs text-slate-500">{nombreOperadora(r.operadora)}</span>
                  </td>
                  <td>{r.completadas}/{r.planificadas}</td>
                  <td>{r.cumplimiento}%</td>
                  <td>{r.hallazgos}</td>
                  <td>{usd(r.costo)}</td>
                  <td>{usd(r.ahorro)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Tarjeta>
    </div>
  );
}

function PuntosCriticos({ puntos, vista, onVista, periodo }: {
  puntos: ReturnType<typeof puntosCriticos>; vista: 'estaciones' | 'subsistemas'; onVista: (v: 'estaciones' | 'subsistemas') => void; periodo: string;
}) {
  const lista = puntos[vista].slice(0, 8);
  const max = Math.max(1, ...lista.map((p) => p.puntaje));
  return (
    <Tarjeta titulo="Puntos más fuertes de la red del Metro" icono={<Flame className="size-5" />}
      accion={
        <div className="flex gap-1" role="group" aria-label="Agrupar puntos críticos">
          {(['estaciones', 'subsistemas'] as const).map((v) => (
            <button key={v} type="button" onClick={() => onVista(v)} aria-pressed={vista === v}
              className={`min-h-9 rounded-full px-3 text-xs font-semibold ${vista === v ? 'bg-marca-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>
              {v === 'estaciones' ? 'Estaciones y zonas' : 'Subsistemas'}
            </button>
          ))}
        </div>
      }>
      <p className="mb-2 text-xs text-slate-500">
        Estaciones, zonas o subsistemas con mayor concentración de incidencias, carga de trabajo y criticidad
        (desgaste y piezas en rojo). Sirve para priorizar el diagnóstico operativo y administrativo.
      </p>
      <ol className="space-y-2">
        {lista.map((p, n) => (
          <li key={p.clave} className="rounded-xl bg-white p-2.5 ring-1 ring-slate-200">
            <div className="flex items-center gap-2">
              <span className={`flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${n < 3 ? 'bg-marca-600 text-white' : 'bg-slate-200 text-slate-700'}`}>{n + 1}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.nombre}</span>
              <strong className="tabular-nums">{p.puntaje}</strong>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full" style={{ width: `${(p.puntaje / max) * 100}%`, background: n < 3 ? GRAFICO.marca : GRAFICO.acento }} />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {p.incidencias} incidencias · desgaste {p.desgaste}% · {p.piezasRojas} pieza(s) en rojo · riesgo {p.riesgo}
            </p>
          </li>
        ))}
        {!lista.length && <li className="text-sm text-slate-500">Sin datos para este periodo.</li>}
      </ol>
      <p className="mt-2 text-[11px] text-slate-400">Periodo: {periodo}.</p>
    </Tarjeta>
  );
}

// ---------------------------------------------------------------------
// Power BI: enlace externo + ventana integrada (iframe) con URL editable
// ---------------------------------------------------------------------

const CLAVE_POWERBI = 'metrocore:v1:powerbi-url';
/** URL de inserción común del equipo (opcional, en .env). La que se guarde en el dispositivo tiene prioridad. */
const POWERBI_ENV = (import.meta.env.VITE_POWERBI_URL ?? '').trim();

function PowerBI({ informes, actividades, piezas, filtro }: { informes: Informe[]; actividades: Actividad[]; piezas: Pieza[]; filtro: string }) {
  const [url, setUrl] = useState(() => {
    try { return localStorage.getItem(CLAVE_POWERBI) || POWERBI_ENV; } catch { return POWERBI_ENV; }
  });
  const [borrador, setBorrador] = useState(url);
  const [cargado, setCargado] = useState(false);
  const valida = /^https:\/\//i.test(url);

  const guardar = () => {
    const limpia = borrador.trim();
    if (limpia && !/^https:\/\//i.test(limpia)) return;
    try { localStorage.setItem(CLAVE_POWERBI, limpia); } catch { /* solo en memoria */ }
    setCargado(false);
    setUrl(limpia || POWERBI_ENV);
  };

  return (
    <Tarjeta titulo="Power BI" icono={<MonitorPlay className="size-5" />}
      accion={
        <a href={valida ? url : 'https://app.powerbi.com/'} target="_blank" rel="noopener noreferrer" className={`${botonPrimario} py-1.5 text-xs`}>
          <ExternalLink className="size-4" /> Abrir Power BI
        </a>
      }>
      <div className="mb-3 flex flex-col gap-2 rounded-xl bg-white p-3 ring-1 ring-slate-200 sm:flex-row sm:items-center">
        <p className="flex-1 text-sm text-slate-600">
          <strong>Dataset limpio para Power BI</strong>: {informes.length} informes {filtro ? `de ${filtro}` : 'de CAF, ALSTOM y CFMQ'} ya unidos con
          su actividad y pieza, con año, trimestre, mes, semana, a tiempo y no conformidad listos para graficar.
        </p>
        <button type="button" className={botonPrimario} disabled={!informes.length}
          onClick={() => descargarTexto(`metrocore_powerbi${filtro ? `_${filtro.toLowerCase()}` : ''}.csv`, datasetPowerBI(informes, actividades, piezas))}>
          <Download className="size-4" /> Descargar dataset
        </button>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="powerbi-url">URL de inserción de Power BI</label>
        <input id="powerbi-url" className={campo} placeholder="https://app.powerbi.com/reportEmbed?reportId=…&autoAuth=true"
          value={borrador} onChange={(e) => setBorrador(e.target.value)} />
        <button type="button" className={botonPrimario} onClick={guardar}>Guardar URL</button>
      </div>
      {borrador.trim() && !/^https:\/\//i.test(borrador.trim()) && <p className="mt-1 text-xs text-red-600">La URL debe empezar con https://</p>}
      <p className="mt-1 text-[11px] text-slate-400">
        En Power BI: Archivo → Insertar informe → Sitio web o portal (o «Publicar en la web»). Pega aquí el enlace de inserción.
        Se guarda en este dispositivo{POWERBI_ENV ? ' (si la borras, vuelve la del equipo definida en .env)' : '; para todo el equipo, defínela en .env como VITE_POWERBI_URL'}.
      </p>
      {valida ? (
        <div className="mt-3">
          <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200">
            {!cargado && <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-slate-600">Cargando panel de Power BI…</p>}
            <iframe title="Panel de Power BI de MetroCore" src={url} className="absolute inset-0 size-full border-0" allowFullScreen
              onLoad={() => setCargado(true)} referrerPolicy="no-referrer-when-downgrade" />
          </div>
          <p className="mt-2 rounded-lg bg-acento-50 p-2 text-xs text-acento-700 ring-1 ring-acento-200">
            ¿Ves un panel en blanco, «rechazó la conexión» o una pantalla de inicio de sesión? El navegador o los permisos de tu
            organización bloquean la inserción. Usa <strong>Abrir Power BI</strong> para verlo en una pestaña nueva; los datos son
            los del dataset limpio o de <code>historial_mantenimientos.csv</code>.
          </p>
        </div>
      ) : (
        <p className="mt-3 rounded-xl bg-white p-4 text-center text-sm text-slate-500 ring-1 ring-slate-200">
          Aún no hay URL de inserción. Descarga el dataset limpio, cárgalo en Power BI y pega aquí el enlace
          para ver el panel dentro de MetroCore.
        </p>
      )}
    </Tarjeta>
  );
}

// ---------------------------------------------------------------------
// Importar Excel / exportar Power BI
// ---------------------------------------------------------------------

function Datos({ informes, actividades, piezas, filtro, totales, escenario }: {
  informes: Informe[]; actividades: Actividad[]; piezas: Pieza[]; filtro: string;
  totales: { actividades: number; informes: number; piezas: number }; escenario: Escenario | null;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const [cargando, setCargando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null);
  const [error, setError] = useState('');
  const [arrastrando, setArrastrando] = useState(false);

  const importar = async (archivo: File | undefined) => {
    if (!archivo) return;
    setCargando(true);
    setError('');
    setResultado(null);
    try {
      setResultado(await importarArchivo(archivo));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCargando(false);
      if (entrada.current) entrada.current.value = '';
    }
  };

  const exportar = () => {
    const sufijo = filtro ? `_${filtro.toLowerCase()}` : '';
    descargarTexto(`historial_mantenimientos${sufijo}.csv`, historialCSV(informes));
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Tarjeta titulo="Importar Excel / CSV" icono={<Upload className="size-5" />}>
        <div
          onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={(e) => { e.preventDefault(); setArrastrando(false); void importar(e.dataTransfer.files[0]); }}
          className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center ${arrastrando ? 'border-marca-600 bg-marca-50' : 'border-slate-300 bg-white'}`}>
          <FileSpreadsheet className="size-10 text-slate-400" />
          <p className="mt-2 text-sm font-medium">Arrastra aquí el Excel oficial de órdenes de trabajo</p>
          <p className="text-xs text-slate-500">.xlsx (hojas «AVISOS DE FALLA» u «OT»), historial_mantenimientos.csv o catalogo_metro.json</p>
          <button type="button" className={`${botonPrimario} mt-3`} disabled={cargando} onClick={() => entrada.current?.click()}>
            <Upload className="size-4" /> {cargando ? 'Importando…' : 'Elegir archivo'}
          </button>
          <input ref={entrada} type="file" className="sr-only" accept=".xlsx,.xls,.csv,.json"
            onChange={(e) => void importar(e.target.files?.[0])} />
        </div>
        {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {resultado && (
          <div className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
            <p className="font-semibold">Importado: {resultado.formato}</p>
            <p>{resultado.actividades} actividades · {resultado.informes} informes · {resultado.piezas} piezas · {resultado.omitidas} filas omitidas</p>
            {resultado.operadoras.length > 0 && <p>Operadoras: {resultado.operadoras.join(', ')}</p>}
            {resultado.avisos.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-xs text-amber-800">
                {resultado.avisos.slice(0, 12).map((a) => <li key={a} className="flex gap-1"><TriangleAlert className="size-3.5 shrink-0" /> {a}</li>)}
                {resultado.avisos.length > 12 && <li>… y {resultado.avisos.length - 12} avisos más.</li>}
              </ul>
            )}
          </div>
        )}
        <details className="mt-3 text-xs text-slate-500">
          <summary className="cursor-pointer font-medium">¿Cómo se asigna la empresa en el Excel oficial?</summary>
          <p className="mt-1">El Excel no trae columna de empresa: se infiere por Sistema / Clase elemento. Material rodante y trenes → CAF;
            señalización, ATC, circuitos de vía y agujas → ALSTOM; infraestructura, energía, telecomunicaciones, escaleras,
            bombas e iluminación → CFMQ. SIR (recaudo) se omite. Si el archivo trae una columna «Empresa» u «Operadora»,
            solo se aceptan CAF, ALSTOM o CFMQ.</p>
        </details>
      </Tarjeta>

      <div className="space-y-4">
        <Tarjeta titulo="Exportar para Power BI" icono={<Download className="size-5" />}>
          <p className="text-sm text-slate-600">
            {informes.length} informes {filtro ? `de ${filtro}` : 'de todas las operadoras'} con las columnas de la plantilla
            de Industrial (UTF-8 con BOM, separador coma).
          </p>
          <button type="button" className={`${botonPrimario} mt-3 w-full`} onClick={exportar} disabled={!informes.length}>
            <Download className="size-4" /> Descargar historial_mantenimientos.csv
          </button>
          <button type="button" className={`${botonSecundario} mt-2 w-full`} disabled={!informes.length}
            onClick={() => descargarTexto(`metrocore_powerbi${filtro ? `_${filtro.toLowerCase()}` : ''}.csv`, datasetPowerBI(informes, actividades, piezas))}>
            <Download className="size-4" /> Descargar dataset limpio para Power BI
          </button>
          <p className="mt-2 text-[11px] text-slate-400">Las fotos Base64 se marcan como «evidencia_en_app» para no inflar el CSV.</p>
          <button type="button" className={`${botonSecundario} mt-3 w-full`} onClick={() => exportarComparador(0.8, escenario)}>
            <Timer className="size-4" /> Descargar comparador_emergencias_metrocore.csv
          </button>
          <p className="mt-1 text-[11px] text-slate-400">Noticias vs. MetroCore con fases, viajes protegidos y fórmula (adopción 80 %).</p>
        </Tarjeta>
        <Tarjeta titulo="Base de datos" icono={<Database className="size-5" />}>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Kpi etiqueta="Actividades" valor={totales.actividades} />
            <Kpi etiqueta="Informes" valor={totales.informes} />
            <Kpi etiqueta="Piezas" valor={totales.piezas} />
          </div>
          <button type="button" className={`${botonSecundario} mt-3 w-full`}
            onClick={() => { if (window.confirm('¿Restaurar los datos demo? Se pierden las importaciones y los informes nuevos de este dispositivo.')) reiniciarDemo(); }}>
            <RotateCcw className="size-4" /> Restaurar datos demo
          </button>
        </Tarjeta>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Mapa de la línea: alertas, estación más crítica, envío de prioridades y radio a supervisores
// ---------------------------------------------------------------------

/** Rojo = crítica · azul = vigilar · verde = normal (barras redondeadas del corredor). */
const COLOR_CORREDOR = { rojo: GRAFICO.marca, amarillo: GRAFICO.acento, verde: GRAFICO.verde } as const;

function CorredorEstaciones({ estaciones, seleccion, onSeleccion }: {
  estaciones: CriticidadEstacion[]; seleccion: Zona | null; onSeleccion: (z: Zona) => void;
}) {
  const datos = estaciones.map((e) => ({ ...e, alto: Math.max(4, e.puntaje) }));
  return (
    <Tarjeta decoracion="friso" titulo="Corredor Quitumbe → El Labrador" icono={<TrainFront className="size-5" />}
      accion={
        <span className="flex flex-wrap gap-2 text-xs text-slate-600">
          {([['rojo', 'Crítica'], ['amarillo', 'Vigilar'], ['verde', 'Normal']] as const).map(([k, t]) => (
            <span key={k} className="flex items-center gap-1"><span className="size-3 rounded-full" style={{ background: COLOR_CORREDOR[k] }} />{t}</span>
          ))}
        </span>
      }>
      <div className="h-56">
        <ResponsiveContainer>
          <BarChart data={datos} margin={{ left: -24, right: 4, top: 8 }}>
            <XAxis dataKey="zona" tick={{ fontSize: 12, fontWeight: 600 }} interval={0} tickLine={false} axisLine={false} />
            <YAxis hide domain={[0, 100]} />
            <Tooltip cursor={{ fill: 'rgba(148,163,184,.12)' }}
              formatter={(_, __, item) => [`${(item.payload as CriticidadEstacion).puntaje} pts · ${(item.payload as CriticidadEstacion).motivos.join(' · ') || 'sin alertas'}`, (item.payload as CriticidadEstacion).nombre]} />
            <Bar dataKey="alto" radius={[10, 10, 10, 10]} maxBarSize={44} className="cursor-pointer"
              onClick={(d) => onSeleccion((d as unknown as CriticidadEstacion).zona)}>
              {datos.map((e) => (
                <Cell key={e.zona} fill={COLOR_CORREDOR[e.estado]} fillOpacity={seleccion && seleccion !== e.zona ? 0.55 : 1}
                  stroke={seleccion === e.zona ? '#0f172a' : undefined} strokeWidth={seleccion === e.zona ? 2 : 0} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-slate-500">Alto de la barra = nivel de alerta de la estación. Toca una barra para verla en el mapa.</p>
    </Tarjeta>
  );
}

function MapaLinea({ estaciones, escenario, usuario, clima, probabilidad, piezas, informes, actividades, usuarios, operadoras, hoy }: {
  estaciones: CriticidadEstacion[]; escenario: Escenario | null; usuario: Usuario; clima: EstadoClima; probabilidad: number;
  piezas: Pieza[]; informes: Informe[]; actividades: Actividad[]; usuarios: Usuario[]; operadoras: string[]; hoy: string;
}) {
  const [seleccion, setSeleccion] = useState<Zona | null>(null);
  const [aviso, setAviso] = useState('');
  const critica = estacionMasCritica(estaciones, escenario);
  const zona = seleccion ?? critica?.zona ?? null;
  const ranking = [...estaciones].filter((e) => e.estado !== 'verde' || e.zona === critica?.zona).sort((a, b) => b.puntaje - a.puntaje).slice(0, 6);
  const enviadas = actividades.filter((a) => a.origen === 'administracion' && a.fecha === hoy);
  const nombreDe = (id: string) => usuarios.find((u) => u.id_usuario === id)?.nombre;

  const enviar = (est: CriticidadEstacion, operadora: string) => {
    const pieza = piezas.filter((p) => p.operadora === operadora && p.zona === est.zona)
      .sort((a, b) => a.porcentaje_vida_util - b.porcentaje_vida_util)[0];
    despacharTarea({
      operadora, zona: est.zona, origen: 'administracion', operador: null, id_pieza: pieza?.id_pieza,
      descripcion: escenario?.activo
        ? `Prioridad de Administración · ${escenario.titulo}: asegurar ${est.nombre}`
        : `Prioridad de Administración: revisión en ${est.nombre}`,
    });
    setAviso(`Prioridad enviada al supervisor de ${operadora} para ${est.nombre}: la asigna con 1 clic a quien esté libre y le llega como tarea prioritaria.`);
  };

  const acciones = (est: CriticidadEstacion) => (
    <div className="space-y-2">
      <dl className="grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-4">
        <div className="rounded-lg bg-white p-2 ring-1 ring-slate-200"><dt className="text-slate-500">En rojo</dt><dd className="text-lg font-bold text-red-600">{est.rojas}</dd></div>
        <div className="rounded-lg bg-white p-2 ring-1 ring-slate-200"><dt className="text-slate-500">Correctivos 30 d</dt><dd className="text-lg font-bold">{est.correctivos30d}</dd></div>
        <div className="rounded-lg bg-white p-2 ring-1 ring-slate-200"><dt className="text-slate-500">Trabajos hoy</dt><dd className="text-lg font-bold">{est.trabajosHoy}</dd></div>
        <div className="rounded-lg bg-white p-2 ring-1 ring-slate-200"><dt className="flex items-center justify-center gap-1 text-slate-500"><Waves className="size-3" /> Agua</dt>
          <dd className="text-lg font-bold">{caudalEstacionLs(clima.vigente, est.zona).toLocaleString('es-EC')} <span className="text-xs font-medium">L/s</span></dd></div>
      </dl>
      <p className="text-xs font-semibold uppercase text-slate-500">Enviar prioridad al supervisor de</p>
      <div className="flex flex-wrap gap-2">
        {operadoras.map((o) => (
          <button key={o} type="button" onClick={() => enviar(est, o)}
            className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-white shadow-sm ring-2 ring-transparent hover:ring-acento-400"
            style={{ background: colorOperadora(o) }}>
            <Send className="size-4" /> {o}
          </button>
        ))}
      </div>
      {aviso && <p role="status" className="rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800">{aviso}</p>}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <PanelClima clima={clima} probabilidad={probabilidad} escenario={escenario} usuario={usuario} piezas={piezas} />
        <Tarjeta titulo="Estaciones con alerta" icono={<TriangleAlert className="size-5" />}
          accion={critica && <span className="rounded-full bg-marca-600 px-2 py-0.5 text-xs font-bold text-white">Más crítica: {critica.nombre}</span>}>
          {!ranking.length && <p className="text-sm text-slate-500">Ninguna estación en alerta.</p>}
          <ul className="space-y-1">
            {ranking.map((e) => (
              <li key={e.zona}>
                <button type="button" onClick={() => setSeleccion(e.zona)} aria-pressed={e.zona === zona}
                  className={`flex min-h-11 w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white ${e.zona === zona ? 'bg-white font-semibold ring-1 ring-slate-200' : ''}`}>
                  <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${e.estado === 'rojo' ? 'animate-pulse' : ''}`} style={{ background: COLOR_SEMAFORO[e.estado] }} />
                  <span className="flex-1">{e.nombre}{e.motivos.length > 0 && <span className="block text-xs font-normal text-slate-500">{e.motivos.join(' · ')}</span>}</span>
                  <strong className="tabular-nums">{e.puntaje}</strong>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-500">Elige una estación para enviar la prioridad al supervisor desde el mapa.</p>
        </Tarjeta>
      </div>

      <CorredorEstaciones estaciones={estaciones} seleccion={zona} onSeleccion={setSeleccion} />

      <MapaMetro estaciones={estaciones} piezas={piezas} informes={informes} actividades={actividades} operadoras={operadoras}
        zona={zona} onZona={setSeleccion} critica={critica?.zona} accionesEstacion={acciones} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        <CuadrillaRadio rolObjetivo="Supervisor" usuarios={usuarios} actividades={actividades} escenario={escenario} />
        <Tarjeta titulo="Prioridades enviadas hoy" icono={<Send className="size-5" />}>
          {enviadas.length === 0 && <p className="text-sm text-slate-500">Aún no se enviaron prioridades.</p>}
          <ul className="divide-y divide-slate-100">
            {enviadas.map((a) => (
              <li key={a.id_actividad} className="py-2 text-sm">
                <p className="font-medium">{a.zona ? ZONAS[a.zona] : ''} · <span style={{ color: colorTextoOperadora(a.operadora) }}>{a.operadora}</span></p>
                <p className="text-xs text-slate-500">
                  {a.operador_asignado ? `asignada a ${nombreDe(a.operador_asignado) ?? a.operador_asignado}` : 'esperando asignación del supervisor'} · <EstadoChip estado={a.estado} />
                </p>
              </li>
            ))}
          </ul>
        </Tarjeta>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Riesgo y ROI
// ---------------------------------------------------------------------

function AnalisisRiesgo({ piezas, informes }: { piezas: Pieza[]; informes: Informe[] }) {
  const ranking = useMemo(() => rankingRiesgo(piezas, informes).slice(0, 10), [piezas, informes]);
  const hoy = fechaTurno();
  const proyCorrectivos = proyectar(informes, 'correctivos', hoy.slice(0, 7));
  const [vida, setVida] = useState(30);
  const [operadora, setOperadora] = useState(piezas[0]?.operadora ?? 'CAF');
  const ops = [...new Set(piezas.map((p) => p.operadora))];
  const tarifa = PARAMETROS.tarifaHora[operadora] ?? PARAMETROS.porDefecto.tarifaHora;
  const falla = PARAMETROS.costoFallaEnServicio[operadora] ?? PARAMETROS.porDefecto.costoFallaEnServicio;
  const costoPrev = tarifa * 2 + PARAMETROS.materiales.preventivo;
  const probabilidad = Math.min(0.9, Math.max(0.1, 1 - vida / 100));
  const ahorro = falla * probabilidad;
  const roi = Math.round(((ahorro - costoPrev) / costoPrev) * 100);

  return (
    <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
      <Tarjeta titulo="Hermes · ranking de riesgo por pieza" icono={<TriangleAlert className="size-5" />} acento
        accion={<span className="text-xs text-slate-500">Correctivos próximo mes: {proyCorrectivos.valor} ({proyCorrectivos.tendencia})</span>}>
        {ranking.length === 0 && <p className="text-sm text-slate-500">Sin piezas en el catálogo para esta selección.</p>}
        <ul className="divide-y divide-slate-100">
          {ranking.map((r) => (
            <li key={r.pieza.id_pieza} className="flex items-center gap-3 py-2">
              <span className="w-10 text-right text-lg font-bold tabular-nums">{r.puntaje}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{r.pieza.nombre_visible} <span className="text-xs text-slate-400">{r.pieza.operadora}</span></p>
                <p className="truncate text-xs text-slate-500">{r.explicacion}{r.recurrente ? ' · falla recurrente' : ''}</p>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COLOR_NIVEL[nivelRiesgo(r.puntaje)]}`}>{r.nivel}</span>
            </li>
          ))}
        </ul>
      </Tarjeta>

      <Tarjeta titulo="Hermes · simulador costo-beneficio" icono={<Sparkles className="size-5" />} acento>
        <label className="block text-xs text-slate-500">Operadora
          <select className={`${campo} mt-1`} value={operadora} onChange={(e) => setOperadora(e.target.value)}>
            {(ops.length ? ops : [operadora]).map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </label>
        <label className="mt-3 block text-xs text-slate-500">Vida útil restante de la pieza: <strong>{vida}%</strong>
          <input type="range" min={0} max={100} value={vida} onChange={(e) => setVida(Number(e.target.value))} className="mt-1 w-full accent-acento-600" />
        </label>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <dt className="text-slate-500">Costo preventivo (2 h)</dt><dd className="text-right tabular-nums">{usd(costoPrev)}</dd>
          <dt className="text-slate-500">Probabilidad de falla</dt><dd className="text-right tabular-nums">{Math.round(probabilidad * 100)}%</dd>
          <dt className="text-slate-500">Costo de falla en servicio</dt><dd className="text-right tabular-nums">{usd(falla)}</dd>
          <dt className="text-slate-500">Ahorro esperado</dt><dd className="text-right tabular-nums text-emerald-700">{usd(ahorro)}</dd>
          <dt className="font-semibold">ROI de intervenir</dt>
          <dd className={`text-right text-lg font-bold tabular-nums ${roi >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>{roi}%</dd>
        </dl>
        <p className="mt-2 text-[11px] text-slate-400">
          {vida <= 30 ? 'Pieza en rojo: intervenir ya es rentable y reduce riesgo operativo.' : 'Supuestos editables en mlEngine.PARAMETROS.'}
        </p>
      </Tarjeta>
    </div>
  );
}
