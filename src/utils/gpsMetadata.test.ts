import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractCoordsFromFilename,
  extractExifGpsFromArrayBuffer,
  parseCoordinatePairInput,
} from './gpsMetadata';

function buildSyntheticJpegWithGps(options: {
  littleEndian: boolean;
  latDeg: number;
  latMin: number;
  latSec: number;
  latRef: 'N' | 'S';
  lngDeg: number;
  lngMin: number;
  lngSec: number;
  lngRef: 'E' | 'W';
}): ArrayBuffer {
  const le = options.littleEndian;
  const tiffSize = 160;
  const buf = new ArrayBuffer(2 + 2 + 2 + 6 + tiffSize + 2);
  const view = new DataView(buf);

  // SOI
  view.setUint8(0, 0xff);
  view.setUint8(1, 0xd8);
  // APP1
  view.setUint8(2, 0xff);
  view.setUint8(3, 0xe1);
  // Segment length (includes length bytes + 'Exif\0\0' + TIFF)
  view.setUint16(4, 2 + 6 + tiffSize, false);
  // 'Exif\0\0'
  [0x45, 0x78, 0x69, 0x66, 0x00, 0x00].forEach((b, i) => view.setUint8(6 + i, b));

  const t = 12; // TIFF start
  // Byte order
  view.setUint8(t + 0, le ? 0x49 : 0x4d);
  view.setUint8(t + 1, le ? 0x49 : 0x4d);
  view.setUint16(t + 2, 42, le);
  view.setUint32(t + 4, 8, le); // IFD0 offset = 8

  // IFD0: 1 entry (GPS pointer 0x8825 -> offset 26)
  view.setUint16(t + 8, 1, le);
  view.setUint16(t + 10, 0x8825, le);
  view.setUint16(t + 12, 4, le); // LONG
  view.setUint32(t + 14, 1, le);
  view.setUint32(t + 18, 26, le);
  view.setUint32(t + 22, 0, le); // next IFD

  // GPS IFD at offset 26: 4 entries -> ends at 26 + 2 + 48 + 4 = 80
  const gpsOff = 26;
  view.setUint16(t + gpsOff, 4, le);

  const writeEntry = (idx: number, tag: number, type: number, count: number, valueOrOffset: number) => {
    const e = t + gpsOff + 2 + idx * 12;
    view.setUint16(e, tag, le);
    view.setUint16(e + 2, type, le);
    view.setUint32(e + 4, count, le);
    view.setUint32(e + 8, valueOrOffset, le);
  };

  // LatRef inline
  writeEntry(0, 0x0001, 2, 2, 0);
  view.setUint8(t + gpsOff + 2 + 8, options.latRef.charCodeAt(0));
  view.setUint8(t + gpsOff + 2 + 9, 0);

  // Lat rationals at offset 80
  writeEntry(1, 0x0002, 5, 3, 80);

  // LngRef inline
  writeEntry(2, 0x0003, 2, 2, 0);
  view.setUint8(t + gpsOff + 2 + 2 * 12 + 8, options.lngRef.charCodeAt(0));
  view.setUint8(t + gpsOff + 2 + 2 * 12 + 9, 0);

  // Lng rationals at offset 104
  writeEntry(3, 0x0004, 5, 3, 104);

  const writeRat = (offset: number, num: number, den: number) => {
    view.setUint32(t + offset, num, le);
    view.setUint32(t + offset + 4, den, le);
  };

  writeRat(80, options.latDeg, 1);
  writeRat(88, options.latMin, 1);
  writeRat(96, Math.round(options.latSec * 100), 100);

  writeRat(104, options.lngDeg, 1);
  writeRat(112, options.lngMin, 1);
  writeRat(120, Math.round(options.lngSec * 100), 100);

  // EOI
  view.setUint8(buf.byteLength - 2, 0xff);
  view.setUint8(buf.byteLength - 1, 0xd9);
  return buf;
}

test('extractExifGpsFromArrayBuffer parses little-endian JPEG GPS (South/West Chile)', () => {
  const buf = buildSyntheticJpegWithGps({
    littleEndian: true,
    latDeg: 34,
    latMin: 28,
    latSec: 49.33,
    latRef: 'S',
    lngDeg: 71,
    lngMin: 57,
    lngSec: 33.34,
    lngRef: 'W',
  });
  const gps = extractExifGpsFromArrayBuffer(buf);
  assert.ok(gps);
  assert.ok(Math.abs(gps.lat - -34.480369) < 0.0001);
  assert.ok(Math.abs(gps.lng - -71.959261) < 0.0001);
});

test('extractExifGpsFromArrayBuffer parses big-endian JPEG GPS', () => {
  const buf = buildSyntheticJpegWithGps({
    littleEndian: false,
    latDeg: 34,
    latMin: 24,
    latSec: 54,
    latRef: 'S',
    lngDeg: 71,
    lngMin: 59,
    lngSec: 8.52,
    lngRef: 'W',
  });
  const gps = extractExifGpsFromArrayBuffer(buf);
  assert.ok(gps);
  assert.ok(Math.abs(gps.lat - -34.415) < 0.0001);
  assert.ok(Math.abs(gps.lng - -71.9857) < 0.0001);
});

test('extractCoordsFromFilename supports comma, underscore, and parentheses formats', () => {
  const a = extractCoordsFromFilename('Mirador_Costero_-34.48037,-71.95926.jpg');
  assert.deepEqual(a, { lat: -34.48037, lng: -71.95926, cleanTitle: 'Mirador Costero' });

  const b = extractCoordsFromFilename('Acceso_Principal_-34.48037_-71.95926.webp');
  assert.deepEqual(b, { lat: -34.48037, lng: -71.95926, cleanTitle: 'Acceso Principal' });

  const c = extractCoordsFromFilename('Vista Poniente (-34.48037, -71.95926).jpg');
  assert.deepEqual(c, { lat: -34.48037, lng: -71.95926, cleanTitle: 'Vista Poniente' });

  const d = extractCoordsFromFilename('IMG_2026_001.jpg');
  assert.equal(d, null);
});

test('parseCoordinatePairInput parses manual lat, lng pairs and rejects invalid input', () => {
  assert.deepEqual(parseCoordinatePairInput('-34.48037, -71.95926'), {
    lat: -34.48037,
    lng: -71.95926,
  });
  assert.deepEqual(parseCoordinatePairInput('(-34.48037 -71.95926)'), {
    lat: -34.48037,
    lng: -71.95926,
  });
  assert.equal(parseCoordinatePairInput('hola mundo'), null);
  assert.equal(parseCoordinatePairInput('95.1234, -71.95926'), null);
});
