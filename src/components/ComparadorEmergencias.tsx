// Comparador de tiempo ahorrado: duración publicada en noticias vs. tiempo estimado con MetroCore.
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, Newspaper, Timer } from 'lucide-react';
import type { Escenario } from '../types/metro';
import {
  INCIDENTES_NOTICIAS, NOMBRE_FASE,
  compararIncidente, comparadorCSV, formatoMin, incidenteDeEscenario, nombreZonaIncidente, type ResultadoComparacion,
} from '../utils/emergencia';
import { descargarTexto } from '../utils/importador';
import { GRAFICO, Kpi, Tarjeta, botonPrimario } from './ui';

const miles = (n: number) => n.toLocaleString('es-EC');
const usd = (n: number) => n.toLocaleString('es-EC', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/** Resultados del comparador (noticias + escenario simulado activo). Se reutiliza en la exportación. */
export function resultadosComparador(adopcion: number, escenario: Escenario | null): ResultadoComparacion[] {
  const base = INCIDENTES_NOTICIAS.map((i) => compararIncidente(i, adopcion));
  return escenario?.activo ? [compararIncidente(incidenteDeEscenario(escenario), adopcion), ...base] : base;
}

export function exportarComparador(adopcion: number, escenario: Escenario | null) {
  descargarTexto('comparador_emergencias_metrocore.csv', comparadorCSV(resultadosComparador(adopcion, escenario), adopcion));
}

export default function ComparadorEmergencias({ escenario }: { escenario: Escenario | null }) {
  const [adopcion, setAdopcion] = useState(0.8);
  const resultados = useMemo(() => resultadosComparador(adopcion, escenario), [adopcion, escenario]);
  const [elegido, setElegido] = useState(INCIDENTES_NOTICIAS[3].id);
  const detalle = resultados.find((r) => r.incidente.id === elegido) ?? resultados[0];
  const reales = resultados.filter((r) => !r.incidente.id.startsWith('SIM-'));
  const total = {
    hist: reales.reduce((s, r) => s + r.historico_min, 0),
    mc: reales.reduce((s, r) => s + r.metrocore_min, 0),
    viajes: reales.reduce((s, r) => s + r.viajes_protegidos, 0),
    usd: reales.reduce((s, r) => s + r.usd_protegidos, 0),
  };
  const grafico = resultados.map((r) => ({
    nombre: r.incidente.id.startsWith('SIM-') ? 'Simulación' : r.incidente.fecha,
    Histórico: r.historico_min, MetroCore: r.metrocore_min,
  }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi etiqueta="Minutos fuera de servicio (noticias)" valor={miles(total.hist)} detalle={`${reales.length} incidentes con duración publicada`} />
        <Kpi etiqueta="Estimado con MetroCore" valor={miles(total.mc)} detalle={`ahorro ${formatoMin(total.hist - total.mc)} (${Math.round(((total.hist - total.mc) / total.hist) * 100)}%)`} tono="verde" />
        <Kpi etiqueta="Viajes protegidos" valor={miles(total.viajes)} detalle="oportunidades de viaje, no personas únicas" tono="azul" />
        <Kpi etiqueta="Recaudación protegida" valor={usd(total.usd)} detalle={`tarifa USD 0,45 · orientativo`} tono="azul" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Tarjeta acento titulo="Hermes · noticias reales vs. simulación MetroCore" icono={<Timer className="size-5" />}
          accion={
            <button type="button" className={`${botonPrimario} px-3! py-1.5! text-xs`} onClick={() => exportarComparador(adopcion, escenario)}>
              <Download className="size-3.5" /> CSV
            </button>
          }>
          <label className="block text-xs text-slate-500">
            Adopción efectiva de MetroCore (k): <strong>{Math.round(adopcion * 100)}%</strong>
            <input type="range" min={0} max={100} step={5} value={adopcion * 100} onChange={(e) => setAdopcion(Number(e.target.value) / 100)}
              className="mt-1 w-full accent-acento-600" />
          </label>
          <div className="mt-2 h-64">
            <ResponsiveContainer>
              <BarChart data={grafico} margin={{ left: -8, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="nombre" tick={{ fontSize: 11 }} />
                <YAxis unit=" min" tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatoMin(Number(v))} />
                <Legend />
                <Bar dataKey="Histórico" fill={GRAFICO.neutroOscuro} radius={[6, 6, 0, 0]} />
                <Bar dataKey="MetroCore" fill={GRAFICO.acento} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-xs uppercase text-slate-500">
                <tr><th className="py-2">Incidente</th><th>Publicado</th><th>MetroCore</th><th>Ahorro</th><th>Viajes protegidos</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {resultados.map((r) => (
                  <tr key={r.incidente.id} onClick={() => setElegido(r.incidente.id)}
                    className={`cursor-pointer ${r.incidente.id === detalle?.incidente.id ? 'bg-acento-50' : 'hover:bg-slate-50'}`}>
                    <td className="py-2">
                      <p className="font-medium">{r.incidente.titulo}</p>
                      <p className="text-xs text-slate-500">{r.incidente.fecha} · {nombreZonaIncidente(r.incidente)} · alcance {Math.round(r.incidente.alcance * 100)}%</p>
                    </td>
                    <td>{formatoMin(r.historico_min)}</td>
                    <td className="font-semibold text-marca-700">{formatoMin(r.metrocore_min)}</td>
                    <td className="text-emerald-700">−{formatoMin(r.ahorro_min)} ({r.ahorro_pct}%)</td>
                    <td>{miles(r.viajes_protegidos)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Tarjeta>

        {detalle && (
          <Tarjeta titulo="Desglose de indicadores" icono={<Newspaper className="size-5" />}>
            <p className="font-semibold">{detalle.incidente.titulo}</p>
            <p className="text-xs text-slate-500">{detalle.incidente.detalle}</p>
            <p className="mt-1 text-[11px] text-slate-400">Fuente: {detalle.incidente.fuente}</p>
            <table className="mt-3 w-full text-xs">
              <thead className="text-left uppercase text-slate-500">
                <tr><th className="py-1">Fase</th><th className="text-right">Antes</th><th className="text-right">Con MetroCore</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {detalle.fases.map((f) => (
                  <tr key={f.fase}>
                    <td className="py-1.5">{NOMBRE_FASE[f.fase]}</td>
                    <td className="text-right">{f.historico} min</td>
                    <td className="text-right font-semibold text-marca-700">{f.metrocore} min</td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td className="py-1.5">Total</td>
                  <td className="text-right">{detalle.historico_min} min</td>
                  <td className="text-right text-marca-700">{detalle.metrocore_min} min</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-3 text-xs text-slate-600">
              Ahorro: <strong className="text-emerald-700">{formatoMin(detalle.ahorro_min)} ({detalle.ahorro_pct}%)</strong>
            </p>
          </Tarjeta>
        )}
      </div>
    </div>
  );
}
