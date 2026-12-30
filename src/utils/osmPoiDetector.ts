import type {
  ParcelaFeatureCollection,
  ProjectConfig,
  PuntoInteresRecord,
} from '../types/parcela';
import { computeFeatureCentroid, roundTo2Decimals } from './formatters';

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements?: OverpassElement[];
}

type PoiCategory = 'playa' | 'localidad' | 'salud' | 'combustible' | 'ruta';

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const ROAD_DISTANCE_FACTOR = 1.28;
const AVERAGE_SPEED_KMH = 48;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function round1(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

export function resolveProjectCenterLatLng(
  config: ProjectConfig,
  geojson: ParcelaFeatureCollection | null
): { lat: number; lng: number; source: 'geojson' | 'config' } | null {
  if (geojson && Array.isArray(geojson.features) && geojson.features.length > 0) {
    let sumLat = 0;
    let sumLng = 0;
    let count = 0;
    for (const feature of geojson.features) {
      const centroid = computeFeatureCentroid(feature);
      if (centroid && Number.isFinite(centroid[0]) && Number.isFinite(centroid[1])) {
        sumLat += centroid[0];
        sumLng += centroid[1];
        count += 1;
      }
    }
    if (count > 0) {
      return {
        lat: roundTo2Decimals((sumLat / count) * 10000) / 10000,
        lng: roundTo2Decimals((sumLng / count) * 10000) / 10000,
        source: 'geojson',
      };
    }
  }

  if (
    typeof config.centro_lat === 'number' &&
    Number.isFinite(config.centro_lat) &&
    typeof config.centro_lng === 'number' &&
    Number.isFinite(config.centro_lng)
  ) {
    return {
      lat: config.centro_lat,
      lng: config.centro_lng,
      source: 'config',
    };
  }

  return null;
}

function classifyElement(tags: Record<string, string>): {
  category: PoiCategory;
  name: string;
  description: string;
} | null {
  if (tags.natural === 'beach' && tags.name?.trim()) {
    return {
      category: 'playa',
      name: tags.name.trim(),
      description: 'Playa y borde costero cercano (OpenStreetMap).',
    };
  }

  if (
    tags.place &&
    ['city', 'town', 'village'].includes(tags.place) &&
    tags.name?.trim()
  ) {
    const placeLabel =
      tags.place === 'city'
        ? 'Ciudad y servicios urbanos'
        : tags.place === 'town'
        ? 'Localidad con comercio y servicios'
        : 'Localidad cercana';
    return {
      category: 'localidad',
      name: tags.name.trim(),
      description: `${placeLabel} (OpenStreetMap).`,
    };
  }

  if (
    tags.amenity &&
    ['hospital', 'clinic', 'doctors'].includes(tags.amenity) &&
    tags.name?.trim()
  ) {
    const saludLabel =
      tags.amenity === 'hospital'
        ? 'Hospital'
        : tags.amenity === 'clinic'
        ? 'Clínica / Centro de salud'
        : 'Atención médica';
    return {
      category: 'salud',
      name: tags.name.trim(),
      description: `${saludLabel} cercano (OpenStreetMap).`,
    };
  }

  if (tags.amenity === 'fuel' && tags.name?.trim()) {
    return {
      category: 'combustible',
      name: tags.name.trim(),
      description: 'Estación de servicio y combustible (OpenStreetMap).',
    };
  }

  if (
    tags.highway &&
    ['motorway', 'trunk', 'primary', 'secondary'].includes(tags.highway)
  ) {
    const ref = tags.ref?.trim() || '';
    const roadName = tags.name?.trim() || '';
    const label = ref && roadName
      ? `${ref} (${roadName})`
      : ref
      ? `Ruta ${ref}`
      : roadName;
    if (!label) return null;
    return {
      category: 'ruta',
      name: label,
      description: 'Ruta principal de conectividad y acceso (OpenStreetMap).',
    };
  }

  return null;
}

async function fetchOverpass(query: string): Promise<OverpassResponse> {
  let lastError: Error | null = null;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 18000);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} en Overpass API`);
      }
      const data = (await res.json()) as OverpassResponse;
      return data;
    } catch (err) {
      lastError =
        err instanceof Error
          ? err
          : new Error('No se pudo conectar con Overpass API.');
    } finally {
      window.clearTimeout(timer);
    }
  }

  throw lastError || new Error('No se pudo consultar OpenStreetMap.');
}

export async function detectNearbyPuntosInteresOSM(
  lat: number,
  lng: number,
  radiusMeters = 25000
): Promise<PuntoInteresRecord[]> {
  const routeRadius = Math.min(radiusMeters, 15000);
  const query = `
[out:json][timeout:18];
(
  nwr["natural"="beach"]["name"](around:${radiusMeters},${lat},${lng});
  node["place"~"^(city|town|village)$"]["name"](around:${radiusMeters},${lat},${lng});
  nwr["amenity"~"^(hospital|clinic|doctors)$"]["name"](around:${radiusMeters},${lat},${lng});
  nwr["amenity"="fuel"]["name"](around:${radiusMeters},${lat},${lng});
  way["highway"~"^(motorway|trunk|primary|secondary)$"]["ref"](around:${routeRadius},${lat},${lng});
  way["highway"~"^(trunk|primary|secondary)$"]["name"](around:${routeRadius},${lat},${lng});
);
out center tags 120;
`.trim();

  const data = await fetchOverpass(query);
  const elements = Array.isArray(data.elements) ? data.elements : [];

  interface Candidate {
    category: PoiCategory;
    name: string;
    description: string;
    straightKm: number;
    roadKm: number;
    minutes: number;
  }

  const dedup = new Map<string, Candidate>();

  for (const el of elements) {
    if (!el.tags) continue;
    const elLat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
    const elLng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
    if (
      typeof elLat !== 'number' ||
      !Number.isFinite(elLat) ||
      typeof elLng !== 'number' ||
      !Number.isFinite(elLng)
    ) {
      continue;
    }

    const classified = classifyElement(el.tags);
    if (!classified) continue;

    const straightKm = haversineDistanceKm(lat, lng, elLat, elLng);
    if (!Number.isFinite(straightKm) || straightKm > radiusMeters / 1000) {
      continue;
    }

    const roadKm = Math.max(0.3, round1(straightKm * ROAD_DISTANCE_FACTOR));
    const speedKmh = classified.category === 'ruta' ? 55 : AVERAGE_SPEED_KMH;
    const minutes = Math.max(2, Math.round((roadKm / speedKmh) * 60));

    const dedupKey = `${classified.category}:${classified.name.toLowerCase()}`;
    const existing = dedup.get(dedupKey);
    if (!existing || straightKm < existing.straightKm) {
      dedup.set(dedupKey, {
        category: classified.category,
        name: classified.name,
        description: classified.description,
        straightKm,
        roadKm,
        minutes,
      });
    }
  }

  const limitsByCategory: Record<PoiCategory, number> = {
    localidad: 3,
    playa: 3,
    salud: 2,
    combustible: 2,
    ruta: 2,
  };

  const orderedCategories: PoiCategory[] = [
    'localidad',
    'playa',
    'salud',
    'combustible',
    'ruta',
  ];

  const grouped = new Map<PoiCategory, Candidate[]>();
  for (const cat of orderedCategories) grouped.set(cat, []);
  for (const item of dedup.values()) {
    grouped.get(item.category)?.push(item);
  }

  const selected: Candidate[] = [];
  for (const cat of orderedCategories) {
    const items = (grouped.get(cat) || []).sort(
      (a, b) => a.straightKm - b.straightKm
    );
    selected.push(...items.slice(0, limitsByCategory[cat]));
  }

  selected.sort((a, b) => a.roadKm - b.roadKm);

  const stamp = Date.now();
  return selected.slice(0, 12).map((item, idx) => ({
    id: `osm_${stamp}_${idx + 1}`,
    nombre: item.name,
    distancia_km: item.roadKm,
    tiempo_min: item.minutes,
    descripcion: item.description,
  }));
}
