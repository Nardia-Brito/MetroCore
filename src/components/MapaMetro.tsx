// «Mapa de la línea» del Administrativo: mapa interactivo de la Primera Línea con las estaciones en alerta
// (semáforo), la estación más crítica marcada y, al elegir una estación, sus acciones de alerta (enviar la
// prioridad al supervisor) y las operadoras; cada una abre su modelo 3D y sus errores/fallas.
import { useMemo, useState, type ReactNode } from 'react';
import { Box, MapPin, TriangleAlert, Wrench } from 'lucide-react';
import Visor3D from './Visor3D';
import { BarraVida, EstadoChip, PuntoSemaforo, Tarjeta, colorOperadora, colorTextoOperadora } from './ui';
import { LINEA, ZONAS, nombreOperadora, type Actividad, type Informe, type Pieza, type Zona } from '../types/metro';
import { piezasDeEstacion, type CriticidadEstacion } from '../utils/emergencia';
import { fechaTurno } from '../utils/fechas';
import { COLOR_SEMAFORO } from '../utils/piezas';
import { masRecientePrimero } from '../utils/antecedentes';

const ALTO = 640;
const posicion = (i: number) => ({ x: 110 + 46 * Math.sin((i / (LINEA.length - 1)) * Math.PI * 1.25), y: ALTO - 40 - i * 40 });

export default function MapaMetro({ estaciones, piezas, informes, actividades, operadoras, zona: zonaControlada, onZona, critica, accionesEstacion }: {
  estaciones: CriticidadEstacion[]; piezas: Pieza[]; informes: Informe[]; actividades: Actividad[]; operadoras: string[];
  /** Estación elegida (controlada desde la vista) y la más crítica, que se marca en el mapa. */
  zona?: Zona | null; onZona?: (z: Zona) => void; critica?: Zona;
  /** Acciones de alerta de la estación elegida (p. ej. enviar la prioridad al supervisor). */
  accionesEstacion?: (e: CriticidadEstacion) => ReactNode;
}) {
  const [zonaPropia, setZonaPropia] = useState<Zona | null>(null);
  const zona = zonaControlada !== undefined ? zonaControlada : zonaPropia;
  const [empresa, setEmpresa] = useState<string | null>(null);
  const [pieza, setPieza] = useState<string | null>(null);
  const porZona = useMemo(() => new Map(estaciones.map((e) => [e.zona, e])), [estaciones]);
  const est = zona ? porZona.get(zona) : undefined;
  const puntos = LINEA.map((z, i) => ({ z, ...posicion(i) }));
  const trazo = puntos.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const qu = puntos[0];

  const elegirZona = (z: Zona) => { setZonaPropia(z); onZona?.(z); setPieza(null); };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)]">
      <Tarjeta titulo="Mapa de la Primera Línea" icono={<MapPin className="size-5" />}>
        <svg viewBox={`0 0 300 ${ALTO}`} className="mx-auto h-[520px] w-full max-w-sm lg:h-[640px]" role="img" aria-label="Mapa de la Primera Línea del Metro de Quito">
          <text x="10" y="18" className="fill-slate-400 text-[11px] font-semibold uppercase">Norte ▲</text>
          <text x="10" y={ALTO - 6} className="fill-slate-400 text-[11px] font-semibold uppercase">Sur ▼</text>
          {/* Ramal a Talleres y Cocheras */}
          <path d={`M${qu.x},${qu.y} L${qu.x - 60},${qu.y + 24}`} stroke="#94a3b8" strokeWidth={4} strokeDasharray="6 4" fill="none" />
          <rect x={qu.x - 92} y={qu.y + 16} width={34} height={16} rx={4} className="fill-slate-300" />
          <text x={qu.x - 75} y={qu.y + 28} textAnchor="middle" className="fill-slate-700 text-[9px] font-bold">TYC</text>
          <path d={trazo} stroke="#dc2626" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={0.9} />
          {puntos.map(({ z, x, y }) => {
            const e = porZona.get(z);
            const activa = z === zona;
            const color = COLOR_SEMAFORO[e?.estado ?? 'verde'];
            return (
              <g key={z} role="button" tabIndex={0} aria-label={`${ZONAS[z]}${activa ? ' (seleccionada)' : ''}`} aria-pressed={activa}
                onClick={() => elegirZona(z)} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); elegirZona(z); } }}
                className="cursor-pointer outline-none">
                {activa && <circle cx={x} cy={y} r={17} fill="none" stroke="#2563eb" strokeWidth={3} className="animate-pulse" />}
                {z === critica && (
                  <g aria-hidden>
                    <rect x={x - 62} y={y - 8} width={44} height={16} rx={8} fill="#dc2626" />
                    <text x={x - 40} y={y + 3.5} textAnchor="middle" className="fill-white text-[9px] font-bold">CRÍTICA</text>
                  </g>
                )}
                <circle cx={x} cy={y} r={activa ? 12 : 9} fill="#fff" stroke={color} strokeWidth={activa ? 6 : 5} />
                {e?.estado === 'rojo' && <circle cx={x} cy={y} r={4} fill={color} className="animate-ping" />}
                <text x={x + 22} y={y + 4} className={`text-[12px] ${activa ? 'fill-slate-900 font-bold' : 'fill-slate-600'}`}>{ZONAS[z]}</text>
              </g>
            );
          })}
        </svg>
        <p className="text-center text-xs text-slate-500">Toca una estación. El color es su semáforo de alerta (verde · ámbar · rojo parpadeante).</p>
      </Tarjeta>

      <div className="space-y-4">
        <Tarjeta acento titulo={est ? est.nombre : 'Selecciona una estación'} icono={<MapPin className="size-5" />}
          accion={est ? <span className="size-3 rounded-full" style={{ background: COLOR_SEMAFORO[est.estado] }} /> : undefined}>
          {!est ? (
            <p className="text-sm text-slate-500">Elige una estación en el mapa para ver CAF, ALSTOM y CFMQ con su modelo 3D y sus fallas.</p>
          ) : (
            <>
              {est.motivos.length > 0 && <p className="mb-2 text-xs text-slate-500">{est.motivos.join(' · ')}</p>}
              {accionesEstacion?.(est)}
              <p className="mb-1.5 mt-3 text-xs font-semibold uppercase text-slate-500">Modelo 3D y fallas por operadora</p>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-2" role="group" aria-label="Empresa">
                {operadoras.map((op) => {
                  const activo = op === empresa;
                  const rojas = piezas.filter((p) => p.operadora === op && p.zona === est.zona && p.estado_semaforo === 'rojo').length;
                  return (
                    <button key={op} type="button" onClick={() => { setEmpresa(op); setPieza(null); }} aria-pressed={activo}
                      className={`relative min-h-14 rounded-xl px-2 py-2 text-sm font-bold ring-2 transition ${activo ? 'text-white ring-acento-400' : 'bg-white ring-slate-200 hover:ring-slate-300'}`}
                      style={activo ? { background: colorOperadora(op) } : { color: colorTextoOperadora(op) }}>
                      {op}
                      <span className={`block text-[10px] font-medium ${activo ? 'text-white/85' : 'text-slate-500'}`}>{nombreOperadora(op)}</span>
                      {rojas > 0 && <span className="absolute -right-1.5 -top-1.5 rounded-full bg-red-600 px-1.5 text-[10px] font-bold leading-5 text-white">{rojas}</span>}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </Tarjeta>

        {est && empresa && (
          <PanelEmpresa estacion={est} empresa={empresa} piezas={piezas} informes={informes} actividades={actividades}
            seleccion={pieza} onSeleccion={setPieza} />
        )}
      </div>
    </div>
  );
}

function PanelEmpresa({ estacion, empresa, piezas, informes, actividades, seleccion, onSeleccion }: {
  estacion: CriticidadEstacion; empresa: string; piezas: Pieza[]; informes: Informe[]; actividades: Actividad[];
  seleccion: string | null; onSeleccion: (id: string | null) => void;
}) {
  // El modelo 3D y la lista muestran solo lo de esta estación (antes salía la red completa en todas).
  const propias = useMemo(
    () => piezasDeEstacion(piezas.filter((p) => p.operadora === empresa), estacion.zona, informes, fechaTurno()),
    [piezas, empresa, estacion.zona, informes],
  );
  const conFalla = propias
    .filter((p) => p.estado_semaforo !== 'verde').sort((a, b) => a.porcentaje_vida_util - b.porcentaje_vida_util);
  const fallas = informes
    .filter((i) => i.operadora === empresa && i.zona === estacion.zona && (i.tipo_trabajo === 'correctivo' || ['falla', 'no_conformidad', 'riesgo_seguridad'].includes(i.tipo_observacion ?? '')))
    .sort(masRecientePrimero).slice(0, 6);
  const abiertas = actividades.filter((a) => a.operadora === empresa && a.zona === estacion.zona && a.estado !== 'completada' && a.estado !== 'cancelada');
  const elegida = propias.find((p) => p.id_pieza === seleccion);

  return (
    <div className="space-y-4">
      <Tarjeta titulo={`${empresa} · modelo 3D`} icono={<Box className="size-5" />}>
        <Visor3D operadora={empresa} piezas={propias} seleccion={seleccion} onSeleccion={onSeleccion} />
        <p className="mt-2 text-xs text-slate-500">
          Colores de {estacion.nombre}: las piezas ubicadas aquí con su vida útil; las que tuvieron un correctivo aquí en
          los últimos 30 días, al menos en ámbar; el resto en verde (sin alerta en esta estación).
        </p>
        {elegida && (
          <div className="mt-3 rounded-xl bg-white p-3 ring-1 ring-slate-200">
            <p className="text-sm font-semibold">{elegida.nombre_visible} <span className="font-mono text-xs text-slate-400">{elegida.id_pieza}</span></p>
            <p className="text-xs text-slate-500">{elegida.sistema}{elegida.zona ? ` · ${ZONAS[elegida.zona]}` : ''}</p>
            <div className="mt-2"><BarraVida pieza={elegida} /></div>
          </div>
        )}
      </Tarjeta>

      <Tarjeta titulo={`Errores y fallas · ${empresa} en ${estacion.nombre}`} icono={<TriangleAlert className="size-5" />}>
        <p className="text-xs font-semibold uppercase text-slate-500">
          Piezas en alerta en {estacion.nombre}
        </p>
        {!conFalla.length && <p className="mt-1 text-sm text-slate-500">Sin piezas en amarillo o rojo en esta estación: el modelo 3D se ve en verde.</p>}
        <ul className="mt-1 divide-y divide-slate-100">
          {conFalla.slice(0, 6).map((p) => (
            <li key={p.id_pieza}>
              <button type="button" onClick={() => onSeleccion(p.id_pieza)} className="flex w-full items-center gap-2 py-1.5 text-left text-sm hover:bg-white">
                <PuntoSemaforo estado={p.estado_semaforo} />
                <span className="flex-1 truncate">{p.nombre_visible}</span>
                {p.estado_semaforo === 'rojo' && <TriangleAlert className="size-4 text-red-600" />}
                <strong className="tabular-nums">{p.porcentaje_vida_util}%</strong>
              </button>
            </li>
          ))}
        </ul>

        <p className="mt-3 text-xs font-semibold uppercase text-slate-500">Fallas registradas en informes</p>
        {!fallas.length && <p className="mt-1 text-sm text-slate-500">Sin fallas registradas en {estacion.nombre}.</p>}
        <ul className="mt-1 space-y-1.5">
          {fallas.map((i) => (
            <li key={i.id_informe} className="rounded-lg bg-white p-2 text-sm ring-1 ring-slate-200">
              <p className="text-xs text-slate-500">{i.fecha} · {i.nombre_pieza} · {i.tipo_trabajo}</p>
              <p>{i.observaciones}</p>
            </li>
          ))}
        </ul>

        <p className="mt-3 flex items-center gap-1 text-xs font-semibold uppercase text-slate-500"><Wrench className="size-3.5" /> Trabajos abiertos</p>
        {!abiertas.length && <p className="mt-1 text-sm text-slate-500">Sin trabajos abiertos.</p>}
        <ul className="mt-1 divide-y divide-slate-100">
          {abiertas.slice(0, 6).map((a) => (
            <li key={a.id_actividad} className="flex items-center gap-2 py-1.5 text-sm">
              <span className="flex-1 truncate">{a.descripcion}</span>
              <span className="text-xs text-slate-500">{a.fecha}</span>
              <EstadoChip estado={a.estado} />
            </li>
          ))}
        </ul>
      </Tarjeta>
    </div>
  );
}
