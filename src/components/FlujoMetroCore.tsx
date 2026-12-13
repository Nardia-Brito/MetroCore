// «Cómo funciona MetroCore»: diagrama de flujo para el pitch (público técnico y no técnico).
// Poco texto, letra grande y legible proyectado; se adapta a 1 columna en el celular.
import { Fragment } from 'react';
import {
  ArrowDown, ArrowRight, CalendarCheck, ChartColumn, CloudRain, LogIn, RefreshCw, ShieldCheck, Smartphone, Upload,
} from 'lucide-react';
import { FrisoPoligonal, SiluetaVagon } from './Decoracion';

const PASOS = [
  { n: 0, titulo: 'Ingreso', texto: 'Cada persona entra con su rol', icono: LogIn, quien: 'Todos' },
  { n: 1, titulo: 'Carga de datos', texto: 'Planificaciones PDF/Excel y órdenes de trabajo', icono: Upload, quien: 'Administrativo' },
  { n: 2, titulo: 'Planifica', texto: 'Alertas de conflicto y checklist automático', icono: CalendarCheck, quien: 'Supervisor' },
  { n: 3, titulo: 'Ejecuta en campo', texto: 'Checklist, fotos y voz desde el celular', icono: Smartphone, quien: 'Operador o mantenedor' },
  { n: 4, titulo: 'Revisa y aprueba', texto: 'Entrega → Recepción → Verificación → Aprobación', icono: ShieldCheck, quien: 'Supervisor' },
  { n: 5, titulo: 'Analiza y exporta', texto: 'KPIs abribles, costo-beneficio y Power BI', icono: ChartColumn, quien: 'Administrativo' },
  { n: 6, titulo: 'Clima y emergencias', texto: 'Alerta → OK del Administrativo → cuadrilla', icono: CloudRain, quien: 'Todos' },
  { n: 7, titulo: 'Todo sincronizado', texto: 'Sin señal guarda en cola y sube al volver', icono: RefreshCw, quien: 'Todos' },
] as const;

const COLOR_QUIEN: Record<string, string> = {
  Todos: 'bg-slate-700 text-white',
  Administrativo: 'bg-acento-600 text-white',
  Supervisor: 'bg-marca-700 text-white',
  'Operador o mantenedor': 'bg-emerald-700 text-white',
};

export default function FlujoMetroCore() {
  return (
    <section aria-label="Cómo funciona MetroCore"
      className="@container con-friso con-friso-pie relative overflow-hidden rounded-3xl border border-slate-200 bg-panel p-4 shadow-sm sm:p-6">
      <SiluetaVagon className="-right-10 -top-2 hidden w-[30rem] max-w-[60%] md:block" />
      <header className="mb-5">
        <p className="text-sm font-bold uppercase tracking-widest text-marca-600">MetroCore · Metro de Quito</p>
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-4xl">Cómo funciona MetroCore</h1>
        <p className="mt-1 text-lg text-slate-600">Del plan de la empresa al informe aprobado, en 8 pasos.</p>
      </header>
      <ol className="grid grid-cols-1 items-stretch gap-2 @3xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
        {PASOS.map((p, i) => {
          const Icono = p.icono;
          const finDeFila = i % 4 === 3;
          return (
            <Fragment key={p.n}>
              <li className="flex min-h-44 flex-col rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-marca-600 text-xl font-extrabold text-white ring-4 ring-marca-100">{p.n}</span>
                  <Icono className="size-8 text-acento-600" aria-hidden />
                </div>
                <h2 className="mt-3 text-xl font-bold leading-tight text-slate-900 [overflow-wrap:anywhere]">{p.titulo}</h2>
                <p className="mt-1 flex-1 text-base leading-snug text-slate-600">{p.texto}</p>
                <span className={`mt-3 self-start rounded-full px-3 py-1 text-sm font-semibold ${COLOR_QUIEN[p.quien]}`}>{p.quien}</span>
              </li>
              {i < PASOS.length - 1 && (
                <li aria-hidden className={`flex items-center justify-center text-marca-600 ${finDeFila ? '@3xl:col-span-7 @3xl:py-1' : ''}`}>
                  {finDeFila ? <ArrowDown className="size-8" /> : (
                    <>
                      <ArrowDown className="size-7 @3xl:hidden" />
                      <ArrowRight className="hidden size-8 @3xl:block" />
                    </>
                  )}
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
      <p className="mt-5 text-base text-slate-600">
        <strong className="text-slate-900">Hermes</strong> acompaña todo el ciclo: encuentra el informe más parecido (por palabras y sinónimos)
        y trae los últimos 4 antecedentes de cada pieza.
      </p>
      <FrisoPoligonal alto={34} semilla={11} picos={26} />
    </section>
  );
}
