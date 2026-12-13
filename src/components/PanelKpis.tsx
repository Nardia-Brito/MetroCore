// KPIs administrativos por empresa: terminal de gráficos (selector, gráfico grande y comparación) y, al final
// de la sección, la ficha de referencia con los KPIs propios de cada empresa.
//  · Administrativo: consolidado (Todas) y cada empresa; la ficha va después del tablero.
//  · Supervisor: solo los de su empresa.
import { useState } from 'react';
import { ListChecks } from 'lucide-react';
import type { Actividad, Informe, Pieza } from '../types/metro';
import { FUENTE_REFERENCIA, KPIS_COMUNES, KPIS_EMPRESA, KPI_PRINCIPAL } from '../data/kpisReferencia';
import TerminalKpis from './kpis/TerminalKpis';
import { Tarjeta, colorTextoOperadora } from './ui';

export default function PanelKpis({ informes, actividades, piezas, empresas, consolidado, operadora: opControlada, onOperadora, conFicha = true }: {
  informes: Informe[]; actividades: Actividad[]; piezas: Pieza[];
  /** Empresas visibles: las 3 (Administrativo) o solo la del Supervisor. */
  empresas: string[];
  /** true = Administrativo: se puede ver el consolidado (Todas) y cada empresa. */
  consolidado: boolean;
  /** Operadora elegida desde fuera (Administrativo: la misma del resto del tablero). */
  operadora?: string;
  onOperadora?: (op: string) => void;
  /** false = la ficha de referencia se muestra aparte (el Administrativo la pone al final, tras el tablero). */
  conFicha?: boolean;
}) {
  const [opInterna, setOpInterna] = useState<string>(consolidado ? '' : empresas[0] ?? '');
  const ambito = consolidado ? (opControlada ?? opInterna) : empresas[0] ?? '';
  const cambiarOperadora = consolidado ? (o: string) => { setOpInterna(o); onOperadora?.(o); } : undefined;
  return (
    <div className="space-y-4">
      <TerminalKpis informes={informes} actividades={actividades} piezas={piezas} operadoras={empresas}
        operadora={ambito} onOperadora={cambiarOperadora} />
      {conFicha && <FichaReferenciaKpis empresas={empresas} consolidado={consolidado} />}
    </div>
  );
}

/** KPIs propios de cada empresa según la ficha de referencia del Metro (va al final de la sección KPIs). */
export function FichaReferenciaKpis({ empresas, consolidado }: { empresas: string[]; consolidado: boolean }) {
  return (
    <Tarjeta titulo="KPIs propios de cada empresa · ficha de referencia" icono={<ListChecks className="size-5" />}>
      {consolidado && (
        <p className="mb-2 rounded-lg bg-white p-2 text-sm ring-1 ring-slate-200">
          <strong>{KPI_PRINCIPAL.nombre}</strong> · meta {KPI_PRINCIPAL.meta} · referencia {KPI_PRINCIPAL.valores.METRO}
        </p>
      )}
      <div className="space-y-3">
        {empresas.map((op) => (
          <div key={op}>
            <p className="mb-1 text-xs font-bold uppercase" style={{ color: colorTextoOperadora(op) }}>{op}</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-xs">
                <thead className="text-left uppercase text-slate-500">
                  <tr><th className="py-1">KPI</th><th>Meta</th><th>Valor de referencia</th><th>Decisión que apoya</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...KPIS_COMUNES.filter((k) => ['C2', 'C3', 'C4', 'C5', 'C9'].includes(k.id)), ...(KPIS_EMPRESA[op as keyof typeof KPIS_EMPRESA] ?? [])].map((k) => (
                    <tr key={k.id}>
                      <td className="py-1.5"><span className="mr-1 font-mono text-slate-400">{k.id}</span>{k.nombre}</td>
                      <td>{k.meta}</td>
                      <td className="font-semibold">{k.valores[op as 'CAF'] ?? 'Sin dato'}</td>
                      <td className="text-slate-500">{k.decision}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-slate-400">Fuente: {FUENTE_REFERENCIA}.</p>
    </Tarjeta>
  );
}
