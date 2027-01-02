export interface OptimizedTour360Result {
  base64Data: string;
  contentType: string;
  filename: string;
  width: number;
  height: number;
  originalSize: number;
  optimizedSize: number;
}

export interface Tour360QueueItemProgress {
  index: number;
  total: number;
  filename: string;
  phase: 'optimizing' | 'uploading' | 'done' | 'error';
  percent: number;
  error?: string;
}

const MAX_WIDTH = 4096;
const MAX_HEIGHT = 2048;
const DEFAULT_QUALITY = 0.86;

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`No se pudo leer la imagen "${file.name}".`));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('No se pudo comprimir la fotografía 360° en el navegador.'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo codificar la imagen optimizada.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Redimensiona una fotografía equirectangular 360° en el navegador a máximo 4096×2048 px
 * (manteniendo proporción 2:1) con compresión JPEG/WebP calidad 0.86 antes de subir a R2.
 */
export async function optimizeTour360Image(
  file: File,
  options?: { maxWidth?: number; maxHeight?: number; quality?: number }
): Promise<OptimizedTour360Result> {
  const maxWidth = options?.maxWidth ?? MAX_WIDTH;
  const maxHeight = options?.maxHeight ?? MAX_HEIGHT;
  const quality = options?.quality ?? DEFAULT_QUALITY;

  const img = await loadImageElement(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  if (!srcW || !srcH) {
    throw new Error(`Dimensiones inválidas en "${file.name}".`);
  }

  // Preservar proporción equirectangular 2:1 cuando esté dentro de máximo 4096×2048
  const scale = Math.min(1, maxWidth / srcW, maxHeight / srcH);
  let targetW = Math.max(1, Math.round(srcW * scale));
  let targetH = Math.max(1, Math.round(srcH * scale));

  // Si la imagen es aproximadamente 2:1 (panorámica equirectangular), fijar relación exacta 2:1
  const ratio = srcW / srcH;
  if (Math.abs(ratio - 2) <= 0.15) {
    targetW = Math.min(maxWidth, targetW % 2 === 0 ? targetW : targetW - 1);
    targetH = Math.max(1, Math.round(targetW / 2));
    if (targetH > maxHeight) {
      targetH = maxHeight;
      targetW = Math.min(maxWidth, targetH * 2);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo <canvas> para optimizar la imagen.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const preferWebp = file.type === 'image/webp';
  const outputMime = preferWebp ? 'image/webp' : 'image/jpeg';
  const ext = preferWebp ? 'webp' : 'jpg';
  const blob = await canvasToBlob(canvas, outputMime, quality);
  const base64Data = await blobToBase64(blob);

  const baseName = file.name
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 64) || 'escena_360';

  return {
    base64Data,
    contentType: outputMime,
    filename: `${baseName}.${ext}`,
    width: targetW,
    height: targetH,
    originalSize: file.size,
    optimizedSize: blob.size,
  };
}

/**
 * Sube un archivo optimizado en base64 a Cloudflare R2 vía /api/admin/actualizar (proyectos/1/tour360/).
 */
export async function uploadSingleTour360ToR2(
  optimized: OptimizedTour360Result,
  authToken: string | null,
  proyectoId = 1
): Promise<{ url: string; r2_key?: string }> {
  const res = await fetch('/api/admin/actualizar', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    body: JSON.stringify({
      tipo: 'tour360_upload_media',
      proyecto_id: proyectoId,
      filename: optimized.filename,
      contentType: optimized.contentType,
      base64Data: optimized.base64Data,
    }),
  });

  const data = (await res.json()) as { ok?: boolean; url?: string; r2_key?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || `Error al subir "${optimized.filename}" a R2.`);
  }
  return { url: data.url, r2_key: data.r2_key };
}

/**
 * Cola secuencial (de una en una): optimiza y sube múltiples fotos 360° reportando progreso.
 */
export async function uploadTour360Queue(
  files: File[],
  authToken: string | null,
  options: {
    proyectoId?: number;
    onProgress?: (progress: Tour360QueueItemProgress) => void;
    onFileUploaded?: (result: {
      file: File;
      url: string;
      width: number;
      height: number;
      originalSize: number;
      optimizedSize: number;
    }) => void;
  }
): Promise<Array<{ url: string; filename: string; width: number; height: number }>> {
  const uploaded: Array<{ url: string; filename: string; width: number; height: number }> = [];
  const total = files.length;

  for (let i = 0; i < total; i++) {
    const file = files[i];
    try {
      options.onProgress?.({
        index: i,
        total,
        filename: file.name,
        phase: 'optimizing',
        percent: Math.round(((i + 0.15) / total) * 100),
      });

      const optimized = await optimizeTour360Image(file);

      options.onProgress?.({
        index: i,
        total,
        filename: file.name,
        phase: 'uploading',
        percent: Math.round(((i + 0.55) / total) * 100),
      });

      const res = await uploadSingleTour360ToR2(optimized, authToken, options.proyectoId ?? 1);
      uploaded.push({
        url: res.url,
        filename: file.name,
        width: optimized.width,
        height: optimized.height,
      });

      options.onFileUploaded?.({
        file,
        url: res.url,
        width: optimized.width,
        height: optimized.height,
        originalSize: optimized.originalSize,
        optimizedSize: optimized.optimizedSize,
      });

      options.onProgress?.({
        index: i,
        total,
        filename: file.name,
        phase: 'done',
        percent: Math.round(((i + 1) / total) * 100),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error inesperado al subir.';
      options.onProgress?.({
        index: i,
        total,
        filename: file.name,
        phase: 'error',
        percent: Math.round(((i + 1) / total) * 100),
        error: msg,
      });
      throw new Error(`Error con "${file.name}": ${msg}`);
    }
  }

  return uploaded;
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
