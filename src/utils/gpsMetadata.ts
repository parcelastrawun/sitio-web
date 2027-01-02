export type GpsDetectionSource = 'exif' | 'filename' | 'manual';

export interface DetectedGpsResult {
  lat: number;
  lng: number;
  source: 'exif' | 'filename';
  directionDeg?: number;
  cleanTitle: string;
}

const VALID_MIN_LAT = -90;
const VALID_MAX_LAT = 90;
const VALID_MIN_LNG = -180;
const VALID_MAX_LNG = 180;

function isValidLatLng(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < VALID_MIN_LAT || lat > VALID_MAX_LAT) return false;
  if (lng < VALID_MIN_LNG || lng > VALID_MAX_LNG) return false;
  if (Math.abs(lat) < 1e-6 && Math.abs(lng) < 1e-6) return false;
  return true;
}

function roundCoord(value: number): number {
  return Number(value.toFixed(6));
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  const end = Math.min(view.byteLength, offset + length);
  for (let i = offset; i < end; i++) {
    const code = view.getUint8(i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out;
}

function readRational(view: DataView, offset: number, littleEndian: boolean): number | null {
  if (offset < 0 || offset + 8 > view.byteLength) return null;
  const num = view.getUint32(offset, littleEndian);
  const den = view.getUint32(offset + 4, littleEndian);
  if (den === 0) return null;
  return num / den;
}

function readGpsDms(
  view: DataView,
  valueOffset: number,
  count: number,
  littleEndian: boolean
): number | null {
  if (count < 3) return null;
  const deg = readRational(view, valueOffset, littleEndian);
  const min = readRational(view, valueOffset + 8, littleEndian);
  const sec = readRational(view, valueOffset + 16, littleEndian);
  if (deg === null || min === null || sec === null) return null;
  return deg + min / 60 + sec / 3600;
}

/**
 * Parsea un bloque TIFF (desde el inicio de "II" o "MM") y extrae GPSLatitude/GPSLongitude
 * y opcionalmente GPSImgDirection si existe el IFD de GPS (tag 0x8825).
 */
export function parseTiffGps(
  buffer: ArrayBuffer,
  tiffStartOffset = 0,
  tiffLength?: number
): { lat: number; lng: number; directionDeg?: number } | null {
  const maxLen =
    tiffLength !== undefined
      ? Math.min(buffer.byteLength - tiffStartOffset, tiffLength)
      : buffer.byteLength - tiffStartOffset;
  if (maxLen < 8 || tiffStartOffset < 0 || tiffStartOffset + 8 > buffer.byteLength) {
    return null;
  }

  const view = new DataView(buffer, tiffStartOffset, maxLen);
  const byteOrder0 = view.getUint8(0);
  const byteOrder1 = view.getUint8(1);
  let littleEndian: boolean;
  if (byteOrder0 === 0x49 && byteOrder1 === 0x49) {
    littleEndian = true; // 'II'
  } else if (byteOrder0 === 0x4d && byteOrder1 === 0x4d) {
    littleEndian = false; // 'MM'
  } else {
    return null;
  }

  const magic = view.getUint16(2, littleEndian);
  if (magic !== 42) return null;

  const ifd0Offset = view.getUint32(4, littleEndian);
  if (ifd0Offset + 2 > view.byteLength) return null;

  const ifd0Entries = view.getUint16(ifd0Offset, littleEndian);
  let gpsIfdOffset = 0;

  for (let i = 0; i < ifd0Entries; i++) {
    const entryOffset = ifd0Offset + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, littleEndian);
    if (tag === 0x8825) {
      gpsIfdOffset = view.getUint32(entryOffset + 8, littleEndian);
      break;
    }
  }

  if (!gpsIfdOffset || gpsIfdOffset + 2 > view.byteLength) return null;

  const gpsEntries = view.getUint16(gpsIfdOffset, littleEndian);
  let latRef = 'N';
  let lngRef = 'E';
  let latAbs: number | null = null;
  let lngAbs: number | null = null;
  let directionDeg: number | undefined;

  for (let i = 0; i < gpsEntries; i++) {
    const entryOffset = gpsIfdOffset + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, littleEndian);
    const type = view.getUint16(entryOffset + 2, littleEndian);
    const count = view.getUint32(entryOffset + 4, littleEndian);
    const valueOrOffset = view.getUint32(entryOffset + 8, littleEndian);

    if (tag === 0x0001 && type === 2) {
      // GPSLatitudeRef (ASCII, inline en los primeros 4 bytes si count <= 4)
      latRef = count <= 4 ? readAscii(view, entryOffset + 8, 2).trim().toUpperCase() : readAscii(view, valueOrOffset, 2).trim().toUpperCase();
    } else if (tag === 0x0003 && type === 2) {
      // GPSLongitudeRef
      lngRef = count <= 4 ? readAscii(view, entryOffset + 8, 2).trim().toUpperCase() : readAscii(view, valueOrOffset, 2).trim().toUpperCase();
    } else if (tag === 0x0002 && (type === 5 || type === 10)) {
      // GPSLatitude (3 RATIONAL)
      latAbs = readGpsDms(view, valueOrOffset, count, littleEndian);
    } else if (tag === 0x0004 && (type === 5 || type === 10)) {
      // GPSLongitude (3 RATIONAL)
      lngAbs = readGpsDms(view, valueOrOffset, count, littleEndian);
    } else if (tag === 0x0011 && type === 5 && count >= 1) {
      // GPSImgDirection (1 RATIONAL)
      const dir = readRational(view, valueOrOffset, littleEndian);
      if (dir !== null && Number.isFinite(dir) && dir >= 0 && dir <= 360) {
        directionDeg = Math.round(dir) % 360;
      }
    }
  }

  if (latAbs === null || lngAbs === null) return null;

  const lat = latRef === 'S' ? -Math.abs(latAbs) : Math.abs(latAbs);
  const lng = lngRef === 'W' ? -Math.abs(lngAbs) : Math.abs(lngAbs);

  if (!isValidLatLng(lat, lng)) return null;

  return {
    lat: roundCoord(lat),
    lng: roundCoord(lng),
    ...(directionDeg !== undefined ? { directionDeg } : {}),
  };
}

/**
 * Extrae metadatos EXIF GPS desde un ArrayBuffer de imagen JPEG, WebP o PNG.
 */
export function extractExifGpsFromArrayBuffer(
  buffer: ArrayBuffer
): { lat: number; lng: number; directionDeg?: number } | null {
  if (buffer.byteLength < 12) return null;
  const view = new DataView(buffer);

  // 1. JPEG (FF D8 ...)
  if (view.getUint8(0) === 0xff && view.getUint8(1) === 0xd8) {
    let offset = 2;
    while (offset + 4 <= view.byteLength) {
      if (view.getUint8(offset) !== 0xff) break;
      const marker = view.getUint8(offset + 1);
      if (marker === 0xda || marker === 0xd9) break; // SOS / EOI
      if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        offset += 2;
        continue;
      }
      const segmentLength = view.getUint16(offset + 2, false);
      if (segmentLength < 2) break;
      if (marker === 0xe1 && offset + 10 <= view.byteLength) {
        const header = readAscii(view, offset + 4, 6);
        if (header === 'Exif') {
          const tiffStart = offset + 10;
          const tiffLen = Math.max(0, segmentLength - 8);
          const gps = parseTiffGps(buffer, tiffStart, tiffLen);
          if (gps) return gps;
        }
      }
      offset += 2 + segmentLength;
    }
    return null;
  }

  // 2. WebP (RIFF .... WEBP)
  if (
    readAscii(view, 0, 4) === 'RIFF' &&
    readAscii(view, 8, 4) === 'WEBP'
  ) {
    let offset = 12;
    while (offset + 8 <= view.byteLength) {
      const chunkId = readAscii(view, offset, 4);
      const chunkSize = view.getUint32(offset + 4, true);
      const payloadStart = offset + 8;
      if (chunkId === 'EXIF' && payloadStart + 6 <= view.byteLength) {
        const hasExifHeader = readAscii(view, payloadStart, 6) === 'Exif';
        const tiffStart = hasExifHeader ? payloadStart + 6 : payloadStart;
        const tiffLen = Math.max(0, chunkSize - (hasExifHeader ? 6 : 0));
        const gps = parseTiffGps(buffer, tiffStart, tiffLen);
        if (gps) return gps;
      }
      offset = payloadStart + chunkSize + (chunkSize % 2);
    }
    return null;
  }

  // 3. PNG (89 50 4E 47 0D 0A 1A 0A)
  if (
    view.getUint8(0) === 0x89 &&
    view.getUint8(1) === 0x50 &&
    view.getUint8(2) === 0x4e &&
    view.getUint8(3) === 0x47
  ) {
    let offset = 8;
    while (offset + 12 <= view.byteLength) {
      const chunkLen = view.getUint32(offset, false);
      const chunkType = readAscii(view, offset + 4, 4);
      const payloadStart = offset + 8;
      if (chunkType === 'eXIf' && payloadStart + chunkLen <= view.byteLength) {
        const hasExifHeader = readAscii(view, payloadStart, 6) === 'Exif';
        const tiffStart = hasExifHeader ? payloadStart + 6 : payloadStart;
        const tiffLen = Math.max(0, chunkLen - (hasExifHeader ? 6 : 0));
        const gps = parseTiffGps(buffer, tiffStart, tiffLen);
        if (gps) return gps;
      }
      if (chunkType === 'IEND') break;
      offset = payloadStart + chunkLen + 4;
    }
    return null;
  }

  return null;
}

const FILENAME_COORDS_PATTERNS: readonly RegExp[] = [
  // Con etiquetas explícitas: lat-34.48037_lng-71.95926 o lat_-34.48037_lon_-71.95926
  /(?:^|[\s_(-])lat[\s:=_-]*(-?\d{1,2}\.\d{3,8})[\s,;_-]+(?:lng|lon|long)[\s:=_-]*(-?\d{1,3}\.\d{3,8})(?=$|[\s_)-])/i,
  // Entre paréntesis: (-34.48037, -71.95926) o (-34.48037,-71.95926)
  /\(\s*(-?\d{1,2}\.\d{3,8})\s*[,;_\s]\s*(-?\d{1,3}\.\d{3,8})\s*\)/,
  // Separado por coma, punto y coma, guión bajo o espacio: -34.48037,-71.95926 | -34.48037_-71.95926
  /(?:^|[^\d.])(-?\d{1,2}\.\d{3,8})\s*[,;_\s]\s*(-?\d{1,3}\.\d{3,8})(?=$|[^\d.])/,
];

function stripExtension(filename: string): string {
  return String(filename || '').replace(/\.[^.]+$/, '');
}

function normalizeCleanTitle(raw: string): string {
  return raw
    .replace(/\(\s*\)/g, ' ')
    .replace(/\[\s*\]/g, ' ')
    .replace(/[_]+/g, ' ')
    .replace(/(?:^|\s)[-–—,;:]+(?:\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[-–—,\s]+|[-–—,\s]+$/g, '')
    .trim();
}

/**
 * Busca un par de coordenadas decimales en el nombre de archivo y devuelve
 * lat/lng junto con el título limpio sin las coordenadas.
 */
export function extractCoordsFromFilename(
  filename: string
): { lat: number; lng: number; cleanTitle: string } | null {
  const base = stripExtension(filename);
  if (!base) return null;

  for (const pattern of FILENAME_COORDS_PATTERNS) {
    const match = pattern.exec(base);
    if (!match) continue;
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    if (!isValidLatLng(lat, lng)) continue;

    // Quitar el fragmento de coordenadas del nombre sugerido preservando texto útil
    const matchText = match[0];
    const startIdx = match.index;
    const endIdx = startIdx + matchText.length;

    // Si el primer carácter antes del match era un separador no perteneciente a paréntesis, conservarlo
    const prefixKeep = matchText.startsWith('(') ? '' : '';
    const rawWithoutCoords = `${base.slice(0, startIdx)}${prefixKeep} ${base.slice(endIdx)}`;
    const cleanTitle = normalizeCleanTitle(rawWithoutCoords) || 'Punto 360°';

    return {
      lat: roundCoord(lat),
      lng: roundCoord(lng),
      cleanTitle,
    };
  }

  return null;
}

/**
 * Convierte un nombre de archivo (sin coordenadas) en un título legible.
 */
export function buildCleanTitleFromFilename(filename: string): string {
  const base = stripExtension(filename);
  return normalizeCleanTitle(base.replace(/-/g, ' ')) || 'Punto 360°';
}

/**
 * Parsea un par manual pegado en formato libre: "-34.48037, -71.95926", "-34.48037 -71.95926", etc.
 */
export function parseCoordinatePairInput(input: string): { lat: number; lng: number } | null {
  const trimmed = String(input || '').trim().replace(/[()]/g, '');
  if (!trimmed) return null;
  const match = /^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(trimmed);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!isValidLatLng(lat, lng)) return null;
  return {
    lat: roundCoord(lat),
    lng: roundCoord(lng),
  };
}

/**
 * Pipeline inteligente para fotos 360° (antes de redimensionar en <canvas>):
 * 1. Intenta leer GPS desde metadatos EXIF binarios del archivo original.
 * 2. Si no tiene EXIF GPS, intenta extraer coordenadas desde file.name.
 * 3. Devuelve null si no hay coordenadas detectables (respaldo manual).
 */
export async function detectGpsFromTour360File(
  file: File
): Promise<{ detected: DetectedGpsResult | null; cleanTitle: string }> {
  const filenameResult = extractCoordsFromFilename(file.name);
  const cleanTitle = filenameResult?.cleanTitle || buildCleanTitleFromFilename(file.name);

  try {
    const buffer = await file.arrayBuffer();
    const exifGps = extractExifGpsFromArrayBuffer(buffer);
    if (exifGps) {
      return {
        detected: {
          lat: exifGps.lat,
          lng: exifGps.lng,
          source: 'exif',
          ...(exifGps.directionDeg !== undefined ? { directionDeg: exifGps.directionDeg } : {}),
          cleanTitle,
        },
        cleanTitle,
      };
    }
  } catch {
    // Continuar con respaldo por nombre de archivo
  }

  if (filenameResult) {
    return {
      detected: {
        lat: filenameResult.lat,
        lng: filenameResult.lng,
        source: 'filename',
        cleanTitle: filenameResult.cleanTitle,
      },
      cleanTitle: filenameResult.cleanTitle,
    };
  }

  return { detected: null, cleanTitle };
}
