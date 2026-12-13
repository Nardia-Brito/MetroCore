# Acuerdo del equipo (copiar y enviar)

## Mecánica
- Modelos en `.glb` dentro de `public/models/`: `caf.glb`, `alstom.glb`, `cfmq.glb`.
- Cada malla/objeto se llama igual que su `id_pieza`, en minúsculas y con guion bajo (`bogie_01`, `freno_01`).
  Los nombres y cantidades pueden cambiar: la app los vincula desde la base de datos.
- Entrega `catalogo_metro.json` con el formato de `docs/plantillas/catalogo_metro.json`
  (piezas, ciclos de vida, planes con su lista de chequeo y fallas iniciales).
- Los ciclos, unidades y fallas de la plantilla son supuestos: corrígelos.
- Para equipos fijos usa `unidad_vida`: `horas` o `ciclos` (el campo sigue llamándose `ciclo_vida_km`).

## Industrial
- Define flujos, turnos/breaks, KPIs, costo-beneficio y formato del informe.
- `docs/plantillas/historial_mantenimientos.csv` es la estructura para Power BI (UTF-8, separado por comas).
  Los decimales usan punto: en Power Query cambia el tipo "Usando la configuración regional → Inglés (EE. UU.)".
- Revisa los supuestos de `PARAMETROS` en `src/utils/mlEngine.ts` (tarifas, materiales, costo de falla, pesos).

## Los tres
- Operadoras: `CAF` (trenes), `ALSTOM` (señalización), `CFMQ` (infraestructura, electricidad y telecomunicaciones).
- Colecciones Firebase: `piezas`, `actividades`, `informes`, `usuarios`, `planes`; fotos en `evidencias/`.
- Los nombres de campos base no se cambian. Cada quien trabaja en su rama y se integra por Pull Request.

## Preguntas abiertas para los organizadores
1. El PDF del reto asigna el sistema eléctrico a **Siemens**. ¿Se agrega como cuarta operadora?
2. ¿Entregarán los **planes de mantenimiento** (punto 5.3)? Mientras tanto usamos planes supuestos.
3. ¿Se evalúan costos? En los audios se dijo que por ahora no.
