// Botón «Reportar incidencia», siempre visible para el Operador o mantenedor y el Supervisor (flotante en el
// celular). Formulario corto: tipo, estación, descripción (con dictado por voz) y foto opcional. El reporte entra a
// la bandeja del Administrativo y sigue la cascada: Administrativo confirma → Supervisor → Operador o mantenedor.
// Sin señal queda en la cola del dispositivo y se sube sola al volver la cobertura.
import { useState } from 'react';
import { Camera, CloudRain, Droplets, Megaphone, Send, TriangleAlert, Wrench } from 'lucide-react';
import { ETIQUETA_INCIDENCIA, LINEA, ZONAS, type TipoIncidencia, type Usuario, type Zona } from '../types/metro';
import { reportarIncidencia } from '../services/metroService';
import { useColeccion, useConexion } from '../hooks/useDatos';
import { comprimirImagen } from '../utils/imagen';
import { BotonDictado } from './Dictado';
import { Ventana } from './DetalleIndicador';
import { FrisoPoligonal } from './Decoracion';
import { botonPrimario, botonSecundario, campo } from './ui';

const TIPOS: { id: TipoIncidencia; icono: typeof CloudRain }[] = [
  { id: 'lluvia', icono: CloudRain },
  { id: 'inundacion', icono: Droplets },
  { id: 'falla', icono: Wrench },
  { id: 'otro', icono: TriangleAlert },
];

export default function ReportarIncidencia({ usuario, elevado = false }: { usuario: Usuario; elevado?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const mias = useColeccion('solicitudes').filter((s) => s.clase === 'incidencia' && s.solicitante === usuario.id_usuario && s.estado === 'pendiente').length;
  if (usuario.rol === 'Administrativo') return null;
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} aria-haspopup="dialog"
        className={`no-print fixed right-3 z-40 inline-flex min-h-12 items-center gap-2 rounded-full bg-marca-600 text-sm font-bold text-white shadow-lg shadow-marca-600/30 ring-2 ring-white hover:bg-marca-700 active:scale-95 sm:right-5 ${
          elevado ? 'bottom-[9.5rem] min-w-12 justify-center px-3 sm:bottom-24 sm:px-4' : 'bottom-[5.25rem] px-4 sm:bottom-6'}`}>
        <Megaphone className="size-5" />
        {/* Mientras se llena un informe en el celular queda solo el ícono, para no tapar el checklist. */}
        <span className={elevado ? 'sr-only sm:not-sr-only' : ''}>Reportar incidencia</span>
        {mias > 0 && <span className="rounded-full bg-white px-1.5 text-xs text-marca-700" title="Reportes esperando confirmación">{mias}</span>}
      </button>
      {abierto && <Formulario usuario={usuario} onCerrar={() => setAbierto(false)} />}
    </>
  );
}

function Formulario({ usuario, onCerrar }: { usuario: Usuario; onCerrar: () => void }) {
  const { estado, simulada } = useConexion();
  const sinRed = simulada || estado === 'sin_conexion';
  const [tipo, setTipo] = useState<TipoIncidencia>('inundacion');
  const [zona, setZona] = useState<Zona>(usuario.zona_base && usuario.zona_base !== 'TYC' ? usuario.zona_base : 'MA');
  const [descripcion, setDescripcion] = useState('');
  const [foto, setFoto] = useState('');
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');
  const [listo, setListo] = useState('');

  const elegirFoto = async (archivo?: File) => {
    if (!archivo) return;
    setProcesando(true);
    try {
      setFoto(await comprimirImagen(archivo, 800, 0.6));
    } catch {
      setError('No se pudo procesar la foto.');
    } finally {
      setProcesando(false);
    }
  };

  const enviar = () => {
    setError('');
    try {
      reportarIncidencia(usuario, { tipo, zona, descripcion, foto: foto || undefined });
      setListo(sinRed
        ? 'Guardado en este dispositivo (sin señal). Se enviará solo a Administración apenas haya cobertura; mientras tanto avisa por radio.'
        : 'Enviado a la bandeja de Administración. Cuando lo confirme, llegará a tu Supervisor y a la cuadrilla como tarea prioritaria.');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Ventana titulo="Reportar incidencia" subtitulo="Llega primero a Administración; al confirmarla, baja a Supervisor y cuadrilla." onCerrar={onCerrar} ancho="max-w-xl">
      {listo ? (
        <div className="space-y-3 py-2">
          <p role="status" className={`rounded-xl p-3 text-sm ${sinRed ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>{listo}</p>
          <button type="button" className={`${botonPrimario} w-full`} onClick={onCerrar}>Listo</button>
        </div>
      ) : (
        <div className="relative space-y-3 pb-10">
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold text-slate-700">Tipo</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {TIPOS.map(({ id, icono: Icono }) => (
                <button key={id} type="button" onClick={() => setTipo(id)} aria-pressed={tipo === id}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl border-2 text-sm font-semibold ${tipo === id ? 'border-marca-600 bg-marca-50 text-marca-700' : 'border-slate-200 bg-white text-slate-600'}`}>
                  <Icono className="size-5" /> {ETIQUETA_INCIDENCIA[id]}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm font-semibold text-slate-700">Estación
            <select className={`${campo} mt-1`} value={zona} onChange={(e) => setZona(e.target.value as Zona)}>
              {[...LINEA, 'TYC' as const].map((z) => <option key={z} value={z}>{ZONAS[z]}</option>)}
            </select>
          </label>
          <div>
            <div className="flex items-end justify-between gap-2">
              <label htmlFor="desc-incidencia" className="text-sm font-semibold text-slate-700">Qué pasa</label>
              <BotonDictado etiqueta="Dictar" onTexto={(t) => setDescripcion((d) => [d.trim(), t].filter(Boolean).join(' '))} />
            </div>
            <textarea id="desc-incidencia" className={`${campo} mt-1 min-h-24`} value={descripcion} onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Ej.: entra agua por el acceso norte y se acumula en el andén (puedes dictarlo con guantes)" />
          </div>
          <label className={`${botonSecundario} w-full cursor-pointer`}>
            <Camera className="size-4" /> {procesando ? 'Comprimiendo…' : foto ? 'Cambiar foto' : 'Foto opcional'}
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void elegirFoto(e.target.files?.[0])} />
          </label>
          {foto && <img src={foto} alt="Foto de la incidencia" className="max-h-40 w-full rounded-lg bg-slate-100 object-contain" />}
          {sinRed && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">Sin señal: el reporte queda en cola y se envía al recuperar cobertura.</p>}
          {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
          <div className="flex gap-2">
            <button type="button" className={botonSecundario} onClick={onCerrar}>Cancelar</button>
            <button type="button" className={`${botonPrimario} flex-1`} disabled={procesando} onClick={enviar}>
              <Send className="size-4" /> Enviar a Administración
            </button>
          </div>
          <FrisoPoligonal alto={22} semilla={31} />
        </div>
      )}
    </Ventana>
  );
}
