// Coordinación por radio en dos niveles cuando no hay Wi-Fi bajo tierra:
//  · Supervisor → sus Operadores o mantenedores (rolObjetivo = 'Operador').
//  · Administrativo → Supervisores (rolObjetivo = 'Supervisor'): el Administrativo siempre tiene cobertura.
// Cada persona muestra si tiene señal (alerta recibida en la app, ya trabajando) o no (con su último contacto).
// A quien no tiene señal se le comunica la alerta y la tarea POR RADIO y se deja registrado.
// La alerta puede ser una emergencia activa o una prioridad confirmada por Administración (incidencia o
// envío desde el «Mapa de la línea») que aún está abierta.
import { CheckCircle2, Radio, Signal, SignalZero, Users } from 'lucide-react';
import { ZONAS, etiquetaRol, type Actividad, type Escenario, type Usuario } from '../types/metro';
import { fijarSenal, registrarComunicadoRadio } from '../services/metroService';
import { Interruptor, Tarjeta } from './ui';

const abierta = (a: Actividad) => a.estado === 'pendiente' || a.estado === 'en_progreso';
const urgente = (a: Actividad) => a.origen === 'emergencia' || a.origen === 'administracion';

/** «hace 12 min», «a las 23:40» o «sin registro». */
export function ultimoContacto(iso?: string, ahora = Date.now()): string {
  if (!iso) return 'sin registro';
  const min = Math.round((ahora - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'hace menos de 1 min';
  if (min < 60) return `hace ${min} min`;
  return `a las ${new Date(iso).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })}`;
}

export default function CuadrillaRadio({ usuarios, actividades, escenario, rolObjetivo = 'Operador' }: {
  usuarios: Usuario[]; actividades: Actividad[]; escenario: Escenario | null; rolObjetivo?: 'Operador' | 'Supervisor';
}) {
  const supervisores = rolObjetivo === 'Supervisor';
  const personas = usuarios.filter((u) => u.rol === rolObjetivo);
  const etiqueta = supervisores ? 'Supervisor(es)' : 'Operador(es) o mantenedor(es)';
  const tareaDe = (u: Usuario) => {
    const suyas = supervisores
      ? actividades.filter((a) => a.operadora === u.operadora && abierta(a) && urgente(a))
      : actividades.filter((a) => a.operador_asignado === u.id_usuario && abierta(a));
    return suyas.find((a) => a.origen === 'emergencia') ?? suyas.find((a) => a.prioridad === 'alta') ?? suyas[0];
  };
  const conSenal = personas.filter((u) => (u.senal ?? 'conectado') === 'conectado');
  const sinSenal = personas.filter((u) => u.senal === 'sin_senal');
  const avisadosEscenario = new Set(escenario?.comunicados_radio ?? []);
  const alertaActiva = !!escenario || actividades.some((a) => abierta(a) && urgente(a));
  /** Hay algo que comunicarle: la emergencia activa o una prioridad urgente abierta a su cargo. */
  const debeSaber = (u: Usuario) => { const t = tareaDe(u); return !!escenario || (!!t && urgente(t)); };
  const fueAvisado = (u: Usuario) => avisadosEscenario.has(u.id_usuario) || !!tareaDe(u)?.comunicados_radio?.includes(u.id_usuario);
  const porAvisar = sinSenal.filter((u) => debeSaber(u) && !fueAvisado(u));
  const sinPrefijo = (d: string) => d.replace(/^Incidencia confirmada · /, '');

  const Persona = ({ u, conRed }: { u: Usuario; conRed: boolean }) => {
    const t = tareaDe(u);
    const avisado = fueAvisado(u);
    const alertaPersona = debeSaber(u);
    return (
      <li className={`rounded-xl border p-3 ${conRed ? 'border-emerald-200 bg-white' : avisado ? 'border-slate-200 bg-white' : 'border-amber-300 bg-amber-50'}`}>
        <div className="flex flex-wrap items-start gap-2">
          <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-white ${conRed ? 'bg-emerald-600' : 'bg-amber-500'}`}>
            {conRed ? <Signal className="size-4" /> : <SignalZero className="size-4" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{u.nombre}
              {supervisores && u.operadora && <span className="ml-1.5 text-xs font-bold text-slate-500">{u.operadora}</span>}
              <span className={`ml-2 inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${conRed ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-200 text-amber-900'}`}>
                {conRed ? 'Con señal' : 'Sin señal'}
              </span>
            </p>
            <p className="text-xs text-slate-500">
              {supervisores ? etiquetaRol(u.rol) : `Base ${u.zona_base ? ZONAS[u.zona_base] : '—'}`} · último contacto {ultimoContacto(u.senal_actualizada)}
            </p>
            <p className="mt-1 text-xs">{t ? <>{supervisores ? 'Prioridad' : 'Tarea'}: <strong>{t.descripcion}</strong>{t.zona ? ` · ${ZONAS[t.zona]}` : ''}</> : supervisores ? 'Sin prioridades abiertas' : 'Sin tarea abierta'}</p>
          </div>
          <div className="w-full">
            <Interruptor activo={conRed} onCambiar={(v) => fijarSenal(u.id_usuario, v ? 'conectado' : 'sin_senal')}
              etiqueta="Simular señal" descripcion="Demo: cobertura del equipo" />
          </div>
        </div>
        {alertaPersona && conRed && (
          <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="size-4" /> Recibió la alerta en la app{supervisores ? ' y la gestiona con su cuadrilla.' : ' y está ejecutando.'}
          </p>
        )}
        {alertaPersona && !conRed && (
          <div className="mt-2 rounded-lg bg-white p-2 ring-1 ring-amber-300">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-amber-800"><Radio className="size-4" /> Comunicar por radio</p>
            <p className="mt-1 text-sm italic text-slate-700">
              {escenario ? (
                <>«{u.nombre}, alerta confirmada: {escenario.titulo}.{' '}
                  {t ? `${supervisores ? 'Prioridad' : 'Su tarea'}: ${t.descripcion}${t.zona ? ` en ${ZONAS[t.zona]}` : ''}.` : `Diríjase a ${ZONAS[escenario.zona_critica]}.`}</>
              ) : (
                <>«{u.nombre}, Administración confirmó una prioridad: {t ? sinPrefijo(t.descripcion) : ''}{t?.zona && !t.descripcion.includes(ZONAS[t.zona]) ? ` en ${ZONAS[t.zona]}` : ''}.</>
              )}
              {supervisores ? ' Coordine a su cuadrilla.' : ''} Confirme recepción.»
            </p>
            {avisado ? (
              <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-emerald-700"><CheckCircle2 className="size-4" /> Avisado por radio. Se sincroniza al recuperar cobertura.</p>
            ) : (
              <button type="button" onClick={() => registrarComunicadoRadio(u.id_usuario, t?.id_actividad)}
                className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-700 px-3 text-sm font-semibold text-white hover:bg-amber-800">
                <Radio className="size-4" /> Confirmar aviso por radio
              </button>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <Tarjeta decoracion="friso" titulo={`${supervisores ? 'Supervisores' : 'Cuadrilla'} · ${conSenal.length} con señal · ${sinSenal.length} sin señal`} icono={<Users className="size-5" />}>
      {!alertaActiva && (
        <p className="mb-3 rounded-xl bg-white p-3 text-sm text-slate-600 ring-1 ring-slate-200">
          Sin alerta crítica activa. Cuando Administración confirme una, aquí verás quién la recibió en la app y a quién avisar por radio.
        </p>
      )}
      {porAvisar.length > 0 && (
        <p role="alert" className="mb-3 flex gap-2 rounded-xl bg-amber-100 p-3 text-sm font-semibold text-amber-900">
          <Radio className="size-5 shrink-0" />
          {porAvisar.length} {etiqueta} sin señal: comunícales la {escenario ? 'emergencia' : 'alerta'} {supervisores ? '' : 'y su tarea '}por radio para resolverla rápido de todas formas.
        </p>
      )}
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(17rem,100%),1fr))]">
        <section aria-label="Con señal en la app">
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-700"><Signal className="size-4" /> Con señal en la app</h3>
          <ul className="space-y-2">
            {conSenal.map((u) => <Persona key={u.id_usuario} u={u} conRed />)}
            {!conSenal.length && <li className="text-sm text-slate-500">Nadie con cobertura.</li>}
          </ul>
        </section>
        <section aria-label="Sin señal">
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase text-amber-700"><SignalZero className="size-4" /> Sin señal{supervisores ? '' : ' / bajo tierra'}</h3>
          <ul className="space-y-2">
            {sinSenal.map((u) => <Persona key={u.id_usuario} u={u} conRed={false} />)}
            {!sinSenal.length && <li className="text-sm text-slate-500">Todos tienen cobertura.</li>}
          </ul>
        </section>
      </div>
    </Tarjeta>
  );
}
