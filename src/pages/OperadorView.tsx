// Vista del Operador o mantenedor: turno, break, actividades (urgentes primero), checklist
// Cumple / No cumple / Observación, dictado por voz, foto Base64 comprimida, cadena de los
// últimos 4 antecedentes, estado de señal (bajo tierra) e informe imprimible.
import { useMemo, useState, type ReactNode } from 'react';
import {
  Camera, CircleCheck, ClipboardList, Clock, Coffee, FileText, Flame, History, Play, Radio, Signal, SignalZero, TriangleAlert, Wrench, X,
} from 'lucide-react';
import AppLayout, { type Seccion } from '../components/AppLayout';
import InformeMantenimiento from '../components/InformeMantenimiento';
import { BarraVida, EstadoChip, Interruptor, Kpi, Tarjeta, botonPrimario, botonSecundario, campo, dentroDeRango } from '../components/ui';
import { BotonDictado, NotaDeVoz, dictadoDisponible } from '../components/Dictado';
import ListaAntecedentes from '../components/Antecedentes';
import { antecedentesDe } from '../utils/antecedentes';
import { useAhora, useClima, useColeccion, useEscenario } from '../hooks/useDatos';
import { AvisoEmergencia, PanelOperador } from '../components/Emergencia';
import { FrisoPoligonal, SiluetaVagon } from '../components/Decoracion';
import { cargaDelDia, probabilidadIncidente, tareaPrioritaria, urgencia } from '../utils/emergencia';
import { cambiarEstadoActividad, cerrarActividad, fijarSenal } from '../services/metroService';
import {
  ETIQUETA_RESULTADO, ZONAS, etiquetaRol,
  type Actividad, type Informe, type ItemChecklist, type Pieza, type ResultadoItem, type TipoObservacion, type Usuario,
} from '../types/metro';
import { fechaTurno, horaLocal, ordenEnTurno } from '../utils/fechas';
import { comprimirImagen, pesoKB } from '../utils/imagen';
import { generarChecklist } from '../utils/supervision';

type SeccionOperador = 'actividades' | 'informes';

const CHECKLIST_GENERICO = (id: string): ItemChecklist[] => [
  'Aplicar bloqueo y señalización de seguridad',
  'Inspección visual del equipo',
  'Prueba funcional',
  'Limpieza y orden del área',
].map((descripcion, i) => ({ id_item: `${id}-G${i}`, descripcion, obligatorio: true, resultado: 'pendiente' }));

const TIPOS_OBS: { valor: TipoObservacion; etiqueta: string }[] = [
  { valor: 'sin_novedad', etiqueta: 'Sin novedad' },
  { valor: 'desgaste', etiqueta: 'Desgaste' },
  { valor: 'falla', etiqueta: 'Falla' },
  { valor: 'no_conformidad', etiqueta: 'No conformidad' },
  { valor: 'riesgo_seguridad', etiqueta: 'Riesgo de seguridad' },
];

export default function OperadorView({ usuario, onSalir }: { usuario: Usuario; onSalir: () => void }) {
  const operadora = usuario.operadora ?? '';
  const actividades = useColeccion('actividades', operadora);
  const informes = useColeccion('informes', operadora);
  const piezas = useColeccion('piezas', operadora);
  const planes = useColeccion('planes', operadora);
  const todosInformes = useColeccion('informes'); // antecedentes de la misma estación pueden ser de otra empresa
  const usuarios = useColeccion('usuarios');
  const yo = usuarios.find((u) => u.id_usuario === usuario.id_usuario) ?? usuario;
  const conSenal = (yo.senal ?? 'conectado') === 'conectado';
  const ahora = useAhora();
  const hoy = fechaTurno(ahora);
  const hora = horaLocal(ahora);

  const [seccion, setSeccion] = useState<SeccionOperador>('actividades');
  const [abierta, setAbierta] = useState<string | null>(null);
  const [informeVisible, setInformeVisible] = useState<Informe | null>(null);

  // Del turno: las de hoy y cualquier pendiente asignada a este operador.
  const escenario = useEscenario();
  // Orden: mis tareas primero; dentro de ellas, las abiertas más urgentes (emergencia, prioridad alta, pieza en rojo).
  const delTurno = useMemo(() => {
    const abierta = (a: Actividad) => a.estado === 'pendiente' || a.estado === 'en_progreso';
    return actividades
      .filter((a) => a.fecha === hoy || (a.operador_asignado === usuario.id_usuario && abierta(a)))
      .sort((a, b) => Number(b.operador_asignado === usuario.id_usuario) - Number(a.operador_asignado === usuario.id_usuario)
        || Number(abierta(b)) - Number(abierta(a))
        || urgencia(b, escenario, piezas) - urgencia(a, escenario, piezas)
        || ordenEnTurno(a.hora_inicio_plan) - ordenEnTurno(b.hora_inicio_plan));
  }, [actividades, hoy, usuario.id_usuario, escenario, piezas]);

  const pendientes = delTurno.filter((a) => a.estado !== 'completada' && a.estado !== 'cancelada').length;
  const clima = useClima(escenario);
  const probabilidad = probabilidadIncidente(clima.vigente, piezas, escenario);
  const mias = delTurno.filter((a) => a.operador_asignado === usuario.id_usuario && a.estado !== 'cancelada');
  const base = mias.length ? mias : delTurno.filter((a) => a.estado !== 'cancelada');
  const abiertasBase = base.filter((a) => a.estado === 'pendiente' || a.estado === 'en_progreso');
  const carga = cargaDelDia(abiertasBase, escenario);
  const prioritaria = tareaPrioritaria(abiertasBase, escenario, piezas);
  const enBreak = dentroDeRango(usuario.break_horario, hora);
  const enTurno = dentroDeRango(usuario.turno_horario, hora);
  const actividad = actividades.find((a) => a.id_actividad === abierta) ?? null;

  const secciones: Seccion<SeccionOperador>[] = [
    { id: 'actividades', etiqueta: 'Actividades', icono: <ClipboardList />, insignia: pendientes },
    { id: 'informes', etiqueta: 'Informes', icono: <FileText /> },
  ];

  const cambiar = (s: SeccionOperador) => { setSeccion(s); setAbierta(null); setInformeVisible(null); };

  let contenido: ReactNode;
  if (informeVisible) {
    contenido = <InformeMantenimiento informe={informeVisible} operador={usuario} usuarios={usuarios} actividad={actividades.find((a) => a.id_actividad === informeVisible.id_actividad)} onCerrar={() => setInformeVisible(null)} />;
  } else if (actividad) {
    contenido = (
      <FormularioActividad
        key={actividad.id_actividad}
        actividad={actividad}
        usuario={usuario}
        informes={todosInformes}
        nombreDe={(id) => usuarios.find((u) => u.id_usuario === id)?.nombre}
        checklistBase={actividad.checklist?.length ? actividad.checklist
          : (() => { const p = planes.find((x) => x.id_plan === actividad.id_plan); return p ? generarChecklist(p) : CHECKLIST_GENERICO(actividad.id_actividad); })()}
        pieza={piezas.find((p) => p.id_pieza === actividad.id_pieza)}
        onCancelar={() => setAbierta(null)}
        onGuardado={(inf) => { setAbierta(null); setInformeVisible(inf); window.scrollTo(0, 0); }}
      />
    );
  } else if (seccion === 'actividades') {
    contenido = (
      // Móvil: aviso y tarea prioritaria → panel de clima → lista. Escritorio: panel vertical a la derecha.
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="min-w-0 space-y-4 empty:hidden lg:col-start-1">
        <AvisoEmergencia escenario={escenario} detalle="Alerta validada por Administración: atiende primero la tarea destacada; tu supervisor puede reasignarte." />
        <section aria-label="Cobertura del dispositivo"
          className={`rounded-2xl border p-3 ${conSenal ? 'border-emerald-200 bg-emerald-50' : 'border-amber-300 bg-amber-50'}`}>
          <div className="flex flex-wrap items-center gap-3">
            <span className={`flex size-10 items-center justify-center rounded-xl ${conSenal ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'}`}>
              {conSenal ? <Signal className="size-5" /> : <SignalZero className="size-5" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{conSenal ? 'Conectado' : 'Sin señal (bajo tierra)'}</p>
              <p className="text-xs text-slate-600">
                {conSenal ? 'Recibes las alertas validadas al instante.' : 'Tu trabajo se guarda en el dispositivo. Las alertas te llegarán por radio desde tu supervisor.'}
              </p>
            </div>
            <div className="w-full sm:w-auto">
              <Interruptor activo={conSenal} onCambiar={(v) => fijarSenal(usuario.id_usuario, v ? 'conectado' : 'sin_senal')}
                etiqueta="Simular señal" descripcion="Demo: apágalo para probar sin cobertura" />
            </div>
          </div>
          {!conSenal && escenario && (
            <p className="mt-2 flex items-center gap-2 rounded-lg bg-white p-2 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
              <Radio className="size-4" /> Hay una alerta activa: mantente atento a la radio de tu supervisor.
            </p>
          )}
        </section>
        {prioritaria && (
          <section className="con-friso con-friso-pie rounded-2xl border-2 border-marca-200 bg-white p-4 shadow-sm" aria-label="Tarea más prioritaria">
            <SiluetaVagon className="pointer-events-none absolute -right-4 bottom-6 w-56 sm:w-72" />
            <FrisoPoligonal alto={22} semilla={11} />
            <p className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide text-marca-700">
              <Flame className="size-4 text-marca-600" /> Tarea más prioritaria
              <span className="rounded bg-acento-600 px-1.5 py-0.5 text-[10px] text-white">
                {prioritaria.origen === 'emergencia' ? 'emergencia' : prioritaria.origen === 'administracion' ? 'prioridad admin' : `prioridad ${prioritaria.prioridad ?? 'media'}`}
              </span>
            </p>
            <p className="mt-1 font-semibold">{prioritaria.descripcion}</p>
            <p className="text-xs text-slate-500">
              {prioritaria.nombre_pieza}{prioritaria.zona ? ` · ${ZONAS[prioritaria.zona]}` : ''} · {prioritaria.hora_inicio_plan}–{prioritaria.hora_fin_plan}
            </p>
            <button type="button" className={`${botonPrimario} mt-3 w-full sm:w-auto`} onClick={() => setAbierta(prioritaria.id_actividad)}>
              <Play className="size-4" /> Abrir ahora
            </button>
          </section>
        )}
      </div>
      <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div className="lg:sticky lg:top-4">
          <PanelOperador clima={clima} probabilidad={probabilidad} carga={carga} piezas={piezas} escenario={escenario}
            hechas={base.filter((a) => a.estado === 'completada').length} total={base.length} />
        </div>
      </div>
      <div className="min-w-0 space-y-4 lg:col-start-1">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Kpi etiqueta="Turno" valor={usuario.turno_horario} detalle={enTurno ? 'En curso' : 'Fuera de turno'} tono={enTurno ? 'azul' : 'slate'} />
          <Kpi etiqueta="Break" valor={usuario.break_horario} detalle={enBreak ? 'Ahora en break' : 'Programado'} tono={enBreak ? 'ambar' : 'slate'} />
          <Kpi etiqueta="Pendientes" valor={pendientes} detalle={`de ${delTurno.length} del turno ${hoy}`} tono={pendientes ? 'ambar' : 'verde'} />
          <Kpi etiqueta="Hora" valor={hora} detalle={usuario.operadora ?? ''} />
        </div>
        {enBreak && (
          <p className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            <Coffee className="size-5" /> Estás en tu break ({usuario.break_horario}). Las actividades se reanudan al terminar.
          </p>
        )}
        <Tarjeta titulo={`Actividades asignadas · ${operadora}`} icono={<ClipboardList className="size-5" />}>
          {delTurno.length === 0 && <p className="text-sm text-slate-500">No hay actividades para este turno.</p>}
          <ul className="divide-y divide-slate-100">
            {delTurno.map((a) => (
              <FilaActividad key={a.id_actividad} actividad={a} mia={a.operador_asignado === usuario.id_usuario}
                onAbrir={() => setAbierta(a.id_actividad)}
                onVerInforme={() => {
                  const inf = informes.find((i) => i.id_actividad === a.id_actividad);
                  if (inf) setInformeVisible(inf);
                }} />
            ))}
          </ul>
        </Tarjeta>
      </div>
      </div>
    );
  } else {
    const mios = informes.filter((i) => i.operador_asignado === usuario.id_usuario).slice(0, 50);
    const lista = mios.length ? mios : informes.slice(0, 50);
    contenido = (
      <Tarjeta titulo={mios.length ? 'Mis informes' : `Informes recientes · ${operadora}`} icono={<FileText className="size-5" />}>
        <ul className="divide-y divide-slate-100">
          {lista.map((i) => (
            <li key={i.id_informe}>
              <button type="button" onClick={() => setInformeVisible(i)} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-slate-50">
                <FileText className="size-5 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{i.nombre_pieza}</span>
                  <span className="block text-xs text-slate-500">{i.fecha} · {i.hora_inicio}–{i.hora_fin} · {i.tipo_trabajo}</span>
                </span>
                {i.foto_evidencia_url && <Camera className="size-4 text-slate-400" />}
                <span className="font-mono text-[11px] text-slate-400">{i.id_informe}</span>
              </button>
            </li>
          ))}
        </ul>
      </Tarjeta>
    );
  }

  return (
    <AppLayout usuario={usuario} secciones={secciones} activa={seccion} onCambiar={cambiar} onSalir={onSalir}
      elevarBotonFlotante={!!actividad}>
      {contenido}
    </AppLayout>
  );
}

function FilaActividad({ actividad: a, mia, onAbrir, onVerInforme }: {
  actividad: Actividad; mia: boolean; onAbrir: () => void; onVerInforme: () => void;
}) {
  const cerrada = a.estado === 'completada' || a.estado === 'cancelada';
  return (
    <li className="flex items-center gap-3 py-3">
      <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${a.prioridad === 'alta' ? 'bg-marca-600 text-white' : 'bg-marca-50 text-marca-600'}`}>
        <Wrench className="size-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{a.descripcion}</p>
        <p className="truncate text-xs text-slate-500">
          {a.nombre_pieza} · {a.hora_inicio_plan ?? '--:--'}–{a.hora_fin_plan ?? '--:--'}
          {a.zona ? ` · ${ZONAS[a.zona]}` : ''}{mia ? '' : ' · otro Operador o mantenedor'}
        </p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          <EstadoChip estado={a.estado} />
          {a.prioridad === 'alta' && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">prioridad alta</span>}
          {a.ocupa_via && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">ocupa vía</span>}
          {a.requiere_corte_energia && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">corte de energía</span>}
        </div>
      </div>
      {cerrada
        ? a.estado === 'completada' && <button type="button" className={botonSecundario} onClick={onVerInforme}>Informe</button>
        : <button type="button" className={botonPrimario} onClick={onAbrir}>Abrir</button>}
    </li>
  );
}

const OPCIONES: { valor: ResultadoItem; activo: string }[] = [
  { valor: 'ok', activo: 'bg-emerald-600 text-white border-emerald-600' },
  { valor: 'nok', activo: 'bg-red-600 text-white border-red-600' },
  { valor: 'observacion', activo: 'bg-amber-700 text-white border-amber-700' },
  { valor: 'no_aplica', activo: 'bg-slate-600 text-white border-slate-600' },
];

const unir = (previo: string | undefined, nuevo: string) => [previo?.trim(), nuevo].filter(Boolean).join(' ');

function FormularioActividad({ actividad, checklistBase, pieza, usuario, informes, nombreDe, onCancelar, onGuardado }: {
  actividad: Actividad;
  checklistBase: ItemChecklist[];
  pieza?: Pieza;
  usuario: Usuario;
  informes: Informe[];
  nombreDe: (id: string) => string | undefined;
  onCancelar: () => void;
  onGuardado: (i: Informe) => void;
}) {
  const [audio, setAudio] = useState('');
  // Se recupera al abrir: los últimos 4 informes de la misma pieza, sistema o estación.
  const antecedentes = useMemo(
    () => antecedentesDe({ ...actividad, sistema: pieza?.sistema }, informes),
    [actividad, pieza?.sistema, informes],
  );
  const [checklist, setChecklist] = useState<ItemChecklist[]>(checklistBase);
  const [horaInicio, setHoraInicio] = useState(actividad.estado === 'en_progreso' ? (actividad.hora_inicio_plan ?? '') : '');
  const [horaFin, setHoraFin] = useState('');
  const [tipoObs, setTipoObs] = useState<TipoObservacion>('sin_novedad');
  const [observaciones, setObservaciones] = useState('');
  const [foto, setFoto] = useState<string>('');
  const [procesandoFoto, setProcesandoFoto] = useState(false);
  const [reemplazo, setReemplazo] = useState(false);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const respondidos = checklist.filter((i) => i.resultado !== 'pendiente').length;
  const hallazgos = checklist.filter((i) => i.resultado === 'nok').length;
  const observadas = checklist.filter((i) => i.resultado === 'observacion').length;

  const marcar = (id: string, cambios: Partial<ItemChecklist>) =>
    setChecklist((l) => l.map((i) => (i.id_item === id ? { ...i, ...cambios } : i)));

  const iniciar = () => {
    setHoraInicio(horaLocal());
    if (actividad.estado === 'pendiente') cambiarEstadoActividad(actividad.id_actividad, 'en_progreso');
  };

  const elegirFoto = async (archivo: File | undefined) => {
    if (!archivo) return;
    setProcesandoFoto(true);
    setError('');
    try {
      setFoto(await comprimirImagen(archivo, 800, 0.7));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo procesar la foto');
    } finally {
      setProcesandoFoto(false);
    }
  };

  const guardar = async () => {
    setError('');
    if (!horaInicio || !horaFin) return setError('Registra la hora de inicio y la hora de fin.');
    if (hallazgos && !observaciones.trim()) return setError('Describe en observaciones los ítems «No cumple».');
    const sinDetalle = checklist.filter((i) => (i.resultado === 'nok' || i.resultado === 'observacion') && !i.hallazgo?.trim()).length;
    if (sinDetalle) return setError(`Escribe o dicta el hallazgo de ${sinDetalle} ítem(s) marcados «No cumple» u «Observación».`);
    setGuardando(true);
    try {
      const informe = await cerrarActividad({
        id_actividad: actividad.id_actividad,
        hora_inicio: horaInicio,
        hora_fin: horaFin,
        observaciones,
        tipo_observacion: hallazgos && tipoObs === 'sin_novedad' ? 'desgaste' : tipoObs,
        checklist,
        foto: foto || null,
        vida_util_restablecida: reemplazo,
        audio_nota: audio || undefined,
        responsable: `${usuario.nombre} (${etiquetaRol(usuario.rol)})`,
      });
      onGuardado(informe);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <button type="button" onClick={onCancelar} aria-label="Volver" className="rounded-xl border border-slate-200 bg-white p-2"><X className="size-5" /></button>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold leading-tight">{actividad.descripcion}</h1>
          <p className="text-sm text-slate-500">
            {actividad.nombre_pieza} · <span className="font-mono">{actividad.id_pieza}</span>
            {actividad.zona ? ` · ${ZONAS[actividad.zona]}` : ''} · plan {actividad.hora_inicio_plan ?? '--'}–{actividad.hora_fin_plan ?? '--'}
          </p>
        </div>
        <EstadoChip estado={actividad.estado} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Tarjeta titulo={`Lista de chequeo · ${respondidos}/${checklist.length}`} icono={<ClipboardList className="size-5" />}
          accion={hallazgos || observadas ? <span className="flex items-center gap-1 text-xs font-semibold text-red-600"><TriangleAlert className="size-4" />{hallazgos} no cumple · {observadas} obs.</span> : null}>
          <ol className="space-y-3">
            {checklist.map((item, n) => (
              <li key={item.id_item} className="rounded-xl border border-slate-200 p-3">
                <p className="text-sm font-medium"><span className="mr-1 text-slate-400">{n + 1}.</span>{item.descripcion}
                  {item.obligatorio && <span className="ml-1 text-red-500" title="Obligatorio">*</span>}</p>
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {OPCIONES.map((o) => (
                    <button key={o.valor} type="button" onClick={() => marcar(item.id_item, { resultado: o.valor })}
                      aria-pressed={item.resultado === o.valor}
                      className={`min-h-11 rounded-lg border py-2 text-sm font-semibold ${item.resultado === o.valor ? o.activo : 'border-slate-200 bg-white text-slate-600'}`}>
                      {ETIQUETA_RESULTADO[o.valor]}
                    </button>
                  ))}
                </div>
                {(item.resultado === 'nok' || item.resultado === 'observacion' || item.hallazgo) && (
                  <div className="mt-2 flex items-start gap-2">
                    <input className={campo} placeholder={item.resultado === 'observacion' ? 'Observación (qué se debe vigilar)' : 'Hallazgo (qué se encontró)'}
                      value={item.hallazgo ?? ''} onChange={(e) => marcar(item.id_item, { hallazgo: e.target.value })} />
                    <BotonDictado compacto etiqueta="Dictar hallazgo"
                      onTexto={(t) => setChecklist((l) => l.map((i) => (i.id_item === item.id_item ? { ...i, hallazgo: unir(i.hallazgo, t) } : i)))} />
                  </div>
                )}
              </li>
            ))}
          </ol>
        </Tarjeta>

        <div className="space-y-4">
          <Tarjeta acento titulo={`Últimos ${antecedentes.length} antecedentes`} icono={<History className="size-5" />}>
            <ListaAntecedentes antecedentes={antecedentes} nombreDe={nombreDe} />
          </Tarjeta>
          {pieza && (
            <Tarjeta titulo="Estado de la pieza">
              <BarraVida pieza={pieza} />
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input type="checkbox" className="size-4" checked={reemplazo} onChange={(e) => setReemplazo(e.target.checked)} />
                Se reemplazó la pieza (restablece la vida útil al 100 %)
              </label>
            </Tarjeta>
          )}

          <Tarjeta titulo="Horario real" icono={<Clock className="size-5" />}>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-slate-500">Hora inicio
                <input type="time" className={`${campo} mt-1`} value={horaInicio} onChange={(e) => setHoraInicio(e.target.value)} />
              </label>
              <label className="text-xs text-slate-500">Hora fin
                <input type="time" className={`${campo} mt-1`} value={horaFin} onChange={(e) => setHoraFin(e.target.value)} />
              </label>
              <button type="button" className={botonSecundario} onClick={iniciar}><Play className="size-4" /> Iniciar ahora</button>
              <button type="button" className={botonSecundario} onClick={() => setHoraFin(horaLocal())}><CircleCheck className="size-4" /> Terminar ahora</button>
            </div>
          </Tarjeta>

          <Tarjeta titulo="Evidencia y observaciones" icono={<Camera className="size-5" />}>
            <label className={`${botonSecundario} w-full cursor-pointer`}>
              <Camera className="size-4" /> {foto ? 'Cambiar foto' : 'Tomar o adjuntar foto'}
              <input type="file" accept="image/*" capture="environment" className="sr-only"
                onChange={(e) => void elegirFoto(e.target.files?.[0])} />
            </label>
            {procesandoFoto && <p className="mt-2 text-xs text-slate-500">Comprimiendo foto…</p>}
            {foto && (
              <figure className="mt-2">
                <img src={foto} alt="Vista previa de la evidencia" className="max-h-48 w-full rounded-lg object-contain bg-slate-100" />
                <figcaption className="mt-1 flex items-center justify-between text-xs text-slate-500">
                  JPEG ≤ 800 px · {pesoKB(foto)} KB (Base64, sin Storage)
                  <button type="button" className="text-red-600" onClick={() => setFoto('')}>Quitar</button>
                </figcaption>
              </figure>
            )}
            <label className="mt-3 block text-xs text-slate-500">Resultado general
              <select className={`${campo} mt-1`} value={tipoObs} onChange={(e) => setTipoObs(e.target.value as TipoObservacion)}>
                {TIPOS_OBS.map((t) => <option key={t.valor} value={t.valor}>{t.etiqueta}</option>)}
              </select>
            </label>
            <div className="mt-3 flex items-end justify-between gap-2">
              <label htmlFor="observaciones" className="text-xs text-slate-500">Observaciones</label>
              <BotonDictado etiqueta="Dictar" onTexto={(t) => setObservaciones((o) => unir(o, t))} />
            </div>
            <textarea id="observaciones" className={`${campo} mt-1 min-h-28`} value={observaciones} onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Qué se hizo, mediciones, repuestos usados, recomendaciones… (puedes dictarlo con el micrófono)" />
            {dictadoDisponible() ? (
              <details className="mt-2 text-xs text-slate-500">
                <summary className="cursor-pointer">¿Sin dictado o sin red? Adjunta una nota de voz</summary>
                <div className="mt-2"><NotaDeVoz valor={audio} onCambio={setAudio} /></div>
              </details>
            ) : (
              <div className="mt-2">
                <p className="mb-1 text-xs text-slate-500">Este navegador no permite dictado: graba o adjunta una nota de voz y edita el texto.</p>
                <NotaDeVoz valor={audio} onCambio={setAudio} />
              </div>
            )}
          </Tarjeta>
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="sticky bottom-20 z-10 flex gap-2 sm:bottom-4">
        <button type="button" className={`${botonSecundario} flex-1 sm:flex-none`} onClick={onCancelar}>Cancelar</button>
        <button type="button" className={`${botonPrimario} flex-1 py-3`} disabled={guardando || procesandoFoto} onClick={() => void guardar()}>
          <CircleCheck className="size-5 shrink-0" /> {guardando ? 'Guardando…' : <><span className="sm:hidden">Generar informe</span><span className="hidden sm:inline">Guardar y generar informe</span></>}
        </button>
      </div>
    </div>
  );
}
