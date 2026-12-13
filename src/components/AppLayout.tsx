// Layout adaptativo PWA:
//  · móvil (< 640 px): barra de navegación inferior
//  · tablet (640–1023 px): cabecera roja con pestañas
//  · laptop/PC (≥ 1024 px): barra lateral fija
import type { ReactNode } from 'react';
import { Cloud, CloudOff, HardDrive, LogOut, TrainFront } from 'lucide-react';
import { etiquetaRol, type Usuario } from '../types/metro';
import { useConexion, type EstadoConexion } from '../hooks/useDatos';
import { simularSinRed } from '../services/metroService';
import { colorOperadora } from './ui';
import SelectorTamanoLetra from './SelectorTamanoLetra';
import BotonModoNocturno from './ModoNocturno';
import ReportarIncidencia from './ReportarIncidencia';
import { FrisoPoligonal } from './Decoracion';

export interface Seccion<T extends string = string> {
  id: T;
  etiqueta: string;
  /** Rótulo breve para la barra inferior del móvil. */
  corta?: string;
  icono: ReactNode;
  insignia?: number;
  /** Sección de Hermes: se resalta con el color de acento. */
  hermes?: boolean;
}

interface Props<T extends string> {
  usuario: Usuario;
  secciones: Seccion<T>[];
  activa: T;
  onCambiar: (id: T) => void;
  onSalir: () => void;
  children: ReactNode;
  /** Sube el botón «Reportar incidencia» cuando la vista tiene su propia barra inferior (cierre de actividad). */
  elevarBotonFlotante?: boolean;
}

function Insignia({ n }: { n?: number }) {
  if (!n) return null;
  return <span className="ml-auto min-w-5 rounded-full bg-amber-700 px-1.5 text-center text-[10px] font-bold leading-5 text-white">{n > 99 ? '99+' : n}</span>;
}

const CONEXION: Record<EstadoConexion, { texto: string; icono: typeof Cloud; claro: string; oscuro: string; punto: string }> = {
  nube: { texto: 'Nube · en vivo', icono: Cloud, claro: 'bg-emerald-50 text-emerald-700 ring-emerald-200', oscuro: 'bg-white text-emerald-700 ring-white', punto: 'bg-emerald-500 animate-pulse' },
  sin_conexion: { texto: 'Sin red · local', icono: CloudOff, claro: 'bg-amber-50 text-amber-700 ring-amber-200', oscuro: 'bg-amber-100 text-amber-800 ring-amber-100', punto: 'bg-amber-500' },
  local: { texto: 'Local', icono: HardDrive, claro: 'bg-slate-100 text-slate-600 ring-slate-200', oscuro: 'bg-white/15 text-white ring-white/30', punto: 'bg-slate-400' },
};

/**
 * Indicador Nube / Sin red / Local. También es el simulador de conectividad de la demo: al tocarlo se corta
 * la red de Firestore en este dispositivo (como bajo tierra) y al tocarlo otra vez se recupera y se sube la cola.
 * `sobreRojo` = se dibuja sobre la cabecera roja.
 */
export function IndicadorConexion({ sobreRojo = false }: { sobreRojo?: boolean }) {
  const { estado, detalle, simulada, pendientes } = useConexion();
  const c = CONEXION[estado];
  const Icono = c.icono;
  const texto = simulada ? `Sin señal (simulada)${pendientes ? ` · ${pendientes} en cola` : ''}` : c.texto;
  const clases = `inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-semibold ring-1 ${sobreRojo ? c.oscuro : c.claro}`;
  const contenido = (
    <>
      <span className={`size-1.5 rounded-full ${c.punto}`} />
      <Icono className="size-3.5" />
      <span className={sobreRojo ? 'hidden min-[400px]:inline' : ''}>{texto}</span>
    </>
  );
  if (estado === 'local') return <span title={detalle} aria-label={detalle} role="status" className={clases}>{contenido}</span>;
  return (
    <button type="button" title={detalle} aria-label={detalle} aria-pressed={simulada}
      onClick={() => void simularSinRed(!simulada)} className={`${clases} cursor-pointer hover:opacity-90`}>
      {contenido}
    </button>
  );
}

export default function AppLayout<T extends string>({ usuario, secciones, activa, onCambiar, onSalir, children, elevarBotonFlotante = false }: Props<T>) {
  const muchas = secciones.length > 5; // en el celular la barra inferior se desliza en lugar de apretar los rótulos
  const operadora = usuario.operadora;

  const chipOperadora = (
    <span className="rounded-md px-1.5 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/40"
      style={{ background: operadora ? colorOperadora(operadora) : '#334155' }}>
      {operadora ?? 'TODAS'}
    </span>
  );

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Laptop / PC: barra lateral blanca con marca roja */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="relative flex items-center gap-2.5 overflow-hidden border-b-4 border-acento-400 bg-gradient-to-br from-marca-600 to-marca-700 px-5 pb-7 pt-5 text-white">
          <span className="flex size-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/30">
            <TrainFront className="size-6" />
          </span>
          <div>
            <p className="text-lg font-bold leading-tight tracking-tight">MetroCore</p>
            <p className="text-[11px] text-marca-100">Metro de Quito · Mantenimiento</p>
          </div>
          <FrisoPoligonal alto={14} semilla={3} picos={14} />
        </div>
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
          <SelectorTamanoLetra conTitulo />
          <BotonModoNocturno />
        </div>
        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Secciones">
          {secciones.map((s) => {
            const activo = s.id === activa;
            const estilo = activo
              ? s.hermes ? 'bg-marca-600 text-white shadow-sm ring-2 ring-acento-400' : 'bg-marca-600 text-white shadow-sm'
              : s.hermes ? 'text-marca-700 hover:bg-acento-50' : 'text-slate-600 hover:bg-marca-50 hover:text-marca-700';
            return (
              <button key={s.id} type="button" onClick={() => onCambiar(s.id)} aria-current={activo ? 'page' : undefined}
                className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${estilo}`}>
                <span className="[&>svg]:size-5">{s.icono}</span>{s.etiqueta}<Insignia n={s.insignia} />
              </button>
            );
          })}
        </nav>
        <div className="border-t border-slate-200 bg-panel p-4">
          <div className="flex flex-wrap items-center gap-2">{chipOperadora}<IndicadorConexion /></div>
          <p className="mt-2 truncate text-sm font-semibold text-slate-800">{usuario.nombre}</p>
          <p className="text-xs text-slate-500">{etiquetaRol(usuario.rol)} · turno {usuario.turno_horario}</p>
          <button type="button" onClick={onSalir}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white py-2 text-sm font-medium text-slate-700 hover:border-marca-200 hover:bg-marca-50 hover:text-marca-700">
            <LogOut className="size-4" /> Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Móvil y tablet: cabecera roja */}
      <header className="no-print sticky top-0 z-20 border-b-[3px] border-acento-400 bg-gradient-to-r from-marca-600 to-marca-700 pt-safe text-white shadow-md lg:hidden">
        <div className="flex items-center gap-2 px-4 py-3">
          <TrainFront className="size-6" />
          <p className="font-bold tracking-tight">MetroCore</p>
          {chipOperadora}
          <span className="ml-auto hidden text-right text-xs sm:block">
            <span className="block font-semibold">{usuario.nombre}</span>
            <span className="text-marca-100">{etiquetaRol(usuario.rol)}</span>
          </span>
          <span className="ml-auto sm:ml-2"><IndicadorConexion sobreRojo /></span>
          <button type="button" onClick={onSalir} aria-label="Cerrar sesión" className="flex size-11 items-center justify-center rounded-lg hover:bg-white/15">
            <LogOut className="size-5" />
          </button>
        </div>
        <div className="flex items-center justify-between gap-2 px-4 pb-2">
          <span className="truncate text-[11px] text-marca-100 sm:hidden">{etiquetaRol(usuario.rol)} · {usuario.nombre}</span>
          <span className="ml-auto flex items-center gap-1.5"><SelectorTamanoLetra sobreRojo /><BotonModoNocturno sobreRojo /></span>
        </div>
        {/* Tablet: pestañas */}
        <nav className="hidden gap-1 overflow-x-auto px-3 pb-2 sm:flex" aria-label="Secciones">
          {secciones.map((s) => {
            const activo = s.id === activa;
            return (
              <button key={s.id} type="button" onClick={() => onCambiar(s.id)} aria-current={activo ? 'page' : undefined}
                className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${
                  activo ? (s.hermes ? 'bg-acento-600 text-white' : 'bg-white text-marca-700') : 'text-white/90 hover:bg-white/15'}`}>
                <span className="[&>svg]:size-4">{s.icono}</span>{s.etiqueta}<Insignia n={s.insignia} />
              </button>
            );
          })}
        </nav>
      </header>

      <main className={`mx-auto max-w-7xl px-3 pt-4 sm:px-6 lg:px-8 lg:pt-6 ${usuario.rol === 'Administrativo' ? 'pb-28 sm:pb-8' : 'pb-44 sm:pb-24'}`}>{children}</main>

      <ReportarIncidencia usuario={usuario} elevado={elevarBotonFlotante} />

      {/* Móvil: barra inferior blanca */}
      <nav className={`no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-safe shadow-[0_-4px_12px_rgba(15,23,42,0.06)] backdrop-blur sm:hidden ${muchas ? 'flex snap-x overflow-x-auto [scrollbar-width:none]' : 'grid'}`}
        style={muchas ? undefined : { gridTemplateColumns: `repeat(${secciones.length}, minmax(0, 1fr))` }} aria-label="Secciones">
        {secciones.map((s) => {
          const activo = s.id === activa;
          const color = activo ? 'text-marca-600' : 'text-slate-500';
          return (
            <button key={s.id} type="button" onClick={() => onCambiar(s.id)} aria-current={activo ? 'page' : undefined}
              className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold leading-tight ${muchas ? 'w-[4.6rem] shrink-0 snap-start' : ''} ${color}`}>
              {activo && <span className={`absolute inset-x-6 top-0 h-0.5 rounded-full ${s.hermes ? 'bg-acento-400' : 'bg-marca-600'}`} />}
              <span className="[&>svg]:size-6">{s.icono}</span>
              <span className="max-w-full truncate px-0.5">{s.corta ?? s.etiqueta}</span>
              {!!s.insignia && (
                <span className="absolute right-1/2 top-1 translate-x-5 rounded-full bg-amber-700 px-1 text-[9px] font-bold leading-4 text-white">{s.insignia}</span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
