// Visor 3D desacoplado de nombres fijos.
// 1) Si existe /models/<operadora>.glb, pinta cada objeto cuyo nombre coincida con pieza.id_pieza.
// 2) Si no, dibuja la vista general procedural de la operadora y, DENTRO de ella, reemplaza en su lugar
//    las piezas que tienen modelo real (src/data/modelos3d.json): p. ej. en CAF el bogie motor ocupa el
//    lugar de las pastillas de freno UT-05; en ALSTOM la señal luminosa (semáforo) reemplaza a la señal de
//    Quitumbe y el motor de aguja va donde está el motor de aguja AQU101. No hay visor ni apartado aparte.
// En ambos casos cada malla toma el color del semáforo de vida útil y las piezas ≤ 30 % parpadean.
// Si un .glb falta o falla, esa pieza vuelve a su forma procedural de respaldo.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { ContactShadows, Html, OrbitControls } from '@react-three/drei';
import { Box3, Color, Mesh, MeshStandardMaterial, Vector3, type Group, type Material, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Pieza } from '../types/metro';
import { COLOR_SEMAFORO, modeloDisponible, normalizarIdPieza, rutaModelo } from '../utils/piezas';
import {
  anclaDelModelo, modelosDeOperadora, piezaDeNodo, piezasDelModelo, urlModelo, type ModeloDetalle,
} from '../utils/modelos3d';

type Fuente = 'buscando' | 'glb' | 'procedural';

interface PropsVisor {
  operadora: string;
  piezas: Pieza[];
  seleccion: string | null;
  onSeleccion: (id: string | null) => void;
}

export default function Visor3D({ operadora, piezas, seleccion, onSeleccion }: PropsVisor) {
  const urlGeneral = rutaModelo(operadora);
  const [fuente, setFuente] = useState<Fuente>('buscando');
  const [vinculo, setVinculo] = useState<{ encontradas: string[] } | null>(null);
  const [integrados, setIntegrados] = useState<ModeloDetalle[]>([]);
  // El Canvas se monta cuando ya se sabe qué .glb existen: así las piezas no cambian después de montarse
  // (desmontar los <Html> de drei durante un render provoca avisos y errores de removeChild).
  const [listos, setListos] = useState(false);
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    let vivo = true;
    setFuente('buscando');
    setVinculo(null);
    setIntegrados([]);
    setListos(false);
    setAviso('');
    void modeloDisponible(urlGeneral).then((ok) => vivo && setFuente(ok ? 'glb' : 'procedural'));
    const candidatos = modelosDeOperadora(operadora);
    void Promise.all(candidatos.map((m) => modeloDisponible(urlModelo(m)))).then((ok) => {
      if (!vivo) return;
      setIntegrados(candidatos.filter((_, i) => ok[i]));
      setListos(true);
    });
    return () => { vivo = false; };
  }, [urlGeneral, operadora]);

  const url = fuente === 'glb' ? urlGeneral : null;
  const carga = useModelo(url);
  useEffect(() => { if (carga.error) setFuente('procedural'); }, [carga.error]);

  // Un .glb integrado que no carga: se quita y sus piezas vuelven a la forma procedural.
  const alFallar = useCallback((m: ModeloDetalle) => {
    setIntegrados((lista) => lista.filter((x) => x.archivo !== m.archivo));
    setAviso(`No se pudo cargar ${m.archivo}; se muestra la pieza procedural de respaldo.`);
  }, []);

  // Solo se integran los modelos cuyas piezas existen en el catálogo mostrado.
  const ids = useMemo(() => new Set(piezas.map((p) => p.id_pieza)), [piezas]);
  const enVista = useMemo(
    () => (fuente === 'procedural' ? integrados.filter((m) => piezasDelModelo(m).some((id) => ids.has(id))) : []),
    [fuente, integrados, ids],
  );
  const faltantes = vinculo ? piezas.filter((p) => !vinculo.encontradas.includes(p.id_pieza)) : [];
  const ranuras = useMemo(() => armarRanuras(piezas, enVista), [piezas, enVista]);
  const ancho = url ? 8 : Math.max(7, anchoTotal(ranuras));
  const camara: [number, number, number] = [ancho * 0.45, ancho * 0.45 + 1.5, ancho * 0.95];
  const cargando = fuente === 'buscando' || !listos || (!!url && !carga.escena);
  const [hoverGlb, setHoverGlb] = useState<string | null>(null);
  useEffect(() => setHoverGlb(null), [url]);
  const etiquetaGlb = url && carga.escena && hoverGlb ? piezas.find((p) => p.id_pieza === hoverGlb) : undefined;
  const nombreDe = (id: string) => piezas.find((p) => p.id_pieza === id)?.nombre_visible ?? id;

  return (
    <div className="relative">
      <div className="relative h-[340px] overflow-hidden rounded-2xl bg-gradient-to-b from-slate-800 to-slate-950 sm:h-[440px] lg:h-[520px]">
        {/* El Canvas no se desmonta al cambiar de modelo: desmontarlo rompe los <Html> de drei (removeChild). */}
        {fuente !== 'buscando' && listos && (
          <Canvas shadows="percentage" camera={{ position: camara, fov: 45 }} dpr={[1, 2]}
            onPointerMissed={() => onSeleccion(null)}>
            <color attach="background" args={['#0f172a']} />
            <hemisphereLight args={['#e0f2fe', '#1e293b', 0.9]} />
            <directionalLight position={[6, 10, 6]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
            <Encuadre clave={`${operadora}|${url ?? 'procedural'}|${ranuras.length}`} posicion={camara} />
            <Suspense fallback={null}>
              <ModeloProcedural operadora={operadora} piezas={piezas} ranuras={ranuras} seleccion={seleccion}
                onSeleccion={onSeleccion} oculto={!!url} onFalla={alFallar} />
              {url && carga.escena && (
                <ModeloGLB escena={carga.escena} piezas={piezas} seleccion={seleccion} onSeleccion={onSeleccion}
                  onVinculo={setVinculo} onHover={setHoverGlb} />
              )}
              {/* Etiqueta del .glb general: un solo <Html> siempre montado (el modelo se centra en y = 0.5). */}
              <Html position={[0, 0.5, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}>
                {etiquetaGlb ? <Etiqueta pieza={etiquetaGlb} /> : null}
              </Html>
            </Suspense>
            <ContactShadows position={[0, -1.99, 0]} opacity={0.45} scale={Math.max(24, ancho + 6)} blur={2.4} far={6} />
            <gridHelper args={[Math.max(30, ancho + 8), 30, '#334155', '#1e293b']} position={[0, -2, 0]} />
            <OrbitControls makeDefault enableDamping minDistance={3} maxDistance={70} maxPolarAngle={Math.PI * 0.49} />
          </Canvas>
        )}
        {cargando && <IndicadorCarga url={url} bytes={carga.bytes} total={carga.total} />}
      </div>

      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5 text-[11px] font-medium">
        <span className="rounded-full bg-black/50 px-2 py-1 text-white backdrop-blur">
          {fuente === 'glb' ? `Modelo ${urlGeneral}` : fuente === 'procedural'
            ? `Vista general${enVista.length ? ` · ${enVista.length} modelo(s) real(es) integrados` : ''}` : 'Buscando modelo…'}
        </span>
        {(['verde', 'amarillo', 'rojo'] as const).map((e) => (
          <span key={e} className="flex items-center gap-1 rounded-full bg-black/50 px-2 py-1 text-white backdrop-blur">
            <span className="size-2 rounded-full" style={{ background: COLOR_SEMAFORO[e] }} />
            {e === 'verde' ? '> 50%' : e === 'amarillo' ? '31–50%' : '≤ 30%'}
          </span>
        ))}
      </div>

      <p className="mt-2 text-xs text-slate-500">
        Arrastra para rotar, pellizca o usa la rueda para acercar, toca una pieza para ver su desgaste.
        {enVista.length > 0 && (
          <span className="mt-1 block">
            Modelos reales en la vista general: {enVista.map((m) => `${m.titulo} en lugar de ${nombreDe(anclaDelModelo(m))}`).join(' · ')}.
          </span>
        )}
        {aviso && <span className="mt-1 block text-amber-700">{aviso}</span>}
        {fuente === 'glb' && vinculo && faltantes.length > 0 && (
          <span className="mt-1 block text-amber-700">
            {vinculo.encontradas.length}/{piezas.length} piezas vinculadas en el .glb. Sin objeto 3D con ese nombre:{' '}
            {faltantes.map((p) => p.id_pieza).join(', ')}.
          </span>
        )}
      </p>
    </div>
  );
}

/** Reubica la cámara cada vez que cambia el modelo mostrado (sin recrear el Canvas). */
function Encuadre({ clave, posicion }: { clave: string; posicion: [number, number, number] }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as { target?: Vector3; update?: () => void } | null;
  const [x, y, z] = posicion;
  useEffect(() => {
    camera.position.set(x, y, z);
    camera.lookAt(0, 0, 0);
    controls?.target?.set(0, 0, 0);
    controls?.update?.();
  }, [clave, camera, controls, x, y, z]);
  return null;
}

// ---------------------------------------------------------------------
// Descarga de .glb con progreso real (bytes) y caché por URL
// ---------------------------------------------------------------------

const escenas = new Map<string, Promise<Group>>();
const progresos = new Map<string, Set<(bytes: number, total: number) => void>>();

function descargarModelo(url: string): Promise<Group> {
  let promesa = escenas.get(url);
  if (promesa) return promesa;
  promesa = (async () => {
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(`${url}: HTTP ${res.status}`);
    // Con compresión HTTP el content-length es el tamaño comprimido: entonces solo se muestran los MB descargados.
    const comprimido = !!res.headers.get('content-encoding');
    const total = comprimido ? 0 : Number(res.headers.get('content-length')) || 0;
    const lector = res.body.getReader();
    const partes: Uint8Array[] = [];
    let bytes = 0;
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      partes.push(value);
      bytes += value.length;
      progresos.get(url)?.forEach((fn) => fn(bytes, total));
    }
    const datos = new Uint8Array(bytes);
    let pos = 0;
    for (const p of partes) { datos.set(p, pos); pos += p.length; }
    const gltf = await new GLTFLoader().parseAsync(datos.buffer, url.slice(0, url.lastIndexOf('/') + 1));
    return gltf.scene;
  })();
  escenas.set(url, promesa);
  promesa.catch(() => escenas.delete(url)); // permite reintentar
  return promesa;
}

function useModelo(url: string | null) {
  const [estado, setEstado] = useState<{ url: string | null; escena?: Group; error?: boolean; bytes: number; total: number }>(
    { url: null, bytes: 0, total: 0 },
  );
  useEffect(() => {
    if (!url) return;
    let vivo = true;
    setEstado({ url, bytes: 0, total: 0 });
    const alProgresar = (bytes: number, total: number) => { if (vivo) setEstado((s) => ({ ...s, bytes, total })); };
    if (!progresos.has(url)) progresos.set(url, new Set());
    progresos.get(url)!.add(alProgresar);
    descargarModelo(url)
      .then((escena) => { if (vivo) setEstado((s) => ({ ...s, escena })); })
      .catch((error: unknown) => {
        console.warn(`[MetroCore] No se pudo cargar ${url}.`, error);
        if (vivo) setEstado((s) => ({ ...s, error: true }));
      })
      .finally(() => progresos.get(url)?.delete(alProgresar));
    return () => { vivo = false; progresos.get(url)?.delete(alProgresar); };
  }, [url]);
  // Mientras llega el estado del nuevo url no se devuelve la escena del anterior.
  return estado.url === url ? estado : { url, bytes: 0, total: 0 };
}

function IndicadorCarga({ url, bytes, total }: { url: string | null; bytes: number; total: number }) {
  const mb = (n: number) => (n / 1048576).toFixed(1);
  const pct = total ? Math.min(100, Math.round((bytes / total) * 100)) : null;
  return (
    <div className="absolute inset-0 grid place-items-center p-6" role="status" aria-live="polite">
      <div className="w-full max-w-xs rounded-xl bg-black/40 p-4 text-center text-sm text-slate-200 backdrop-blur">
        <p className="font-medium">{url ? `Cargando ${url.split('/').pop()}…` : 'Buscando modelo…'}</p>
        {url && (
          <>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-700">
              <div className={`h-full rounded-full bg-red-500 transition-[width] ${pct === null ? 'w-1/3 animate-pulse' : ''}`}
                style={pct === null ? undefined : { width: `${pct}%` }} />
            </div>
            <p className="mt-2 text-xs tabular-nums text-slate-400">
              {bytes ? (total ? `${mb(bytes)} / ${mb(total)} MB · ${pct}%` : `${mb(bytes)} MB`) : 'Conectando…'}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Pulso de alerta y resaltado compartidos
// ---------------------------------------------------------------------

function animarMaterial(mat: MeshStandardMaterial, pieza: Pieza, seleccionada: boolean, t: number) {
  const base = COLOR_SEMAFORO[pieza.estado_semaforo];
  if (seleccionada && pieza.estado_semaforo === 'rojo') {
    mat.emissive.set(base);
    mat.emissiveIntensity = 0.45 + 0.4 * Math.sin(t * 4); // seleccionada y crítica: sigue parpadeando en rojo
  } else if (seleccionada) {
    mat.emissive.set('#ffffff');
    mat.emissiveIntensity = 0.25 + 0.1 * Math.sin(t * 6);
  } else if (pieza.estado_semaforo === 'rojo') {
    mat.emissive.set(base);
    mat.emissiveIntensity = 0.35 + 0.35 * Math.sin(t * 4); // alerta crítica: parpadeo
  } else {
    mat.emissive.set(base);
    mat.emissiveIntensity = 0.08;
  }
}

const materialPieza = (pieza: Pieza) =>
  new MeshStandardMaterial({ color: new Color(COLOR_SEMAFORO[pieza.estado_semaforo]), roughness: 0.45, metalness: 0.25 });

/** Modelo real: conserva texturas y sombreado del CAD, teñido hacia el color del semáforo. */
function materialTenido(original: Material | Material[], pieza: Pieza): MeshStandardMaterial {
  const base = Array.isArray(original) ? original[0] : original;
  const semaforo = new Color(COLOR_SEMAFORO[pieza.estado_semaforo]);
  if (base instanceof MeshStandardMaterial) {
    const mat = base.clone();
    mat.color = base.color.clone().lerp(semaforo, 0.6);
    mat.emissive = new Color('#000000');
    return mat;
  }
  return materialPieza(pieza);
}

// ---------------------------------------------------------------------
// .glb general de la operadora (objetos con nombre = id_pieza)
// ---------------------------------------------------------------------

/** Nombre del objeto → id_pieza. GLTFLoader quita los puntos (".001" → "001"), por eso se prueban variantes. */
function piezaDeObjeto(obj: Object3D, porId: Map<string, Pieza>): Pieza | undefined {
  const nombres = [obj.name, String((obj.userData as { name?: string }).name ?? '')].filter(Boolean);
  for (const n of nombres) {
    const id = normalizarIdPieza(n);
    const directo = porId.get(id) ?? porId.get(id.replace(/\d{3}$/, '')) ?? porId.get(id.replace(/_\d{3}$/, ''));
    if (directo) return directo;
  }
  return undefined;
}

/** Nombres de la malla y de sus padres hasta la raíz (nombre de three.js y nombre original del .glb). */
function cadenaDeNombres(obj: Object3D, raiz: Object3D): string[] {
  const nombres: string[] = [];
  for (let o: Object3D | null = obj; o && o !== raiz; o = o.parent) {
    nombres.push(o.name, String((o.userData as { name?: string }).name ?? ''));
  }
  return nombres.filter(Boolean);
}

function ModeloGLB({ escena, piezas, seleccion, onSeleccion, onVinculo, onHover }: Omit<PropsVisor, 'operadora'> & {
  escena: Group; onVinculo: (v: { encontradas: string[] }) => void; onHover: (id: string | null) => void;
}) {
  const [hover, setHoverLocal] = useState<string | null>(null);
  const setHover = (id: string | null) => {
    if (id === hover) return;
    setHoverLocal(id);
    onHover(id);
  };

  const { raiz, mallas, escala, centro } = useMemo(() => {
    const copia = escena.clone(true);
    const porId = new Map(piezas.map((p) => [p.id_pieza, p]));
    const mallas = new Map<Mesh, { pieza: Pieza; mat: MeshStandardMaterial }>();
    const neutro = new MeshStandardMaterial({ color: '#94a3b8', roughness: 0.7, metalness: 0.1, transparent: true, opacity: 0.55 });
    copia.traverse((obj) => {
      const pieza = piezaDeObjeto(obj, porId);
      if (!pieza) return;
      obj.traverse((hijo) => {
        if (hijo instanceof Mesh && !mallas.has(hijo)) {
          const mat = materialPieza(pieza);
          hijo.material = mat;
          mallas.set(hijo, { pieza, mat });
        }
      });
    });
    copia.traverse((obj) => {
      if (obj instanceof Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (!mallas.has(obj)) obj.material = neutro;
      }
    });
    const caja = new Box3().setFromObject(copia);
    const tam = caja.getSize(new Vector3());
    const escala = Math.min(7 / Math.max(tam.x, tam.z, 0.001), 5 / Math.max(tam.y, 0.001));
    return { raiz: copia, mallas, escala, centro: caja.getCenter(new Vector3()) };
  }, [escena, piezas]);

  useEffect(() => () => {
    new Set([...mallas.values()].map((m) => m.mat)).forEach((m) => m.dispose());
  }, [mallas]);

  useEffect(() => {
    onVinculo({ encontradas: [...new Set([...mallas.values()].map((m) => m.pieza.id_pieza))] });
  }, [mallas, onVinculo]);

  useFrame(({ clock }) => {
    mallas.forEach(({ pieza, mat }) => animarMaterial(mat, pieza, pieza.id_pieza === seleccion || pieza.id_pieza === hover, clock.elapsedTime));
  });

  const piezaEvento = (e: { object: Object3D }) => mallas.get(e.object as Mesh)?.pieza;

  return (
    <group scale={escala} position={[-centro.x * escala, -centro.y * escala + 0.5, -centro.z * escala]}>
      <primitive
        object={raiz}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          const p = piezaEvento(e);
          if (p) { e.stopPropagation(); onSeleccion(p.id_pieza); }
        }}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          const p = piezaEvento(e);
          setHover(p?.id_pieza ?? null);
          document.body.style.cursor = p ? 'pointer' : 'auto';
        }}
        onPointerOut={() => { setHover(null); document.body.style.cursor = 'auto'; }}
      />
    </group>
  );
}

// ---------------------------------------------------------------------
// Vista general procedural con los modelos reales integrados en su lugar
// ---------------------------------------------------------------------

type Forma = 'rueda' | 'cilindro' | 'poste' | 'gabinete' | 'plano' | 'techo' | 'rampa' | 'camara' | 'caja';

function formaDe(p: Pieza): Forma {
  const t = `${p.id_pieza} ${p.nombre_visible} ${p.sistema}`.toLowerCase();
  if (/rueda|bogie|rodadura/.test(t)) return 'rueda';
  if (/pantograf|catenaria/.test(t)) return 'techo';
  if (/senal|señal|semaforo/.test(t)) return 'poste';
  if (/baliza|circuito|aguja/.test(t)) return 'plano';
  if (/bomba|compresor|ventilador|freno/.test(t)) return 'cilindro';
  if (/escalera|ascensor/.test(t)) return 'rampa';
  if (/cctv|camara|cámara|telecom/.test(t)) return 'camara';
  if (/subestacion|enclavamiento|atp|ato|atc|cuadro|gabinete|electr/.test(t)) return 'gabinete';
  return 'caja';
}

/** Lugar que ocupa cada elemento en la vista general: una pieza procedural o un modelo real. */
type Ranura =
  | { tipo: 'pieza'; pieza: Pieza; ancho: number }
  | { tipo: 'modelo'; modelo: ModeloDetalle; ancla: Pieza; piezas: Pieza[]; ancho: number };

const SEP_PIEZA = 2.1;
const SEP_MODELO = 3.6;

/**
 * Recorre las piezas en orden: la pieza «ancla» de cada modelo real se reemplaza por el .glb y las demás
 * piezas que ese .glb ya contiene (p. ej. rueda y bogie dentro del ensamblaje) no se dibujan aparte.
 */
function armarRanuras(piezas: Pieza[], modelos: ModeloDetalle[]): Ranura[] {
  const ids = new Set(piezas.map((p) => p.id_pieza));
  const cubierta = new Map<string, ModeloDetalle>();
  const anclaDe = new Map<ModeloDetalle, string>();
  for (const m of modelos) {
    const propias = piezasDelModelo(m).filter((id) => ids.has(id));
    if (!propias.length) continue;
    const ancla = ids.has(anclaDelModelo(m)) ? anclaDelModelo(m) : propias[0];
    anclaDe.set(m, ancla);
    propias.forEach((id) => { if (!cubierta.has(id)) cubierta.set(id, m); });
  }
  const ranuras: Ranura[] = [];
  for (const p of piezas) {
    const m = cubierta.get(p.id_pieza);
    if (!m) ranuras.push({ tipo: 'pieza', pieza: p, ancho: SEP_PIEZA });
    else if (anclaDe.get(m) === p.id_pieza) {
      const propias = piezas.filter((x) => cubierta.get(x.id_pieza) === m);
      ranuras.push({ tipo: 'modelo', modelo: m, ancla: p, piezas: propias, ancho: SEP_MODELO });
    }
  }
  return ranuras;
}

const anchoTotal = (r: Ranura[]) => r.reduce((s, x) => s + x.ancho, 0);

function Geometria({ forma }: { forma: Forma }) {
  switch (forma) {
    case 'rueda': return <cylinderGeometry args={[0.75, 0.75, 0.35, 40]} />;
    case 'cilindro': return <cylinderGeometry args={[0.5, 0.55, 1.2, 32]} />;
    case 'poste': return <cylinderGeometry args={[0.12, 0.16, 2.6, 16]} />;
    case 'gabinete': return <boxGeometry args={[1, 1.8, 0.7]} />;
    case 'plano': return <boxGeometry args={[1.3, 0.18, 0.7]} />;
    case 'techo': return <boxGeometry args={[1.6, 0.12, 0.5]} />;
    case 'rampa': return <boxGeometry args={[0.8, 0.2, 2.2]} />;
    case 'camara': return <boxGeometry args={[0.5, 0.4, 0.8]} />;
    default: return <boxGeometry args={[1, 1, 1]} />;
  }
}

function Escenario({ operadora, largo }: { operadora: string; largo: number }) {
  const gris = '#475569';
  if (operadora === 'CAF') {
    // Coche de tren translúcido sobre la vía, con las piezas alrededor.
    return (
      <group>
        <mesh position={[0, 0.9, 0]}>
          <boxGeometry args={[largo, 2.3, 2.6]} />
          <meshStandardMaterial color="#cbd5e1" transparent opacity={0.16} />
        </mesh>
        <Vias largo={largo + 4} />
      </group>
    );
  }
  if (operadora === 'ALSTOM') return <Vias largo={largo + 4} />;
  // Infraestructura: andén de estación.
  return (
    <group>
      <mesh position={[0, -1.85, 0]} receiveShadow>
        <boxGeometry args={[largo + 3, 0.3, 4.5]} />
        <meshStandardMaterial color={gris} />
      </mesh>
      <Vias largo={largo + 4} z={3.4} />
    </group>
  );
}

function Vias({ largo, z = 0 }: { largo: number; z?: number }) {
  const durmientes = Math.max(4, Math.round(largo / 0.9));
  return (
    <group position={[0, -1.9, z]}>
      {[-0.72, 0.72].map((dz) => (
        <mesh key={dz} position={[0, 0.12, dz]}>
          <boxGeometry args={[largo, 0.12, 0.1]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      {Array.from({ length: durmientes }, (_, i) => (
        <mesh key={i} position={[-largo / 2 + (i + 0.5) * (largo / durmientes), 0, 0]}>
          <boxGeometry args={[0.25, 0.08, 2]} />
          <meshStandardMaterial color="#57534e" />
        </mesh>
      ))}
    </group>
  );
}

function posicionDe(forma: Forma, x: number, operadora: string): [number, number, number] {
  if (operadora === 'CAF') {
    if (forma === 'techo') return [x, 2.25, 0];
    if (forma === 'rueda') return [x, -1.05, 1.45];
    if (forma === 'cilindro') return [x, -0.9, 0];
    return [x, 0.3, 1.45];
  }
  if (forma === 'poste') return [x, -0.6, 1.6];
  if (forma === 'plano') return [x, -1.75, 0];
  if (forma === 'techo') return [x, 1.6, 0];
  if (forma === 'rueda') return [x, -1.1, 0];
  if (operadora === 'ALSTOM') return [x, -1.0, -1.8];
  return [x, -0.8, 0];
}

/** Profundidad del modelo real según la pieza que reemplaza: bajo el tren, junto a la vía o a un costado. */
function zModelo(ancla: Pieza, operadora: string): number {
  const f = formaDe(ancla);
  if (operadora === 'CAF') return 0;
  if (f === 'poste') return 1.9;
  if (f === 'plano') return -1.9;
  return 0;
}

/** `oculto`: se mantiene montado (con sus <Html>) mientras se muestra el .glb general, solo invisible y sin eventos. */
function ModeloProcedural({ operadora, piezas, ranuras, seleccion, onSeleccion, oculto = false, onFalla }: PropsVisor & {
  ranuras: Ranura[]; oculto?: boolean; onFalla: (m: ModeloDetalle) => void;
}) {
  const largo = Math.max(6, anchoTotal(ranuras));
  let cursor = -anchoTotal(ranuras) / 2;
  const posiciones = ranuras.map((r) => {
    const x = cursor + r.ancho / 2;
    cursor += r.ancho;
    return x;
  });
  return (
    <group visible={!oculto}>
      <Escenario operadora={operadora} largo={largo} />
      {ranuras.map((r, i) => (r.tipo === 'pieza' ? (
        <PiezaProcedural
          key={r.pieza.id_pieza}
          pieza={r.pieza}
          posicion={posicionDe(formaDe(r.pieza), posiciones[i], operadora)}
          seleccionada={!oculto && r.pieza.id_pieza === seleccion}
          onSeleccion={onSeleccion}
          oculto={oculto}
        />
      ) : (
        <ModeloIntegrado
          key={r.modelo.archivo}
          modelo={r.modelo}
          piezas={r.piezas}
          ancla={r.ancla}
          posicion={[posiciones[i], -1.82, zModelo(r.ancla, operadora)]}
          seleccion={oculto ? null : seleccion}
          onSeleccion={onSeleccion}
          oculto={oculto}
          onFalla={onFalla}
        />
      )))}
      {piezas.length === 0 && (
        <Html center>
          <p className="w-56 rounded-xl bg-white/90 p-3 text-center text-sm text-slate-700">
            {operadora} aún no tiene piezas en el catálogo. Importa catalogo_metro.json desde Administración.
          </p>
        </Html>
      )}
    </group>
  );
}

/** Modelo real (.glb) colocado en la vista general, apoyado sobre el suelo en el lugar de su pieza ancla. */
function ModeloIntegrado({ modelo, piezas, ancla, posicion, seleccion, onSeleccion, oculto, onFalla }: {
  modelo: ModeloDetalle; piezas: Pieza[]; ancla: Pieza; posicion: [number, number, number];
  seleccion: string | null; onSeleccion: (id: string) => void; oculto: boolean; onFalla: (m: ModeloDetalle) => void;
}) {
  const carga = useModelo(urlModelo(modelo));
  useEffect(() => { if (carga.error) onFalla(modelo); }, [carga.error, modelo, onFalla]);
  const [hover, setHover] = useState<string | null>(null);
  const matAncla = useMemo(() => materialPieza(ancla), [ancla]);
  useEffect(() => () => matAncla.dispose(), [matAncla]);

  const armado = useMemo(() => {
    if (!carga.escena) return null;
    const copia = carga.escena.clone(true);
    const porId = new Map(piezas.map((p) => [p.id_pieza, p]));
    const mallas = new Map<Mesh, { pieza: Pieza; mat: MeshStandardMaterial }>();
    copia.traverse((obj) => {
      if (!(obj instanceof Mesh)) return;
      const pieza = porId.get(piezaDeNodo(modelo, cadenaDeNombres(obj, copia))) ?? ancla;
      const mat = materialTenido(obj.material, pieza);
      obj.material = mat;
      obj.castShadow = true;
      obj.receiveShadow = true;
      mallas.set(obj, { pieza, mat });
    });
    const caja = new Box3().setFromObject(copia);
    const tam = caja.getSize(new Vector3());
    // Cabe en su ranura: hasta 3,2 de ancho/fondo y 3,8 de alto (la señal es alta y delgada).
    const escala = Math.min(3.2 / Math.max(tam.x, tam.z, 0.001), 3.8 / Math.max(tam.y, 0.001));
    const centro = caja.getCenter(new Vector3());
    return { raiz: copia, mallas, escala, centro, base: caja.min.y, alto: tam.y * escala };
  }, [carga.escena, piezas, modelo, ancla]);

  useEffect(() => () => {
    if (armado) new Set([...armado.mallas.values()].map((m) => m.mat)).forEach((m) => m.dispose());
  }, [armado]);

  useFrame(({ clock }) => {
    armado?.mallas.forEach(({ pieza, mat }) =>
      animarMaterial(mat, pieza, pieza.id_pieza === seleccion || pieza.id_pieza === hover, clock.elapsedTime));
  });

  const piezaEvento = (e: { object: Object3D }) => armado?.mallas.get(e.object as Mesh)?.pieza;
  const enfocada = piezas.find((p) => p.id_pieza === (hover ?? seleccion));
  const roja = [...piezas].sort((a, b) => a.porcentaje_vida_util - b.porcentaje_vida_util).find((p) => p.estado_semaforo === 'rojo');
  const alto = armado?.alto ?? 1.5;

  return (
    <group position={posicion}>
      {armado ? (
        <group scale={armado.escala} position={[-armado.centro.x * armado.escala, -armado.base * armado.escala, -armado.centro.z * armado.escala]}>
          <primitive
            object={armado.raiz}
            onClick={(e: ThreeEvent<MouseEvent>) => {
              if (oculto) return;
              const p = piezaEvento(e);
              if (p) { e.stopPropagation(); onSeleccion(p.id_pieza); }
            }}
            onPointerMove={(e: ThreeEvent<PointerEvent>) => {
              if (oculto) return;
              const p = piezaEvento(e);
              e.stopPropagation();
              setHover(p?.id_pieza ?? null);
              document.body.style.cursor = p ? 'pointer' : 'auto';
            }}
            onPointerOut={() => { setHover(null); document.body.style.cursor = 'auto'; }}
          />
        </group>
      ) : (
        // Mientras descarga: la forma procedural de la pieza ancla ocupa el lugar.
        <mesh position={[0, 0.7, 0]} material={matAncla}>
          <Geometria forma={formaDe(ancla)} />
        </mesh>
      )}
      <Html position={[0, alto + 0.35, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}>
        {oculto ? null : !armado ? (
          <span className="whitespace-nowrap rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white">
            Cargando {modelo.titulo}{carga.bytes ? ` · ${(carga.bytes / 1048576).toFixed(1)} MB` : '…'}
          </span>
        ) : enfocada && (hover || seleccion) ? <Etiqueta pieza={enfocada} /> : roja ? (
          <span className="animate-pulse whitespace-nowrap rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
            ⚠ {roja.nombre_visible} {roja.porcentaje_vida_util}%
          </span>
        ) : null}
      </Html>
    </group>
  );
}

function PiezaProcedural({ pieza, posicion, seleccionada, onSeleccion, oculto }: {
  pieza: Pieza; posicion: [number, number, number]; seleccionada: boolean; onSeleccion: (id: string) => void; oculto: boolean;
}) {
  const grupo = useRef<Group>(null);
  const mat = useMemo(() => materialPieza(pieza), [pieza]);
  const [hover, setHover] = useState(false);
  const forma = formaDe(pieza);
  const rotacion: [number, number, number] = forma === 'rueda' ? [Math.PI / 2, 0, 0] : forma === 'rampa' ? [0.5, 0, 0] : [0, 0, 0];

  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ clock }) => {
    animarMaterial(mat, pieza, seleccionada || hover, clock.elapsedTime);
    if (grupo.current) {
      const objetivo = seleccionada ? 1.18 : hover ? 1.08 : 1;
      grupo.current.scale.lerp(new Vector3(objetivo, objetivo, objetivo), 0.2);
    }
  });

  return (
    <group ref={grupo} position={posicion}>
      <mesh
        name={pieza.id_pieza}
        rotation={rotacion}
        material={mat}
        castShadow
        onClick={(e) => { if (oculto) return; e.stopPropagation(); onSeleccion(pieza.id_pieza); }}
        onPointerOver={(e) => { if (oculto) return; e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { if (hover) { setHover(false); document.body.style.cursor = 'auto'; } }}
      >
        <Geometria forma={forma} />
      </mesh>
      {forma === 'poste' && (
        <mesh position={[0, 1.4, 0]} material={mat}><sphereGeometry args={[0.28, 24, 16]} /></mesh>
      )}
      {/* El <Html> queda siempre montado: montarlo/desmontarlo en cada hover rompe sus raíces de React. */}
      <Html position={[0, 1.5, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}>
        {oculto ? null : hover || seleccionada ? <Etiqueta pieza={pieza} /> : pieza.estado_semaforo === 'rojo' ? (
          <span className="animate-pulse whitespace-nowrap rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
            ⚠ {pieza.porcentaje_vida_util}%
          </span>
        ) : null}
      </Html>
    </group>
  );
}

function Etiqueta({ pieza }: { pieza: Pieza }) {
  return (
    <div className="whitespace-nowrap rounded-lg bg-white/95 px-2 py-1 text-xs shadow-lg">
      <strong>{pieza.nombre_visible}</strong>
      <span className="ml-1 font-mono text-slate-500">{pieza.id_pieza}</span>
      <span className="ml-2 font-bold" style={{ color: COLOR_SEMAFORO[pieza.estado_semaforo] }}>
        {(pieza as Pieza & { sinAlertaAqui?: boolean }).sinAlertaAqui ? 'sin alerta en esta estación' : `${pieza.porcentaje_vida_util}%`}
      </span>
    </div>
  );
}
