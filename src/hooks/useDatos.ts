import { useEffect, useState } from 'react';
import { estadoSync, obtener, suscribir, suscribirEstado, type ModoDatos } from '../services/metroService';
import { firebaseConfigurado } from '../services/firebase';
import { climaEnCache, obtenerClimaQuito, type LecturaClima } from '../services/clima';
import type { Clima, Coleccion, DocumentoPorColeccion, Escenario, Operadora } from '../types/metro';

/** Colección en tiempo real (local + Firestore), filtrada por operadora si se indica. */
export function useColeccion<C extends Coleccion>(col: C, operadora: Operadora | null = null): DocumentoPorColeccion[C][] {
  const [docs, setDocs] = useState<DocumentoPorColeccion[C][]>(() => obtener(col, operadora));
  useEffect(() => suscribir(col, operadora, setDocs), [col, operadora]);
  return docs;
}

export function useModoDatos(): ReturnType<typeof estadoSync> & { modo: ModoDatos } {
  const [estado, setEstado] = useState(estadoSync);
  useEffect(() => suscribirEstado(() => setEstado(estadoSync())), []);
  return estado;
}

export type EstadoConexion = 'nube' | 'sin_conexion' | 'local';

/**
 * nube         → Firestore responde en tiempo real (datos confirmados por el servidor)
 * sin_conexion → Firebase configurado pero sin red: se guarda en el dispositivo y se sube al volver
 * local        → sin .env de Firebase: todo queda en localStorage (modo demo)
 */
export function useConexion(): { estado: EstadoConexion; detalle: string; simulada: boolean; pendientes: number } {
  const { modo, ultimoError, sinRedSimulada, pendientes } = useModoDatos();
  const [enLinea, setEnLinea] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const cambiar = () => setEnLinea(navigator.onLine);
    window.addEventListener('online', cambiar);
    window.addEventListener('offline', cambiar);
    return () => {
      window.removeEventListener('online', cambiar);
      window.removeEventListener('offline', cambiar);
    };
  }, []);
  const extra = { simulada: sinRedSimulada, pendientes };
  if (!firebaseConfigurado) return { estado: 'local', detalle: 'Firebase no configurado: datos guardados en este dispositivo', ...extra };
  if (sinRedSimulada) {
    return { estado: 'sin_conexion', detalle: `Sin señal simulada (demo bajo tierra) · ${pendientes} cambio(s) en cola. Toca para recuperar señal.`, ...extra };
  }
  if (modo === 'firebase' && enLinea) return { estado: 'nube', detalle: 'Sincronizado con Firestore en tiempo real. Toca para simular sin señal.', ...extra };
  return {
    estado: 'sin_conexion',
    detalle: ultimoError ? `Respaldo local activo · ${ultimoError}` : 'Sin conexión con Firestore: se guarda en el dispositivo y se sube al reconectar',
    ...extra,
  };
}

/** Alerta crítica reportada que espera la validación del Administrativo (cascada). */
export function useAlertaPendiente(): Escenario | null {
  const escenarios = useColeccion('escenarios');
  return escenarios.find((e) => !e.activo && e.pendiente_validacion) ?? null;
}

/** Escenario de emergencia activo y ya validado (compartido entre roles y dispositivos). */
export function useEscenario(): Escenario | null {
  const escenarios = useColeccion('escenarios'); // sin filtro de operadora: el escenario es de toda la línea
  return escenarios.find((e) => e.activo) ?? null;
}

export interface EstadoClima extends LecturaClima {
  /** Clima que manda: el simulado del escenario activo o el real. */
  vigente: Clima | null;
  modo: 'real' | 'simulacion';
  cargando: boolean;
  refrescar: () => void;
}

/** Clima real de Quito (cada 10 min) con superposición del escenario simulado. */
export function useClima(escenario: Escenario | null): EstadoClima {
  const [lectura, setLectura] = useState<LecturaClima>(climaEnCache);
  const [cargando, setCargando] = useState(true);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    setCargando(true);
    void obtenerClimaQuito().then((l) => {
      if (!vivo) return;
      setLectura(l);
      setCargando(false);
    });
    const id = setInterval(() => setVuelta((v) => v + 1), 10 * 60 * 1000);
    return () => { vivo = false; clearInterval(id); };
  }, [vuelta]);
  const simulado = escenario?.activo ? escenario.clima_simulado : null;
  return {
    ...lectura,
    vigente: simulado ?? lectura.clima,
    modo: escenario?.activo ? 'simulacion' : 'real',
    cargando,
    refrescar: () => setVuelta((v) => v + 1),
  };
}

/** Hora actual que se refresca cada `cadaMs` (para turnos y breaks). */
export function useAhora(cadaMs = 30000): Date {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setAhora(new Date()), cadaMs);
    return () => clearInterval(id);
  }, [cadaMs]);
  return ahora;
}
