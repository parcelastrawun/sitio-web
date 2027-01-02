import { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerCode from 'maplibre-gl/dist/maplibre-gl-worker.mjs?raw';
import 'maplibre-gl/dist/maplibre-gl.css';
import { bbox as turfBbox } from '@turf/turf';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  Compass,
  Crosshair,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ParcelaFeatureCollection,
  ProjectConfig,
  PuntoMapa360,
  Recorrido360,
  Recorrido360Categoria,
  Tour360Escena,
  Tour360Hotspot,
} from '../../types/parcela';
import {
  formatBytesCompact,
  uploadTour360Queue,
  type Tour360QueueItemProgress,
} from '../../utils/tour360Optimizer';
import {
  detectGpsFromTour360File,
  parseCoordinatePairInput,
  type DetectedGpsResult,
} from '../../utils/gpsMetadata';
import { Tour360Viewer } from '../Tour360Viewer';

if (
  typeof window !== 'undefined' &&
  typeof Blob !== 'undefined' &&
  typeof URL !== 'undefined' &&
  typeof URL.createObjectURL === 'function' &&
  maplibreWorkerCode
) {
  const sanitized = maplibreWorkerCode.replace(/\n?\/\/# sourceMappingURL=.*$/m, '');
  maplibregl.setWorkerUrl(URL.createObjectURL(new Blob([sanitized], { type: 'text/javascript' })));
}

interface Recorridos360TabProps {
  config: ProjectConfig;
  geojson: ParcelaFeatureCollection | null;
  authToken: string | null;
  onSaveConfig: (patch: Partial<ProjectConfig>) => Promise<void>;
}

const CATEGORIAS: readonly Recorrido360Categoria[] = ['Entorno', 'Predio', 'Accesos'];

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function cleanTitleFromFilename(filename: string): string {
  return (
    filename
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Escena 360°'
  );
}

export function Recorridos360Tab({
  config,
  geojson,
  authToken,
  onSaveConfig,
}: Recorridos360TabProps) {
  const [subTab, setSubTab] = useState<'colecciones' | 'mapa'>('colecciones');

  const [recorridos, setRecorridos] = useState<Recorrido360[]>(
    () => config.contenido_web?.recorridos_360 ?? []
  );
  const [puntosMapa, setPuntosMapa] = useState<PuntoMapa360[]>(
    () => config.contenido_web?.puntos_mapa_360 ?? []
  );

  const [selectedRecId, setSelectedRecId] = useState<string>(
    () => config.contenido_web?.recorridos_360?.[0]?.id ?? ''
  );
  const [selectedEscId, setSelectedEscId] = useState<string>(
    () => config.contenido_web?.recorridos_360?.[0]?.escenas?.[0]?.id ?? ''
  );
  const [selectedPinId, setSelectedPinId] = useState<string>(
    () => config.contenido_web?.puntos_mapa_360?.[0]?.id ?? ''
  );

  // Hotspot placement state
  const [hotspotTargetId, setHotspotTargetId] = useState<string>('');
  const [hotspotLabel, setHotspotLabel] = useState<string>('');
  const [hotspotAimActive, setHotspotAimActive] = useState<boolean>(false);

  // Upload queue progress state
  const [queueProgress, setQueueProgress] = useState<Tour360QueueItemProgress | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadSummary, setUploadSummary] = useState<string | null>(null);
  const [pinUploading, setPinUploading] = useState<boolean>(false);

  // Map placement mode
  const [mapMode, setMapMode] = useState<'create' | 'move'>('create');
  const [isDragOverPins, setIsDragOverPins] = useState<boolean>(false);
  const [quickCoordInput, setQuickCoordInput] = useState<string>('');
  const [quickCoordError, setQuickCoordError] = useState<string | null>(null);

  // Save state
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusIsError, setStatusIsError] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState<boolean>(false);

  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const pinImageInputRef = useRef<HTMLInputElement | null>(null);
  const pinDropInputRef = useRef<HTMLInputElement | null>(null);

  // Sync only when switching project id
  useEffect(() => {
    const nextRec = config.contenido_web?.recorridos_360 ?? [];
    const nextPins = config.contenido_web?.puntos_mapa_360 ?? [];
    setRecorridos(nextRec);
    setPuntosMapa(nextPins);
    setSelectedRecId(nextRec[0]?.id ?? '');
    setSelectedEscId(nextRec[0]?.escenas?.[0]?.id ?? '');
    setSelectedPinId(nextPins[0]?.id ?? '');
    setIsDirty(false);
  }, [config.id]);

  const activeRecorrido = useMemo(
    () => recorridos.find((r) => r.id === selectedRecId) ?? recorridos[0] ?? null,
    [recorridos, selectedRecId]
  );

  const activeEscenas = useMemo(
    () =>
      activeRecorrido
        ? [...(activeRecorrido.escenas ?? [])].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))
        : [],
    [activeRecorrido]
  );

  const activeEscena = useMemo(
    () => activeEscenas.find((e) => e.id === selectedEscId) ?? activeEscenas[0] ?? null,
    [activeEscenas, selectedEscId]
  );

  const otherEscenasInCollection = useMemo(
    () => activeEscenas.filter((e) => e.id !== activeEscena?.id),
    [activeEscenas, activeEscena?.id]
  );

  const activePin = useMemo(
    () => puntosMapa.find((p) => p.id === selectedPinId) ?? puntosMapa[0] ?? null,
    [puntosMapa, selectedPinId]
  );

  useEffect(() => {
    if (otherEscenasInCollection.length > 0 && !otherEscenasInCollection.some((e) => e.id === hotspotTargetId)) {
      setHotspotTargetId(otherEscenasInCollection[0].id);
      setHotspotLabel(`Ir a ${otherEscenasInCollection[0].titulo}`);
    } else if (otherEscenasInCollection.length === 0) {
      setHotspotTargetId('');
    }
  }, [otherEscenasInCollection, hotspotTargetId]);

  const markDirty = () => {
    setIsDirty(true);
    setStatusMsg(null);
    setStatusIsError(false);
  };

  // --- CRUD Colecciones ---
  const handleAddRecorrido = () => {
    const newId = makeId('rec');
    const created: Recorrido360 = {
      id: newId,
      titulo: `Nuevo Recorrido ${recorridos.length + 1}`,
      categoria: 'Predio',
      descripcion: '',
      portada_url: '',
      escenas: [],
    };
    setRecorridos((prev) => [...prev, created]);
    setSelectedRecId(newId);
    setSelectedEscId('');
    setHotspotAimActive(false);
    markDirty();
  };

  const handleUpdateRecorrido = (id: string, patch: Partial<Recorrido360>) => {
    setRecorridos((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    markDirty();
  };

  const handleDeleteRecorrido = (id: string) => {
    const next = recorridos.filter((r) => r.id !== id);
    setRecorridos(next);
    if (selectedRecId === id) {
      setSelectedRecId(next[0]?.id ?? '');
      setSelectedEscId(next[0]?.escenas?.[0]?.id ?? '');
    }
    markDirty();
  };

  // --- Subida en cola optimizada (<canvas> máx 4096x2048 q=0.86) ---
  const handleBatchUploadEscenas = async (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0 || !activeRecorrido) return;
    const files = Array.from(filesList).filter((f) =>
      ['image/jpeg', 'image/webp', 'image/png'].includes(f.type)
    );
    if (files.length === 0) {
      setStatusIsError(true);
      setStatusMsg('Selecciona imágenes válidas (.jpg, .webp o .png).');
      return;
    }

    setIsUploading(true);
    setUploadSummary(null);
    setStatusMsg(null);
    setStatusIsError(false);

    let totalOrig = 0;
    let totalOpt = 0;
    let addedCount = 0;
    const targetRecId = activeRecorrido.id;
    let firstAddedId = '';

    try {
      await uploadTour360Queue(files, authToken, {
        proyectoId: config.id || 1,
        onProgress: (p) => setQueueProgress(p),
        onFileUploaded: (res) => {
          totalOrig += res.originalSize;
          totalOpt += res.optimizedSize;
          addedCount += 1;
          const escId = makeId('esc');
          if (!firstAddedId) firstAddedId = escId;

          setRecorridos((prev) =>
            prev.map((rec) => {
              if (rec.id !== targetRecId) return rec;
              const currentList = rec.escenas ?? [];
              const nextEsc: Tour360Escena = {
                id: escId,
                orden: currentList.length + 1,
                titulo: cleanTitleFromFilename(res.file.name),
                descripcion_escena: '',
                url_360: res.url,
                north_offset: 0,
                hotspots: [],
              };
              return {
                ...rec,
                portada_url: rec.portada_url?.trim() || res.url,
                escenas: [...currentList, nextEsc],
              };
            })
          );
          setIsDirty(true);
        },
      });

      if (firstAddedId) setSelectedEscId(firstAddedId);
      setUploadSummary(
        `${addedCount} escena${addedCount === 1 ? '' : 's'} subida${addedCount === 1 ? '' : 's'} a R2 · ${formatBytesCompact(totalOrig)} → ${formatBytesCompact(totalOpt)} optimizado.`
      );
      setStatusIsError(false);
      setStatusMsg('Recuerda presionar "Guardar Cambios en D1" para publicar las nuevas escenas.');
    } catch (err) {
      setStatusIsError(true);
      setStatusMsg(err instanceof Error ? err.message : 'Error al subir fotografías 360°.');
    } finally {
      setIsUploading(false);
      if (batchInputRef.current) batchInputRef.current.value = '';
    }
  };

  // --- CRUD Escenas ---
  const handleUpdateEscena = (escId: string, patch: Partial<Tour360Escena>) => {
    if (!activeRecorrido) return;
    setRecorridos((prev) =>
      prev.map((r) => {
        if (r.id !== activeRecorrido.id) return r;
        return {
          ...r,
          escenas: (r.escenas ?? []).map((e) => (e.id === escId ? { ...e, ...patch } : e)),
        };
      })
    );
    markDirty();
  };

  const handleMoveEscena = (escId: string, direction: -1 | 1) => {
    if (!activeRecorrido) return;
    const list = [...activeEscenas];
    const idx = list.findIndex((e) => e.id === escId);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) return;
    [list[idx], list[swapIdx]] = [list[swapIdx], list[idx]];
    const reindexed = list.map((e, i) => ({ ...e, orden: i + 1 }));
    handleUpdateRecorrido(activeRecorrido.id, { escenas: reindexed });
  };

  const handleDeleteEscena = (escId: string) => {
    if (!activeRecorrido) return;
    const remaining = activeEscenas
      .filter((e) => e.id !== escId)
      .map((e, i) => ({
        ...e,
        orden: i + 1,
        hotspots: (e.hotspots ?? []).filter((h) => h.target_scene_id !== escId),
      }));
    handleUpdateRecorrido(activeRecorrido.id, {
      escenas: remaining,
      portada_url:
        activeRecorrido.portada_url === activeEscenas.find((e) => e.id === escId)?.url_360
          ? remaining[0]?.url_360 || ''
          : activeRecorrido.portada_url,
    });
    if (selectedEscId === escId) {
      setSelectedEscId(remaining[0]?.id ?? '');
    }
  };

  const handleAddHotspotAt = (yawDeg: number, pitchDeg: number) => {
    if (!activeRecorrido || !activeEscena || !hotspotTargetId) return;
    const targetScene = otherEscenasInCollection.find((e) => e.id === hotspotTargetId);
    const hs: Tour360Hotspot = {
      id: makeId('hs'),
      target_scene_id: hotspotTargetId,
      label: hotspotLabel.trim() || `Ir a ${targetScene?.titulo || 'Escena'}`,
      yaw_deg: yawDeg,
      pitch_deg: pitchDeg,
    };
    handleUpdateEscena(activeEscena.id, {
      hotspots: [...(activeEscena.hotspots ?? []), hs],
    });
    setHotspotAimActive(false);
  };

  const handleDeleteHotspot = (hsId: string) => {
    if (!activeEscena) return;
    handleUpdateEscena(activeEscena.id, {
      hotspots: (activeEscena.hotspots ?? []).filter((h) => h.id !== hsId),
    });
  };

  // --- CRUD Pines Mapa 360° ---
  const handleUpdatePin = (pinId: string, patch: Partial<PuntoMapa360>) => {
    setPuntosMapa((prev) => prev.map((p) => (p.id === pinId ? { ...p, ...patch } : p)));
    markDirty();
  };

  const handleDeletePin = (pinId: string) => {
    const next = puntosMapa.filter((p) => p.id !== pinId);
    setPuntosMapa(next);
    if (selectedPinId === pinId) setSelectedPinId(next[0]?.id ?? '');
    markDirty();
  };

  const getFallbackMapCenter = (): { lat: number; lng: number } => {
    if (
      typeof config.centro_lat === 'number' &&
      Number.isFinite(config.centro_lat) &&
      typeof config.centro_lng === 'number' &&
      Number.isFinite(config.centro_lng)
    ) {
      return { lat: config.centro_lat, lng: config.centro_lng };
    }
    if (geojson?.features?.length) {
      try {
        const [minLng, minLat, maxLng, maxLat] = turfBbox(geojson as unknown as GeoJSON.FeatureCollection);
        if ([minLng, minLat, maxLng, maxLat].every(Number.isFinite)) {
          return {
            lat: Number(((minLat + maxLat) / 2).toFixed(6)),
            lng: Number(((minLng + maxLng) / 2).toFixed(6)),
          };
        }
      } catch {
        // Use fallback below
      }
    }
    return { lat: -34.415, lng: -71.9857 };
  };

  const flyAdminMapTo = (lat: number, lng: number) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 16.5), duration: 700 });
  };

  const handleApplyQuickCoords = () => {
    if (!activePin) return;
    const parsed = parseCoordinatePairInput(quickCoordInput);
    if (!parsed) {
      setQuickCoordError('Formato inválido. Ejemplo: -34.48037, -71.95926');
      return;
    }
    setQuickCoordError(null);
    handleUpdatePin(activePin.id, {
      lat: parsed.lat,
      lng: parsed.lng,
      gps_source: 'manual',
    });
    setQuickCoordInput('');
    flyAdminMapTo(parsed.lat, parsed.lng);
    setStatusIsError(false);
    setStatusMsg(`Coordenadas aplicadas a "${activePin.titulo}" (${parsed.lat}, ${parsed.lng}).`);
  };

  const handleUploadPinStandaloneImage = async (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0 || !activePin) return;
    const file = filesList[0];
    if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type)) {
      setStatusIsError(true);
      setStatusMsg('Selecciona una imagen válida (.jpg, .webp o .png).');
      return;
    }

    setPinUploading(true);
    setStatusMsg(null);
    setStatusIsError(false);
    try {
      // Extraer GPS EXIF o coordenadas del nombre ANTES de redimensionar en <canvas>
      const { detected, cleanTitle } = await detectGpsFromTour360File(file);

      const uploaded = await uploadTour360Queue([file], authToken, {
        proyectoId: config.id || 1,
        onProgress: (p) => setQueueProgress(p),
      });

      if (uploaded[0]?.url) {
        const isGenericTitle = /^Punto 360° #\d+$/.test((activePin.titulo || '').trim());
        const patch: Partial<PuntoMapa360> = {
          url_360: uploaded[0].url,
          recorrido_id: '',
          escena_id: '',
          ...(isGenericTitle && cleanTitle ? { titulo: cleanTitle } : {}),
        };

        if (detected) {
          patch.lat = detected.lat;
          patch.lng = detected.lng;
          patch.gps_source = detected.source;
          if (detected.directionDeg !== undefined) {
            patch.north_offset = detected.directionDeg;
          }
          flyAdminMapTo(detected.lat, detected.lng);
          setStatusIsError(false);
          setStatusMsg(
            detected.source === 'exif'
              ? `📍 Posicionado vía GPS EXIF (${detected.lat}, ${detected.lng}). Guarda los cambios en D1.`
              : `📍 Posicionado vía nombre de archivo (${detected.lat}, ${detected.lng}). Guarda los cambios en D1.`
          );
        } else {
          setStatusIsError(false);
          setStatusMsg(
            'Foto 360° subida a R2 sin GPS detectado. Puedes hacer clic en el mapa o pegar "lat, lng".'
          );
        }

        handleUpdatePin(activePin.id, patch);
      }
    } catch (err) {
      setStatusIsError(true);
      setStatusMsg(err instanceof Error ? err.message : 'Error al subir foto 360° del punto.');
    } finally {
      setPinUploading(false);
      if (pinImageInputRef.current) pinImageInputRef.current.value = '';
    }
  };

  const handleAutoUploadPinFiles = async (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0) return;
    const files = Array.from(filesList).filter((f) =>
      ['image/jpeg', 'image/webp', 'image/png'].includes(f.type)
    );
    if (files.length === 0) {
      setStatusIsError(true);
      setStatusMsg('Selecciona o arrastra imágenes válidas (.jpg, .webp o .png).');
      return;
    }

    setPinUploading(true);
    setStatusMsg(null);
    setStatusIsError(false);

    // Extraer metadatos GPS (EXIF binario -> nombre de archivo) de cada archivo original ANTES de <canvas>
    const metaByFile = new Map<File, { detected: DetectedGpsResult | null; cleanTitle: string }>();
    for (const file of files) {
      metaByFile.set(file, await detectGpsFromTour360File(file));
    }

    const fallbackCenter = getFallbackMapCenter();
    let exifCount = 0;
    let filenameCount = 0;
    let manualCount = 0;
    let lastPinId = '';
    const lastCoordsRef: { value: { lat: number; lng: number } | null } = { value: null };

    try {
      await uploadTour360Queue(files, authToken, {
        proyectoId: config.id || 1,
        onProgress: (p) => setQueueProgress(p),
        onFileUploaded: (res) => {
          const meta = metaByFile.get(res.file);
          const detected = meta?.detected ?? null;
          const cleanTitle = meta?.cleanTitle || cleanTitleFromFilename(res.file.name);
          const pinId = makeId('pin360');
          lastPinId = pinId;

          const lat = detected ? detected.lat : fallbackCenter.lat;
          const lng = detected ? detected.lng : fallbackCenter.lng;
          const gpsSource: PuntoMapa360['gps_source'] = detected ? detected.source : 'manual';

          if (detected?.source === 'exif') exifCount += 1;
          else if (detected?.source === 'filename') filenameCount += 1;
          else manualCount += 1;

          lastCoordsRef.value = { lat, lng };

          setPuntosMapa((prev) => [
            ...prev,
            {
              id: pinId,
              titulo: cleanTitle,
              descripcion: '',
              lat,
              lng,
              north_offset: detected?.directionDeg ?? 0,
              recorrido_id: '',
              escena_id: '',
              url_360: res.url,
              gps_source: gpsSource,
            },
          ]);
          setIsDirty(true);
        },
      });

      if (lastPinId) setSelectedPinId(lastPinId);
      if (lastCoordsRef.value) {
        flyAdminMapTo(lastCoordsRef.value.lat, lastCoordsRef.value.lng);
      }

      const parts: string[] = [];
      if (exifCount > 0) parts.push(`${exifCount} vía GPS EXIF`);
      if (filenameCount > 0) parts.push(`${filenameCount} vía nombre de archivo`);
      if (manualCount > 0) parts.push(`${manualCount} sin GPS (ubicar manualmente)`);

      setStatusIsError(false);
      setStatusMsg(
        `📍 ${files.length} punto${files.length === 1 ? '' : 's'} 360° creado${files.length === 1 ? '' : 's'}: ${parts.join(', ')}. Recuerda guardar en D1.`
      );
    } catch (err) {
      setStatusIsError(true);
      setStatusMsg(err instanceof Error ? err.message : 'Error al subir fotografías 360° al mapa.');
    } finally {
      setPinUploading(false);
      if (pinDropInputRef.current) pinDropInputRef.current.value = '';
    }
  };

  // --- Guardar en D1 ---
  const handleSaveAll = async () => {
    setSaving(true);
    setStatusMsg(null);
    setStatusIsError(false);
    try {
      const mergedContenidoWeb = {
        ...(config.contenido_web ?? {}),
        recorridos_360: recorridos,
        puntos_mapa_360: puntosMapa,
      };
      await onSaveConfig({ contenido_web: mergedContenidoWeb });
      setIsDirty(false);
      setStatusIsError(false);
      setStatusMsg('Recorridos Virtuales 360° y puntos del mapa guardados en D1.');
    } catch (err) {
      setStatusIsError(true);
      setStatusMsg(err instanceof Error ? err.message : 'No se pudo guardar en D1.');
    } finally {
      setSaving(false);
    }
  };

  // --- MapLibre Satelital para colocar Pines 360° ---
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<maplibregl.Map | null>(null);
  const mapMarkersRef = useRef<maplibregl.Marker[]>([]);
  const mapModeRef = useRef(mapMode);
  const selectedPinIdRef = useRef(selectedPinId);
  mapModeRef.current = mapMode;
  selectedPinIdRef.current = selectedPinId;

  useEffect(() => {
    if (subTab !== 'mapa' || !mapContainerRef.current) return;

    const initLng =
      typeof config.centro_lng === 'number' && Number.isFinite(config.centro_lng)
        ? config.centro_lng
        : -71.9857;
    const initLat =
      typeof config.centro_lat === 'number' && Number.isFinite(config.centro_lat)
        ? config.centro_lat
        : -34.415;

    let initialBounds: [[number, number], [number, number]] | null = null;
    if (geojson?.features?.length) {
      try {
        const [minLng, minLat, maxLng, maxLat] = turfBbox(geojson as unknown as GeoJSON.FeatureCollection);
        if ([minLng, minLat, maxLng, maxLat].every(Number.isFinite)) {
          initialBounds = [
            [minLng, minLat],
            [maxLng, maxLat],
          ];
        }
      } catch {
        // Ignore invalid bbox
      }
    }

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      ...(initialBounds
        ? { bounds: initialBounds, fitBoundsOptions: { padding: 36, maxZoom: 17.2 } }
        : { center: [initLng, initLat] as [number, number], zoom: 16 }),
      style: {
        version: 8,
        sources: {
          sat: {
            type: 'raster',
            tiles: [
              'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            maxzoom: 19,
          },
          lots: {
            type: 'geojson',
            data: (geojson as unknown as GeoJSON.FeatureCollection) ?? {
              type: 'FeatureCollection',
              features: [],
            },
          },
        },
        layers: [
          { id: 'sat-layer', type: 'raster', source: 'sat' },
          {
            id: 'lots-fill',
            type: 'fill',
            source: 'lots',
            paint: { 'fill-color': '#34D399', 'fill-opacity': 0.14 },
          },
          {
            id: 'lots-line',
            type: 'line',
            source: 'lots',
            paint: { 'line-color': '#FFFFFF', 'line-width': 1.5, 'line-opacity': 0.85 },
          },
        ],
      },
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'bottom-right');
    map.getCanvas().style.cursor = 'crosshair';

    map.on('click', (e) => {
      const lat = Number(e.lngLat.lat.toFixed(6));
      const lng = Number(e.lngLat.lng.toFixed(6));
      if (mapModeRef.current === 'move' && selectedPinIdRef.current) {
        setPuntosMapa((prev) =>
          prev.map((p) =>
            p.id === selectedPinIdRef.current ? { ...p, lat, lng, gps_source: 'manual' } : p
          )
        );
        setMapMode('create');
        markDirty();
      } else {
        const pinId = makeId('pin360');
        setPuntosMapa((prev) => {
          const nextPin: PuntoMapa360 = {
            id: pinId,
            titulo: `Punto 360° #${prev.length + 1}`,
            descripcion: '',
            lat,
            lng,
            north_offset: 0,
            recorrido_id: recorridos[0]?.id ?? '',
            escena_id: recorridos[0]?.escenas?.[0]?.id ?? '',
            url_360: '',
            gps_source: 'manual',
          };
          return [...prev, nextPin];
        });
        setSelectedPinId(pinId);
        markDirty();
      }
    });

    mapInstanceRef.current = map;

    return () => {
      mapMarkersRef.current.forEach((m) => m.remove());
      mapMarkersRef.current = [];
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [subTab, config.centro_lat, config.centro_lng, geojson]);

  useEffect(() => {
    mapMarkersRef.current.forEach((m) => m.remove());
    mapMarkersRef.current = [];
    const map = mapInstanceRef.current;
    if (!map || subTab !== 'mapa') return;

    const markers: maplibregl.Marker[] = [];
    for (const pin of puntosMapa) {
      const isSelected = pin.id === activePin?.id;
      const el = document.createElement('button');
      el.type = 'button';
      el.title = pin.titulo || 'Punto 360°';
      el.style.cssText = `width:${isSelected ? 36 : 30}px;height:${isSelected ? 36 : 30}px;border-radius:9999px;background:${isSelected ? '#059669' : '#111827'};color:#FFFFFF;border:2px solid #FFFFFF;box-shadow:0 4px 12px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:11px;font-weight:700;`;
      el.textContent = '360°';
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        setSelectedPinId(pin.id);
      });
      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map);
      markers.push(marker);
    }
    mapMarkersRef.current = markers;
  }, [subTab, puntosMapa, activePin?.id]);

  return (
    <div className="space-y-6">
      {/* Header + Save Action */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-white p-4">
        <div className="space-y-1">
          <h2 className="font-display text-base font-bold text-zinc-900">
            Recorridos Virtuales 360° y Pines en el Mapa
          </h2>
          <p className="text-xs text-zinc-600">
            Organiza tus panoramas por colecciones independientes, conecta flechas internas y posiciona puntos 360° sobre el plano satelital. Las imágenes se optimizan automáticamente en el navegador a máximo 4096×2048 px (2:1, calidad 0.86) antes de subir a R2.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSaveAll}
          disabled={saving || isUploading || pinUploading}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-60"
          style={{
            backgroundColor: 'var(--brand-primary, #2D6A4F)',
            color: 'var(--brand-btn-text, #FFFFFF)',
          }}
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="w-4 h-4" aria-hidden="true" />
          )}
          <span>
            {saving ? 'Guardando...' : isDirty ? 'Guardar Cambios en D1 *' : 'Guardar Cambios en D1'}
          </span>
        </button>
      </div>

      {/* Progress / Status feedback */}
      {(isUploading || pinUploading) && queueProgress && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-emerald-950">
            <span className="truncate">
              {queueProgress.phase === 'optimizing'
                ? `Optimizando (${queueProgress.index + 1}/${queueProgress.total}): ${queueProgress.filename}`
                : queueProgress.phase === 'uploading'
                ? `Subiendo a R2 (${queueProgress.index + 1}/${queueProgress.total}): ${queueProgress.filename}`
                : `Completado (${queueProgress.index + 1}/${queueProgress.total})`}
            </span>
            <span className="font-mono-nums tabular-nums shrink-0">{queueProgress.percent}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-emerald-200/70 overflow-hidden">
            <div
              className="h-full bg-[#2D6A4F] transition-all duration-200"
              style={{ width: `${queueProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      {uploadSummary && !isUploading && (
        <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2">
          {uploadSummary}
        </p>
      )}

      {statusMsg && (
        <p
          className={`text-xs font-medium rounded-lg px-3.5 py-2 border ${
            statusIsError
              ? 'text-red-800 bg-red-50 border-red-200'
              : 'text-emerald-800 bg-emerald-50 border-emerald-200'
          }`}
        >
          {statusMsg}
        </p>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-200/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setSubTab('colecciones')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            subTab === 'colecciones' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
          }`}
        >
          <Camera className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Recorridos / Colecciones ({recorridos.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('mapa')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            subTab === 'mapa' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Puntos 360° en el Mapa ({puntosMapa.length})</span>
        </button>
      </div>

      {/* === SUB-TAB 1: COLECCIONES === */}
      {subTab === 'colecciones' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sidebar list of collections */}
          <div className="lg:col-span-4 rounded-xl border border-zinc-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-700">Colecciones</span>
              <button
                type="button"
                onClick={handleAddRecorrido}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#2D6A4F] hover:bg-[#1B4332] rounded-md cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Nuevo Recorrido</span>
              </button>
            </div>

            {recorridos.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500 space-y-2">
                <p>Aún no has creado recorridos virtuales.</p>
                <p>Pulsa «Nuevo Recorrido» para agrupar escenas por Entorno, Predio o Accesos.</p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-200">
                {recorridos.map((rec) => {
                  const selected = rec.id === activeRecorrido?.id;
                  return (
                    <div
                      key={rec.id}
                      onClick={() => {
                        setSelectedRecId(rec.id);
                        setSelectedEscId(rec.escenas?.[0]?.id ?? '');
                        setHotspotAimActive(false);
                      }}
                      className={`p-3.5 cursor-pointer transition-colors flex items-start justify-between gap-2 ${
                        selected ? 'bg-emerald-50' : 'hover:bg-zinc-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-[#2D6A4F]">
                          {rec.categoria || 'Predio'} · {(rec.escenas ?? []).length} escena{(rec.escenas ?? []).length === 1 ? '' : 's'}
                        </p>
                        <p className="font-display text-sm font-semibold text-zinc-900 truncate">
                          {rec.titulo}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteRecorrido(rec.id);
                        }}
                        aria-label={`Eliminar recorrido ${rec.titulo}`}
                        className="p-1.5 text-zinc-400 hover:text-red-600 rounded-md cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Collection Editor */}
          <div className="lg:col-span-8 space-y-6">
            {!activeRecorrido ? (
              <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">
                Crea o selecciona una colección en la columna izquierda para subir sus escenas 360°.
              </div>
            ) : (
              <>
                {/* Collection Metadata */}
                <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Título del Recorrido
                      </label>
                      <input
                        type="text"
                        value={activeRecorrido.titulo}
                        onChange={(e) =>
                          handleUpdateRecorrido(activeRecorrido.id, { titulo: e.target.value })
                        }
                        placeholder="Ej. Acceso y Mirador Costero"
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Categoría
                      </label>
                      <select
                        value={activeRecorrido.categoria}
                        onChange={(e) =>
                          handleUpdateRecorrido(activeRecorrido.id, {
                            categoria: e.target.value as Recorrido360Categoria,
                          })
                        }
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                      >
                        {CATEGORIAS.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Descripción
                    </label>
                    <textarea
                      rows={2}
                      value={activeRecorrido.descripcion}
                      onChange={(e) =>
                        handleUpdateRecorrido(activeRecorrido.id, { descripcion: e.target.value })
                      }
                      placeholder="Describe brevemente lo que el visitante explorará en este recorrido..."
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>

                  {/* Batch uploader */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-200">
                    <p className="text-xs text-zinc-500">
                      Sube una o varias fotos equirectangulares 360° (.jpg / .webp / .png) en cola automática.
                    </p>
                    <input
                      ref={batchInputRef}
                      type="file"
                      accept="image/jpeg,image/webp,image/png"
                      multiple
                      className="hidden"
                      onChange={(e) => handleBatchUploadEscenas(e.target.files)}
                    />
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => batchInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 rounded-lg disabled:opacity-50 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isUploading ? 'Subiendo cola...' : 'Subir Escenas 360° (lote)'}</span>
                    </button>
                  </div>
                </div>

                {/* Scenes list */}
                <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
                  <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-700">
                      Escenas de esta colección ({activeEscenas.length})
                    </span>
                  </div>

                  {activeEscenas.length === 0 ? (
                    <div className="p-6 text-center text-xs text-zinc-500">
                      Sin escenas aún. Usa «Subir Escenas 360° (lote)» para cargar fotografías panorámicas a R2.
                    </div>
                  ) : (
                    <div className="divide-y divide-zinc-200">
                      {activeEscenas.map((esc, idx) => {
                        const isSelected = esc.id === activeEscena?.id;
                        const isCover = activeRecorrido.portada_url === esc.url_360;
                        return (
                          <div
                            key={esc.id}
                            onClick={() => {
                              setSelectedEscId(esc.id);
                              setHotspotAimActive(false);
                            }}
                            className={`p-3.5 flex items-center gap-3 cursor-pointer transition-colors ${
                              isSelected ? 'bg-emerald-50/70' : 'hover:bg-zinc-50'
                            }`}
                          >
                            <img
                              src={esc.url_360}
                              alt={esc.titulo}
                              className="w-20 h-10 object-cover rounded-md border border-zinc-200 shrink-0 bg-zinc-900"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-zinc-900 truncate">
                                {idx + 1}. {esc.titulo}
                              </p>
                              <p className="text-[11px] text-zinc-500 truncate">
                                Norte: {esc.north_offset ?? 0}° · {(esc.hotspots ?? []).length} flecha{(esc.hotspots ?? []).length === 1 ? '' : 's'}
                                {isCover ? ' · Portada' : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveEscena(esc.id, -1);
                                }}
                                aria-label="Subir escena"
                                className="p-1.5 text-zinc-500 hover:text-zinc-900 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === activeEscenas.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMoveEscena(esc.id, 1);
                                }}
                                aria-label="Bajar escena"
                                className="p-1.5 text-zinc-500 hover:text-zinc-900 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUpdateRecorrido(activeRecorrido.id, { portada_url: esc.url_360 });
                                }}
                                title="Usar como portada del recorrido"
                                className={`p-1.5 rounded-md cursor-pointer ${
                                  isCover ? 'text-emerald-700' : 'text-zinc-400 hover:text-zinc-900'
                                }`}
                              >
                                <ImageIcon className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteEscena(esc.id);
                                }}
                                aria-label="Eliminar escena"
                                className="p-1.5 text-zinc-400 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Selected Scene Inspector & Hotspot Editor */}
                {activeEscena && (
                  <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-zinc-900">
                        Editar Escena y Conectar Flechas Internas
                      </h3>
                      <span className="text-[11px] font-mono-nums text-zinc-500">
                        ID: {activeEscena.id}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-zinc-700 mb-1">
                          Nombre de la escena
                        </label>
                        <input
                          type="text"
                          value={activeEscena.titulo}
                          onChange={(e) =>
                            handleUpdateEscena(activeEscena.id, { titulo: e.target.value })
                          }
                          className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 mb-1 inline-flex items-center gap-1">
                          <Compass className="w-3.5 h-3.5 text-zinc-500" />
                          <span>Offset Norte (°)</span>
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={359}
                          value={activeEscena.north_offset ?? 0}
                          onChange={(e) =>
                            handleUpdateEscena(activeEscena.id, {
                              north_offset: Math.max(0, Math.min(359, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-full px-3 py-2 text-sm font-mono-nums border border-zinc-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Descripción de la escena
                      </label>
                      <input
                        type="text"
                        value={activeEscena.descripcion_escena}
                        onChange={(e) =>
                          handleUpdateEscena(activeEscena.id, {
                            descripcion_escena: e.target.value,
                          })
                        }
                        placeholder="Ej. Vista panorámica mirando hacia la costa poniente"
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>

                    {/* Preview 360° with hotspot aim */}
                    <div className="space-y-2.5 pt-2 border-t border-zinc-200">
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="flex-1 min-w-[160px]">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                            Escena destino (misma colección)
                          </label>
                          <select
                            value={hotspotTargetId}
                            onChange={(e) => {
                              setHotspotTargetId(e.target.value);
                              const target = otherEscenasInCollection.find((o) => o.id === e.target.value);
                              if (target) setHotspotLabel(`Ir a ${target.titulo}`);
                            }}
                            disabled={otherEscenasInCollection.length === 0}
                            className="w-full px-2.5 py-2 text-xs border border-zinc-300 rounded-lg bg-white disabled:opacity-50"
                          >
                            {otherEscenasInCollection.length === 0 ? (
                              <option value="">Agrega otra escena para conectar</option>
                            ) : (
                              otherEscenasInCollection.map((esc) => (
                                <option key={esc.id} value={esc.id}>
                                  {esc.titulo}
                                </option>
                              ))
                            )}
                          </select>
                        </div>

                        <div className="flex-1 min-w-[160px]">
                          <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                            Etiqueta de la flecha
                          </label>
                          <input
                            type="text"
                            value={hotspotLabel}
                            onChange={(e) => setHotspotLabel(e.target.value)}
                            disabled={otherEscenasInCollection.length === 0}
                            placeholder="Ej. Avanzar al mirador"
                            className="w-full px-2.5 py-2 text-xs border border-zinc-300 rounded-lg disabled:opacity-50"
                          />
                        </div>

                        <button
                          type="button"
                          disabled={!hotspotTargetId}
                          onClick={() => setHotspotAimActive((prev) => !prev)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-40 ${
                            hotspotAimActive
                              ? 'bg-amber-500 text-stone-950 border-amber-600'
                              : 'bg-zinc-900 text-white border-zinc-900 hover:bg-zinc-800'
                          }`}
                        >
                          <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{hotspotAimActive ? 'Cancelar colocación' : 'Colocar flecha en visor'}</span>
                        </button>
                      </div>

                      <div className="h-[320px] w-full rounded-xl overflow-hidden border border-zinc-300 bg-stone-950">
                        <Tour360Viewer
                          tituloColeccion={activeRecorrido.titulo}
                          escenas={[activeEscena]}
                          initialEscenaId={activeEscena.id}
                          embedded
                          showRadar={false}
                          aimMode={hotspotAimActive}
                          onAimClick={handleAddHotspotAt}
                        />
                      </div>

                      {(activeEscena.hotspots ?? []).length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <p className="text-[11px] font-semibold text-zinc-600">
                            Flechas activas en esta escena ({(activeEscena.hotspots ?? []).length})
                          </p>
                          <div className="space-y-1.5">
                            {(activeEscena.hotspots ?? []).map((hs) => {
                              const target = activeEscenas.find((e) => e.id === hs.target_scene_id);
                              return (
                                <div
                                  key={hs.id}
                                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-zinc-200 bg-zinc-50 text-xs"
                                >
                                  <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                                    <ArrowRight className="w-3.5 h-3.5 text-[#2D6A4F] shrink-0" />
                                    <strong className="truncate">{hs.label}</strong>
                                    <span className="text-zinc-500 truncate">
                                      → {target?.titulo || hs.target_scene_id}
                                    </span>
                                    <span className="text-[11px] font-mono-nums text-zinc-400">
                                      ({hs.yaw_deg}°, {hs.pitch_deg}°)
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteHotspot(hs.id)}
                                    aria-label="Eliminar flecha"
                                    className="text-zinc-400 hover:text-red-600 cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* === SUB-TAB 2: PUNTOS 360° EN EL MAPA === */}
      {subTab === 'mapa' && (
        <div className="space-y-4">
          {/* Dropzone inteligente: autoposiciona vía GPS EXIF o nombre de archivo antes de <canvas> */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOverPins(true);
            }}
            onDragLeave={() => setIsDragOverPins(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOverPins(false);
              void handleAutoUploadPinFiles(e.dataTransfer.files);
            }}
            className={`rounded-xl border border-dashed p-4 transition-colors flex flex-wrap items-center justify-between gap-3 ${
              isDragOverPins
                ? 'border-emerald-600 bg-emerald-50/80'
                : 'border-zinc-300 bg-white'
            }`}
          >
            <div className="space-y-0.5 min-w-[220px] flex-1">
              <p className="text-xs font-semibold text-zinc-900">
                Subir fotos 360° con autoposición GPS (EXIF o nombre de archivo)
              </p>
              <p className="text-[11px] text-zinc-500">
                Arrastra una o varias fotos aquí antes de comprimir. Detectamos GPS EXIF y, si fue editada en Photoshop, coordenadas en el nombre (ej. <span className="font-mono-nums">Mirador_-34.48037,-71.95926.jpg</span>).
              </p>
            </div>
            <input
              ref={pinDropInputRef}
              type="file"
              accept="image/jpeg,image/webp,image/png"
              multiple
              className="hidden"
              onChange={(e) => void handleAutoUploadPinFiles(e.target.files)}
            />
            <button
              type="button"
              disabled={pinUploading}
              onClick={() => pinDropInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-zinc-900 hover:bg-zinc-800 rounded-lg disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{pinUploading ? 'Procesando fotos...' : 'Seleccionar fotos 360°'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="text-zinc-600 font-medium">
                {mapMode === 'move' && activePin
                  ? `Haz clic en el mapa para mover "${activePin.titulo}"`
                  : 'Haz clic en cualquier lugar del mapa satelital para colocar un nuevo punto 360°.'}
              </p>
              {activePin && (
                <button
                  type="button"
                  onClick={() => setMapMode((prev) => (prev === 'move' ? 'create' : 'move'))}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                    mapMode === 'move'
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-50'
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>{mapMode === 'move' ? 'Cancelar movimiento' : 'Reposicionar pin seleccionado'}</span>
                </button>
              )}
            </div>
            <div className="h-[440px] w-full rounded-xl overflow-hidden border border-zinc-300 bg-stone-200">
              <div ref={mapContainerRef} className="w-full h-full" />
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
              <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-700">
                  Pines colocados ({puntosMapa.length})
                </span>
              </div>
              {puntosMapa.length === 0 ? (
                <div className="p-5 text-center text-xs text-zinc-500">
                  Sube fotos 360° arriba o haz clic en el mapa satelital para añadir tu primer pin.
                </div>
              ) : (
                <div className="divide-y divide-zinc-200 max-h-52 overflow-y-auto">
                  {puntosMapa.map((pin) => {
                    const selected = pin.id === activePin?.id;
                    return (
                      <div
                        key={pin.id}
                        onClick={() => {
                          setSelectedPinId(pin.id);
                          setQuickCoordError(null);
                          flyAdminMapTo(pin.lat, pin.lng);
                        }}
                        className={`px-4 py-2.5 flex items-center justify-between gap-2 cursor-pointer text-xs ${
                          selected ? 'bg-emerald-50 font-semibold text-zinc-900' : 'hover:bg-zinc-50 text-zinc-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="truncate block">{pin.titulo}</span>
                          {pin.gps_source === 'exif' && (
                            <span className="text-[10px] font-medium text-emerald-700 block">
                              📍 Posicionado vía GPS EXIF
                            </span>
                          )}
                          {pin.gps_source === 'filename' && (
                            <span className="text-[10px] font-medium text-sky-700 block">
                              📍 Posicionado vía nombre de archivo
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeletePin(pin.id);
                          }}
                          aria-label={`Eliminar pin ${pin.titulo}`}
                          className="text-zinc-400 hover:text-red-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {activePin && (
              <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-zinc-900">
                    Configuración del Pin 360°
                  </h3>
                  {activePin.gps_source === 'exif' && (
                    <span className="text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-0.5">
                      📍 Posicionado vía GPS EXIF
                    </span>
                  )}
                  {activePin.gps_source === 'filename' && (
                    <span className="text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-md px-2 py-0.5">
                      📍 Posicionado vía nombre de archivo
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Título</label>
                  <input
                    type="text"
                    value={activePin.titulo}
                    onChange={(e) => handleUpdatePin(activePin.id, { titulo: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Descripción</label>
                  <input
                    type="text"
                    value={activePin.descripcion ?? ''}
                    onChange={(e) => handleUpdatePin(activePin.id, { descripcion: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                  />
                </div>

                {/* Pegado rápido de par "lat, lng" */}
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-zinc-600">
                    Pegar coordenadas juntas (lat, lng)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={quickCoordInput}
                      onChange={(e) => {
                        setQuickCoordInput(e.target.value);
                        if (quickCoordError) setQuickCoordError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyQuickCoords();
                        }
                      }}
                      placeholder="-34.48037, -71.95926"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono-nums border border-zinc-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleApplyQuickCoords}
                      className="px-3 py-1.5 text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg cursor-pointer shrink-0"
                    >
                      Aplicar
                    </button>
                  </div>
                  {quickCoordError && (
                    <p className="text-[11px] text-red-700">{quickCoordError}</p>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">Lat</label>
                    <input
                      type="number"
                      step="0.000001"
                      value={activePin.lat}
                      onChange={(e) =>
                        handleUpdatePin(activePin.id, {
                          lat: Number(e.target.value) || 0,
                          gps_source: 'manual',
                        })
                      }
                      className="w-full px-2 py-1.5 text-xs font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">Lng</label>
                    <input
                      type="number"
                      step="0.000001"
                      value={activePin.lng}
                      onChange={(e) =>
                        handleUpdatePin(activePin.id, {
                          lng: Number(e.target.value) || 0,
                          gps_source: 'manual',
                        })
                      }
                      className="w-full px-2 py-1.5 text-xs font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">Norte (°)</label>
                    <input
                      type="number"
                      min={0}
                      max={359}
                      value={activePin.north_offset ?? 0}
                      onChange={(e) =>
                        handleUpdatePin(activePin.id, {
                          north_offset: Math.max(0, Math.min(359, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-full px-2 py-1.5 text-xs font-mono-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-zinc-200 space-y-2.5">
                  <label className="block text-xs font-medium text-zinc-700">
                    Vincular a un recorrido existente
                  </label>
                  <select
                    value={activePin.recorrido_id ?? ''}
                    onChange={(e) => {
                      const rec = recorridos.find((r) => r.id === e.target.value);
                      handleUpdatePin(activePin.id, {
                        recorrido_id: e.target.value,
                        escena_id: rec?.escenas?.[0]?.id ?? '',
                      });
                    }}
                    className="w-full px-2.5 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                  >
                    <option value="">— Sin vínculo (usar foto propia) —</option>
                    {recorridos.map((rec) => (
                      <option key={rec.id} value={rec.id}>
                        {rec.titulo} ({rec.categoria})
                      </option>
                    ))}
                  </select>

                  {activePin.recorrido_id && (() => {
                    const rec = recorridos.find((r) => r.id === activePin.recorrido_id);
                    const scenes = rec?.escenas ?? [];
                    return (
                      <select
                        value={activePin.escena_id ?? ''}
                        onChange={(e) =>
                          handleUpdatePin(activePin.id, { escena_id: e.target.value })
                        }
                        className="w-full px-2.5 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                      >
                        {scenes.length === 0 ? (
                          <option value="">Este recorrido aún no tiene escenas</option>
                        ) : (
                          scenes.map((esc) => (
                            <option key={esc.id} value={esc.id}>
                              {esc.titulo}
                            </option>
                          ))
                        )}
                      </select>
                    );
                  })()}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-zinc-500">
                      {activePin.url_360 ? 'Foto independiente cargada' : 'O sube una foto 360° propia'}
                    </span>
                    <input
                      ref={pinImageInputRef}
                      type="file"
                      accept="image/jpeg,image/webp,image/png"
                      className="hidden"
                      onChange={(e) => handleUploadPinStandaloneImage(e.target.files)}
                    />
                    <button
                      type="button"
                      disabled={pinUploading}
                      onClick={() => pinImageInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 rounded-md cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{pinUploading ? 'Subiendo...' : 'Subir foto 360°'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
