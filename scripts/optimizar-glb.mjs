// Optimiza los .glb que entrega Mecánica (exportes de SolidWorks de 20–80 MB) para la web.
// Uso: npm run optimizar:glb [-- archivo.glb ...]
//   Lee modelos_originales/ (ignorada por Git) y escribe public/models/ con el mismo nombre.
// Sin Draco ni Meshopt (no requieren decodificador, funcionan sin conexión):
//   dedup + weld + simplificación conservadora (error 0,05 % del tamaño) + cuantización KHR_mesh_quantization
//   + texturas WebP ≤ 1024 px. Si el modelo necesita distinguir piezas por nombre de nodo (reglas en
//   src/data/modelos3d.json, <operadora>.glb o linea.glb) se conserva la jerarquía; si todo es una sola
//   pieza, se unen las mallas (menos llamadas de dibujo).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const origen = join(raiz, 'modelos_originales');
const destino = join(raiz, 'public', 'models');
const detalle = new Map(JSON.parse(readFileSync(join(raiz, 'src', 'data', 'modelos3d.json'), 'utf8')).modelos.map((m) => [m.archivo, m]));

if (!existsSync(origen)) {
  console.log('Copia los .glb originales de Mecánica en modelos_originales/ y vuelve a ejecutar.');
  process.exit(0);
}
const archivos = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(origen).filter((f) => f.toLowerCase().endsWith('.glb'));
const cli = join(raiz, 'node_modules', '@gltf-transform', 'cli', 'bin', 'cli.js');

let fallos = 0;
for (const archivo of archivos) {
  const entrada = join(origen, archivo);
  if (!existsSync(entrada)) { console.log(`✗ No existe ${entrada}`); fallos++; continue; }
  const m = detalle.get(archivo);
  const unaSolaPieza = !!m && m.reglas.length === 0;
  const args = [
    cli, 'optimize', entrada, join(destino, archivo.toLowerCase()),
    '--compress', 'quantize', '--palette', 'false', '--simplify-error', '0.0005',
    '--texture-compress', 'webp', '--texture-size', '1024', '--instance', 'false',
    ...(unaSolaPieza ? [] : ['--flatten', 'false', '--join', 'false']),
  ];
  console.log(`\n== ${archivo} (${(statSync(entrada).size / 1048576).toFixed(1)} MB)${unaSolaPieza ? ' · una sola pieza: se unen las mallas' : ' · se conservan los nombres de nodos'}`);
  const r = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (r.status !== 0) fallos++;
}
console.log(fallos ? `\n${fallos} archivo(s) con error.` : '\nListo. Ejecuta npm run verificar:glb.');
process.exit(fallos ? 1 : 0);
