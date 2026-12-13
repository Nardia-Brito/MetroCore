// «¿De dónde sale el 75 %?»: cualquier indicador se puede tocar y abre aquí las actividades, informes o datos
// que forman el número, separados en grupos (p. ej. 9 completadas · 3 que faltan), con fecha, pieza, Operador o
// mantenedor y estado, y desde cada fila se abre su informe. En el celular es una hoja inferior que se cierra
// con la X, tocando fuera o con Esc. No muestra fórmulas: la explicación la da el equipo en la exposición.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { FileText, X } from 'lucide-react';
import type { Actividad, Informe } from '../types/metro';
import { ZONAS } from '../types/metro';
import { useColeccion } from '../hooks/useDatos';
import { EstadoChip, botonSecundario } from './ui';
import InformeMantenimiento from './InformeMantenimiento';

export type TonoGrupo = 'verde' | 'rojo' | 'ambar' | 'azul' | 'slate';

export interface FilaLibre {
  etiqueta: ReactNode;
  valor?: ReactNode;
  detalle?: ReactNode;
}

export interface GrupoDetalle {
  titulo: string;
  tono?: TonoGrupo;
  actividades?: Actividad[];
  informes?: Informe[];
  filas?: FilaLibre[];
  /** Dato adicional por fila (p. ej. costo o ahorro de cada informe). */
  valorInforme?: (i: Informe) => ReactNode;
  valorActividad?: (a: Actividad) => ReactNode;
  vacio?: string;
}

export interface Detalle {
  titulo: string;
  valor?: ReactNode;
  /** Filtro activo: operadora y periodo (Semana / Mes / Trimestre / Año). */
  contexto?: string;
  grupos: GrupoDetalle[];
  /** Si viene, la ventana se abre directamente en este informe (p. ej. desde la bandeja). */
  informe?: Informe;
}

const Contexto = createContext<(d: Detalle) => void>(() => undefined);

/** Abre el detalle de un indicador desde cualquier vista. */
export const useDetalle = () => useContext(Contexto);

const TONO: Record<TonoGrupo, string> = {
  verde: 'bg-emerald-100 text-emerald-800',
  rojo: 'bg-red-100 text-red-700',
  ambar: 'bg-amber-100 text-amber-800',
  azul: 'bg-acento-100 text-acento-700',
  slate: 'bg-slate-100 text-slate-700',
};
const PASO = 40;

export function ProveedorDetalle({ children }: { children: ReactNode }) {
  const [detalle, setDetalle] = useState<Detalle | null>(null);
  const abrir = useCallback((d: Detalle) => setDetalle(d), []);
  return (
    <Contexto.Provider value={abrir}>
      {children}
      {detalle && <VentanaDetalle detalle={detalle} onCerrar={() => setDetalle(null)} />}
    </Contexto.Provider>
  );
}

/** Ventana reutilizable (también la usan la bandeja de incidencias y la de informes). */
export function Ventana({ titulo, subtitulo, onCerrar, children, ancho = 'max-w-3xl' }: {
  titulo: ReactNode; subtitulo?: ReactNode; onCerrar: () => void; children: ReactNode; ancho?: string;
}) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', tecla);
    const previo = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', tecla); document.body.style.overflow = previo; };
  }, [onCerrar]);
  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onCerrar} role="presentation">
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}
        className={`animar-subir flex max-h-[92dvh] w-full ${ancho} flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-3xl`}>
        <header className="flex items-start gap-3 border-b border-slate-200 bg-panel px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-tight text-slate-900">{titulo}</h2>
            {subtitulo && <p className="mt-0.5 text-sm text-slate-500">{subtitulo}</p>}
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar"
            className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-marca-50 hover:text-marca-700">
            <X className="size-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 pb-safe sm:px-5">{children}</div>
      </div>
    </div>
  );
}

function VentanaDetalle({ detalle, onCerrar }: { detalle: Detalle; onCerrar: () => void }) {
  const usuarios = useColeccion('usuarios');
  const informes = useColeccion('informes');
  const actividades = useColeccion('actividades');
  const [abierto, setAbierto] = useState<Informe | null>(detalle.informe ?? null);
  const nombreDe = useMemo(() => {
    const m = new Map(usuarios.map((u) => [u.id_usuario, u.nombre]));
    return (id: string) => (!id || id === 'POR-ASIGNAR' ? 'sin asignar' : m.get(id) ?? id);
  }, [usuarios]);
  const informeDe = useMemo(() => {
    const m = new Map(informes.map((i) => [i.id_actividad, i]));
    return (a: Actividad) => m.get(a.id_actividad);
  }, [informes]);

  if (abierto) {
    return (
      <Ventana titulo={`Informe ${abierto.id_informe}`} subtitulo={`${abierto.fecha} · ${abierto.nombre_pieza}`} onCerrar={onCerrar} ancho="max-w-4xl">
        <InformeMantenimiento informe={abierto} usuarios={usuarios} actividad={actividades.find((a) => a.id_actividad === abierto.id_actividad)}
          onCerrar={() => setAbierto(null)} />
      </Ventana>
    );
  }

  return (
    <Ventana onCerrar={onCerrar}
      titulo={<>{detalle.titulo}{detalle.valor !== undefined && <span className="ml-2 text-marca-600 tabular-nums">{detalle.valor}</span>}</>}
      subtitulo={detalle.contexto}>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {detalle.grupos.map((g) => (
          <a key={g.titulo} href={`#grupo-${encodeURIComponent(g.titulo)}`}
            className={`rounded-full px-3 py-1 text-sm font-bold ${TONO[g.tono ?? 'slate']}`}>
            {(g.actividades?.length ?? g.informes?.length ?? g.filas?.length ?? 0).toLocaleString('es-EC')} {g.titulo}
          </a>
        ))}
      </div>
      <div className="space-y-5">
        {detalle.grupos.map((g) => (
          <Grupo key={g.titulo} grupo={g} nombreDe={nombreDe} informeDe={informeDe} onInforme={setAbierto} />
        ))}
      </div>
    </Ventana>
  );
}

function Grupo({ grupo: g, nombreDe, informeDe, onInforme }: {
  grupo: GrupoDetalle; nombreDe: (id: string) => string; informeDe: (a: Actividad) => Informe | undefined; onInforme: (i: Informe) => void;
}) {
  const [limite, setLimite] = useState(PASO);
  const total = g.actividades?.length ?? g.informes?.length ?? g.filas?.length ?? 0;
  return (
    <section id={`grupo-${encodeURIComponent(g.titulo)}`} aria-label={g.titulo}>
      <h3 className="mb-1.5 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-600">
        <span className={`rounded-full px-2 py-0.5 text-xs ${TONO[g.tono ?? 'slate']}`}>{total.toLocaleString('es-EC')}</span>
        {g.titulo}
      </h3>
      {total === 0 && <p className="rounded-xl bg-panel p-3 text-sm text-slate-500">{g.vacio ?? 'Sin registros.'}</p>}
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {g.actividades?.slice(0, limite).map((a) => {
          const inf = informeDe(a);
          return (
            <li key={a.id_actividad} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
              <div className="min-w-0 flex-1 basis-56">
                <p className="text-sm font-semibold leading-snug">{a.descripcion}</p>
                <p className="text-xs text-slate-500">
                  {a.fecha}{a.hora_inicio_plan ? ` · ${a.hora_inicio_plan}` : ''} · {a.nombre_pieza}{a.zona ? ` · ${ZONAS[a.zona]}` : ''}
                  {' · '}{nombreDe(a.operador_asignado)} · {a.operadora}
                </p>
              </div>
              {g.valorActividad && <span className="text-sm font-semibold tabular-nums">{g.valorActividad(a)}</span>}
              <EstadoChip estado={a.estado} />
              {inf && (
                <button type="button" onClick={() => onInforme(inf)} className={`${botonSecundario} min-h-10 px-3 py-1.5 text-xs`}>
                  <FileText className="size-4" /> Informe
                </button>
              )}
            </li>
          );
        })}
        {g.informes?.slice(0, limite).map((i) => (
          <li key={i.id_informe} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-sm font-semibold leading-snug">{i.nombre_pieza} <span className="font-normal text-slate-500">· {i.tipo_trabajo ?? 'preventivo'}</span></p>
              <p className="text-xs text-slate-500">
                {i.fecha} · {i.hora_inicio}–{i.hora_fin}{i.zona ? ` · ${ZONAS[i.zona]}` : ''} · {nombreDe(i.operador_asignado)} · {i.operadora}
              </p>
            </div>
            {g.valorInforme && <span className="text-sm font-semibold tabular-nums">{g.valorInforme(i)}</span>}
            <button type="button" onClick={() => onInforme(i)} className={`${botonSecundario} min-h-10 px-3 py-1.5 text-xs`}>
              <FileText className="size-4" /> Abrir
            </button>
          </li>
        ))}
        {g.filas?.slice(0, limite).map((f, n) => (
          <li key={n} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 py-2.5 text-sm">
            <span className="min-w-0 flex-1 basis-48 font-medium">{f.etiqueta}</span>
            {f.valor !== undefined && <strong className="tabular-nums">{f.valor}</strong>}
            {f.detalle && <span className="w-full text-xs text-slate-500">{f.detalle}</span>}
          </li>
        ))}
      </ul>
      {total > limite && (
        <button type="button" onClick={() => setLimite((l) => l + PASO * 5)} className={`${botonSecundario} mt-2 w-full`}>
          Mostrar más ({(total - limite).toLocaleString('es-EC')} restantes)
        </button>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------
// Detalles de uso frecuente
// ---------------------------------------------------------------------

const exigible = (a: Actividad, hoy: string) => a.estado !== 'cancelada' && a.fecha <= hoy;
const recientes = (a: Actividad, b: Actividad) => b.fecha.localeCompare(a.fecha) || (b.hora_inicio_plan ?? '').localeCompare(a.hora_inicio_plan ?? '');

/** Cumplimiento: actividades exigibles separadas en completadas y las que faltan. */
export function detalleCumplimiento(titulo: string, actividades: Actividad[], hoy: string, contexto?: string): Detalle {
  const exigibles = actividades.filter((a) => exigible(a, hoy)).sort(recientes);
  const hechas = exigibles.filter((a) => a.estado === 'completada');
  const faltan = exigibles.filter((a) => a.estado !== 'completada');
  const pct = exigibles.length ? Math.round((hechas.length / exigibles.length) * 100) : 0;
  return {
    titulo, valor: `${pct} %`, contexto: `${contexto ? `${contexto} · ` : ''}${exigibles.length} actividades exigibles`,
    grupos: [
      { titulo: 'completadas', tono: 'verde', actividades: hechas },
      { titulo: 'que faltan', tono: 'rojo', actividades: faltan, vacio: 'No falta ninguna actividad.' },
    ],
  };
}
