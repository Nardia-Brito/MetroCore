# Modelos 3D (Ingeniería Mecánica)

## Trenes y equipos por operadora
- Archivos: `caf.glb`, `alstom.glb`, `cfmq.glb` (en minúsculas).
- Cada objeto/malla seleccionable se llama igual que su `id_pieza` (ej. `bogie_01`, `freno_01`).
- Si una pieza tiene varias mallas, agrúpalas en un objeto vacío con ese nombre.
- Evita nombres duplicados: Blender agrega `.001` y la pieza puede quedar sin vincular.

## Línea completa
- Archivo: `linea.glb`.
- Un objeto por estación llamado `estacion_<código>` (ej. `estacion_qu`, `estacion_ma`, `estacion_la`).
- Códigos: qu, mv, so, ca, re, ma, sf, al, ej, uc, pr, lc, in, ji, la.

## Modelos reales por pieza o subensamblaje
- Ej.: `ens_bogie_motor.glb` (CAF), `ens_semaforo.glb` y `motor_aguja.glb` (ALSTOM).
- Se registran en `src/data/modelos3d.json`: operadora, título, `reglas` (patrón de nombre de nodo → `id_pieza`)
  y `resto` (pieza para todas las demás mallas). Ej.: `^rueda` → `rueda_01`, `^(disco_freno|pinza_freno)` → `freno_01`,
  resto → `bogie_01`. Los nombres repetidos (p. ej. dos `ens_eje_montado`) son válidos: se asignan por patrón.
- En el visor aparecen como botones bajo el modelo («Vista: General | Bogie motor…») y se sugieren al seleccionar una de sus piezas.

## Exportes pesados de SolidWorks (20–80 MB)
1. Copia el original en `modelos_originales/` (ignorada por Git).
2. Ejecuta `npm run optimizar:glb`: escribe la versión web en `public/models/` (sin Draco ni Meshopt;
   cuantización + simplificación de ~1 mm + texturas WebP). Ej.: motor_aguja 80,6 MB → 4,3 MB.

## Exportación
- glTF Binary (.glb), menos de 5 MB por archivo y **sin** compresión Draco.
- Antes de subirlos, ejecuta `npm run verificar:glb`: lista las piezas/estaciones que faltan o no coinciden.
- Mientras no exista el .glb (o si falla), la app muestra el modelo procedural de respaldo.
