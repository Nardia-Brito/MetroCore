// Revisa los .glb de public/models/ antes de usarlos en el visor 3D.
// Uso: npm run verificar:glb
//  - <operadora>.glb (caf, alstom, cfmq…): cada id_pieza del catálogo debe existir como objeto con ese nombre.
//  - linea.glb: debe tener un objeto "estacion_<código>" por cada estación de la Primera Línea.
//  - Tamaño < 5 MB y sin compresión Draco/Meshopt (el visor no la decodifica sin conexión).
// Solo lee archivos; no modifica nada.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const carpeta = process.argv[2] ?? join(raiz, 'public', 'models'); // opcional: otra carpeta para revisar entregas
const catalogo = JSON.parse(readFileSync(join(raiz, 'docs', 'plantillas', 'catalogo_metro.json'), 'utf8'));
const piezas = Array.isArray(catalogo) ? catalogo : catalogo.piezas ?? [];
// Modelos reales por pieza/subensamblaje: misma tabla que usa el visor (src/data/modelos3d.json).
const detalle = new Map(JSON.parse(readFileSync(join(raiz, 'src', 'data', 'modelos3d.json'), 'utf8')).modelos.map((m) => [m.archivo.toLowerCase(), m]));
const LINEA = ['QU', 'MV', 'SO', 'CA', 'RE', 'MA', 'SF', 'AL', 'EJ', 'UC', 'PR', 'LC', 'IN', 'JI', 'LA'];
const LIMITE = 5 * 1024 * 1024;

// Igual que normalizarIdPieza() de la app; además tolera "001" sin punto (GLTFLoader quita los puntos).
const normalizar = (n) => n.trim().toLowerCase().replace(/\.\d{3}$/, '').replace(/[\s-]+/g, '_');
const variantes = (n) => { const b = normalizar(n); return [b, b.replace(/_?\d{3}$/, '')]; };

function leerGlb(ruta) {
  const buf = readFileSync(ruta);
  if (buf.toString('utf8', 0, 4) !== 'glTF') throw new Error('no es glTF binario (.glb)');
  const largoJson = buf.readUInt32LE(12);
  if (buf.toString('utf8', 16, 20) !== 'JSON') throw new Error('primer bloque no es JSON');
  return JSON.parse(buf.toString('utf8', 20, 20 + largoJson));
}

const archivos = readdirSync(carpeta).filter((f) => f.toLowerCase().endsWith('.glb'));
if (!archivos.length) {
  console.log('No hay .glb en public/models/. El visor usa el modelo procedural de respaldo.');
  console.log('Esperados: caf.glb, alstom.glb, cfmq.glb (objetos = id_pieza) y linea.glb (estacion_<código>).');
  process.exit(0);
}

let problemas = 0;
for (const archivo of archivos) {
  const ruta = join(carpeta, archivo);
  const nombre = basename(archivo, '.glb');
  console.log(`\n== ${archivo} (${(statSync(ruta).size / 1024 / 1024).toFixed(2)} MB)`);
  if (archivo !== archivo.toLowerCase()) { console.log('  ✗ El nombre debe ir en minúsculas'); problemas++; }
  if (statSync(ruta).size > LIMITE) { console.log('  ✗ Supera 5 MB: deja el original en modelos_originales/ y ejecuta npm run optimizar:glb'); problemas++; }
  let gltf;
  try { gltf = leerGlb(ruta); } catch (e) { console.log(`  ✗ ${e.message}`); problemas++; continue; }
  const ext = gltf.extensionsUsed ?? [];
  const comprimido = ext.filter((e) => /draco|meshopt/i.test(e));
  if (comprimido.length) { console.log(`  ✗ Usa compresión ${comprimido.join(', ')}: exportar sin Draco`); problemas++; }

  const nombres = (gltf.nodes ?? []).map((n) => n.name).filter(Boolean);
  const nombresNorm = new Set(nombres.flatMap(variantes));
  const repetidos = nombres.filter((n, i) => nombres.indexOf(n) !== i);
  const mapeo = detalle.get(archivo.toLowerCase());

  if (mapeo) {
    // Modelo real de pieza/subensamblaje: los nombres repetidos son válidos (se asignan por patrón y por sus padres).
    const piezasOp = new Set(piezas.filter((p) => String(p.operadora).toUpperCase() === mapeo.operadora.toUpperCase()).map((p) => p.id_pieza));
    console.log(`  Modelo real de ${mapeo.operadora}: ${mapeo.titulo}`);
    // Igual que el visor: el primer nombre (la malla y luego sus padres) que coincide con una regla decide la pieza.
    const padre = new Map();
    (gltf.nodes ?? []).forEach((n, i) => (n.children ?? []).forEach((c) => padre.set(c, i)));
    const asignar = (i) => {
      for (let j = i; j !== undefined; j = padre.get(j)) {
        const r = mapeo.reglas.find((x) => new RegExp(x.nodos, 'i').test(String(gltf.nodes[j].name ?? '')));
        if (r) return r.id_pieza;
      }
      return mapeo.resto;
    };
    const conteo = new Map();
    gltf.nodes.forEach((n, i) => {
      if (n.mesh == null) return;
      const id = asignar(i);
      conteo.set(id, (conteo.get(id) ?? 0) + 1);
    });
    for (const id of new Set([...mapeo.reglas.map((r) => r.id_pieza), mapeo.resto])) {
      const ok = piezasOp.has(id);
      if (!ok) problemas++;
      console.log(`  ${ok ? '✓' : '✗'} ${id}: ${conteo.get(id) ?? 0} malla(s)${ok ? '' : ` — no existe en el catálogo de ${mapeo.operadora}`}`);
    }
    for (const r of mapeo.reglas) {
      if (!conteo.get(r.id_pieza)) {
        console.log(`  ✗ La regla /${r.nodos}/ (${r.id_pieza}) no coincide con ningún nodo`);
        problemas++;
      }
    }
    if (repetidos.length) console.log(`  · Nombres repetidos (válidos en este modelo): ${[...new Set(repetidos)].join(', ')}`);
    continue;
  }
  if (repetidos.length) console.log(`  ! Nombres repetidos: ${[...new Set(repetidos)].join(', ')}`);

  if (nombre === 'linea') {
    const faltan = LINEA.filter((z) => ![...nombresNorm].some((n) => new RegExp(`^estacion_${z.toLowerCase()}(_|\\d|$)`).test(n)));
    console.log(`  Estaciones vinculadas: ${LINEA.length - faltan.length}/${LINEA.length}`);
    if (faltan.length) { console.log(`  ✗ Faltan objetos: ${faltan.map((z) => `estacion_${z.toLowerCase()}`).join(', ')}`); problemas++; }
  } else {
    const esperadas = piezas.filter((p) => String(p.operadora).toLowerCase() === nombre).map((p) => p.id_pieza);
    if (!esperadas.length) { console.log(`  ! "${nombre}" no es una operadora del catálogo; se usará solo si la app tiene piezas de esa empresa.`); continue; }
    const faltan = esperadas.filter((id) => !nombresNorm.has(normalizar(id)));
    const sobran = nombres.filter((n) => /_\d{2}/.test(n) && !esperadas.some((id) => variantes(n).includes(normalizar(id))));
    console.log(`  Piezas vinculadas: ${esperadas.length - faltan.length}/${esperadas.length}`);
    if (faltan.length) { console.log(`  ✗ Sin objeto con ese nombre: ${faltan.join(', ')}`); problemas++; }
    if (sobran.length) console.log(`  ! Objetos que parecen piezas pero no están en el catálogo: ${sobran.join(', ')}`);
  }
}
console.log(problemas ? `\n${problemas} problema(s). El visor usará el modelo procedural para lo que no se vincule.` : '\nTodo correcto.');
process.exit(problemas ? 1 : 0);
