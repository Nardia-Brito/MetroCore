// Anonimización de los registros del Excel del Metro antes de subirlos a la nube.
// Se quitan datos de personas (nombres, correos personales, códigos de personal) y se
// conservan intactos los códigos de equipo, estaciones, fechas, tiempos y métricas.

const PERSONA = '[persona]';
const CORREO = '[correo]';

/** Nombres de pila frecuentes en el personal del Metro (los que coinciden con lugares o palabras comunes se omiten). */
const NOMBRES = new Set([
  'adrian', 'alejandra', 'cecilia', 'edilson', 'valeria', 'francisco', 'ivonner', 'leslie', 'soledad',
  'alex', 'alexander', 'alexis', 'alejandro', 'andrea', 'andres', 'angel', 'angelo', 'ana', 'bryan', 'byron', 'carla',
  'carlos', 'cesar', 'christian', 'cristian', 'cristina', 'daniel', 'danny', 'dario', 'david', 'dayana', 'dennis',
  'diana', 'diego', 'edison', 'eduardo', 'edwin', 'erick', 'esteban', 'evelyn', 'fabian', 'fernando', 'franklin',
  'freddy', 'gabriela', 'galo', 'geovanny', 'giovanny', 'guillermo', 'gustavo', 'hector', 'henry', 'holger', 'hugo',
  'ivan', 'ivonne', 'jaime', 'javier', 'jefferson', 'jessica', 'jhon', 'joel', 'john', 'johnny', 'jonathan', 'jorge',
  'jose', 'juan', 'julio', 'karina', 'katherine', 'kevin', 'lorena', 'luis', 'marco', 'maria', 'mario', 'marlon',
  'mauricio', 'miguel', 'milton', 'monica', 'nelson', 'nicolas', 'omar', 'orlando', 'oscar', 'pablo', 'paola', 'patricio',
  'paul', 'pedro', 'ramiro', 'raul', 'ricardo', 'richard', 'roberto', 'rodrigo', 'rolando', 'ronald', 'sandra',
  'santiago', 'sebastian', 'silvia', 'sofia', 'stalin', 'tatiana', 'vanessa', 'victor', 'vinicio', 'washington',
  'wellington', 'wilson', 'xavier', 'ximena',
]);

/**
 * Apellidos frecuentes en Ecuador. Los apellidos poco comunes no se listan aquí (no se versionan datos del
 * personal): se detectan por estar junto a un nombre de pila o tras etiquetas como «Responsable:».
 */
const APELLIDOS = new Set([
  'aguilar', 'castillo', 'castro', 'chavez', 'cruz', 'diaz', 'espinosa', 'flores', 'garcia', 'gomez', 'gonzalez',
  'guerrero', 'haro', 'hernandez', 'herrera', 'hidalgo', 'ibarra', 'jimenez', 'lopez', 'martinez', 'mejia', 'mendoza',
  'mora', 'morales', 'moreno', 'naranjo', 'ortiz', 'perez', 'ponce', 'ramirez', 'reyes', 'rivera', 'rodriguez', 'rojas',
  'ruiz', 'salazar', 'sanchez', 'suarez', 'torres', 'vallejo', 'vargas', 'vasquez', 'vega', 'yanez', 'zambrano',
]);

/** Buzones de área (no son personas): se conservan. */
const BUZON_AREA = /^(mtto|mantenimiento|trenes\.mtto|soporte|info|coe|pcc)/i;

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const esNombre = (palabra: string) => {
  const p = sinTildes(palabra);
  return NOMBRES.has(p) || APELLIDOS.has(p);
};

const PALABRA = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+/;
const TOKEN_NOMBRE = /^[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+$/;

/** Palabras que nunca se tratan como apellido aunque estén junto a un nombre. */
const NO_PERSONA = new Set([
  'personal', 'supervisor', 'tecnico', 'tecnica', 'fecha', 'estado', 'solicitud', 'solicictud', 'inf', 'hora', 'correo',
  'estacion', 'responsable', 'operativo', 'inoperativo', 'observaciones', 'pcc', 'coe', 'cfmq', 'alstom', 'caf', 'metro',
  'san', 'francisco', 'quitumbe', 'tren', 'coche', 'via', 'anden', 'del', 'de', 'la', 'el', 'en', 'y',
]);

/**
 * Reemplaza por «[persona]» los nombres de personas: cualquier palabra conocida como nombre o apellido,
 * junto con las palabras con mayúscula inicial que la rodean (apellidos desconocidos).
 */
function quitarNombres(texto: string): string {
  // Separadores conservados: espacios y puntuación que suele pegarse a los nombres («asiste:Cesar», «@Soledad»).
  const partes = texto.split(/([\s:,;"“”'()<>/@·•]+)/);
  const palabras = partes.map((p, i) => (i % 2 === 0 ? p : null));
  const marcar = new Array(partes.length).fill(false);
  const limpia = (p: string) => p.replace(/^[^\wÁÉÍÓÚÑáéíóúñ]+|[^\wÁÉÍÓÚÑáéíóúñ]+$/g, '');

  palabras.forEach((p, i) => {
    if (p === null) return;
    const w = limpia(p);
    // Solo palabras con mayúscula inicial: «alarmas rojas» no es un apellido.
    if (!w || !PALABRA.test(w) || !/^[A-ZÁÉÍÓÚÑ]/.test(w) || !esNombre(w)) return;
    // «San Francisco», «Morán Valverde»… son estaciones, no personas.
    if (sinTildes(w) === 'francisco' && sinTildes(limpia(palabras[i - 2] ?? '')) === 'san') return;
    marcar[i] = true;
    // Extiende a las palabras vecinas con mayúscula inicial (hasta 2 por lado) que no sean términos del oficio.
    for (const paso of [-2, 2]) {
      for (let k = i + paso, n = 0; k >= 0 && k < partes.length && n < 2; k += paso, n++) {
        const v = limpia(palabras[k] ?? '');
        const esTitulo = TOKEN_NOMBRE.test(v) || /^[A-ZÁÉÍÓÚÑ]{3,}$/.test(v);
        if (!v || !esTitulo || NO_PERSONA.has(sinTildes(v))) break;
        marcar[k] = true;
      }
    }
  });

  const salida: string[] = [];
  for (let i = 0; i < partes.length; i++) {
    if (!marcar[i]) { salida.push(partes[i]); continue; }
    // Un tramo seguido de palabras marcadas se reduce a un solo «[persona]», conservando la puntuación final.
    let j = i;
    while (j + 2 < partes.length && marcar[j + 2]) j += 2;
    const ultima = partes[j];
    const cola = ultima.match(/[^\wÁÉÍÓÚÑáéíóúñ]+$/)?.[0] ?? '';
    const cabeza = partes[i].match(/^[^\wÁÉÍÓÚÑáéíóúñ]+/)?.[0] ?? '';
    salida.push(`${cabeza}${PERSONA}${cola}`);
    i = j;
  }
  return salida.join('');
}

/** Anonimiza un texto libre del Excel (descripción, observaciones, trabajo realizado). */
export function anonimizarTexto(texto: string | undefined): string {
  if (!texto) return texto ?? '';
  let t = texto;
  // Correos personales (nombre.apellido@empresa) → [correo]; los buzones de área se conservan.
  t = t.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, (correo) => (BUZON_AREA.test(correo) ? correo : CORREO));
  // Códigos del personal que reporta o atiende (OPT, COT, COE, CMT…): se conserva el rol, no el número.
  t = t.replace(/\b(OPT|COT|COE|CMT|OPE)(\s*[:.]?\s*)\d{2,5}\b/gi, (_, rol: string, sep: string) => `${rol}${sep}[id]`);
  // Nombres tras etiquetas típicas: «Responsable: …», «Personal que asiste …», «Sr. …», «Ing. …».
  t = t.replace(/\b(Responsable|Personal que (?:asiste|atiende)|T[ée]cnico a cargo|T[ée]cnico|Supervisor|CCU|Nombre AGE|Atendido por|Reportado por|Realizado por|Sr|Sra|Srta|Ing|Tec|Téc|Lcdo|Lic|AV)(\.?\s*:?\s*)((?:[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+\s*){1,4})/g,
    (todo, etiqueta: string, sep: string, nombres: string) => {
      const palabras = nombres.trim().split(/\s+/);
      // El nombre termina en la primera palabra del oficio («Juan Perez Fecha: …» conserva «Fecha»).
      const corte = palabras.findIndex((p) => NO_PERSONA.has(sinTildes(p)));
      const persona = corte < 0 ? palabras : palabras.slice(0, corte);
      const resto = corte < 0 ? [] : palabras.slice(corte);
      // Tras «Etiqueta:» siempre va una persona; sin dos puntos se exige un nombre conocido
      // (evita «Responsable Act Reemplazo de luminarias»).
      if (!persona.length || (!sep.includes(':') && !persona.some(esNombre))) return todo;
      return `${etiqueta}${sep}${PERSONA} ${resto.length ? `${resto.join(' ')} ` : ''}`;
    });
  return quitarNombres(t).replace(/\[persona\](\s*\[persona\])+/g, PERSONA);
}

/** Copia de un registro importado lista para la nube: solo cambian los textos libres. */
export function anonimizarRegistro<T extends object>(d: T): T {
  const copia = { ...d } as Record<string, unknown>;
  for (const campo of ['descripcion', 'observaciones', 'falla']) {
    if (typeof copia[campo] === 'string') copia[campo] = anonimizarTexto(copia[campo] as string);
  }
  if (copia.operador_asignado && copia.operador_asignado !== 'IMPORTADO') copia.operador_asignado = 'IMPORTADO';
  return copia as T;
}
