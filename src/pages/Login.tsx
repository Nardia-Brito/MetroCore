// Login de DEMOSTRACIÓN: credenciales demo + acceso rápido por rol (1 clic).
// El selector de operadora se lee de los datos y solo aplica a Operador o mantenedor y Supervisor.
// En producción cada usuario entra con sus credenciales únicas y solo ve los permisos de su rol.
import { useMemo, useState, type FormEvent } from 'react';
import { ChevronDown, ClipboardCheck, Workflow, HardHat, Info, KeyRound, LineChart, ShieldCheck, Sparkles, TrainFront, Wrench } from 'lucide-react';
import { accesoRapido, iniciarSesion, listarOperadoras } from '../services/metroService';
import { etiquetaRol, nombreOperadora, rolConOperadora, type Rol, type Usuario } from '../types/metro';
import { useColeccion } from '../hooks/useDatos';
import { botonPrimario, campo, colorOperadora } from '../components/ui';
import { IndicadorConexion } from '../components/AppLayout';
import SelectorTamanoLetra from '../components/SelectorTamanoLetra';
import BotonModoNocturno from '../components/ModoNocturno';
import { FrisoPoligonal, SiluetaVagon } from '../components/Decoracion';
import { Ventana } from '../components/DetalleIndicador';
import FlujoMetroCore from '../components/FlujoMetroCore';

// Tres roles: «Operador o mantenedor» (trabajo de campo), Supervisor y Administrativo.
type Perfil = 'Operador o mantenedor' | 'Supervisor' | 'Administrativo';
const ROLES: { perfil: Perfil; rol: Rol; icono: typeof HardHat }[] = [
  { perfil: 'Operador o mantenedor', rol: 'Operador', icono: HardHat },
  { perfil: 'Supervisor', rol: 'Supervisor', icono: ShieldCheck },
  { perfil: 'Administrativo', rol: 'Administrativo', icono: LineChart },
];

export default function Login({ onIngreso }: { onIngreso: (u: Usuario) => void }) {
  const usuarios = useColeccion('usuarios');
  const operadoras = useMemo(() => listarOperadoras(), []);

  const [perfil, setPerfil] = useState<Perfil>('Supervisor');
  const rol = ROLES.find((r) => r.perfil === perfil)!.rol;
  const [operadora, setOperadora] = useState<string>('');
  const [verFormulario, setVerFormulario] = useState(false);
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [verFlujo, setVerFlujo] = useState(false);

  const usaOperadora = rolConOperadora(rol);
  const opElegida = operadoras.includes(operadora) ? operadora : (operadoras[0] ?? '');

  const entrarRapido = (r: Rol = rol) => {
    if (rolConOperadora(r) && !opElegida) return setError('No hay operadoras en los datos.');
    onIngreso(accesoRapido(r, rolConOperadora(r) ? opElegida : null));
  };

  const entrarConClave = (e: FormEvent) => {
    e.preventDefault();
    const u = iniciarSesion(usuario, clave);
    if (!u) return setError('Usuario o clave incorrectos (clave demo: demo2026).');
    onIngreso(u);
  };

  const demos = usuarios.filter((u) => u.clave_demo).slice(0, 16);

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-panel p-4 pt-safe pb-safe">
      {/* Franja roja de marca, como la línea del metro */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-56 border-b-4 border-acento-400 bg-gradient-to-br from-marca-600 to-marca-700 sm:h-72" />
      <div className="relative w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/10 lg:grid lg:grid-cols-[1fr_1.15fr]">
        <section className="relative overflow-hidden bg-gradient-to-br from-marca-600 to-marca-700 p-6 pb-24 text-white sm:p-8 sm:pb-28 lg:pb-32">
          <SiluetaVagon tono="claro" className="-left-6 bottom-3 w-[115%] max-w-none" />
          <div className="flex items-center gap-3">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/30">
              <TrainFront className="size-7" />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">MetroCore</h1>
              <p className="text-sm text-marca-100">Supervisión de mantenimiento · Metro de Quito</p>
            </div>
          </div>
          <ul className="mt-6 hidden space-y-3 text-sm text-white/90 lg:block">
            <li className="flex gap-2"><ClipboardCheck className="size-5 shrink-0" /> Listas de chequeo con fotos desde el celular, también sin conexión.</li>
            <li className="flex gap-2"><ShieldCheck className="size-5 shrink-0" /> Alertas de conflicto entre trabajos y semáforo de vida útil al 30 %.</li>
            <li className="flex gap-2"><LineChart className="size-5 shrink-0" /> Indicadores, costo-beneficio y exportación a Power BI.</li>
            <li className="flex gap-2">
              <Sparkles className="size-5 shrink-0 text-acento-300" />
              <span><strong className="rounded bg-white px-1.5 py-0.5 text-marca-700">Hermes</strong> busca antecedentes parecidos (TF‑IDF, sin IA generativa).</span>
            </li>
          </ul>
          <button type="button" onClick={() => setVerFlujo(true)}
            className="relative mt-5 flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-marca-700 shadow-sm hover:bg-marca-50">
            <Workflow className="size-5" /> Cómo funciona MetroCore
          </button>
          <p className="mt-4 hidden text-xs text-marca-100 lg:block">Demo de CompuFest 2026 · datos anonimizados.</p>
        </section>

        <section className="con-friso con-friso-pie p-5 sm:p-8">
          <FrisoPoligonal alto={24} semilla={5} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Acceso rápido</h2>
            <div className="flex flex-wrap items-center gap-2"><SelectorTamanoLetra /><BotonModoNocturno /><IndicadorConexion /></div>
          </div>
          <p className="text-sm text-slate-500">Elige un rol y entra con un clic (apoyo de demo).</p>
          <p role="note" className="mt-2 flex gap-2 rounded-xl bg-acento-50 p-2.5 text-xs leading-snug text-acento-700 ring-1 ring-acento-200">
            <Info className="size-4 shrink-0" />
            <span><strong>Solo para la demostración.</strong> En el entorno productivo cada usuario ingresa con sus credenciales
              únicas y accede exclusivamente a los permisos de su rol (Operador o mantenedor, Supervisor o Administrativo).</span>
          </p>

          <div className="mt-4 grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
            {ROLES.map(({ perfil: p, rol: r, icono: Icono }) => (
              <button key={p} type="button" onClick={() => { setPerfil(p); setError(''); }}
                onDoubleClick={() => entrarRapido(r)}
                aria-pressed={perfil === p}
                className={`flex min-h-20 flex-col items-start justify-center rounded-2xl border-2 p-3 text-left transition ${perfil === p ? 'border-marca-600 bg-marca-50' : 'border-slate-200 bg-panel hover:border-marca-200'}`}>
                <span className="flex gap-1">
                  <Icono className={`size-6 ${perfil === p ? 'text-marca-600' : 'text-slate-500'}`} />
                  {r === 'Operador' && <Wrench className={`size-6 ${perfil === p ? 'text-marca-600' : 'text-slate-500'}`} />}
                </span>
                <p className="mt-1 font-semibold leading-tight">{p}</p>
              </button>
            ))}
          </div>

          <label className="mt-4 block text-sm font-medium text-slate-700" htmlFor="operadora">
            Operadora {usaOperadora ? <span className="font-normal text-slate-400">(filtra tu trabajo)</span> : <span className="font-normal text-slate-400">(el Administrativo ve la red completa y puede filtrar dentro)</span>}
          </label>
          <select id="operadora" className={`${campo} mt-1`} disabled={!usaOperadora}
            value={usaOperadora ? opElegida : ''} onChange={(e) => setOperadora(e.target.value)}>
            {!usaOperadora && <option value="">Todas las operadoras</option>}
            {usaOperadora && operadoras.map((op) => (
              <option key={op} value={op}>{op} · {nombreOperadora(op)}</option>
            ))}
          </select>
          {usaOperadora && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {operadoras.map((op) => (
                <button key={op} type="button" onClick={() => setOperadora(op)}
                  className={`min-h-9 rounded-full px-3 py-1 text-xs font-semibold ${op === opElegida ? 'text-white' : 'bg-slate-100 text-slate-600'}`}
                  style={op === opElegida ? { background: colorOperadora(op) } : undefined}>
                  {op}
                </button>
              ))}
            </div>
          )}

          <button type="button" className={`${botonPrimario} mt-4 w-full py-3 text-base`} onClick={() => entrarRapido()}>
            Entrar como {perfil}{usaOperadora && opElegida ? ` · ${opElegida}` : ''}
          </button>

          <button type="button" onClick={() => setVerFormulario((v) => !v)}
            className="mt-5 flex w-full items-center gap-2 text-sm font-medium text-slate-600">
            <KeyRound className="size-4" /> Ingresar con usuario y clave
            <ChevronDown className={`ml-auto size-4 transition ${verFormulario ? 'rotate-180' : ''}`} />
          </button>
          {verFormulario && (
            <form onSubmit={entrarConClave} className="mt-3 space-y-2">
              <input className={campo} placeholder="Usuario (p. ej. supervisor.alstom)" autoComplete="username"
                value={usuario} onChange={(e) => setUsuario(e.target.value)} />
              <input className={campo} placeholder="Clave" type="password" autoComplete="current-password"
                value={clave} onChange={(e) => setClave(e.target.value)} />
              <button type="submit" className={`${botonPrimario} w-full`}>Ingresar</button>
              <details className="text-xs text-slate-500">
                <summary className="cursor-pointer">Usuarios demo (clave demo2026)</summary>
                <ul className="mt-1 grid gap-0.5 sm:grid-cols-2">
                  {demos.map((u) => (
                    <li key={u.id_usuario}>
                      <button type="button" className="font-mono text-marca-700 hover:underline" onClick={() => setUsuario(u.usuario)}>{u.usuario}</button>
                      <span className="text-slate-400"> · {etiquetaRol(u.rol)}{u.operadora ? ` · ${u.operadora}` : ''}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </form>
          )}
          {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        </section>
      </div>
      {verFlujo && (
        <Ventana titulo="Cómo funciona MetroCore" subtitulo="Del ingreso a la sincronización, paso a paso" onCerrar={() => setVerFlujo(false)} ancho="max-w-6xl">
          <FlujoMetroCore />
        </Ventana>
      )}
    </div>
  );
}
