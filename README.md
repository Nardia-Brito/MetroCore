# MetroCore

PWA de supervisión de mantenimiento del Metro de Quito, con **Hermes**, un buscador de fallas similares que funciona sin conexión.

🏅 **4.º lugar en el Track 3 «Movilización en el Metro de Quito» de CompuFest 2026 (Yachay Tech)** · equipo **Rielvisor**.

> **Versión pública.** Este repositorio no incluye datos operativos del Metro de Quito: los usuarios, piezas,
> informes y planes son **datos de demostración ficticios**, y los indicadores de referencia que el equipo calculó
> con información del Metro aparecen como «No publicado». La app recalcula todos los KPIs con los datos que se importen.

## Entregables
| Entregable | Dónde está |
|---|---|
| Repositorio de código | Este repositorio (`src/`, pruebas en `tests/`) |
| README para reproducir la demo | Este archivo: [Requisitos](#requisitos), [Ejecutar](#ejecutar) y [Reproducir la demo paso a paso](#reproducir-la-demo-paso-a-paso) |
| Prototipo funcional en vivo | Se ejecuta con `npm run dev` con los datos de referencia incluidos (sin cuentas ni claves); ver [Ejecutar](#ejecutar) |
| Guía básica de uso (manual) | [`docs/manual/MetroCore_Manual_de_uso.pdf`](docs/manual/MetroCore_Manual_de_uso.pdf) y versión web [`docs/manual/index.html`](docs/manual/index.html): flujos por rol con capturas, requisitos, carga de datos, KPIs, problemas frecuentes y limitaciones |

## Requisitos
- Node.js 22.12 o superior y npm (incluido con Node.js).
- Navegador actualizado (Chrome, Edge o Safari). Para probar en celular: misma red wifi que la laptop.
- No hace falta ninguna cuenta ni clave: sin `.env` la app arranca en modo **Local** con los datos de demostración.

## Ejecutar
```bash
npm install
npm run dev        # http://localhost:5173 (también accesible desde el celular en la misma red)
npm test           # pruebas de Hermes (búsqueda y riesgo), reglas y servicio de datos
npm run build && npm run preview   # versión PWA (el service worker solo existe aquí)
```
Para instalar la app en un celular se necesita HTTPS (por ejemplo, Firebase Hosting).

## Reproducir la demo paso a paso
Con `npm run dev` abierto en http://localhost:5173 (los datos demo se cargan solos):

1. **Operador o mantenedor** · en el login elige el rol y la operadora **CAF** → *Entrar*.
   Abre la *Tarea más prioritaria* → *Iniciar ahora* → marca el checklist (una «Observación» pide hallazgo) →
   toma o adjunta una foto → *Terminar ahora* → *Generar informe* → *Imprimir / Guardar PDF*.
   Prueba *Reportar incidencia* y el interruptor *Simular señal* (trabajo sin señal en el túnel).
2. **Supervisor** (cierra sesión con el ícono de salida y entra como Supervisor · CAF).
   *Bandeja* → el informe recién generado aparece en «Informes por aprobar» → firma Recepción, Verificación y Aprobación.
   *Plan* → *Crear y asignar tarea* → *Validar y asignar* (si choca con otro trabajo, salta la alerta de conflicto).
   *3D* → toca una pieza en rojo (≤ 30 % de vida útil). *Hermes* → escribe «falla en frenos o bogie» → Top-1 y Top-2.
3. **Administrativo** · *Mapa de la línea* → *Simular alerta entrante* → *Bandeja* → confirma la alerta y envía la
   prioridad al supervisor. *KPIs y dashboard* (mejor en PC) → cambia periodo, operadora y usa *+ Comparar*.
   *Datos y Power BI* → importa un Excel/CSV/JSON y descarga `historial_mantenimientos.csv`.
4. **Volver al inicio**: *Datos y Power BI* → *Restaurar datos demo*.

Usuarios con clave: ver [Usuarios demo](#usuarios-demo). El manual de uso explica cada pantalla con capturas.

**Power BI**: en *Datos y Power BI* pega el enlace de inserción de tu informe
(`https://app.powerbi.com/reportEmbed?reportId=…&autoAuth=true`) y pulsa *Guardar URL*, o defínelo en `.env` como `VITE_POWERBI_URL`.

## Firebase (opcional, plan Spark gratuito)
1. Crear proyecto y app web; activar **Firestore** y **Authentication → Anónimo**.
2. Copiar `.env.example` como `.env`, completar las claves y **reiniciar `npm run dev`** (Vite lee `.env` al arrancar).
3. Publicar `firestore.rules` en Firestore → Reglas.
4. Al abrir la app con Firestore vacío, los datos demo se cargan solos.

El indicador superior muestra **Nube · en vivo** (Firestore en tiempo real), **Sin red · local**
(se guarda en el dispositivo y se sube al reconectar) o **Local** (sin `.env`).
Un informe con foto comprimida pesa ~60 KB; la app rechaza con aviso cualquier informe que supere 1 MB.

No se usa Cloud Storage (requiere plan Blaze): las fotos de evidencia se comprimen en el
navegador (máx. 800 px, JPEG 0.7) y se guardan en Base64 dentro del informe en Firestore/localStorage.

## Usuarios demo
Acceso rápido de 1 clic por rol en el login. También usuario y clave (`demo2026`),
definidos en `src/data/seedMetroData.ts`.

## Vistas
- **Operador**: turno y break, actividades de su operadora, checklist con hallazgos, horas reales,
  foto comprimida, observaciones e Informe de Mantenimiento imprimible (`window.print()` → PDF).
  Panel vertical con clima, probabilidad de incidente hoy, progreso del turno y carga del día
  (tranquilo / moderado / pesado), y la **tarea más prioritaria** destacada.
- **Supervisor**: crear/asignar tareas con validación y alerta de conflictos, cumplimiento del turno,
  flujo de firmas, visor 3D con semáforo de vida útil (≤ 30 % crítico) y Hermes · Inteligencia Operativa (Top-1/Top-2).
  Clima y simulador de emergencia, **estación más crítica** con operadores disponibles vs. asignados y
  reasignación con 1 clic.
- **Administrativo**: dashboard por operadora, costo-beneficio y ROI, importación de Excel/CSV/JSON,
  exportación `historial_mantenimientos.csv` para Power BI y ranking de riesgo.
  **Mapa de la línea** (15 estaciones con semáforo de criticidad, la más crítica y envío de prioridades a supervisores), **Bandeja** única (alertas, incidencias y solicitudes) y
  **Comparador** de emergencias (noticias reales vs. MetroCore) exportable a CSV.

## Demo de emergencia (1 clic)
1. Administrativo → **Mapa de la línea** → «Simular emergencia» (tormenta en La Magdalena, saturación del PCC
   en Quitumbe o fallo de puertas).
2. El aviso aparece en los tres roles (mismo dispositivo o, con Firebase, en todos). Administración elige
   la estación y pulsa «Enviar prioridad al supervisor de CAF/ALSTOM/CFMQ».
3. Supervisor → Planificación: ve la estación crítica y el personal libre, y asigna con 1 clic.
4. Operador: la tarea aparece destacada como «Tarea más prioritaria» y sube la carga del día.
5. «Finalizar simulación» vuelve al clima real (Google Weather; sin clave o sin red usa la última lectura o la referencia de Quito).

## Modelos 3D
Copiar `public/models/<operadora>.glb` (p. ej. `caf.glb`). Cada objeto debe llamarse como su `id_pieza`.
Si el archivo no existe, el visor dibuja un modelo procedural con las piezas de esa operadora.

Línea completa: `public/models/linea.glb`, con un objeto por estación llamado `estacion_<código>`
(`estacion_qu`, `estacion_ma`, `estacion_la`…; códigos del glosario). Mientras no exista, la vista
Administrativo muestra un corredor procedural de las 15 estaciones.

## Créditos de los modelos 3D
Tres modelos se descargaron de GrabCAD; el equipo renombró sus piezas para vincularlas con la app y los optimizó para la web.
Se usan con fines no comerciales y con crédito a sus autores:

| Archivo | Modelo original | Autor |
|---|---|---|
| `public/models/ens_bogie_motor.glb` | Bogie (2017) | Muhammed Emin ARI |
| `public/models/ens_semaforo.glb` | Miniature Railway Signal (2025) | Luke Brennan |
| `public/models/motor_aguja.glb` | S700K point machine (2020) | mehrtash mz |

`metro_quito.glb` (trazado de la línea) es del equipo. Para un uso comercial de los tres modelos anteriores hace falta permiso de sus autores:
no están cubiertos por la licencia MIT del repositorio.

## Excel oficial
La vista Administrativo acepta el Excel del reto (hojas «AVISOS DE FALLA» u «OT»). La empresa se infiere
por Sistema / Clase elemento (ver `src/utils/importador.ts`); SIR (recaudo) se omite.
SheetJS se instala desde su CDN oficial (el paquete `xlsx` de npm está desactualizado).

## Estructura
- `src/types/metro.ts` contrato de datos
- `src/data/seedMetroData.ts` datos demo ficticios
- `src/services/` Firebase y acceso a datos con respaldo local
- `src/utils/mlEngine.ts` búsqueda TF-IDF, riesgo, eficiencia, costo-beneficio, tendencia
- `src/utils/supervision.ts` conflictos, validación, listas de chequeo, cumplimiento
- `src/utils/emergencia.ts` escenarios, probabilidad de incidente, criticidad por estación, personal,
  carga del día y comparador con noticias (todas las fórmulas a la vista)
- `src/services/clima.ts` clima de Quito con Google Weather API (clave en `.env`) y respaldo con la referencia fija de Quito

## Fórmulas (se explican en la exposición; en la app cada indicador abre sus datos)
- **Probabilidad de incidente hoy** = 5 % + 0,25·prob. lluvia + mín(25; 4·mm/h)
  + 20 si tormenta + mín(15; 3·piezas en rojo) + 10·severidad del escenario, acotada entre 3 % y 95 %.
- **Criticidad de estación** = 10·piezas en rojo + 4·amarillo + 5·correctivos 30 días + 0,3·aporte del clima
  + 40 si es la estación crítica del escenario (20 si es contigua). Rojo ≥ 50, amarillo ≥ 25.
- **Comparador**: T_MetroCore = Σ D·s_f·(1 − k·r_f·c_f), con las fases detección (r = 60 %), despacho
  (45 %, ×0,8 con clima adverso), reparación (20 %) y verificación (35 %). Viajes protegidos =
  ahorro (h) × 10 241 viajes/h × alcance; USD = viajes × 0,45. Base: informe de interrupciones
  (174 092 viajes/día en 2025, 17 h de operación). Es un cálculo propio orientativo, no pérdidas verificadas.

## Cobertura de los criterios del Track 3
| Criterio de aceptación (anteproyecto, 7.3) | Dónde lo cubre MetroCore |
|---|---|
| Cargar intervenciones y planes por Excel o formulario, con avisos de datos incompletos o inconsistentes | Administrativo → Datos (Excel oficial, CSV, JSON con avisos por fila); Supervisor → «Crear y asignar tarea» con validación |
| Ver intervenciones por zona y empresa, con alertas de conflictos o riesgos de seguridad | Supervisor → Planificación (conflictos de vía y energía); Administrativo → Mapa de la línea (criticidad por estación) y filtro por operadora |
| Generar la lista de chequeo desde el plan de mantenimiento | Cada tarea genera su checklist desde el plan (`generarChecklist`) |
| Completar checklists desde el móvil, con hallazgos y evidencias | Operador (PWA, celular): resultado por ítem, hallazgo, foto comprimida y observaciones |
| Registrar entrega, recepción, verificación y aprobación | Flujo de firmas en orden estricto en la tabla de trabajos del Supervisor |
| Evaluar el cumplimiento por empresa y sistema, con el criterio explicado | Indicadores de cumplimiento con el criterio escrito bajo cada KPI y gráfico por operadora |
| Consultar y exportar indicadores (cumplimiento, hallazgos, no conformidades) | Dashboard + `historial_mantenimientos.csv` (Power BI) + `comparador_emergencias_metrocore.csv` |
| Entregables: README reproducible, prototipo en vivo, guía de uso con requisitos y limitaciones | Este README, demo con datos de referencia, acceso por LAN (`npm run dev`) y Firebase opcional |

Valor añadido frente al reto: Hermes (fallas similares Top-1/Top-2 y riesgo), clima real y simulación de
emergencias conectada entre roles, y cuantificación del tiempo ahorrado con casos reales del Metro.

## Limitaciones actuales
- El login por rol es de demostración (se valida en el navegador); las reglas no separan por rol.
- Costos, ciclos de vida y planes de mantenimiento son supuestos.
- La búsqueda es léxica (TF-IDF + sinónimos), no un modelo de lenguaje.
- La proyección con pocos meses de historia es orientativa.
- Las actividades demo se fechan el día en que se cargan; `reiniciarDemo()` / `sembrarFirestore()` las actualizan.
- Los escenarios de emergencia, el reparto por fases y las reducciones del comparador son supuestos del equipo;
  las noticias no publican afectados ni pérdidas oficiales.
- El trazado 3D de la línea es esquemático hasta recibir `linea.glb`.
- `npm test` nunca se conecta a Firebase (modo `test`), aunque `.env` tenga credenciales.

## Licencia
El código de MetroCore se publica bajo la [licencia MIT](LICENSE) © 2026 Equipo Rielvisor.
Los tres modelos 3D de GrabCAD (`ens_bogie_motor.glb`, `ens_semaforo.glb`, `motor_aguja.glb`) conservan la
licencia de sus autores (ver [Créditos de los modelos 3D](#créditos-de-los-modelos-3d)).
