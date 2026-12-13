// Evidencias sin Firebase Storage (evita el plan Blaze): la foto se reduce en el navegador
// y se guarda como data URL Base64 dentro del documento del informe (Firestore admite 1 MiB).

async function decodificar(archivo: Blob): Promise<{ fuente: CanvasImageSource; ancho: number; alto: number; liberar: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(archivo); // respeta la orientación EXIF en navegadores actuales
      return { fuente: bmp, ancho: bmp.width, alto: bmp.height, liberar: () => bmp.close() };
    } catch {
      /* formato no soportado por createImageBitmap: se intenta con <img> */
    }
  }
  const url = URL.createObjectURL(archivo);
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  try {
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('No se pudo leer la imagen. Usa una foto JPG o PNG.');
  }
  return { fuente: img, ancho: img.naturalWidth, alto: img.naturalHeight, liberar: () => URL.revokeObjectURL(url) };
}

/** Redimensiona al lado mayor `ladoMax` (800 px) y devuelve un JPEG Base64 (calidad 0.7). */
export async function comprimirImagen(archivo: Blob, ladoMax = 800, calidad = 0.7): Promise<string> {
  const { fuente, ancho, alto, liberar } = await decodificar(archivo);
  try {
    const escala = Math.min(1, ladoMax / Math.max(ancho, alto));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.max(1, Math.round(ancho * escala));
    lienzo.height = Math.max(1, Math.round(alto * escala));
    const ctx = lienzo.getContext('2d');
    if (!ctx) throw new Error('El navegador no permite procesar imágenes');
    ctx.fillStyle = '#ffffff'; // un PNG transparente no queda negro al pasar a JPEG
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.drawImage(fuente, 0, 0, lienzo.width, lienzo.height);
    return lienzo.toDataURL('image/jpeg', calidad);
  } finally {
    liberar();
  }
}

/** Firestore admite como máximo 1 MiB por documento. */
export const LIMITE_DOC_FIRESTORE = 1_048_576;
/** Margen de seguridad (nombres de campos, índices, metadatos). */
export const LIMITE_SEGURO = 900_000;

/** Bytes aproximados que ocupa un documento en Firestore (UTF-8 de su JSON). */
export function bytesDocumento(documento: unknown): number {
  return new TextEncoder().encode(JSON.stringify(documento)).length;
}

/** Tamaño aproximado en KB de los bytes que representa un data URL Base64. */
export function pesoKB(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Math.round((base64.length * 3) / 4 / 1024);
}
