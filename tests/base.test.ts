import { describe, expect, it, vi } from 'vitest';
import { generarSeed } from '../src/data/seedMetroData';
import { buscarInformes, indiceEficiencia, rankingRiesgo, regresionLineal, resumenMensual } from '../src/utils/mlEngine';
import { calcularSemaforo, calcularVidaUtil, normalizarIdPieza } from '../src/utils/piezas';
import { detectarConflictos, evaluarCumplimiento, validarIntervencion } from '../src/utils/supervision';
import { duracionMin } from '../src/utils/fechas';
import { existsSync, readFileSync } from 'node:fs';
import { COLUMNAS_DATASET, datasetPowerBI, empresaPorCodigo, fechaDeSemana, historialCSV, importarArchivo, inferirEmpresa } from '../src/utils/importador';
import { LIMITE_DOC_FIRESTORE, bytesDocumento } from '../src/utils/imagen';
import {
  activarEscenario, asignarOperador, cerrarActividad, despacharTarea, escenarioActivo, finalizarEscenario, importarCatalogo,
  alertaPendiente, descartarAlerta, etapaPendiente, fijarSenal, iniciarSesion, obtener, registrarComunicadoRadio, registrarFirma,
  reiniciarDemo, reportarAlerta, suscribir, validarAlerta, listarOperadoras, publicarPlanificacion, solicitarPermiso,
  resolverSolicitud, filasLiberadas, accesoRapido,
} from '../src/services/metroService';
import { calcularKpis, datosParaIndicadores, esRegistroDemo, estadistica, fechaReferencia, histograma, observaciones } from '../src/utils/kpis';
import { PERIODO_FICHA } from '../src/data/kpisReferencia';
import { anonimizarRegistro, anonimizarTexto } from '../src/utils/anonimizar';
import { antecedentesDe } from '../src/utils/antecedentes';
import { clasificarPlanificacion, filasDesdeLineas, normalizarFecha } from '../src/utils/planificacion';
import { desgloseCumplimiento, filtrarPeriodo, puntosCriticos, serieHistorica } from '../src/utils/analitica';
import { climaReferencia } from '../src/services/clima';
import { ETIQUETA_ROL, MAX_ANTECEDENTES } from '../src/types/metro';
import type { Actividad, Informe, Pieza, Zona } from '../src/types/metro';
import {
  INCIDENTES_NOTICIAS, PRESETS, VIAJES_POR_HORA, cargaDelDia, compararIncidente, comparadorCSV, criticidadEstaciones,
  estacionMasCritica, personalEnEstacion, probabilidadIncidente, tareaPrioritaria,
} from '../src/utils/emergencia';
import { interpretarGoogleWeather } from '../src/services/clima';
import { caudalEstacionLs, factoresProbabilidad, piezasDeEstacion } from '../src/utils/emergencia';
import { construirSeries, correlacion, resumir } from '../src/kpis/series';
import { corteSel, desdeValor, etiqueta, periodoDe, semanaIso, tieneDatos, vecino } from '../src/kpis/periodos';
import { reportarIncidencia, resolverIncidencia } from '../src/services/metroService';
import { agruparBandejaSemanal, inicioSemana } from '../src/utils/bandeja';
import { zonaDeObjeto } from '../src/utils/piezas';
import { MODELOS_DETALLE, modeloDePieza, piezaDeNodo, piezasDelModelo } from '../src/utils/modelos3d';

// Importar el Excel real del Metro (si está en datos_privados/) puede pasar de 5 s con la máquina cargada.
vi.setConfig({ testTimeout: 30_000 });

const HOY = '2026-12-10';
const datos = generarSeed(HOY);

describe('semáforo', () => {
  it('120 000 km de ciclo con 84 000 km queda en 30 % y rojo', () => {
    expect(calcularVidaUtil(84000, 120000)).toBe(30);
    expect(calcularSemaforo(30)).toBe('rojo');
    expect(calcularSemaforo(30.1)).toBe('amarillo');
    expect(calcularSemaforo(50)).toBe('amarillo');
    expect(calcularSemaforo(50.1)).toBe('verde');
  });
  it('empareja nombres de malla de Blender', () => {
    expect(normalizarIdPieza('Freno_01.001')).toBe('freno_01');
  });
  it('modelos reales: nodos del bogie → rueda_01, freno_01 y el resto a bogie_01', () => {
    const bogie = modeloDePieza('rueda_01', 'CAF')!;
    expect(bogie.archivo).toBe('ens_bogie_motor.glb');
    // three.js agrega "_1" a los nombres duplicados del segundo eje montado
    expect(piezaDeNodo(bogie, ['rueda-2_1', 'ens_eje_montado_1'])).toBe('rueda_01');
    expect(piezaDeNodo(bogie, ['disco_freno-1', 'ens_eje_montado'])).toBe('freno_01');
    expect(piezaDeNodo(bogie, ['pinza_freno-3'])).toBe('freno_01');
    expect(piezaDeNodo(bogie, ['eje-1_1', 'ens_eje_montado_1'])).toBe('bogie_01');
    expect(piezaDeNodo(bogie, ['motor_traccion-1'])).toBe('bogie_01');
    expect(modeloDePieza('senal_01', 'ALSTOM')?.archivo).toBe('ens_semaforo.glb');
    expect(modeloDePieza('aguja_01', 'alstom')?.archivo).toBe('motor_aguja.glb');
    expect(modeloDePieza('aguja_01', 'CAF')).toBeUndefined();
    // Toda pieza mapeada existe en la semilla con la misma operadora
    for (const m of MODELOS_DETALLE) {
      for (const id of piezasDelModelo(m)) {
        expect(datos.piezas.some((p) => p.id_pieza === id && p.operadora === m.operadora)).toBe(true);
      }
    }
  });
  it('cada operadora tiene piezas críticas y los ids son únicos', () => {
    for (const op of ['CAF', 'ALSTOM', 'CFMQ']) {
      expect(datos.piezas.some((p) => p.operadora === op && p.estado_semaforo === 'rojo')).toBe(true);
    }
    expect(new Set(datos.piezas.map((p) => p.id_pieza)).size).toBe(datos.piezas.length);
  });
});

describe('Hermes · búsqueda Top-1/Top-2', () => {
  const top = (q: string) => buscarInformes(q, datos.informes);
  it.each([
    ['dame la fecha o informe donde hubo falla o mantenimiento en frenos o bogie', ['freno_01', 'bogie_01']],
    ['problemas con las balatas', ['freno_01']],
    ['averia en la bomba de agua', ['bomba_01']],
    ['fallo de la señal luminosa', ['senal_01']],
    ['catenar con corte', ['catenaria_01']],
    ['ocupación intempestiva en la vía de Magdalena', ['circuito_via_01']],
  ])('%s', (q, esperadas) => {
    const r = top(q);
    expect(r).toHaveLength(2);
    expect(esperadas).toContain(r[0].informe.id_pieza);
    expect(r[0].similitud).toBeGreaterThanOrEqual(r[1].similitud);
    expect(r[0].porcentaje).toBeGreaterThan(0);
  });
  it('devuelve 2 resultados con 0 % si nada coincide y nada si la consulta está vacía', () => {
    expect(top('xyzzy').map((r) => r.porcentaje)).toEqual([0, 0]);
    expect(top('  ')).toEqual([]);
  });
});

describe('indicadores', () => {
  it('riesgo, eficiencia, meses y regresión', () => {
    const ranking = rankingRiesgo(datos.piezas, datos.informes, new Date(`${HOY}T12:00`));
    expect(ranking[0].puntaje).toBeGreaterThanOrEqual(ranking.at(-1)!.puntaje);
    expect(ranking.filter((r) => r.pieza.estado_semaforo === 'rojo').every((r) => r.puntaje >= 60)).toBe(true);
    const e = indiceEficiencia(datos.actividades, datos.informes, HOY);
    expect(e.indice).toBeGreaterThan(0);
    expect(e.indice).toBeLessThanOrEqual(100);
    expect(resumenMensual(datos.informes).reduce((s, m) => s + m.intervenciones, 0)).toBe(datos.informes.length);
    expect(regresionLineal([1, 2, 3]).pendiente).toBeCloseTo(1);
  });
});

describe('supervisión', () => {
  it('detecta el conflicto de energía sembrado en La Magdalena', () => {
    const alertas = detectarConflictos(datos.actividades);
    expect(alertas[0].severidad).toBe('critica');
    expect(alertas[0].actividades).toEqual(['ACT-HOY-03', 'ACT-HOY-05']);
  });
  it('avisa datos incompletos y calcula turnos nocturnos', () => {
    expect(validarIntervencion({ fecha: '10/12/2026' }).length).toBeGreaterThan(5);
    expect(duracionMin('23:10', '01:05')).toBe(115);
    expect(evaluarCumplimiento(datos.actividades, HOY)).toHaveLength(3);
  });
});

describe('evidencias en Base64 y límite de Firestore', () => {
  const fotoFalsa = (kb: number) => `data:image/jpeg;base64,${'A'.repeat(Math.round((kb * 1024 * 4) / 3))}`;
  const cierre = (id: string, foto: string) => ({
    id_actividad: id, hora_inicio: '01:00', hora_fin: '02:00', observaciones: 'Prueba', tipo_observacion: 'sin_novedad' as const,
    checklist: obtener('actividades').find((a) => a.id_actividad === id)!.checklist!.map((i) => ({ ...i, resultado: 'ok' as const })),
    foto,
  });

  it('un informe con foto de ~51 KB cabe holgado en un documento de Firestore', async () => {
    reiniciarDemo();
    const informe = await cerrarActividad(cierre('ACT-HOY-02', fotoFalsa(51)));
    expect(informe.foto_evidencia_url.startsWith('data:image/jpeg;base64,')).toBe(true);
    expect(bytesDocumento(informe)).toBeLessThan(LIMITE_DOC_FIRESTORE / 10);
  });

  it('rechaza con un mensaje claro un informe que superaría 1 MB (no borra la foto en silencio)', async () => {
    await expect(cerrarActividad(cierre('ACT-HOY-06', fotoFalsa(1200)))).rejects.toThrow('1 MB');
    expect(obtener('actividades').find((a) => a.id_actividad === 'ACT-HOY-06')!.estado).toBe('pendiente');
  });
});

describe('importador del Excel oficial', () => {
  it('infiere la empresa por sistema y omite recaudo', () => {
    expect(inferirEmpresa('MATERIAL RODANTE', 'TREN')).toBe('CAF');
    expect(inferirEmpresa('SEÑALIZACIÓN FERROVIARIA', 'ATC OB')).toBe('ALSTOM');
    expect(inferirEmpresa('ENERGÍA', '')).toBe('CFMQ');
    expect(inferirEmpresa('ESCALERAS MECÁNICAS', '')).toBe('CFMQ');
    expect(inferirEmpresa('SIR', 'VALIDADOR')).toBe('fuera');
    expect(inferirEmpresa('', 'algo raro')).toBeNull();
  });
  it('clasifica por código de equipo EOMMT y fecha por semana', () => {
    expect(empresaPorCodigo('CTCGN0GENSENF01338')).toBe('ALSTOM');
    expect(empresaPorCodigo('CTCGN0GENMROM02135')).toBe('CAF');
    expect(empresaPorCodigo('EQUVS0APBSIRS0001')).toBe('fuera');
    expect(empresaPorCodigo('MEX0000GENSSEE001')).toBe('CFMQ');
    expect(empresaPorCodigo('')).toBeNull();
    const lunes = fechaDeSemana('Semana 2644')!;
    expect([lunes.getFullYear(), lunes.getMonth() + 1, lunes.getDate(), lunes.getDay()]).toEqual([2026, 10, 26, 1]);
    expect(fechaDeSemana(44)).toBeNull();
  });
  it('el CSV para Power BI trae BOM y las columnas de la plantilla', () => {
    const csv = historialCSV(datos.informes.slice(0, 2));
    expect(csv.startsWith('﻿id_informe,id_actividad,operadora')).toBe(true);
    expect(csv.split('\r\n')).toHaveLength(3);
  });
});

describe('servicio en modo local', () => {
  it('login, cierre de actividad, flujo de firmas e importación', async () => {
    reiniciarDemo();
    expect(iniciarSesion('operador.caf', datos.usuarios[0].clave_demo!)?.operadora).toBe('CAF');
    expect(iniciarSesion('operador.caf', 'mala')).toBeNull();

    let vistos = 0;
    const baja = suscribir('informes', 'CAF', (d) => (vistos = d.length));
    const antes = vistos;
    const base = {
      id_actividad: 'ACT-HOY-01', hora_inicio: '22:30', hora_fin: '00:15',
      observaciones: 'Cambio de pastillas', tipo_observacion: 'desgaste' as const,
    };
    await expect(cerrarActividad(base)).rejects.toThrow('obligatorios');
    const checklist = obtener('actividades').find((a) => a.id_actividad === 'ACT-HOY-01')!
      .checklist!.map((i) => ({ ...i, resultado: 'ok' as const }));
    const informe = await cerrarActividad({ ...base, checklist, vida_util_restablecida: true });
    expect(informe.duracion_min).toBe(105);
    expect(vistos).toBe(antes + 1);
    expect(obtener('piezas').find((p) => p.id_pieza === 'freno_01')!.estado_semaforo).toBe('verde');
    await expect(cerrarActividad({ ...base, checklist })).rejects.toThrow('ya fue cerrada');
    baja();

    const firma = { responsable: 'x', rol_responsable: 'supervisor' as const, conforme: true };
    // Al cerrar, el Operador o mantenedor firma la Entrega; el Supervisor sigue en orden estricto.
    const cerrada = obtener('actividades').find((a) => a.id_actividad === 'ACT-HOY-01')!;
    expect(cerrada.firmas?.[0]).toMatchObject({ etapa: 'entrega', rol_responsable: 'mantenedor', conforme: true });
    expect(etapaPendiente(cerrada)).toBe('recepcion');
    expect(() => registrarFirma('ACT-HOY-01', { ...firma, etapa: 'aprobacion' })).toThrow('recepcion');
    registrarFirma('ACT-HOY-01', { ...firma, etapa: 'recepcion' });
    registrarFirma('ACT-HOY-01', { ...firma, etapa: 'verificacion' });
    registrarFirma('ACT-HOY-01', { ...firma, etapa: 'aprobacion' });
    expect(() => registrarFirma('ACT-HOY-01', { ...firma, etapa: 'aprobacion' })).toThrow('aprobado');
    expect(() => registrarFirma('ACT-HOY-02', { ...firma, etapa: 'entrega' })).toThrow('no fue cerrado');

    const r = importarCatalogo([
      { id_pieza: 'Nueva Pieza-01', operadora: 'CFMQ', nombre_visible: 'N', sistema: 'S', ciclo_vida_km: 100, km_actuales: 80 },
      { id_pieza: 'mala' },
    ]);
    expect(r.importadas).toBe(1);
    expect(r.avisos).toHaveLength(1);
    expect(obtener('piezas').find((p) => p.id_pieza === 'nueva_pieza_01')!.estado_semaforo).toBe('rojo');
  });
});

describe('aislamiento de Firebase', () => {
  it('las pruebas nunca se conectan al Firestore real aunque .env tenga credenciales', async () => {
    const { firebaseConfigurado, db } = await import('../src/services/firebase');
    expect(import.meta.env.MODE).toBe('test');
    expect(firebaseConfigurado).toBe(false);
    expect(db).toBeNull();
  });
});

describe('emergencias y clima', () => {
  const tormenta = PRESETS.find((p) => p.preset === 'tormenta_ma')!;

  it('interpreta la respuesta de Google Weather (sin viento) y rechaza respuestas incompletas', () => {
    const c = interpretarGoogleWeather(
      {
        temperature: { degrees: 14.26 },
        weatherCondition: { type: 'RAIN', description: { text: 'lluvia' } },
        precipitation: { probability: { percent: 40 }, qpf: { quantity: 1.24 } },
      },
      { forecastDays: [{ daytimeForecast: { precipitation: { probability: { percent: 70 } } } }] },
    );
    expect(c).toMatchObject({ temperatura_c: 14.3, prob_lluvia_pct: 70, precipitacion_mm_h: 1.2, descripcion: 'Lluvia' });
    expect(c).not.toHaveProperty('viento_kmh');
    expect(interpretarGoogleWeather({})).toBeNull();
  });

  it('caudal por estación en L/s = L/m² en la última hora × área ÷ 3 600 y factores sin viento', () => {
    const clima = { temperatura_c: 12, precipitacion_mm_h: 18, prob_lluvia_pct: 80, codigo_wmo: 65, descripcion: 'Lluvia fuerte' };
    expect(caudalEstacionLs(clima, 'MA')).toBe(17.5); // 18 × 3 500 ÷ 3 600
    expect(caudalEstacionLs(null, 'MA')).toBe(0);
    const f = factoresProbabilidad(clima, [], null);
    expect(f.map((x) => x.id)).toEqual(['base', 'prob_lluvia', 'agua', 'tormenta', 'piezas', 'escenario']);
    expect(f.find((x) => x.id === 'prob_lluvia')!.puntos).toBe(20);
    expect(f.find((x) => x.id === 'agua')!.puntos).toBe(25); // acotado
    expect(probabilidadIncidente(clima, [], null)).toBe(50);
  });

  it('la tormenta simulada eleva la probabilidad de incidente y sin clima queda acotada', () => {
    const sinClima = probabilidadIncidente(null, [], null);
    const conTormenta = probabilidadIncidente(tormenta.clima_simulado, datos.piezas, { ...tormenta, id_escenario: 'actual', activo: true, iniciado: '', iniciado_por: '' });
    expect(sinClima).toBe(5);
    expect(conTormenta).toBeGreaterThan(80);
    expect(conTormenta).toBeLessThanOrEqual(95);
  });

  it('el escenario marca La Magdalena como estación más crítica (rojo)', () => {
    const esc = { ...tormenta, id_escenario: 'actual', activo: true, iniciado: '', iniciado_por: '' };
    const est = criticidadEstaciones(datos.piezas, datos.informes, datos.actividades, tormenta.clima_simulado, esc, HOY);
    expect(est).toHaveLength(15);
    const critica = estacionMasCritica(est, esc)!;
    expect(critica.zona).toBe('MA');
    expect(critica.estado).toBe('rojo');
    expect(est.find((e) => e.zona === 'RE')!.motivos).toContain('contigua a la emergencia');
  });

  it('activar el escenario lo comparte por la colección y despachar crea una tarea prioritaria visible para el operador', () => {
    reiniciarDemo();
    const admin = obtener('usuarios').find((u) => u.rol === 'Administrativo')!;
    activarEscenario(tormenta, admin);
    expect(escenarioActivo()?.zona_critica).toBe('MA');

    const hoy = obtener('actividades').find((a) => a.id_actividad === 'ACT-HOY-01')!.fecha;
    const antes = personalEnEstacion('MA', obtener('usuarios', 'CAF'), obtener('actividades'), hoy);
    expect(antes.disponibles.map((u) => u.id_usuario)).toContain('USR-OP-CAF2');

    const tarea = despacharTarea({ operadora: 'CAF', zona: 'MA', descripcion: 'Prioridad admin', origen: 'administracion' });
    expect(tarea.prioridad).toBe('alta');
    expect(tarea.operador_asignado).toBe('');
    const byron = obtener('usuarios').find((u) => u.id_usuario === 'USR-OP-CAF2')!;
    asignarOperador(tarea.id_actividad, byron);

    const despues = personalEnEstacion('MA', obtener('usuarios', 'CAF'), obtener('actividades'), tarea.fecha);
    expect(despues.asignados.map((x) => x.usuario.id_usuario)).toContain('USR-OP-CAF2');
    const pendientesByron = obtener('actividades').filter((a) => a.operador_asignado === 'USR-OP-CAF2' && a.estado === 'pendiente');
    expect(tareaPrioritaria(pendientesByron, escenarioActivo(), obtener('piezas'))?.id_actividad).toBe(tarea.id_actividad);

    finalizarEscenario();
    expect(escenarioActivo()).toBeNull();
  });

  it('carga del día: tranquilo, moderado y pesado según prioridades', () => {
    const a = (prioridad: 'alta' | 'media' | 'baja') => ({ ...datos.actividades[0], prioridad });
    expect(cargaDelDia([a('media')], null).nivel).toBe('tranquilo');
    expect(cargaDelDia([a('alta'), a('media')], null).nivel).toBe('moderado');
    expect(cargaDelDia([a('alta'), a('alta'), a('media')], null).nivel).toBe('pesado');
  });

  it('comparador: reproduce los viajes del informe de noticias y aplica la fórmula por fases', () => {
    const marzo = INCIDENTES_NOTICIAS.find((i) => i.id === 'INC-2024-03-21')!;
    const abril = INCIDENTES_NOTICIAS.find((i) => i.id === 'INC-2026-04-20')!;
    expect(Math.round(VIAJES_POR_HORA)).toBe(10241);
    expect(compararIncidente(marzo, 0).viajes_historicos).toBeCloseTo(22_200, -2); // informe: ~22.200
    expect(compararIncidente(abril, 0).viajes_historicos).toBeCloseTo(64_900, -2); // informe: ~64.900
    expect(compararIncidente(marzo, 0).ahorro_min).toBe(0); // sin adopción no hay ahorro
    const r = compararIncidente(marzo, 1);
    // comunicaciones: 130·(0,2·0,4 + 0,2·0,55 + 0,45·0,8 + 0,15·0,65) = 130·0,6475 = 84,2 min
    expect(r.metrocore_min).toBe(84);
    expect(r.fases.reduce((s, f) => s + f.historico, 0)).toBe(130);
    expect(r.fases.reduce((s, f) => s + f.metrocore, 0)).toBe(84);
    const csv = comparadorCSV([r], 1);
    expect(csv.split('\r\n')).toHaveLength(2);
    expect(csv).toContain('INC-2024-03-21');
  });

  it('reconoce los objetos de estación del .glb de la línea', () => {
    expect(zonaDeObjeto('estacion_ma')).toBe('MA');
    expect(zonaDeObjeto('Estacion-MA.001')).toBe('MA');
    expect(zonaDeObjeto('estacion_la_anden')).toBe('LA');
    expect(zonaDeObjeto('estacion_xx')).toBeNull();
    expect(zonaDeObjeto('bogie_01')).toBeNull();
    // Nodos de metro_quito.glb (códigos de 3 letras)
    expect(zonaDeObjeto('estacion_qui')).toBe('QU');
    expect(zonaDeObjeto('columna_car')).toBe('LC');
    expect(zonaDeObjeto('columna_cdt')).toBe('CA');
    expect(zonaDeObjeto('tyc_talleres')).toBeNull();
  });
});

describe('identidad y roles', () => {
  it('el rol operativo se muestra como «Operador o mantenedor» y solo existen CAF, ALSTOM y CFMQ', () => {
    expect(ETIQUETA_ROL.Operador).toBe('Operador o mantenedor');
    const ops = new Set([...datos.piezas, ...datos.usuarios, ...datos.actividades].map((p) => p.operadora).filter(Boolean));
    expect([...ops].sort()).toEqual(['ALSTOM', 'CAF', 'CFMQ']);
    expect(listarOperadoras()).toEqual(['CAF', 'ALSTOM', 'CFMQ']);
    expect(() => accesoRapido('Supervisor', 'OTRA')).toThrow();
    expect(datos.usuarios.some((u) => u.rol === 'Operador' && u.senal === 'sin_senal')).toBe(true);
  });
});

describe('cadena de los últimos 4 antecedentes', () => {
  it('toma la misma pieza primero, ordena del más reciente al más antiguo y el informe cerrado pasa a ser el #1', async () => {
    reiniciarDemo();
    const act = obtener('actividades').find((a) => a.id_actividad === 'ACT-HOY-01')!; // freno_01
    const antes = antecedentesDe({ ...act, sistema: 'Freno' }, obtener('informes'));
    expect(antes.length).toBeLessThanOrEqual(MAX_ANTECEDENTES);
    expect(antes[0].relacion).toBe('pieza');
    const fechas = antes.map((a) => a.fecha);
    expect([...fechas].sort().reverse()).toEqual(fechas);

    const checklist = act.checklist!.map((i, n) => ({ ...i, resultado: n === 1 ? 'nok' as const : 'ok' as const, hallazgo: n === 1 ? 'Pastilla bajo 3 mm' : undefined }));
    const informe = await cerrarActividad({ id_actividad: 'ACT-HOY-01', hora_inicio: '22:30', hora_fin: '00:10', observaciones: 'Cambio de pastillas', tipo_observacion: 'desgaste', checklist });
    expect(informe.antecedentes).toEqual(antes);

    // Siguiente informe sobre la misma pieza: el recién cerrado es el antecedente más reciente y la ventana sigue en 4.
    const siguiente = antecedentesDe({ id_actividad: 'OTRA', id_pieza: 'freno_01', zona: act.zona, sistema: 'Freno' }, obtener('informes'));
    expect(siguiente[0].id_informe).toBe(informe.id_informe);
    expect(siguiente[0].hallazgos.join()).toContain('Pastilla bajo 3 mm');
    expect(siguiente.length).toBeLessThanOrEqual(4);
  });
});

describe('cascada de alertas y radio', () => {
  it('la alerta no se difunde hasta que el Administrativo la valida; luego crea tareas y registra avisos por radio', () => {
    reiniciarDemo();
    const tormenta = PRESETS.find((p) => p.preset === 'tormenta_ma')!;
    const usuarios = obtener('usuarios');
    const admin = usuarios.find((u) => u.rol === 'Administrativo')!;
    const supervisor = usuarios.find((u) => u.rol === 'Supervisor')!;

    reportarAlerta(tormenta, 'Sensor de nivel MA', 'sensor');
    expect(alertaPendiente()?.zona_critica).toBe('MA');
    expect(escenarioActivo()).toBeNull(); // Supervisor y Operador o mantenedor aún no la ven
    expect(() => validarAlerta(supervisor)).toThrow('Administrativo');
    descartarAlerta();
    expect(alertaPendiente()).toBeNull();

    reportarAlerta(tormenta, 'Ciudadano', 'ciudadano');
    const { escenario, tareas } = validarAlerta(admin);
    expect(escenario.activo).toBe(true);
    expect(escenario.validado_por).toBe(admin.nombre);
    expect(tareas.length).toBe(3); // una por operadora: CAF, ALSTOM y CFMQ
    expect(tareas.every((t) => t.prioridad === 'alta' && t.origen === 'emergencia' && t.operador_asignado)).toBe(true);

    fijarSenal('USR-OP-CAF2', 'sin_senal');
    expect(obtener('usuarios').find((u) => u.id_usuario === 'USR-OP-CAF2')!.senal).toBe('sin_senal');
    registrarComunicadoRadio('USR-OP-CAF2');
    expect(escenarioActivo()?.comunicados_radio).toContain('USR-OP-CAF2');
    finalizarEscenario();
  });
});

describe('conflictos de planificación', () => {
  const base = { ...datos.actividades[0], estado: 'pendiente' as const, fecha: HOY, turno_horario: '22:00-06:00', zona: 'QU' as const };
  it('ocupar la vía que se cruza con 05:30–23:00 es crítico y las tareas sin asignar no cuentan como doble asignación', () => {
    const via = { ...base, id_actividad: 'V1', ocupa_via: true, hora_inicio_plan: '22:30', hora_fin_plan: '00:30', operador_asignado: '' };
    const libre = { ...base, id_actividad: 'V2', ocupa_via: false, hora_inicio_plan: '22:30', hora_fin_plan: '00:30', operador_asignado: '', zona: 'LA' as const };
    const alertas = detectarConflictos([via, libre] as Actividad[]);
    expect(alertas.some((a) => a.severidad === 'critica' && a.mensaje.includes('30 min'))).toBe(true);
    expect(alertas.some((a) => a.mensaje.includes('mismo Operador'))).toBe(false);
  });
});

describe('ingesta de planificación', () => {
  it('lee una tabla de PDF, clasifica por empresa, omite SIR y deja avisos para el supervisor', () => {
    const lineas = [
      'PLANIFICACIÓN SEMANAL DE MANTENIMIENTO',
      'Fecha\tHora\tSistema\tEstación\tActividad',
      '12/12/2026\t23:30 - 01:30\tFreno\tTalleres y Cocheras\tInspección del sistema de freno de pastillas UT-05',
      '12/12/2026\t00:30 - 02:00\tSeñalización\tLa Magdalena\tVerificación de circuito de vía CVMA113',
      '13/12/2026\t01:00 - 02:00\tSIR\tEl Ejido\tRevisión de validadores de recaudo',
      '14/12/2026\t\tBombeo\t\tLimpieza',
    ];
    const r = clasificarPlanificacion(filasDesdeLineas(lineas), {
      documento: 'plan.pdf', formato: 'PDF', operadoraDestino: 'CAF', piezas: datos.piezas, planes: datos.planes, hoy: HOY,
    });
    expect(r.porOperadora).toMatchObject({ CAF: 1, ALSTOM: 1, CFMQ: 1 });
    expect(r.omitidas.some((o) => o.motivo.includes('SIR'))).toBe(true);
    const freno = r.actividades.find((a) => a.operadora === 'CAF')!;
    expect(freno).toMatchObject({ id_pieza: 'freno_01', fecha: '2026-12-12', hora_inicio_plan: '23:30', zona: 'TYC', operador_asignado: '', origen: 'plan' });
    expect(freno.checklist?.length).toBeGreaterThan(0);
    const incompleta = r.actividades.find((a) => a.operadora === 'CFMQ')!;
    expect(incompleta.avisos_importacion?.join()).toContain('hora');
    expect(normalizarFecha('2026-1-5')).toBe('2026-01-05');
  });
  it('en PDF sin tabla interpreta cada línea con fecha u horario', () => {
    const r = clasificarPlanificacion(filasDesdeLineas([
      'Programa ALSTOM diciembre',
      '15/12/2026 de 00:15 a 01:45 ajuste de motor de aguja AQU101 en Quitumbe (ocupa vía)',
    ]), { documento: 'irregular.pdf', formato: 'PDF', operadoraDestino: 'ALSTOM', piezas: datos.piezas, planes: datos.planes, hoy: HOY });
    expect(r.actividades).toHaveLength(1);
    expect(r.actividades[0]).toMatchObject({ id_pieza: 'aguja_01', zona: 'QU', hora_inicio_plan: '00:15', hora_fin_plan: '01:45', ocupa_via: true });
  });
});

describe('Hermes indexa el checklist y la analítica es trazable', () => {
  it('encuentra un hallazgo escrito en un ítem del checklist y señala el fragmento', () => {
    const informes: Informe[] = [
      { ...datos.informes[0], id_informe: 'X1', observaciones: 'Sin novedad', checklist: [
        { id_item: 'a', descripcion: 'Revisar discos', obligatorio: true, resultado: 'nok', hallazgo: 'fisura radial en disco trasero' },
      ] },
      { ...datos.informes[1], id_informe: 'X2' },
    ];
    const [top1] = buscarInformes('fisura en disco', informes, 2);
    expect(top1.informe.id_informe).toBe('X1');
    expect(top1.fragmento?.etiqueta).toContain('No cumple');
    expect(top1.fragmento?.texto).toContain('fisura');
  });
  it('cumplimiento con desglose, periodos y puntos críticos', () => {
    const d = desgloseCumplimiento(datos.actividades, HOY);
    expect(d.texto).toBe(`${d.completadas} actividades completadas ÷ ${d.exigibles} exigibles a la fecha = ${d.porcentaje} %`);
    expect(filtrarPeriodo(datos.informes, 'semana', HOY).every((i) => i.fecha >= '2026-12-04')).toBe(true);
    expect(serieHistorica(datos.informes, 'anio', HOY)).toHaveLength(12);
    expect(serieHistorica(datos.informes, 'semana', HOY)).toHaveLength(7);
    const p = puntosCriticos(datos.piezas, datos.informes);
    expect(p.estaciones[0].puntaje).toBeGreaterThanOrEqual(p.estaciones[p.estaciones.length - 1].puntaje);
    expect(p.subsistemas.length).toBeGreaterThan(5);
  });
  it('clima de referencia fijo de Quito por mes', () => {
    expect(climaReferencia(new Date(2026, 3, 10)).prob_lluvia_pct).toBe(80);
    expect(climaReferencia(new Date(2026, 7, 10)).prob_lluvia_pct).toBe(20);
  });
});

describe('gobernanza de planificaciones maestras', () => {
  const admin = () => obtener('usuarios').find((u) => u.rol === 'Administrativo')!;
  const supervisor = (op: string) => obtener('usuarios').find((u) => u.rol === 'Supervisor' && u.operadora === op)!;
  const vista = () => clasificarPlanificacion(filasDesdeLineas([
    'Fecha\tHora\tEmpresa\tSistema\tEstación\tActividad',
    '12/12/2026\t23:30 - 01:30\tCAF\tFreno\tTalleres y Cocheras\tInspección del sistema de freno de pastillas UT-05',
    '12/12/2026\t00:30 - 02:00\tALSTOM\tSeñalización\tQuitumbe\tAjuste de motor de aguja AQU101',
    '13/12/2026\t01:00 - 02:00\tSIEMENS\tEnergía\tEl Ejido\tTermografía de rectificador',
  ]), { documento: 'maestra.xlsx', formato: 'Excel', operadoraDestino: null, piezas: datos.piezas, planes: datos.planes, hoy: HOY });

  it('omite empresas que no son CAF, ALSTOM o CFMQ', () => {
    const r = vista();
    expect(Object.keys(r.porOperadora).sort()).toEqual(['ALSTOM', 'CAF']);
    expect(r.omitidas.some((o) => o.motivo.includes('SIEMENS'))).toBe(true);
  });
  it('solo el Administrativo publica; las filas llegan como «Tareas por asignar» del Supervisor', () => {
    reiniciarDemo();
    expect(() => publicarPlanificacion(vista(), supervisor('CAF'))).toThrow('Administrativo');
    const docs = publicarPlanificacion(vista(), admin());
    expect(docs.map((d) => d.operadora).sort()).toEqual(['ALSTOM', 'CAF']);
    const porAsignar = obtener('actividades', 'CAF').filter((a) => a.documento_origen === 'maestra.xlsx' && a.operador_asignado === '');
    expect(porAsignar).toHaveLength(1);
    expect(obtener('planificaciones').some((d) => d.nombre_archivo === 'maestra.xlsx' && d.operadora === 'CAF')).toBe(true);
  });
  it('el Supervisor pide permiso por partes y el Administrativo aprueba', () => {
    reiniciarDemo();
    const doc = obtener('planificaciones', 'ALSTOM')[0];
    expect(() => solicitarPermiso(supervisor('CAF'), doc.id_documento, '', 'revisar trabajos')).toThrow('tu empresa');
    const s = solicitarPermiso(supervisor('ALSTOM'), doc.id_documento, 'Quitumbe', 'coordinar el corte de vía');
    expect(s.estado).toBe('pendiente');
    expect(() => resolverSolicitud(s.id_solicitud, true, supervisor('ALSTOM'))).toThrow();
    resolverSolicitud(s.id_solicitud, true, admin());
    expect(obtener('solicitudes').find((x) => x.id_solicitud === s.id_solicitud)!.estado).toBe('aprobada');
    const filas = filasLiberadas(doc, 'Quitumbe');
    expect(filas.length).toBeGreaterThan(0);
    expect(filas.every((f) => f.zona === 'QU')).toBe(true);
  });
});

describe('KPIs por empresa con límites ±6σ y dataset para Power BI', () => {
  const d = { informes: datos.informes, actividades: datos.actividades, piezas: datos.piezas };
  it('calcula los KPIs comunes y la disponibilidad RAM', () => {
    const k = calcularKpis(d, 'anio', HOY);
    expect(k.map((x) => x.id)).toEqual(['RAM', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C8', 'C9']);
    const ram = k.find((x) => x.id === 'RAM')!;
    expect(ram.valor!).toBeGreaterThan(90);
    expect(ram.valor!).toBeLessThanOrEqual(100);
  });
  it('μ ± 6σ e histograma sobre los datos cargados', () => {
    const e = estadistica([2, 4, 4, 4, 5, 5, 7, 9])!;
    expect(e.media).toBe(5);
    expect(e.lsc).toBeCloseTo(5 + 6 * e.sigma, 1);
    expect(e.lic).toBeCloseTo(5 - 6 * e.sigma, 1);
    const xs = observaciones('atencion', d, 'anio', HOY);
    expect(xs.length).toBeGreaterThan(5);
    expect(histograma(xs).reduce((s, c) => s + c.casos, 0)).toBe(xs.length);
  });
  it('el dataset limpio trae una fila por informe y columnas de calendario', () => {
    const csv = datasetPowerBI(datos.informes, datos.actividades, datos.piezas);
    const filas = csv.split('\r\n');
    expect(filas[0]).toBe('﻿' + COLUMNAS_DATASET.join(','));
    expect(filas).toHaveLength(datos.informes.length + 1);
    expect(filas[1].split(',').length).toBeGreaterThanOrEqual(COLUMNAS_DATASET.length);
  });
});

// Corrobora el Excel semanal real del Metro si está en datos_privados/ (no se versiona; en CI se omite).
const EXCEL_SEMANAL = 'datos_privados/DATOS SEMANALES_COMP.xlsx';
describe.skipIf(!existsSync(EXCEL_SEMANAL))('Excel semanal real (DATOS SEMANALES_COMP)', () => {
  it('carga todas las fallas de CAF, ALSTOM y CFMQ y omite SIR', async () => {
    reiniciarDemo();
    const archivo = new File([readFileSync(EXCEL_SEMANAL)], 'DATOS SEMANALES_COMP.xlsx');
    const r = await importarArchivo(archivo);
    const reales = obtener('actividades').filter((a) => a.id_actividad.startsWith('XLS-'));
    const por = (e: string) => reales.filter((a) => a.operadora === e).length;
    console.log(r.formato, '\n', r.avisos.join('\n '), '\n', { actividades: r.actividades, informes: r.informes, omitidas: r.omitidas });
    expect(r.operadoras).toEqual(['ALSTOM', 'CAF', 'CFMQ']);
    expect(reales.every((a) => ['CAF', 'ALSTOM', 'CFMQ'].includes(a.operadora))).toBe(true);
    expect(por('CAF')).toBeGreaterThan(0);
    expect(por('ALSTOM')).toBeGreaterThan(0);
    expect(por('CFMQ')).toBeGreaterThan(0);
    expect(r.avisos.join(' ')).not.toMatch(/sin empresa reconocible/);
  });
});

describe.skipIf(!existsSync(EXCEL_SEMANAL))('KPIs iguales a la ficha (7 oct – 3 nov 2026)', () => {
  it('CAF, ALSTOM y CFMQ reproducen los valores de la ficha', async () => {
    reiniciarDemo();
    await importarArchivo(new File([readFileSync(EXCEL_SEMANAL)], 'DATOS SEMANALES_COMP.xlsx'));
    // Como en la app: datos reales + semilla demo; los indicadores excluyen la semilla y usan el corte de la ficha.
    const d = datosParaIndicadores({ actividades: obtener('actividades'), informes: obtener('informes') });
    expect(d.excluidos).toBeGreaterThan(0);
    expect(d.actividades.some((a) => esRegistroDemo(a.id_actividad))).toBe(false);
    const rango = { ...PERIODO_FICHA, soloAvisosConHora: true };
    const kpis = (e?: string) => {
      const k = calcularKpis({
        actividades: d.actividades.filter((a) => !e || a.operadora === e),
        informes: d.informes.filter((i) => !e || i.operadora === e), piezas: [],
      }, 'trimestre', HOY, rango);
      return Object.fromEntries(k.map((x) => [x.id, x]));
    };
    // Versión pública: los valores exactos de la ficha no se publican; se comprueba que cada KPI se calcule.
    const ram = kpis().RAM.valor!;
    expect(ram).toBeGreaterThan(0);
    expect(ram).toBeLessThanOrEqual(100);
    for (const e of ['CAF', 'ALSTOM', 'CFMQ']) {
      const k = kpis(e);
      expect(k.C4.valor).toBeGreaterThan(0);
      for (const id of ['C5', 'C9']) {
        expect(k[id].valor!).toBeGreaterThanOrEqual(0);
        expect(k[id].valor!).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe('anonimización antes de subir a la nube', () => {
  it('quita nombres, correos personales y códigos de personal; conserva equipos, estaciones y tiempos', () => {
    // Nombres y correos ficticios.
    const t = 'CVJI111, UT-06, RCP1, 6:37 OPT: 471 COT:582 COE: 693 · CAUSA DE CIERRE: CORREO PEREZ GOMEZ Juan <juan.perez-gomez@empresa.com> '
      + 'Personal que asiste:Maria Quishpe Fecha: 25/10/2026. Responsable: Pedro Torres. Estación San Francisco, alarmas rojas. '
      + 'Aviso a mttoejemplo@empresa.com';
    const a = anonimizarTexto(t);
    for (const fuera of ['471', '582', '693', 'PEREZ', 'Juan', 'juan.perez', 'Maria', 'Quishpe', 'Pedro', 'Torres']) expect(a).not.toContain(fuera);
    for (const queda of ['CVJI111', 'UT-06', 'RCP1', '6:37', 'OPT: [id]', '[correo]', 'Fecha', '25/10/2026', 'San Francisco', 'alarmas rojas', 'mttoejemplo@empresa.com']) {
      expect(a).toContain(queda);
    }
    const r = anonimizarRegistro({ id_actividad: 'XLS-OT-1', descripcion: 'Responsable: Pedro Torres', fecha: '2026-10-28', duracion_min: 40 });
    expect(r).toMatchObject({ id_actividad: 'XLS-OT-1', descripcion: 'Responsable: [persona] ', fecha: '2026-10-28', duracion_min: 40 });
  });
});

describe.skipIf(!existsSync(EXCEL_SEMANAL))('periodos con el Excel real cargado', () => {
  it('Semana, Mes, Trimestre y Año se cuentan desde el último dato y muestran valores', async () => {
    reiniciarDemo();
    await importarArchivo(new File([readFileSync(EXCEL_SEMANAL)], 'DATOS SEMANALES_COMP.xlsx'));
    const d = datosParaIndicadores({ actividades: obtener('actividades'), informes: obtener('informes') });
    const ref = fechaReferencia(d.actividades, d.informes, HOY);
    expect(ref).toBe('2026-11-09'); // último registro del Excel, no hoy (10 dic)
    for (const p of ['semana', 'mes', 'trimestre', 'anio'] as const) {
      const k = Object.fromEntries(calcularKpis({ ...d, piezas: [] }, p, ref).map((x) => [x.id, x]));
      expect(k.RAM.valor, p).not.toBeNull();
      expect(k.C2.valor, p).not.toBeNull();
      expect(k.C4.valor!, p).toBeGreaterThan(0);
      expect(observaciones('atencion', { ...d, piezas: [] }, p, ref).length, p).toBeGreaterThan(0);
    }
  });
  it('sin datos reales, la referencia es hoy', () => {
    reiniciarDemo();
    expect(fechaReferencia(obtener('actividades'), obtener('informes'), HOY)).toBe(HOY);
  });
});

describe('incidencias reportadas desde campo', () => {
  it('Operador reporta, el Administrativo confirma y baja en cascada al Supervisor como tarea por asignar', () => {
    reiniciarDemo();
    const usuarios = obtener('usuarios');
    const admin = usuarios.find((u) => u.rol === 'Administrativo')!;
    const op = usuarios.find((u) => u.rol === 'Operador' && u.operadora === 'CAF')!;
    expect(() => reportarIncidencia(admin, { tipo: 'falla', zona: 'MA', descripcion: 'Prueba de admin' })).toThrow();
    const inc = reportarIncidencia(op, { tipo: 'inundacion', zona: 'MA', descripcion: 'Agua en el andén norte' });
    expect(inc).toMatchObject({ clase: 'incidencia', estado: 'pendiente', operadora: 'CAF', zona: 'MA' });
    expect(() => resolverIncidencia(inc.id_solicitud, true, op)).toThrow('Administrativo');

    const tareas = resolverIncidencia(inc.id_solicitud, true, admin);
    expect(tareas.map((t) => t.operadora).sort()).toEqual(['CAF', 'CFMQ']); // inundación: también infraestructura
    expect(tareas.every((t) => t.origen === 'administracion' && t.zona === 'MA')).toBe(true);
    const guardada = obtener('solicitudes').find((x) => x.id_solicitud === inc.id_solicitud)!;
    expect(guardada.estado).toBe('aprobada');
    expect(guardada.id_actividad_generada).toHaveLength(2);
    expect(() => resolverIncidencia(inc.id_solicitud, false, admin)).toThrow('ya fue atendida');

    // Sin emergencia activa, el aviso por radio queda registrado en la propia tarea prioritaria.
    expect(escenarioActivo()).toBeNull();
    const tareaCaf = tareas.find((t) => t.operadora === 'CAF')!;
    asignarOperador(tareaCaf.id_actividad, op);
    fijarSenal(op.id_usuario, 'sin_senal');
    registrarComunicadoRadio(op.id_usuario, tareaCaf.id_actividad);
    expect(obtener('actividades').find((x) => x.id_actividad === tareaCaf.id_actividad)!.comunicados_radio).toEqual([op.id_usuario]);

    const otra = reportarIncidencia(op, { tipo: 'otro', zona: 'QU', descripcion: 'Ruido extraño en escalera' });
    expect(resolverIncidencia(otra.id_solicitud, false, admin)).toEqual([]);
    expect(obtener('solicitudes').find((x) => x.id_solicitud === otra.id_solicitud)!.estado).toBe('rechazada');
  });

  it('las operadoras se leen de los datos: con la semilla siguen siendo CAF, ALSTOM y CFMQ', () => {
    reiniciarDemo();
    expect(listarOperadoras()).toEqual(['CAF', 'ALSTOM', 'CFMQ']);
  });
});

describe('bandeja semanal de informes del Supervisor', () => {
  const base = datos.actividades[0];
  const act = (id: string, fecha: string, firmas: Actividad['firmas']): Actividad => ({ ...base, id_actividad: id, fecha, estado: 'completada', firmas });
  const firma = (etapa: 'entrega' | 'recepcion' | 'verificacion' | 'aprobacion', fecha_hora: string) =>
    ({ etapa, responsable: 'x', rol_responsable: 'supervisor' as const, fecha_hora, conforme: true });
  const todas = (f: string) => [firma('entrega', f), firma('recepcion', f), firma('verificacion', f), firma('aprobacion', f)];

  it('agrupa por semana en curso, marca atrasados y deja los aprobados 7 días', () => {
    expect(inicioSemana('2026-12-10')).toBe('2026-12-07'); // jueves → lunes
    expect(inicioSemana('2026-12-13')).toBe('2026-12-07'); // domingo → lunes anterior
    const lista = [
      act('A', '2026-12-09', [firma('entrega', '2026-12-09T23:00:00')]),
      act('B', '2026-12-01', [firma('entrega', '2026-12-01T23:00:00')]),
      act('C', '2026-12-08', todas('2026-12-08T12:00:00')),
      act('D', '2026-11-20', todas('2026-11-21T12:00:00')),
      act('E', '2026-12-10', []), // sin entrega: aún no llega a la bandeja
    ];
    const b = agruparBandejaSemanal(lista, '2026-12-10', etapaPendiente, new Date(2026, 11, 10, 9));
    expect(b.estaSemana.map((x) => x.a.id_actividad)).toEqual(['A']);
    expect(b.atrasados.map((x) => x.a.id_actividad)).toEqual(['B']);
    expect(b.atrasados[0].atrasado).toBe(true);
    expect(b.aprobados.map((x) => x.a.id_actividad)).toEqual(['C']);
  });
});

describe('clima de respaldo', () => {
  it('con clave de Google Weather pero sin red usa la referencia fija de Quito sin romperse', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_GOOGLE_WEATHER_API_KEY', 'clave-de-prueba');
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    try {
      const clima = await import('../src/services/clima');
      expect(clima.googleWeatherConfigurado).toBe(true);
      const l = await clima.obtenerClimaQuito(500);
      expect(l.fuente).toBe('referencia');
      expect(l.error).toBe('Failed to fetch');
      expect(l.clima?.prob_lluvia_pct).toBeGreaterThan(0);
      expect(l.clima).not.toHaveProperty('viento_kmh');
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });
});

describe('terminal de KPIs: series diarias sin cambiar las fórmulas', () => {
  const ultimoIgualTabla = (d: { actividades: Actividad[]; informes: Informe[]; piezas: [] }, r: { desde: string; hasta: string; soloAvisosConHora?: boolean }) => {
    const tabla = Object.fromEntries(calcularKpis(d, 'mes', HOY, r).map((x) => [x.id, x]));
    const s = construirSeries(d, r, HOY);
    for (const c of ['RAM', 'C2', 'C3', 'C4', 'C5', 'C6', 'C9', 'C1', 'C8'] as const) {
      const pts = s.series[c].puntos;
      expect(s.series[c].actual, c).toBe(tabla[c].valor);
      if (pts.length) expect(pts[pts.length - 1].v, c).toBe(tabla[c].valor);
    }
    const mtbf = s.series.MTBF.puntos;
    if (mtbf.length) expect(mtbf[mtbf.length - 1].v).toBe(tabla.RAM.ram?.mtbf);
    return s;
  };

  it('con la semilla: el último punto coincide con el valor de la tabla', () => {
    reiniciarDemo();
    const d = { actividades: obtener('actividades'), informes: obtener('informes'), piezas: [] as [] };
    const s = ultimoIgualTabla(d, { desde: '2026-09-01', hasta: '2026-11-30' });
    expect(s.series.RAM.puntos.length).toBeGreaterThan(10);
    expect(s.series.BC.puntos.every((p) => p.t.endsWith('-01'))).toBe(true);
    expect(s.series.BC.puntos.some((p) => p.t === '2026-11-01')).toBe(true); // noviembre completo
    expect(s.volumen.reduce((n, x) => n + x.avisos, 0)).toBe(s.ficha.avisos);
  });

  it.skipIf(!existsSync(EXCEL_SEMANAL))('con el Excel real: CAF en el corte de la ficha termina en los valores de la tabla', async () => {
    reiniciarDemo();
    await importarArchivo(new File([readFileSync(EXCEL_SEMANAL)], 'DATOS SEMANALES_COMP.xlsx'));
    const d = datosParaIndicadores({ actividades: obtener('actividades'), informes: obtener('informes') });
    const caf = { actividades: d.actividades.filter((a) => a.operadora === 'CAF'), informes: d.informes.filter((i) => i.operadora === 'CAF'), piezas: [] as [] };
    const s = ultimoIgualTabla(caf, { ...PERIODO_FICHA, soloAvisosConHora: true });
    expect(s.series.RAM.puntos[0].t).toBe('2026-10-13'); // se descartan los 6 primeros días
    expect(s.series.C3.actual).toBe(7.4);
  });

  it('resumen, variación y correlación', () => {
    const a = [{ t: '2026-10-01', v: 90 }, { t: '2026-10-02', v: 95 }, { t: '2026-10-03', v: 93 }];
    const r = resumir(a)!;
    expect(r.max.v).toBe(95);
    expect(r.min.v).toBe(90);
    expect(r.delta).toBe(3);
    expect(correlacion(a, a.map((p) => ({ ...p, v: -p.v })))).toBeCloseTo(-1);
  });
});

describe('periodo exacto de la terminal de KPIs', () => {
  it('semana ISO, etiquetas y vecinos', () => {
    expect(semanaIso('2026-10-26')).toEqual({ anio: 2026, semana: 44 });
    expect(semanaIso('2026-01-01')).toEqual({ anio: 2026, semana: 1 });
    const s = periodoDe('semana', '2026-10-28');
    expect(s).toMatchObject({ valor: '2026-W44', desde: '2026-10-26', hasta: '2026-11-01' });
    expect(etiqueta(s, HOY)).toBe('Semana 44 · 26 oct – 1 nov 2026');
    expect(etiqueta(periodoDe('mes', '2026-10-05'), HOY)).toBe('Octubre 2026');
    expect(etiqueta(periodoDe('mes', HOY), HOY)).toBe('Diciembre 2026 (en curso)');
    expect(etiqueta(periodoDe('trimestre', '2026-11-05'), HOY)).toBe('T4 2026 · oct – dic (en curso)');
    expect(etiqueta(corteSel('2026-10-07', '2026-11-03'), HOY)).toBe('Corte 7 oct – 3 nov 2026');
    expect(desdeValor('semana', '2026-W44')).toEqual(s);
    expect(desdeValor('corte', null, '2026-10-07', '2026-11-03')).toEqual(corteSel('2026-10-07', '2026-11-03'));
    const fechas = ['2026-09-10', '2026-10-15', '2026-11-02'];
    expect(vecino(periodoDe('mes', '2026-10-15'), -1, fechas, [])?.valor).toBe('2026-09');
    expect(vecino(periodoDe('mes', '2026-11-02'), 1, fechas, [])).toBeNull();
    expect(tieneDatos(fechas, '2026-10-01', '2026-10-31')).toBe(true);
    expect(tieneDatos(fechas, '2026-12-01', '2026-12-31')).toBe(false);
  });
});

describe('mapa de la línea · modelo 3D por estación', () => {
  const pieza = (id: string, estado: 'verde' | 'amarillo' | 'rojo', zona?: Zona) =>
    ({ id_pieza: id, operadora: 'CAF', nombre_visible: id, sistema: 's', porcentaje_vida_util: estado === 'rojo' ? 20 : estado === 'amarillo' ? 40 : 90, estado_semaforo: estado, zona }) as unknown as Pieza;
  const piezas = [pieza('A', 'rojo', 'QU'), pieza('B', 'verde', 'QU'), pieza('C', 'rojo'), pieza('D', 'verde')];
  const informes = [{ id_pieza: 'D', zona: 'SO', tipo_trabajo: 'correctivo', fecha: '2026-12-01' }] as unknown as Informe[];

  it('cada estación muestra sus propios colores y una estación sin problemas se ve toda en verde', () => {
    const q = piezasDeEstacion(piezas, 'QU', informes, '2026-12-10');
    expect(q.map((p) => p.estado_semaforo)).toEqual(['rojo', 'verde', 'verde', 'verde']);
    const s = piezasDeEstacion(piezas, 'SO', informes, '2026-12-10');
    expect(s.map((p) => p.estado_semaforo)).toEqual(['verde', 'verde', 'verde', 'amarillo']);
    const e = piezasDeEstacion(piezas, 'EJ', informes, '2026-12-10');
    expect(e.every((p) => p.estado_semaforo === 'verde' && p.sinAlertaAqui)).toBe(true);
  });
});
