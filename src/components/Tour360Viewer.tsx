import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowRight,
  Compass,
  Maximize2,
  Minimize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { PuntoMapa360, Tour360Escena } from '../types/parcela';

export interface Tour360ViewerProps {
  /** Título superior del recorrido / parcela */
  tituloColeccion: string;
  /** Escenas exclusivas de esta colección */
  escenas: Tour360Escena[];
  /** ID de la escena inicial */
  initialEscenaId?: string;
  /** Callback opcional al cerrar (modo modal) */
  onClose?: () => void;
  /** Callback opcional cuando cambia la escena activa */
  onEscenaChange?: (escenaId: string) => void;
  /** Modo compacto incrustado (ej. dentro de la tarjeta de una parcela) */
  embedded?: boolean;
  /** Callback para abrir en pantalla completa desde modo incrustado */
  onRequestExpand?: () => void;
  /** Puntos 360° del mapa satelital para dibujar el Mini-Mapa Radar georreferenciado */
  mapPins?: PuntoMapa360[];
  /** Pin activo en el mapa si se abrió desde el mapa satelital */
  activePinId?: string;
  /** Callback al seleccionar otro pin desde el Mini-Mapa Radar */
  onSelectMapPin?: (pin: PuntoMapa360) => void;
  /** Modo editor: al hacer clic (sin arrastrar) devuelve las coordenadas yaw/pitch para colocar un hotspot */
  aimMode?: boolean;
  onAimClick?: (yawDeg: number, pitchDeg: number) => void;
  /** Permitir mostrar/ocultar el radar minimapa */
  showRadar?: boolean;
}

const DEFAULT_FOV = 75;
const MIN_FOV = 38;
const MAX_FOV = 98;

function getCardinalLabel(headingDeg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  const normalized = ((headingDeg % 360) + 360) % 360;
  return dirs[Math.round(normalized / 45) % 8];
}

function yawPitchToVector3(yawDeg: number, pitchDeg: number, radius = 490): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(90 - pitchDeg);
  const theta = THREE.MathUtils.degToRad(yawDeg);
  return new THREE.Vector3(
    radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

function vector3ToYawPitch(vec: THREE.Vector3): { yawDeg: number; pitchDeg: number } {
  const norm = vec.clone().normalize();
  const pitchDeg = Math.round(90 - THREE.MathUtils.radToDeg(Math.acos(Math.max(-1, Math.min(1, norm.y)))));
  const yawDeg = Math.round(((THREE.MathUtils.radToDeg(Math.atan2(norm.z, norm.x)) % 360) + 360) % 360);
  return { yawDeg, pitchDeg };
}

interface ProjectedHotspot {
  id: string;
  label: string;
  targetSceneId: string;
  x: number;
  y: number;
  visible: boolean;
}

export function Tour360Viewer({
  tituloColeccion,
  escenas,
  initialEscenaId,
  onClose,
  onEscenaChange,
  embedded = false,
  onRequestExpand,
  mapPins,
  activePinId,
  onSelectMapPin,
  aimMode = false,
  onAimClick,
  showRadar = true,
}: Tour360ViewerProps) {
  const sortedEscenas = useMemo(
    () => [...escenas].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0)),
    [escenas]
  );

  const [activeId, setActiveId] = useState<string>(() => {
    if (initialEscenaId && sortedEscenas.some((e) => e.id === initialEscenaId)) {
      return initialEscenaId;
    }
    return sortedEscenas[0]?.id ?? '';
  });

  useEffect(() => {
    if (initialEscenaId && sortedEscenas.some((e) => e.id === initialEscenaId)) {
      setActiveId(initialEscenaId);
    } else if (!sortedEscenas.some((e) => e.id === activeId)) {
      setActiveId(sortedEscenas[0]?.id ?? '');
    }
  }, [initialEscenaId, sortedEscenas, activeId]);

  const activeEscena = useMemo(
    () => sortedEscenas.find((e) => e.id === activeId) ?? sortedEscenas[0] ?? null,
    [sortedEscenas, activeId]
  );

  const rootRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [headingDeg, setHeadingDeg] = useState<number>(0);
  const [fovDisplay, setFovDisplay] = useState<number>(DEFAULT_FOV);
  const [isLoadingTex, setIsLoadingTex] = useState<boolean>(true);
  const [texError, setTexError] = useState<string | null>(null);
  const [webglFallback, setWebglFallback] = useState<boolean>(false);
  const [isExpandedFs, setIsExpandedFs] = useState<boolean>(false);
  const [projectedHotspots, setProjectedHotspots] = useState<ProjectedHotspot[]>([]);
  const [radarCollapsed, setRadarCollapsed] = useState<boolean>(embedded);

  // Estado mutable de cámara (evita re-renders por frame)
  const camStateRef = useRef({
    lon: 0,
    lat: 0,
    targetLon: 0,
    targetLat: 0,
    fov: DEFAULT_FOV,
    targetFov: DEFAULT_FOV,
    isDragging: false,
    pointerDownX: 0,
    pointerDownY: 0,
    lastX: 0,
    lastY: 0,
    movedDist: 0,
    pinchDist: 0,
  });

  const activeHotspotsRef = useRef(activeEscena?.hotspots ?? []);
  const northOffsetRef = useRef(Number(activeEscena?.north_offset ?? 0));
  const aimModeRef = useRef(aimMode);
  const onAimClickRef = useRef(onAimClick);

  useEffect(() => {
    activeHotspotsRef.current = activeEscena?.hotspots ?? [];
    northOffsetRef.current = Number(activeEscena?.north_offset ?? 0);
  }, [activeEscena]);

  useEffect(() => {
    aimModeRef.current = aimMode;
    onAimClickRef.current = onAimClick;
  }, [aimMode, onAimClick]);

  // References to Three objects so scene changes only swap texture
  const meshMaterialRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const textureLoaderRef = useRef<THREE.TextureLoader | null>(null);
  const currentTextureRef = useRef<THREE.Texture | null>(null);

  // Keyboard Escape close + sync fullscreen state
  useEffect(() => {
    if (!onClose || embedded) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) onClose();
    };
    const handleFsChange = () => {
      setIsExpandedFs(Boolean(document.fullscreenElement && document.fullscreenElement === rootRef.current));
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('fullscreenchange', handleFsChange);
    };
  }, [onClose, embedded]);

  const handleToggleFullscreen = async () => {
    const el = rootRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsExpandedFs(false);
      } else if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
        setIsExpandedFs(true);
      } else {
        setIsExpandedFs((prev) => !prev);
      }
    } catch {
      setIsExpandedFs((prev) => !prev);
    }
  };

  // Inicializar escena Three.js
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFallback(true);
      setIsLoadingTex(false);
      return;
    }

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(DEFAULT_FOV, width / height, 1, 1100);
    const geometry = new THREE.SphereGeometry(500, 64, 40);
    geometry.scale(-1, 1, 1);

    const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
    meshMaterialRef.current = material;
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    textureLoaderRef.current = loader;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFallback(true);
    };
    const handleContextRestored = () => {
      setWebglFallback(false);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Interacción pointer / rueda / touch pinch
    const onPointerDown = (e: PointerEvent) => {
      const s = camStateRef.current;
      s.isDragging = true;
      s.pointerDownX = e.clientX;
      s.pointerDownY = e.clientY;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      s.movedDist = 0;
      canvas.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const s = camStateRef.current;
      if (!s.isDragging) return;
      const dx = e.clientX - s.lastX;
      const dy = e.clientY - s.lastY;
      s.lastX = e.clientX;
      s.lastY = e.clientY;
      s.movedDist += Math.hypot(dx, dy);
      const sensitivity = s.fov / 480;
      s.targetLon -= dx * sensitivity;
      s.targetLat = Math.max(-82, Math.min(82, s.targetLat + dy * sensitivity));
    };

    const onPointerUp = (e: PointerEvent) => {
      const s = camStateRef.current;
      s.isDragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      if (aimModeRef.current && onAimClickRef.current && s.movedDist < 6) {
        const rect = canvas.getBoundingClientRect();
        const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
        const hits = raycaster.intersectObject(mesh);
        if (hits[0]?.point) {
          const { yawDeg, pitchDeg } = vector3ToYawPitch(hits[0].point);
          onAimClickRef.current(yawDeg, pitchDeg);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = camStateRef.current;
      s.targetFov = Math.max(MIN_FOV, Math.min(MAX_FOV, s.targetFov + e.deltaY * 0.05));
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        camStateRef.current.pinchDist = Math.hypot(dx, dy);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && camStateRef.current.pinchDist > 0) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const delta = camStateRef.current.pinchDist - dist;
        camStateRef.current.pinchDist = dist;
        camStateRef.current.targetFov = Math.max(
          MIN_FOV,
          Math.min(MAX_FOV, camStateRef.current.targetFov + delta * 0.14)
        );
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchmove', onTouchMove, { passive: true });

    let rafId = 0;
    let lastUiUpdate = 0;
    const lookTarget = new THREE.Vector3();
    const projVec = new THREE.Vector3();
    const camDir = new THREE.Vector3();

    const animate = (ts: number) => {
      rafId = requestAnimationFrame(animate);
      const s = camStateRef.current;

      s.lon += (s.targetLon - s.lon) * 0.14;
      s.lat += (s.targetLat - s.lat) * 0.14;
      s.fov += (s.targetFov - s.fov) * 0.16;

      if (Math.abs(camera.fov - s.fov) > 0.02) {
        camera.fov = s.fov;
        camera.updateProjectionMatrix();
      }

      const phi = THREE.MathUtils.degToRad(90 - s.lat);
      const theta = THREE.MathUtils.degToRad(s.lon);
      lookTarget.set(
        500 * Math.sin(phi) * Math.cos(theta),
        500 * Math.cos(phi),
        500 * Math.sin(phi) * Math.sin(theta)
      );
      camera.lookAt(lookTarget);
      renderer.render(scene, camera);

      if (ts - lastUiUpdate > 32) {
        lastUiUpdate = ts;
        const normalizedHeading = Math.round(((s.lon + northOffsetRef.current) % 360 + 360) % 360);
        setHeadingDeg(normalizedHeading);
        setFovDisplay(Math.round(s.fov));

        const hsList = activeHotspotsRef.current;
        if (hsList.length > 0) {
          const w = container.clientWidth;
          const h = container.clientHeight;
          camera.getWorldDirection(camDir);
          const nextProjected: ProjectedHotspot[] = hsList.map((hs) => {
            const worldPos = yawPitchToVector3(hs.yaw_deg, hs.pitch_deg, 490);
            const inFront = worldPos.clone().normalize().dot(camDir) > 0.15;
            projVec.copy(worldPos).project(camera);
            const x = (projVec.x * 0.5 + 0.5) * w;
            const y = (-projVec.y * 0.5 + 0.5) * h;
            const visible = inFront && x > -40 && x < w + 40 && y > -40 && y < h + 40;
            return {
              id: hs.id,
              label: hs.label,
              targetSceneId: hs.target_scene_id,
              x,
              y,
              visible,
            };
          });
          setProjectedHotspots(nextProjected);
        } else {
          setProjectedHotspots((prev) => (prev.length === 0 ? prev : []));
        }
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      if (currentTextureRef.current) {
        currentTextureRef.current.dispose();
        currentTextureRef.current = null;
      }
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      meshMaterialRef.current = null;
      textureLoaderRef.current = null;
    };
  }, []);

  // Cargar textura cuando cambia la escena activa
  useEffect(() => {
    const url = activeEscena?.url_360;
    const loader = textureLoaderRef.current;
    const material = meshMaterialRef.current;
    if (!url) {
      setIsLoadingTex(false);
      setTexError('Esta escena no tiene fotografía 360° asignada.');
      return;
    }

    setIsLoadingTex(true);
    setTexError(null);

    if (webglFallback || !loader || !material) {
      setIsLoadingTex(false);
      return;
    }

    let cancelled = false;
    loader.load(
      url,
      (texture) => {
        if (cancelled) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        if (currentTextureRef.current) {
          currentTextureRef.current.dispose();
        }
        currentTextureRef.current = texture;
        material.map = texture;
        material.needsUpdate = true;
        setIsLoadingTex(false);
      },
      undefined,
      () => {
        if (!cancelled) {
          setIsLoadingTex(false);
          setTexError('No se pudo cargar la textura panorámica 360°.');
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, [activeEscena?.url_360, webglFallback]);

  const handleSelectEscena = (id: string) => {
    setActiveId(id);
    onEscenaChange?.(id);
    camStateRef.current.targetLat = 0;
  };

  const handleZoom = (deltaFov: number) => {
    camStateRef.current.targetFov = Math.max(
      MIN_FOV,
      Math.min(MAX_FOV, camStateRef.current.targetFov + deltaFov)
    );
  };

  const handleResetView = () => {
    camStateRef.current.targetLon = 0;
    camStateRef.current.targetLat = 0;
    camStateRef.current.targetFov = DEFAULT_FOV;
  };

  // Coordenadas relativas para el Mini-Mapa Radar
  const radarNodes = useMemo(() => {
    if (mapPins && mapPins.length > 0) {
      const activePin = mapPins.find((p) => p.id === activePinId) ?? mapPins[0];
      const lat0 = activePin.lat;
      const lng0 = activePin.lng;
      const cosLat = Math.cos((lat0 * Math.PI) / 180) || 1;
      const rawOffsets = mapPins.map((pin) => ({
        pin,
        dx: (pin.lng - lng0) * cosLat * 111320,
        dy: (pin.lat - lat0) * 111320,
      }));
      const maxDist = Math.max(40, ...rawOffsets.map((o) => Math.hypot(o.dx, o.dy)));
      return {
        mode: 'geo' as const,
        items: rawOffsets.map((o) => ({
          id: o.pin.id,
          label: o.pin.titulo,
          active: o.pin.id === activePin.id,
          xPct: 50 + (o.dx / maxDist) * 38,
          yPct: 50 - (o.dy / maxDist) * 38,
          pin: o.pin,
        })),
      };
    }

    const total = sortedEscenas.length;
    if (total === 0) return { mode: 'tour' as const, items: [] };
    return {
      mode: 'tour' as const,
      items: sortedEscenas.map((esc, idx) => {
        if (total === 1) {
          return { id: esc.id, label: esc.titulo, active: true, xPct: 50, yPct: 50, escenaId: esc.id };
        }
        const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
        return {
          id: esc.id,
          label: esc.titulo,
          active: esc.id === activeEscena?.id,
          xPct: 50 + Math.cos(angle) * 30,
          yPct: 50 + Math.sin(angle) * 30,
          escenaId: esc.id,
        };
      }),
    };
  }, [mapPins, activePinId, sortedEscenas, activeEscena?.id]);

  const activeRadarNode = radarNodes.items.find((n) => n.active) ?? { xPct: 50, yPct: 50 };
  const coneHalfAngle = Math.max(18, Math.min(52, fovDisplay * 0.5));
  const coneLength = 34;
  const rad1 = ((headingDeg - coneHalfAngle - 90) * Math.PI) / 180;
  const rad2 = ((headingDeg + coneHalfAngle - 90) * Math.PI) / 180;
  const cx = activeRadarNode.xPct;
  const cy = activeRadarNode.yPct;
  const p1x = cx + Math.cos(rad1) * coneLength;
  const p1y = cy + Math.sin(rad1) * coneLength;
  const p2x = cx + Math.cos(rad2) * coneLength;
  const p2y = cy + Math.sin(rad2) * coneLength;
  const conePath = `M ${cx} ${cy} L ${p1x} ${p1y} A ${coneLength} ${coneLength} 0 0 1 ${p2x} ${p2y} Z`;

  const wrapperClass = embedded
    ? 'relative w-full h-full min-h-[210px] rounded-xl overflow-hidden bg-stone-950 select-none'
    : 'relative w-full h-full flex flex-col bg-stone-950 text-white select-none overflow-hidden';

  return (
    <div
      ref={rootRef}
      className={`${wrapperClass} ${isExpandedFs && !embedded ? 'fixed inset-0 z-[2200] rounded-none' : ''}`}
    >
      {/* Cabecera superior (solo fuera de modo incrustado) */}
      {!embedded && (
        <div className="relative z-20 shrink-0 px-4 sm:px-5 py-3 bg-stone-950/90 backdrop-blur-md border-b border-white/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-white/60 truncate">
              {tituloColeccion}
            </p>
            <h3 className="font-display text-sm sm:text-base font-semibold text-white truncate">
              {activeEscena?.titulo || 'Vista Panorámica 360°'}
            </h3>
            {activeEscena?.descripcion_escena && (
              <p className="text-xs text-white/70 truncate mt-0.5">
                {activeEscena.descripcion_escena}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isExpandedFs ? 'Salir de pantalla completa' : 'Pantalla completa'}
              onMouseDown={(e) => e.stopPropagation()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 rounded-lg border border-white/10 transition-colors cursor-pointer"
            >
              {isExpandedFs ? (
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{isExpandedFs ? 'Salir' : 'Pantalla completa'}</span>
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/15 hover:bg-white/25 rounded-lg border border-white/15 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>Cerrar</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Viewport WebGL 360° */}
      <div
        className={`relative flex-1 w-full overflow-hidden ${
          aimMode ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        {webglFallback ? (
          <img
            src={activeEscena?.url_360 || ''}
            alt={activeEscena?.titulo || tituloColeccion}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <div ref={containerRef} className="w-full h-full touch-none" />
        )}

        {/* Loading overlay */}
        {isLoadingTex && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-stone-950/60 backdrop-blur-xs pointer-events-none">
            <div className="px-4 py-2 rounded-lg bg-black/70 border border-white/10 text-xs text-white/90">
              Cargando escena 360°...
            </div>
          </div>
        )}

        {texError && !isLoadingTex && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-stone-950/80 px-6 text-center">
            <p className="text-xs text-white/80 max-w-sm">{texError}</p>
          </div>
        )}

        {/* Hotspots 3D proyectados */}
        {!aimMode &&
          projectedHotspots.map((hs) => {
            if (!hs.visible) return null;
            return (
              <button
                key={hs.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSelectEscena(hs.targetSceneId);
                }}
                style={{
                  transform: `translate(-50%, -50%) translate3d(${hs.x}px, ${hs.y}px, 0)`,
                }}
                className="absolute top-0 left-0 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-sm text-white text-xs font-medium border border-white/30 shadow-lg transition-opacity cursor-pointer whitespace-nowrap"
              >
                <ArrowRight className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>{hs.label}</span>
              </button>
            );
          })}

        {/* Indicador de modo colocación de hotspot en Admin */}
        {aimMode && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-lg bg-amber-500/95 text-stone-950 text-xs font-semibold shadow-md pointer-events-none whitespace-nowrap">
            Haz clic en la dirección exacta para colocar la flecha de conexión
          </div>
        )}

        {/* Brújula sincronizada */}
        <div className="absolute top-3 left-3 z-20 inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-black/55 backdrop-blur-sm border border-white/15 text-white text-xs font-mono-nums tabular-nums pointer-events-none">
          <Compass
            className="w-3.5 h-3.5 text-emerald-400 shrink-0 transition-transform duration-75"
            style={{ transform: `rotate(${-headingDeg}deg)` }}
            aria-hidden="true"
          />
          <span>
            {headingDeg}° {getCardinalLabel(headingDeg)}
          </span>
        </div>

        {/* Botón expandir en modo incrustado */}
        {embedded && onRequestExpand && (
          <button
            type="button"
            onClick={onRequestExpand}
            title="Abrir visor 360° en pantalla completa"
            className="absolute top-3 right-3 z-20 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/60 hover:bg-black/80 backdrop-blur-sm border border-white/15 text-white text-[11px] font-medium cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ampliar</span>
          </button>
        )}

        {/* Mini-Mapa Radar con cono de visión */}
        {showRadar && !radarCollapsed && radarNodes.items.length > 0 && (
          <div className="absolute top-3 right-3 z-20 w-32 h-32 sm:w-36 sm:h-36 rounded-xl bg-black/55 backdrop-blur-sm border border-white/15 p-2 shadow-lg">
            <div className="flex items-center justify-between text-[10px] text-white/75 mb-1">
              <span className="font-medium">
                {radarNodes.mode === 'geo' ? 'Radar Mapa' : 'Radar Tour'}
              </span>
              <button
                type="button"
                onClick={() => setRadarCollapsed(true)}
                aria-label="Ocultar radar"
                className="text-white/60 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <svg viewBox="0 0 100 100" className="w-full h-[calc(100%-16px)] block">
              <circle cx="50" cy="50" r="44" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.16)" strokeWidth="0.7" />
              <circle cx="50" cy="50" r="24" fill="none" stroke="rgba(255,255,255,0.1)" strokeDasharray="2 2" strokeWidth="0.6" />
              <text x="50" y="10" textAnchor="middle" fill="rgba(255,255,255,0.7)" fontSize="7" fontWeight="700">
                N
              </text>
              <path d={conePath} fill="rgba(52, 211, 153, 0.32)" stroke="rgba(52, 211, 153, 0.85)" strokeWidth="0.8" />
              {radarNodes.items.map((node) => (
                <g
                  key={node.id}
                  onClick={() => {
                    if (radarNodes.mode === 'geo' && 'pin' in node && node.pin && onSelectMapPin) {
                      onSelectMapPin(node.pin);
                    } else if ('escenaId' in node && node.escenaId) {
                      handleSelectEscena(node.escenaId);
                    }
                  }}
                  className="cursor-pointer"
                >
                  <circle
                    cx={node.xPct}
                    cy={node.yPct}
                    r={node.active ? 5 : 3.5}
                    fill={node.active ? '#34D399' : '#FFFFFF'}
                    stroke="#09090B"
                    strokeWidth="1.2"
                  />
                  <title>{node.label}</title>
                </g>
              ))}
            </svg>
          </div>
        )}

        {showRadar && radarCollapsed && !embedded && radarNodes.items.length > 0 && (
          <button
            type="button"
            onClick={() => setRadarCollapsed(false)}
            className="absolute top-3 right-3 z-20 px-2.5 py-1.5 rounded-lg bg-black/55 hover:bg-black/75 backdrop-blur-sm border border-white/15 text-white text-[11px] font-medium cursor-pointer"
          >
            Mostrar radar
          </button>
        )}

        {/* Controles Zoom / Reset */}
        <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleZoom(10)}
            aria-label="Alejar vista"
            className="p-2 rounded-lg bg-black/60 hover:bg-black/80 backdrop-blur-sm border border-white/15 text-white transition-colors cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-10)}
            aria-label="Acercar vista"
            className="p-2 rounded-lg bg-black/60 hover:bg-black/80 backdrop-blur-sm border border-white/15 text-white transition-colors cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetView}
            aria-label="Restablecer vista"
            className="p-2 rounded-lg bg-black/60 hover:bg-black/80 backdrop-blur-sm border border-white/15 text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Hint sutil en esquina inferior izquierda */}
        {!embedded && (
          <div className="hidden sm:block absolute bottom-3 left-3 z-20 px-2.5 py-1 rounded-lg bg-black/45 backdrop-blur-sm border border-white/10 text-[11px] text-white/75 pointer-events-none">
            Arrastra para girar 360° · Rueda para zoom
          </div>
        )}
      </div>

      {/* Selector de escenas inferior (exclusivo de esta colección) */}
      {sortedEscenas.length > 1 && (
        <div
          className={`relative z-20 shrink-0 ${
            embedded
              ? 'px-2.5 py-2 bg-stone-950/90 border-t border-white/10'
              : 'px-4 py-2.5 bg-stone-950/95 border-t border-white/10'
          }`}
        >
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 amuley-subtle-scroll">
            {sortedEscenas.map((esc, idx) => {
              const isSelected = esc.id === activeEscena?.id;
              return (
                <button
                  key={esc.id}
                  type="button"
                  onClick={() => handleSelectEscena(esc.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer border ${
                    isSelected
                      ? 'theme-btn-primary border-transparent shadow-xs'
                      : 'bg-white/10 text-white/85 border-white/10 hover:bg-white/20'
                  }`}
                >
                  <span className="font-mono-nums opacity-75 mr-1.5">{idx + 1}.</span>
                  <span>{esc.titulo}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
