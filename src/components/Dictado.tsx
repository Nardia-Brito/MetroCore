// Ingreso por audio en campo: dictado con SpeechRecognition / webkitSpeechRecognition (es-EC).
// Respaldo cuando el navegador no lo soporta o no hay red: grabar o adjuntar una nota de voz
// (se guarda comprimida en el informe) y siempre se puede editar el texto a mano.
import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Paperclip, Square, Trash2 } from 'lucide-react';
import { LIMITE_AUDIO_BYTES } from '../services/metroService';

interface ResultadoVoz { isFinal: boolean; 0: { transcript: string } }
interface EventoVoz { resultIndex: number; results: ArrayLike<ResultadoVoz> }
interface ReconocedorVoz {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: EventoVoz) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type ConstructorVoz = new () => ReconocedorVoz;

function constructorVoz(): ConstructorVoz | null {
  const w = globalThis as unknown as { SpeechRecognition?: ConstructorVoz; webkitSpeechRecognition?: ConstructorVoz };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const dictadoDisponible = () => constructorVoz() !== null;

const ERRORES: Record<string, string> = {
  'not-allowed': 'Permiso de micrófono denegado. Actívalo en el navegador o adjunta una nota de voz.',
  'no-speech': 'No se escuchó nada. Intenta de nuevo cerca del micrófono.',
  network: 'El dictado necesita conexión en este navegador. Graba una nota de voz y transcríbela luego.',
  'audio-capture': 'No se encontró micrófono en el dispositivo.',
};

/** Botón de micrófono que agrega al texto lo dictado. `compacto` = solo icono (para ítems del checklist). */
export function BotonDictado({ onTexto, compacto = false, etiqueta = 'Dictar' }: {
  onTexto: (texto: string) => void; compacto?: boolean; etiqueta?: string;
}) {
  const [escuchando, setEscuchando] = useState(false);
  const [parcial, setParcial] = useState('');
  const [error, setError] = useState('');
  const rec = useRef<ReconocedorVoz | null>(null);
  const Constructor = constructorVoz();

  useEffect(() => () => rec.current?.stop(), []);
  if (!Constructor) return null;

  const alternar = () => {
    if (escuchando) return rec.current?.stop();
    setError('');
    const r = new Constructor();
    r.lang = 'es-EC';
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let provisional = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) onTexto(res[0].transcript.trim());
        else provisional += res[0].transcript;
      }
      setParcial(provisional);
    };
    r.onerror = (e) => setError(ERRORES[e.error] ?? `Dictado interrumpido (${e.error}).`);
    r.onend = () => { setEscuchando(false); setParcial(''); };
    rec.current = r;
    try {
      r.start();
      setEscuchando(true);
    } catch {
      setError('No se pudo iniciar el dictado.');
    }
  };

  return (
    <span className="inline-flex flex-col">
      <button type="button" onClick={alternar} aria-pressed={escuchando}
        aria-label={escuchando ? 'Detener dictado' : `${etiqueta} por voz`} title={escuchando ? 'Detener dictado' : `${etiqueta} por voz`}
        className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition ${
          escuchando ? 'animate-pulse border-marca-600 bg-marca-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-marca-200 hover:bg-marca-50'}
          ${compacto ? 'min-w-11 px-0' : ''}`}>
        {escuchando ? <MicOff className="size-4" /> : <Mic className="size-4" />}
        {!compacto && (escuchando ? 'Detener' : etiqueta)}
      </button>
      {parcial && <span className="mt-1 max-w-xs text-xs italic text-slate-500">«{parcial}…»</span>}
      {error && <span role="alert" className="mt-1 max-w-xs text-xs text-red-600">{error}</span>}
    </span>
  );
}

const aDataURL = (b: Blob) => new Promise<string>((ok, mal) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result));
  r.onerror = () => mal(r.error);
  r.readAsDataURL(b);
});

/** Respaldo: grabar (MediaRecorder) o adjuntar una nota de voz. Devuelve un data URL ≤ 400 KB. */
export function NotaDeVoz({ valor, onCambio }: { valor: string; onCambio: (dataUrl: string) => void }) {
  const [grabando, setGrabando] = useState(false);
  const [error, setError] = useState('');
  const grabador = useRef<MediaRecorder | null>(null);
  const puedeGrabar = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  const aceptar = async (b: Blob) => {
    if (b.size > LIMITE_AUDIO_BYTES) return setError(`La nota pesa ${Math.round(b.size / 1024)} KB; el máximo es 400 KB (≈ 1 min).`);
    setError('');
    onCambio(await aDataURL(b));
  };

  const grabar = async () => {
    if (grabando) return grabador.current?.stop();
    try {
      const flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tipo = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t));
      const m = new MediaRecorder(flujo, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 32000 });
      const trozos: Blob[] = [];
      m.ondataavailable = (e) => trozos.push(e.data);
      m.onstop = () => {
        flujo.getTracks().forEach((t) => t.stop());
        setGrabando(false);
        void aceptar(new Blob(trozos, { type: m.mimeType }));
      };
      grabador.current = m;
      m.start();
      setGrabando(true);
      setTimeout(() => m.state === 'recording' && m.stop(), 60000); // tope de 1 minuto
    } catch {
      setError('No hay acceso al micrófono. Adjunta un archivo de audio.');
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {puedeGrabar && (
          <button type="button" onClick={() => void grabar()}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold ${grabando ? 'animate-pulse border-marca-600 bg-marca-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
            {grabando ? <Square className="size-4" /> : <Mic className="size-4" />} {grabando ? 'Detener grabación' : 'Grabar nota de voz'}
          </button>
        )}
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700">
          <Paperclip className="size-4" /> Adjuntar audio
          <input type="file" accept="audio/*" capture="user" className="sr-only"
            onChange={(e) => { const a = e.target.files?.[0]; if (a) void aceptar(a); e.target.value = ''; }} />
        </label>
      </div>
      {valor && (
        <div className="flex items-center gap-2">
          <audio controls src={valor} className="h-10 w-full max-w-sm" />
          <button type="button" onClick={() => onCambio('')} aria-label="Quitar nota de voz" className="flex size-11 items-center justify-center rounded-lg text-red-600 hover:bg-red-50">
            <Trash2 className="size-4" />
          </button>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
