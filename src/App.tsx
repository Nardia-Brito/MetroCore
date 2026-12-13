// Flujo principal: Login → vista según el rol (Operador o mantenedor, Supervisor, Administrativo).
import { lazy, Suspense, useState } from 'react';
import Login from './pages/Login';
import OperadorView from './pages/OperadorView';
import { ProveedorDetalle } from './components/DetalleIndicador';
import { cerrarSesion, sesionActual } from './services/metroService';
import type { Usuario } from './types/metro';

// Three.js y Recharts se cargan solo cuando se abre la vista que los usa.
const SupervisorView = lazy(() => import('./pages/SupervisorView'));
const AdminView = lazy(() => import('./pages/AdminView'));

function Cargando() {
  return <div className="flex min-h-dvh items-center justify-center text-sm text-slate-500">Cargando MetroCore…</div>;
}

export default function App() {
  const [usuario, setUsuario] = useState<Usuario | null>(() => sesionActual());

  const salir = () => {
    cerrarSesion();
    setUsuario(null);
  };

  return (
    <ProveedorDetalle>
      {!usuario ? <Login onIngreso={setUsuario} /> : (
        <Suspense fallback={<Cargando />}>
          {usuario.rol === 'Operador' && <OperadorView key={usuario.id_usuario} usuario={usuario} onSalir={salir} />}
          {usuario.rol === 'Supervisor' && <SupervisorView key={usuario.id_usuario} usuario={usuario} onSalir={salir} />}
          {usuario.rol === 'Administrativo' && <AdminView key={usuario.id_usuario} usuario={usuario} onSalir={salir} />}
        </Suspense>
      )}
    </ProveedorDetalle>
  );
}
