import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from 'firebase/firestore';

const env = import.meta.env;

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};

// En las pruebas (vitest, MODE = 'test') nunca se conecta: así no se escriben datos de prueba en el Firestore real.
export const firebaseConfigurado = env.MODE !== 'test' && Boolean(config.apiKey && config.projectId && config.appId);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
export let db: Firestore | null = null;
// Sin Cloud Storage (requiere plan Blaze): las evidencias van en Base64 dentro de Firestore.

if (firebaseConfigurado) {
  try {
    app = initializeApp(config);
    auth = getAuth(app);
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      ignoreUndefinedProperties: true,
    });
  } catch (error) {
    console.warn('[MetroCore] Firebase no se pudo iniciar; se usa modo local.', error);
    db = null;
  }
}

let sesion: Promise<boolean> | null = null;

/** Último motivo por el que no se pudo abrir sesión (se muestra en el indicador Nube/Local). */
export let errorSesion = '';

function explicarError(error: unknown): string {
  const codigo = (error as { code?: string })?.code ?? '';
  if (codigo === 'auth/admin-restricted-operation' || codigo === 'auth/operation-not-allowed') {
    return 'Activa «Anónimo» en Firebase → Authentication → Método de acceso';
  }
  if (codigo === 'auth/network-request-failed') return 'Sin red: se guarda en el dispositivo';
  if (codigo === 'auth/invalid-api-key' || codigo === 'auth/api-key-not-valid.-please-pass-a-valid-api-key.') {
    return 'API key inválida: revisa VITE_FIREBASE_API_KEY en .env';
  }
  return codigo || String((error as Error)?.message ?? error);
}

/** Sesión anónima para que las reglas puedan exigir request.auth. */
export function asegurarSesionFirebase(): Promise<boolean> {
  if (!auth || !db) return Promise.resolve(false);
  const a = auth;
  sesion ??= a
    .authStateReady()
    .then(() => (a.currentUser ? true : signInAnonymously(a).then(() => true)))
    .then((ok) => {
      errorSesion = '';
      return ok;
    })
    .catch((error) => {
      errorSesion = explicarError(error);
      console.warn('[MetroCore] Sin autenticación Firebase; se usa modo local.', error);
      sesion = null; // permite reintentar al recuperar la conexión
      return false;
    });
  return sesion;
}
