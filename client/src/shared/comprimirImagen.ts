/**
 * Compresión de imágenes 100% client-side (FileReader + canvas), sin
 * servidor — mismo patrón que ya usaba `preview3d/persistencia.ts` para el
 * diseño subido, ahora compartido con las fotos de trabajos reales de la
 * calibración (`QuizCalibracion.tsx`), que se guardan como texto en Postgres
 * y conviene mantener chicas.
 */
export interface OpcionesCompresionImagen {
  /** Lado máximo del resultado, en px. */
  dimensionMaxima?: number;
  /** PNG preserva transparencia (necesario para el decal 3D); JPEG comprime
   *  mucho mejor fotos opacas (fotos de trabajos reales). */
  formato?: "image/png" | "image/jpeg";
  /** 0..1, solo aplica a "image/jpeg". */
  calidad?: number;
}

export function comprimirImagenADataUrl(
  file: File,
  opciones: OpcionesCompresionImagen = {},
): Promise<string> {
  const { dimensionMaxima = 1600, formato = "image/png", calidad } = opciones;

  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onerror = () => reject(new Error("No se pudo leer el archivo."));
    lector.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("No se pudo decodificar la imagen."));
      img.onload = () => {
        const escala = Math.min(1, dimensionMaxima / Math.max(img.width, img.height));
        const ancho = Math.round(img.width * escala);
        const alto = Math.round(img.height * escala);

        const canvas = document.createElement("canvas");
        canvas.width = ancho;
        canvas.height = alto;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("No se pudo procesar la imagen."));
          return;
        }
        ctx.drawImage(img, 0, 0, ancho, alto);
        resolve(canvas.toDataURL(formato, calidad));
      };
      img.src = lector.result as string;
    };
    lector.readAsDataURL(file);
  });
}
