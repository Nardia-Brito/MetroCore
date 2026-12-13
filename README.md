<p align="center">
  <img src="media/banner.png" alt="MetroCore: supervisión de mantenimiento del Metro de Quito. CompuFest 2026, Yachay Tech, Track 3. 4.º lugar, equipo Rielvisor" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/CompuFest_2026-4.%C2%BA_lugar_%C2%B7_Track_3-DC2626?style=for-the-badge&labelColor=7F1D1D" alt="CompuFest 2026: 4.º lugar en el Track 3">
  <img src="https://img.shields.io/badge/App-React_19_%C2%B7_TypeScript-B91C1C?style=for-the-badge&logo=react&logoColor=white&labelColor=7F1D1D" alt="React 19 y TypeScript">
  <img src="https://img.shields.io/badge/PWA-Vite_%C2%B7_offline-B91C1C?style=for-the-badge&logo=pwa&logoColor=white&labelColor=7F1D1D" alt="PWA con Vite, funciona sin conexión">
  <img src="https://img.shields.io/badge/3D-Three.js-B91C1C?style=for-the-badge&logo=threedotjs&logoColor=white&labelColor=7F1D1D" alt="Three.js">
  <img src="https://img.shields.io/badge/Nube-Firebase-B91C1C?style=for-the-badge&logo=firebase&logoColor=white&labelColor=7F1D1D" alt="Firebase">
  <img src="https://img.shields.io/badge/IA-Hermes_%C2%B7_TF--IDF-1D4ED8?style=for-the-badge&labelColor=1E3A8A" alt="Hermes: búsqueda TF-IDF">
  <img src="https://img.shields.io/badge/Licencia-MIT-B91C1C?style=for-the-badge&labelColor=7F1D1D" alt="Licencia MIT">
</p>

<p align="center">
  <b>MetroCore</b> convierte cada mantenimiento de la Primera Línea del Metro de Quito en un dato útil para decidir.<br>
  Lo que hoy se registra en papel y en Excel pasa a ser un <b>informe digital</b> con checklist, fotos y tiempos reales,<br>
  que se <b>verifica y aprueba en minutos</b>. Un <b>visor 3D con semáforo</b> avisa qué pieza está por llegar al fin de su vida útil,<br>
  y <b>Hermes</b> encuentra fallas parecidas en el historial, incluso sin señal bajo tierra.
</p>

<p align="center">
  <sub>CompuFest 2026 <i>HackathonEdition();</i> · Universidad Yachay Tech, con el Metro de Quito · 9 al 11 de diciembre de 2026 · 40 h de desarrollo continuo<br>
  Track 3 · Aplicaciones y Soluciones Digitales · equipo <b>Rielvisor</b> (ESPOL)</sub>
</p>

<br>

<img src="media/cifras.png" width="100%" alt="40 horas de hackathon, 3 integrantes de 3 carreras, 4.º lugar en el Track 3, 3 empresas mantenedoras, 26 KPIs con su ficha y 0 servidores para Hermes">

<br><br>

<img src="media/galeria_evento.png" width="100%" alt="El equipo Rielvisor con representantes del Metro de Quito, la pantalla del evento con las fechas del hackathon y el kit del Metro">

<p align="center"><sub>El equipo con representantes del Metro de Quito · la apertura del hackathon · el kit del Metro para los participantes</sub></p>

<img src="media/divisor.png" width="100%" alt="">

## El reto

La Gerencia de Supervisión Técnica del Metro de Quito debe comprobar que **tres empresas mantenedoras** cumplen su plan de mantenimiento y la normativa: **CAF** (trenes), **ALSTOM** (señalización) y **CFMQ** (infraestructura, electricidad y telecomunicaciones).

Casi todo el mantenimiento ocurre **de noche y sin servicio**, muchas veces en el túnel y sin señal. La información llega en informes, Excel semanales de órdenes de trabajo y avisos de falla con formatos distintos, tiempos incompletos y sin una lista de chequeo común. Por eso es difícil saber a tiempo **qué se hizo, qué falta, qué empresa cumple y qué equipo está por fallar**.

## Nuestra respuesta

<img src="media/caracteristicas.png" width="100%" alt="Informe digital en el celular, firmas en minutos, visor 3D con semáforo y Hermes">

MetroCore es **una sola app** que se abre en el navegador del celular o de la computadora, con una vista para cada rol:

| Rol | Dónde lo usa | Qué hace en MetroCore |
|---|---|---|
| **Operador o mantenedor** | Celular, en la vía o el taller | Ve su turno y la tarea más prioritaria, llena el checklist con hallazgos y foto, y genera el informe. Funciona **sin señal** y se sincroniza al volver la red |
| **Supervisor** | Celular o tablet | Crea y asigna tareas con alerta de conflictos, firma entrega, recepción, verificación y aprobación, revisa el **visor 3D** y consulta a **Hermes** |
| **Administrativo** | Computadora | Mapa de la línea con criticidad por estación, **KPIs** por empresa, importación del Excel oficial y exportación para **Power BI** |

<img src="media/divisor.png" width="100%" alt="">

## La interfaz

<table>
<tr>
<td width="25%" align="center"><img src="docs/manual/capturas/op_act_2.jpg" width="100%" alt="Checklist de una actividad en el celular del operador"><br><sub><b>Operador</b> · checklist con hallazgos</sub></td>
<td width="25%" align="center"><img src="docs/manual/capturas/op_sin_senal.jpg" width="100%" alt="La app guardando el trabajo sin señal en el túnel"><br><sub><b>Sin señal</b> · el trabajo queda en cola</sub></td>
<td width="25%" align="center"><img src="docs/manual/capturas/sup_bandeja_2.jpg" width="100%" alt="Bandeja del supervisor con informes por aprobar"><br><sub><b>Supervisor</b> · firmas en orden</sub></td>
<td width="25%" align="center"><img src="docs/manual/capturas/sup_visor_1.jpg" width="100%" alt="Visor 3D de un bogie con el semáforo de vida útil"><br><sub><b>Visor 3D</b> · semáforo de vida útil</sub></td>
</tr>
</table>

<p align="center">
  <img src="docs/manual/capturas/adm_kpis_pc_1.jpg" width="100%" alt="Terminal de KPIs del Administrativo en la computadora">
  <br><sub><b>Administrativo</b> · terminal de KPIs: disponibilidad RAM (EN 50126), cumplimiento, tiempos, calidad y eficiencia, con la ficha de cada indicador</sub>
</p>

Las capturas usan los **datos de demostración** incluidos en el repositorio. El **[manual de uso](docs/manual/MetroCore_Manual_de_uso.pdf)** explica cada pantalla por rol.

<img src="media/divisor.png" width="100%" alt="">

## Hermes: fallas parecidas, sin internet

<table>
<tr>
<td width="34%" align="center" valign="middle">
  <img src="docs/manual/capturas/sup_hermes_1.jpg" width="100%" alt="Hermes mostrando las dos fallas más parecidas con su porcentaje y el motivo">
</td>
<td width="66%" valign="middle">

Cuando un supervisor describe una falla, por ejemplo *«chirrido al frenar en el coche M1»*, Hermes busca en los informes anteriores los **dos casos más parecidos (Top-1 y Top-2)**, con su porcentaje de similitud y **el motivo** de la coincidencia.

- **Corre en el navegador**: no necesita servidor ni servicios de IA pagados, y funciona bajo tierra.
- **Es explicable**: usa TF-IDF y similitud de coseno sobre cada observación, ítem del checklist y hallazgo, y muestra qué palabras coincidieron.
- **Entiende la jerga técnica** con 13 grupos de sinónimos (*balata = pastilla = freno*, *chirrido = ruido*…).
- También calcula un **puntaje de riesgo** por pieza y el costo-beneficio de cada mantenimiento.

Código: [`src/utils/mlEngine.ts`](src/utils/mlEngine.ts) · pruebas en [`tests/base.test.ts`](tests/base.test.ts).

</td>
</tr>
</table>

<img src="media/divisor.png" width="100%" alt="">

## Arquitectura

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#B91C1C','primaryTextColor':'#FFF5F5','primaryBorderColor':'#7F1D1D','lineColor':'#DC2626','secondaryColor':'#1D4ED8','tertiaryColor':'#FEF2F2','clusterBkg':'#FEF2F2','clusterBorder':'#DC2626','fontFamily':'Manrope, Segoe UI, Arial'}}}%%
flowchart LR
    subgraph O["Operador · celular"]
        O1["Turno y tarea<br/>más prioritaria"] --> O2["Checklist, hallazgos<br/>y foto"] --> O3["Informe de<br/>mantenimiento"]
    end
    subgraph D["Datos"]
        Q["Cola local<br/>sin señal"] --> F[("Firestore<br/>caché offline")]
        X["Excel oficial<br/>AVISOS DE FALLA · OT"] --> AN["Normalizar y<br/>anonimizar"] --> F
    end
    subgraph S["Supervisor"]
        S1["Bandeja y firmas"]
        S2["Visor 3D<br/>Three.js + .glb"]
        S3["Hermes<br/>TF-IDF + sinónimos"]
    end
    subgraph A["Administrativo"]
        A1["Mapa de la línea"]
        A2["KPIs por empresa"]
        A3["CSV para Power BI"]
    end
    O3 --> Q
    F --> S1 & S2 & S3
    F --> A1 & A2 & A3
```

<img src="media/divisor.png" width="100%" alt="">

## Decisiones técnicas

1. **Primero sin conexión.** El mantenimiento se hace en el túnel. La app guarda todo en el dispositivo con la caché offline de Firestore y lo sube al volver la red; el indicador superior muestra *Nube · en vivo*, *Sin red · local* o *Local*.
2. **Fotos sin Cloud Storage.** Para quedarnos en el plan gratuito de Firebase, las fotos se comprimen en el navegador (máx. 800 px, JPEG 0,7) y viajan dentro del informe: unos 60 KB por informe.
3. **Hermes léxico, no un modelo de lenguaje.** Preferimos una búsqueda que muestra por qué eligió cada caso, que no cuesta nada y que no saca los datos del dispositivo.
4. **Modelos 3D livianos.** Los exportes de SolidWorks pesaban entre 20 y 80 MB. Un script propio los cuantiza, simplifica y pasa sus texturas a WebP (el motor de agujas bajó de 80,6 MB a 4,3 MB), y las piezas se vinculan con la base de datos por reglas de nombre.
5. **KPIs con ficha.** Cada indicador tiene su definición, meta y criterio visibles, con la disponibilidad RAM según la norma EN 50126 y límites de ±6σ calculados con los datos cargados.
6. **Datos del Metro protegidos.** Al importar el Excel oficial, la app quita nombres, correos y códigos de personal antes de subir nada a la nube. Este repositorio público **no incluye datos operativos del Metro**: todo es de demostración, y los indicadores de referencia del equipo aparecen como «No publicado».

<img src="media/divisor.png" width="100%" alt="">

## El equipo

Tres estudiantes de la **ESPOL**, de tres carreras distintas, trabajando en paralelo sobre un mismo contrato de datos ([`docs/ACUERDO_EQUIPO.md`](docs/ACUERDO_EQUIPO.md)):

| Integrante | Carrera | Rol en MetroCore |
|---|---|---|
| **Nardia** · líder del equipo | Ingeniería Mecatrónica · 5.º semestre | Coordinación del equipo y desarrollo de la app: PWA, Firebase, visor 3D, Hermes e integración |
| **José Daniel** | Ingeniería Mecánica · 9.º semestre | Modelos 3D (.glb), catálogo de piezas, ciclos de vida y taxonomía de fallas |
| **Christian** | Ingeniería Industrial · 8.º semestre | Flujos, turnos y breaks, formato del informe, KPIs, costo-beneficio y Power BI |

## Mi aporte

**Liderazgo.** Coordiné al equipo durante las 40 horas: definí el contrato común de datos (colecciones, nombres de campos, formato de los modelos 3D y del catálogo de piezas) para que Mecánica, Industrial y el desarrollo avanzaran en paralelo sin bloquearse.

**Desarrollo de MetroCore.** Construí la app completa, con Claude como asistente de programación: las vistas de los tres roles, el trabajo sin conexión con Firebase, el visor 3D con Three.js y la optimización de los modelos, Hermes, el importador del Excel oficial con anonimización y la terminal de KPIs.

## Resultado

**4.º lugar en el Track 3** de CompuFest 2026 *HackathonEdition();*, organizado por la Universidad Yachay Tech junto con el Metro de Quito.

<!-- Certificado del 4.º lugar: agregar aquí la imagen cuando llegue, por ejemplo
<p align="center"><img src="media/certificado.jpg" width="80%" alt="Certificado de 4.º lugar en CompuFest 2026"></p>
-->

<img src="media/divisor.png" width="100%" alt="">

## Lo que aprendí

- **Liderar un equipo multidisciplinario**: traducir el trabajo de Mecánica e Industrial a un contrato de datos que la app pudiera usar.
- **Diseñar para el campo**: una app que funciona sin señal, con letra ajustable, modo nocturno y pocos toques, para quien trabaja de madrugada en el túnel.
- **3D en la web**: llevar modelos de SolidWorks a Three.js sin que el celular se congele.
- **IA explicable**: elegir una búsqueda que un supervisor puede entender y revisar antes que una caja negra.
- **Cuidar datos reales**: anonimizar antes de subir a la nube y publicar solo lo que no compromete al Metro.

<img src="media/divisor.png" width="100%" alt="">

## Probar la app

**Requisitos:** Node.js 22.12 o superior y npm. No hace falta ninguna cuenta ni clave: sin `.env`, la app arranca en modo **Local** con los datos de demostración.

```bash
npm install
npm run dev        # http://localhost:5173 (también desde el celular en la misma red)
npm test           # pruebas de Hermes, reglas y servicio de datos
npm run build && npm run preview   # versión PWA (el service worker solo existe aquí)
```

Para instalar la app en un celular se necesita HTTPS (por ejemplo, Firebase Hosting). Los usuarios demo entran con 1 clic por rol, o con usuario y clave `demo2026` (ver [`src/data/seedMetroData.ts`](src/data/seedMetroData.ts)).

<details>
<summary><b>Recorrido de la demo paso a paso</b></summary>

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

**Demo de emergencia (1 clic):** Administrativo → *Mapa de la línea* → «Simular emergencia» (tormenta en La Magdalena, saturación del PCC en Quitumbe o fallo de puertas). El aviso aparece en los tres roles; administración envía la prioridad al supervisor, que asigna con 1 clic, y la tarea aparece destacada para el operador. «Finalizar simulación» vuelve al clima real.

**Power BI:** en *Datos y Power BI* pega el enlace de inserción de tu informe (`https://app.powerbi.com/reportEmbed?reportId=…&autoAuth=true`) y pulsa *Guardar URL*, o defínelo en `.env` como `VITE_POWERBI_URL`.

</details>

<details>
<summary><b>Firebase (opcional, plan Spark gratuito)</b></summary>

1. Crear proyecto y app web; activar **Firestore** y **Authentication → Anónimo**.
2. Copiar `.env.example` como `.env`, completar las claves y **reiniciar `npm run dev`** (Vite lee `.env` al arrancar).
3. Publicar `firestore.rules` en Firestore → Reglas.
4. Al abrir la app con Firestore vacío, los datos demo se cargan solos.

Un informe con foto comprimida pesa ~60 KB; la app rechaza con aviso cualquier informe que supere 1 MB. `npm test` nunca se conecta a Firebase (modo `test`), aunque `.env` tenga credenciales.

</details>

<details>
<summary><b>Modelos 3D y Excel oficial</b></summary>

- **Por operadora:** `public/models/<operadora>.glb` (p. ej. `caf.glb`), con cada objeto llamado como su `id_pieza`. Si el archivo no existe, el visor dibuja un modelo procedural con las piezas de esa operadora.
- **Por pieza o subensamblaje:** se registran en [`src/data/modelos3d.json`](src/data/modelos3d.json) con reglas de nombre de nodo → `id_pieza`. Detalles en [`public/models/LEEME.md`](public/models/LEEME.md).
- **Exportes pesados:** copia el original en `modelos_originales/` (ignorada por Git) y ejecuta `npm run optimizar:glb`; antes de subirlos, `npm run verificar:glb`.
- **Excel oficial:** la vista Administrativo acepta el Excel del reto (hojas «AVISOS DE FALLA» u «OT»). La empresa se infiere por Sistema / Clase elemento ([`src/utils/importador.ts`](src/utils/importador.ts)); SIR (recaudo) se omite.

</details>

<details>
<summary><b>Fórmulas de la simulación de emergencias</b></summary>

- **Probabilidad de incidente hoy** = 5 % + 0,25·prob. lluvia + mín(25; 4·mm/h) + 20 si tormenta + mín(15; 3·piezas en rojo) + 10·severidad del escenario, acotada entre 3 % y 95 %.
- **Criticidad de estación** = 10·piezas en rojo + 4·amarillo + 5·correctivos 30 días + 0,3·aporte del clima + 40 si es la estación crítica del escenario (20 si es contigua). Rojo ≥ 50, amarillo ≥ 25.
- **Comparador**: T_MetroCore = Σ D·s_f·(1 − k·r_f·c_f), con las fases detección (r = 60 %), despacho (45 %, ×0,8 con clima adverso), reparación (20 %) y verificación (35 %). Viajes protegidos = ahorro (h) × 10 241 viajes/h × alcance; USD = viajes × 0,45. Base: informe de interrupciones (174 092 viajes/día en 2025, 17 h de operación). Es un cálculo propio orientativo, no pérdidas verificadas.

</details>

<details>
<summary><b>Cobertura de los criterios del Track 3</b></summary>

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

</details>

<details>
<summary><b>Estructura del código</b></summary>

- `src/types/metro.ts` contrato de datos
- `src/data/seedMetroData.ts` datos demo ficticios
- `src/services/` Firebase y acceso a datos con respaldo local
- `src/utils/mlEngine.ts` Hermes: búsqueda TF-IDF, riesgo, eficiencia, costo-beneficio, tendencia
- `src/utils/supervision.ts` conflictos, validación, listas de chequeo, cumplimiento
- `src/utils/kpis.ts` y `src/kpis/` indicadores, periodos y series
- `src/utils/emergencia.ts` escenarios, probabilidad de incidente, criticidad por estación y comparador
- `src/services/clima.ts` clima de Quito con Google Weather API (clave en `.env`) y respaldo fijo

</details>

## Limitaciones

- El login por rol es de demostración (se valida en el navegador); las reglas de Firestore no separan por rol.
- Costos, ciclos de vida y planes de mantenimiento son supuestos del equipo.
- Hermes compara palabras y sinónimos; no entiende frases que no compartan términos con el historial.
- Los escenarios de emergencia y las reducciones del comparador son supuestos; las noticias no publican pérdidas oficiales.
- El trazado 3D de la línea es esquemático.

<img src="media/divisor.png" width="100%" alt="">

## Créditos y licencia

El código de MetroCore se publica bajo la **[licencia MIT](LICENSE)** © 2026 Equipo Rielvisor.

Tres modelos 3D se descargaron de GrabCAD; el equipo renombró sus piezas para vincularlas con la app y los optimizó para la web. Se usan con fines no comerciales, con crédito a sus autores, y **no están cubiertos por la licencia MIT**:

| Archivo | Modelo original | Autor |
|---|---|---|
| `public/models/ens_bogie_motor.glb` | Bogie (2017) | Muhammed Emin ARI |
| `public/models/ens_semaforo.glb` | Miniature Railway Signal (2025) | Luke Brennan |
| `public/models/motor_aguja.glb` | S700K point machine (2020) | mehrtash mz |

`metro_quito.glb` (trazado de la línea) es del equipo. MetroCore es un prototipo académico; no es una app oficial del Metro de Quito.

<sub>**Uso de IA:** la app se programó con asistencia de Claude (Anthropic) como asistente de programación.</sub>

<img src="media/divisor.png" width="100%" alt="">

<p align="center">
  <b>Nardia Brito</b><br>
  <sub>Estudiante de Ingeniería Mecatrónica · ESPOL<br>Líder del equipo Rielvisor · CompuFest 2026</sub>
</p>
