import type { VideoPromocional } from '../types/parcela';

/**
 * Extrae el VIDEO_ID limpio de 11 caracteres y detecta si es un formato YouTube Short (9:16).
 * Soporta:
 * - Código HTML <iframe ... src="https://www.youtube.com/embed/VIDEO_ID..." ...></iframe>
 * - https://www.youtube.com/watch?v=VIDEO_ID
 * - https://m.youtube.com/watch?v=VIDEO_ID
 * - https://youtu.be/VIDEO_ID
 * - https://www.youtube.com/shorts/VIDEO_ID
 * - https://www.youtube.com/embed/VIDEO_ID
 * - https://www.youtube-nocookie.com/embed/VIDEO_ID
 * - https://www.youtube.com/live/VIDEO_ID
 * - El VIDEO_ID directo de 11 caracteres
 */
export function extractYouTubeVideoId(rawInput: string): {
  videoId: string | null;
  isShort: boolean;
} {
  let input = String(rawInput ?? '').trim();
  if (!input) {
    return { videoId: null, isShort: false };
  }

  // Si se pegó un código HTML <iframe> completo, extraer exclusivamente su atributo src
  if (/<iframe\b/i.test(input) || /\bsrc\s*=/i.test(input)) {
    const srcMatch = input.match(/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const extractedSrc = (srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? '')
      .replace(/&amp;/gi, '&')
      .trim();
    if (!extractedSrc) {
      return { videoId: null, isShort: false };
    }
    input = extractedSrc;
  }

  // Si ya es un ID directo de 11 caracteres
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) {
    return { videoId: input, isShort: false };
  }

  const isShortDetected = /youtube(?:-nocookie)?\.com\/shorts\//i.test(input);

  // Patrón para /shorts/ID
  const shortsMatch = input.match(/youtube(?:-nocookie)?\.com\/shorts\/([a-zA-Z0-9_-]{11})(?=$|[?&#/])/i);
  if (shortsMatch && shortsMatch[1]) {
    return { videoId: shortsMatch[1], isShort: true };
  }

  // Patrón para youtu.be/ID
  const youtuBeMatch = input.match(/youtu\.be\/([a-zA-Z0-9_-]{11})(?=$|[?&#/])/i);
  if (youtuBeMatch && youtuBeMatch[1]) {
    return { videoId: youtuBeMatch[1], isShort: isShortDetected };
  }

  // Patrón para /embed/ID, /live/ID o /v/ID
  const embedMatch = input.match(/youtube(?:-nocookie)?\.com\/(?:embed|live|v)\/([a-zA-Z0-9_-]{11})(?=$|[?&#/])/i);
  if (embedMatch && embedMatch[1]) {
    return { videoId: embedMatch[1], isShort: isShortDetected };
  }

  // Patrón para ?v=ID o &v=ID
  const vParamMatch = input.match(/[?&]v=([a-zA-Z0-9_-]{11})(?=$|[&#/])/i);
  if (vParamMatch && vParamMatch[1]) {
    return { videoId: vParamMatch[1], isShort: isShortDetected };
  }

  // Patrón genérico seguro con delimitador de ruta o parámetro en URL de YouTube
  const genericMatch = input.match(
    /(?:youtube(?:-nocookie)?\.com|youtu\.be)\/(?:.*\/)?([a-zA-Z0-9_-]{11})(?=$|[?&#/])/i
  );
  if (genericMatch && genericMatch[1]) {
    return { videoId: genericMatch[1], isShort: isShortDetected };
  }

  return { videoId: null, isShort: false };
}

/**
 * Retorna la URL de incrustación estándar de YouTube compatible con videos 360° interactivos y móvil inline.
 */
export function getYouTubeEmbedUrl(videoIdOrInput: string): string {
  const parsed = extractYouTubeVideoId(videoIdOrInput);
  const cleanId = (parsed.videoId ?? String(videoIdOrInput ?? '')).trim();
  return `https://www.youtube.com/embed/${encodeURIComponent(cleanId)}?rel=0&modestbranding=1&playsinline=1`;
}

/**
 * Retorna la URL de la miniatura oficial de YouTube (calidad alta).
 */
export function getYouTubeThumbnailUrl(videoId: string): string {
  const cleanId = String(videoId ?? '').trim();
  return `https://img.youtube.com/vi/${encodeURIComponent(cleanId)}/hqdefault.jpg`;
}

/**
 * Retorna la URL pública directa para abrir en la app de YouTube o nueva pestaña.
 */
export function getYouTubeWatchUrl(videoId: string, isShort?: boolean): string {
  const cleanId = String(videoId ?? '').trim();
  return isShort
    ? `https://www.youtube.com/shorts/${encodeURIComponent(cleanId)}`
    : `https://www.youtube.com/watch?v=${encodeURIComponent(cleanId)}`;
}

/**
 * Ordena la lista de videos por la propiedad 'orden' y asegura IDs estables.
 */
export function sortVideos(videos: readonly VideoPromocional[]): VideoPromocional[] {
  return [...videos].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
}
