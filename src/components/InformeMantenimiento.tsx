// Informe de Mantenimiento en formato predeterminado, listo para imprimir o guardar como PDF.
// Incluye checklist con hallazgos, cadena de los últimos 4 antecedentes, evidencia, indicadores
// de Hermes (costo, ahorro, ROI y riesgo) y el flujo Entrega → Recepción → Verificación → Aprobación.
import { ArrowLeft, Printer } from 'lucide-react';
import {
  ETAPAS_FLUJO, ETIQUETA_RESULTADO, ZONAS, etiquetaRol, nombreOperadora, type Actividad, type Informe, type Usuario,
} from '../types/metro';
import { botonPrimario, botonSecundario } from './ui';
import ListaAntecedentes from './Antecedentes';
import { nivelRiesgo } from '../utils/mlEngine';

const usd = (n: number) => n.toLocaleString('es-EC', { style: 'currency', currency: 'USD' });
const ETAPA: Record<string, string> = { entrega: 'Entrega', recepcion: 'Recepción', verificacion: 'Verificación', aprobacion: 'Aprobación' };
const RESPONSABLE_ETAPA: Record<string, string> = {
  entrega: 'Operador o mantenedor', recepcion: 'Supervisor', verificacion: 'Supervisor', aprobacion: 'Supervisor',
};

export default function InformeMantenimiento({ informe, operador, usuarios = [], actividad, onCerrar }: {
  informe: Informe; operador?: Usuario; usuarios?: Usuario[]; actividad?: Actividad; onCerrar: () => void;
}) {
  const nombreDe = (id: string) => usuarios.find((u) => u.id_usuario === id)?.nombre;
  const responsable = usuarios.find((u) => u.id_usuario === informe.operador_asignado) ?? (operador?.id_usuario === informe.operador_asignado ? operador : undefined);
  const roi = informe.costo_mantenimiento ? Math.round(((informe.ahorro_estimado - informe.costo_mantenimiento) / informe.costo_mantenimiento) * 100) : 0;

  const fila = (etiqueta: string, valor: string | number | undefined) => (
    <tr className="border-b border-slate-200">
      <th className="w-2/5 bg-slate-50 px-2 py-1.5 text-left font-medium text-slate-600">{etiqueta}</th>
      <td className="px-2 py-1.5">{valor === undefined || valor === '' ? '—' : valor}</td>
    </tr>
  );
  const titulo = (n: number, texto: string) => <h2 className="mt-4 mb-1 font-semibold text-marca-700">{n}. {texto}</h2>;

  return (
    <div>
      <div className="no-print mb-3 flex flex-wrap gap-2">
        <button type="button" className={botonSecundario} onClick={onCerrar}><ArrowLeft className="size-4" /> Volver</button>
        <button type="button" className={botonPrimario} onClick={() => window.print()}>
          <Printer className="size-4" /> Imprimir / Guardar PDF
        </button>
        <p className="w-full text-xs text-slate-500">Para PDF, elige «Guardar como PDF» como impresora.</p>
      </div>

      <article className="area-impresion mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 text-sm shadow-sm sm:p-8">
        <header className="flex items-start justify-between gap-4 border-b-4 border-marca-600 pb-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-marca-600">Metro de Quito · MetroCore</p>
            <h1 className="text-xl font-bold">Informe de Mantenimiento</h1>
            <p className="text-slate-600">{nombreOperadora(informe.operadora)} ({informe.operadora})</p>
          </div>
          <div className="text-right text-xs">
            <p className="font-mono font-semibold">{informe.id_informe}</p>
            <p>Actividad {informe.id_actividad}</p>
            <p>Cerrado {informe.cerrado_en ? new Date(informe.cerrado_en).toLocaleString('es-EC') : informe.fecha}</p>
          </div>
        </header>

        {titulo(1, 'Datos generales')}
        <table className="w-full border border-slate-200 text-sm">
          <tbody>
            {fila('Pieza / equipo', `${informe.nombre_pieza} (${informe.id_pieza})`)}
            {fila('Sistema', informe.sistema)}
            {fila('Zona', informe.zona ? `${ZONAS[informe.zona]} (${informe.zona})` : undefined)}
            {fila('Fecha del turno', informe.fecha)}
            {fila('Hora inicio – fin', `${informe.hora_inicio} – ${informe.hora_fin} (${informe.duracion_min} min)`)}
            {fila('Tipo de trabajo', informe.tipo_trabajo)}
            {fila('Resultado', informe.tipo_observacion?.replace(/_/g, ' '))}
            {fila('Operador o mantenedor', responsable ? `${responsable.nombre} (${responsable.usuario})` : informe.operador_asignado)}
          </tbody>
        </table>

        {titulo(2, 'Lista de chequeo y hallazgos')}
        {informe.checklist?.length ? (
          <table className="w-full border border-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr><th className="px-2 py-1.5">#</th><th className="px-2 py-1.5">Ítem</th><th className="px-2 py-1.5">Resultado</th><th className="px-2 py-1.5">Hallazgo / observación</th></tr>
            </thead>
            <tbody>
              {informe.checklist.map((i, n) => (
                <tr key={i.id_item} className="border-t border-slate-200 align-top">
                  <td className="px-2 py-1.5 tabular-nums">{n + 1}</td>
                  <td className="px-2 py-1.5">{i.descripcion}</td>
                  <td className={`px-2 py-1.5 font-medium ${i.resultado === 'nok' ? 'text-red-700' : i.resultado === 'observacion' ? 'text-amber-700' : i.resultado === 'ok' ? 'text-emerald-700' : ''}`}>
                    {ETIQUETA_RESULTADO[i.resultado]}
                  </td>
                  <td className="px-2 py-1.5">{i.hallazgo || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-slate-500">Sin lista de chequeo.</p>}

        {titulo(3, 'Observaciones')}
        <p className="min-h-12 whitespace-pre-wrap rounded border border-slate-200 p-2">{informe.observaciones || 'Sin observaciones.'}</p>
        {informe.audio_nota && (
          <div className="mt-1">
            <audio controls src={informe.audio_nota} className="no-print h-10 w-full max-w-sm" />
            <p className="text-xs text-slate-500">Incluye nota de voz adjunta (disponible en la app).</p>
          </div>
        )}

        {titulo(4, `Antecedentes (últimos ${informe.antecedentes?.length ?? 0} de 4)`)}
        <ListaAntecedentes antecedentes={informe.antecedentes ?? []} nombreDe={nombreDe} impresion />

        {titulo(5, 'Evidencia fotográfica')}
        {informe.foto_evidencia_url
          ? <img src={informe.foto_evidencia_url} alt={`Evidencia de ${informe.nombre_pieza}`} className="max-h-72 rounded border border-slate-200 object-contain" />
          : <p className="text-slate-500">Sin foto adjunta.</p>}

        {titulo(6, 'Indicadores estimados por Hermes')}
        <table className="w-full border border-slate-200 text-sm">
          <tbody>
            {fila('Duración', `${informe.duracion_min} min`)}
            {fila('Costo del mantenimiento', `${usd(informe.costo_mantenimiento)} = horas × tarifa de la operadora + materiales`)}
            {fila('Ahorro estimado (falla evitada)', `${usd(informe.ahorro_estimado)} = costo de falla en servicio × probabilidad evitada`)}
            {fila('ROI de la intervención', `${roi} % = (ahorro − costo) ÷ costo`)}
            {fila('Riesgo operativo (0–100)', `${informe.riesgo_score} · ${nivelRiesgo(informe.riesgo_score)}`)}
          </tbody>
        </table>

        {titulo(7, 'Trazabilidad: Entrega → Recepción → Verificación → Aprobación')}
        <table className="w-full border border-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr><th className="px-2 py-1.5">Etapa</th><th className="px-2 py-1.5">Responsable</th><th className="px-2 py-1.5">Fecha y hora</th><th className="px-2 py-1.5">Firma</th></tr>
          </thead>
          <tbody>
            {ETAPAS_FLUJO.map((e) => {
              const f = actividad?.firmas?.find((x) => x.etapa === e && x.conforme);
              return (
                <tr key={e} className="border-t border-slate-200">
                  <td className="px-2 py-2 font-medium">{ETAPA[e]}</td>
                  <td className="px-2 py-2">{f ? f.responsable : RESPONSABLE_ETAPA[e]}</td>
                  <td className="px-2 py-2">{f ? new Date(f.fecha_hora).toLocaleString('es-EC') : 'Pendiente'}</td>
                  <td className="w-32 px-2 py-2">{f ? '✔ conforme' : <span className="inline-block w-24 border-b border-slate-400">&nbsp;</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-6 text-[10px] text-slate-400">
          Generado por MetroCore · costos, ahorros y riesgo estimados por Hermes con supuestos editables de Ingeniería Industrial.
          {operador ? ` · Emitido por ${operador.nombre} (${etiquetaRol(operador.rol)}).` : ''}
        </p>
      </article>
    </div>
  );
}
