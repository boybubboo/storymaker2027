import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Eraser,
  Maximize2,
  Paintbrush,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { GameLevel, WorldMapData } from '../../types/maker';
import type { StoryWorldLocation } from '../../types/story';
import {
  applyWorldMapStroke,
  getWorldMapRadius,
} from '../../utils/world/worldMap';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../world/DrawnWorldIcons';
import {
  STORY_WORLD_ACCENTS,
  type StoryWorldTemplateId,
  WORLD_EXTENT_PRESETS,
  buildStoryWorldTemplateMap,
  countLandCells,
  deriveWorldMapFromLevel,
  pickNextWorldAccent,
  rescaleStoryWorldMap,
} from './storyWorldLocations';

export interface StoryWorldCreatorProps {
  worlds: StoryWorldLocation[];
  activeWorldId: string;
  initialMode: 'editActive' | 'createNew';
  levels: GameLevel[];
  projectWorldMap?: WorldMapData | null;
  onCommitWorldDraft: (payload: {
    worldId?: string;
    name: string;
    worldRadius: number;
    worldMap: WorldMapData;
    accentColor: string;
    activateAndGenerate3D?: boolean;
    presetKind?: 'nigelGlade';
  }) => string;
  onSelectExistingWorld: (worldId: string) => void;
  onDeleteWorld?: (worldId: string) => void;
  onClose: () => void;
}

interface WorldDraftState {
  worldId?: string; // undefined when creating a brand new unsaved world
  levelId: string;
  name: string;
  worldRadius: number;
  accentColor: string;
  worldMap: WorldMapData;
  presetKind?: 'nigelGlade';
  dirty: boolean;
}

export const StoryWorldCreator: React.FC<StoryWorldCreatorProps> = ({
  worlds,
  activeWorldId,
  initialMode,
  levels,
  projectWorldMap,
  onCommitWorldDraft,
  onSelectExistingWorld,
  onDeleteWorld,
  onClose,
}) => {
  const buildDraftForExistingWorld = useCallback(
    (worldId: string): WorldDraftState => {
      const target = worlds.find((w) => w.id === worldId) ?? worlds[0];
      const targetLevel = levels.find((l) => l.id === target?.levelId) ?? levels[0];
      const radius = target?.worldRadius || 160;
      const accent = target?.accentColor || STORY_WORLD_ACCENTS[0];
      const name = target?.name || 'Forest Glade';
      const worldMap =
        target?.worldMap && target.worldMap.landMask?.length
          ? target.worldMap
          : deriveWorldMapFromLevel(targetLevel, projectWorldMap, radius, name, accent);
      return {
        worldId: target?.id,
        levelId: target?.levelId || targetLevel?.id || `story_lvl_${Date.now()}`,
        name,
        worldRadius: getWorldMapRadius(worldMap),
        accentColor: accent,
        worldMap,
        dirty: false,
      };
    },
    [worlds, levels, projectWorldMap]
  );

  const buildFreshWorldDraft = useCallback(
    (existingList: readonly StoryWorldLocation[]): WorldDraftState => {
      const nextIdx = existingList.length + 1;
      const defaultName =
        nextIdx === 2
          ? 'The Stream'
          : nextIdx === 3
            ? 'Bear Cave'
            : nextIdx === 4
              ? 'Sunny Meadow'
              : `Setting ${nextIdx}`;
      const accent = pickNextWorldAccent(existingList);
      const tempLevelId = `story_lvl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const radius = 240;
      const worldMap = buildStoryWorldTemplateMap(
        nextIdx === 2 ? 'twoBanks' : 'island',
        radius,
        defaultName,
        tempLevelId,
        accent
      );
      return {
        worldId: undefined,
        levelId: tempLevelId,
        name: defaultName,
        worldRadius: radius,
        accentColor: accent,
        worldMap,
        dirty: true,
      };
    },
    []
  );

  const [draft, setDraft] = useState<WorldDraftState>(() =>
    initialMode === 'createNew'
      ? buildFreshWorldDraft(worlds)
      : buildDraftForExistingWorld(activeWorldId)
  );
  const [undoStack, setUndoStack] = useState<WorldMapData[]>([]);
  const [brushMode, setBrushMode] = useState<'terrain' | 'eraseTerrain'>('terrain');
  const [brushRadiusMeters, setBrushRadiusMeters] = useState<number>(38);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoverWorld, setHoverWorld] = useState<[number, number] | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const offscreenLandRef = useRef<HTMLCanvasElement | null>(null);
  const lastCachedRevRef = useRef<string>('');
  const strokeActiveRef = useRef(false);
  const panActiveRef = useRef(false);
  const panStartRef = useRef<{ sx: number; sy: number; px: number; py: number } | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const landPct = useMemo(() => {
    const total = draft.worldMap.landMask.length || 1;
    return Math.round((countLandCells(draft.worldMap) / total) * 100);
  }, [draft.worldMap]);

  const pushUndoSnapshot = useCallback((wm: WorldMapData) => {
    setUndoStack((prev) => [...prev.slice(-24), wm]);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setDraft((cur) => ({
        ...cur,
        worldMap: last,
        worldRadius: getWorldMapRadius(last),
        dirty: true,
      }));
      return prev.slice(0, -1);
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, onClose]);

  const handleSwitchDraftWorld = useCallback(
    (targetWorldId: string) => {
      if (draftRef.current.worldId === targetWorldId) return;
      if (draftRef.current.dirty) {
        onCommitWorldDraft({
          worldId: draftRef.current.worldId,
          name: draftRef.current.name.trim() || 'Untitled Setting',
          worldRadius: draftRef.current.worldRadius,
          worldMap: draftRef.current.worldMap,
          accentColor: draftRef.current.accentColor,
          activateAndGenerate3D: false,
          presetKind: draftRef.current.presetKind,
        });
      }
      onSelectExistingWorld(targetWorldId);
      setUndoStack([]);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setDraft(buildDraftForExistingWorld(targetWorldId));
    },
    [buildDraftForExistingWorld, onCommitWorldDraft, onSelectExistingWorld]
  );

  const handleAddAnotherWorld = useCallback(() => {
    let nextWorlds = worlds;
    if (draftRef.current.dirty || !draftRef.current.worldId) {
      const savedId = onCommitWorldDraft({
        worldId: draftRef.current.worldId,
        name: draftRef.current.name.trim() || 'Untitled Setting',
        worldRadius: draftRef.current.worldRadius,
        worldMap: draftRef.current.worldMap,
        accentColor: draftRef.current.accentColor,
        activateAndGenerate3D: false,
        presetKind: draftRef.current.presetKind,
      });
      if (!worlds.some((w) => w.id === savedId)) {
        nextWorlds = [
          ...worlds,
          {
            id: savedId,
            name: draftRef.current.name.trim() || 'Untitled Setting',
            levelId: draftRef.current.levelId,
            worldRadius: draftRef.current.worldRadius,
            accentColor: draftRef.current.accentColor,
            createdAt: '',
            updatedAt: '',
          },
        ];
      }
    }
    setUndoStack([]);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setDraft(buildFreshWorldDraft(nextWorlds));
    setSaveFeedback('Previous world saved — paint your new setting!');
  }, [buildFreshWorldDraft, onCommitWorldDraft, worlds]);

  const handleSaveOnly = useCallback(() => {
    const savedId = onCommitWorldDraft({
      worldId: draftRef.current.worldId,
      name: draftRef.current.name.trim() || 'Untitled Setting',
      worldRadius: draftRef.current.worldRadius,
      worldMap: draftRef.current.worldMap,
      accentColor: draftRef.current.accentColor,
      activateAndGenerate3D: false,
      presetKind: draftRef.current.presetKind,
    });
    setDraft((prev) => ({ ...prev, worldId: savedId, dirty: false }));
    setSaveFeedback('Saved to Story settings');
  }, [onCommitWorldDraft]);

  const handleGenerateAndClose = useCallback(() => {
    onCommitWorldDraft({
      worldId: draftRef.current.worldId,
      name: draftRef.current.name.trim() || 'Untitled Setting',
      worldRadius: draftRef.current.worldRadius,
      worldMap: draftRef.current.worldMap,
      accentColor: draftRef.current.accentColor,
      activateAndGenerate3D: true,
      presetKind: draftRef.current.presetKind,
    });
  }, [onCommitWorldDraft]);

  useEffect(() => {
    if (!saveFeedback) return;
    const t = window.setTimeout(() => setSaveFeedback(null), 2400);
    return () => window.clearTimeout(t);
  }, [saveFeedback]);

  const handleChangeExtent = useCallback(
    (nextRadius: number) => {
      if (Math.abs(nextRadius - draftRef.current.worldRadius) < 1) return;
      pushUndoSnapshot(draftRef.current.worldMap);
      const rescaled = rescaleStoryWorldMap(
        draftRef.current.worldMap,
        nextRadius,
        draftRef.current.name,
        draftRef.current.levelId,
        draftRef.current.accentColor
      );
      setDraft((prev) => ({
        ...prev,
        worldRadius: nextRadius,
        worldMap: rescaled,
        dirty: true,
      }));
    },
    [pushUndoSnapshot]
  );

  const handleApplyTemplate = useCallback(
    (templateId: StoryWorldTemplateId) => {
      pushUndoSnapshot(draftRef.current.worldMap);
      const isNigel = templateId === 'nigelGlade';
      const targetRadius = isNigel ? 160 : draftRef.current.worldRadius;
      const targetName =
        isNigel &&
        (!draftRef.current.name ||
          draftRef.current.name === 'Untitled Setting' ||
          draftRef.current.name.startsWith('Setting '))
          ? "Nigel's Glade"
          : draftRef.current.name;
      const tpl = buildStoryWorldTemplateMap(
        templateId,
        targetRadius,
        targetName,
        draftRef.current.levelId,
        draftRef.current.accentColor
      );
      setDraft((prev) => ({
        ...prev,
        name: targetName,
        worldRadius: targetRadius,
        worldMap: tpl,
        presetKind: isNigel ? 'nigelGlade' : undefined,
        dirty: true,
      }));
    },
    [pushUndoSnapshot]
  );

  // Convert screen pointer coordinates into world meters [wx, wz]
  const screenToWorldMeters = useCallback(
    (clientX: number, clientY: number): [number, number] | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const cx = rect.width * 0.5 + pan.x;
      const cy = rect.height * 0.5 + pan.y;
      const baseHalfPx = Math.min(rect.width, rect.height) * 0.43 * zoom;
      const wmRadius = getWorldMapRadius(draftRef.current.worldMap);
      const sx = clientX - rect.left - cx;
      const sy = clientY - rect.top - cy;
      return [(sx / baseHalfPx) * wmRadius, (sy / baseHalfPx) * wmRadius];
    },
    [pan.x, pan.y, zoom]
  );

  const paintAt = useCallback(
    (wx: number, wz: number) => {
      setDraft((prev) => {
        const nextWm = applyWorldMapStroke(
          prev.worldMap,
          brushMode,
          wx,
          wz,
          brushRadiusMeters,
          1,
          true
        );
        if (nextWm === prev.worldMap) return prev;
        return {
          ...prev,
          worldMap: nextWm,
          dirty: true,
        };
      });
    },
    [brushMode, brushRadiusMeters]
  );

  // Build / refresh offscreen raster layer of the landmass when worldMap revision changes
  const ensureOffscreenLandRaster = useCallback((wm: WorldMapData, accentHex: string) => {
    const revKey = `${wm.revision}-${wm.worldRadius}-${accentHex}`;
    if (lastCachedRevRef.current === revKey && offscreenLandRef.current) {
      return offscreenLandRef.current;
    }
    const size = wm.gridSize;
    const dim = size + 1;
    let off = offscreenLandRef.current;
    if (!off) {
      off = document.createElement('canvas');
      offscreenLandRef.current = off;
    }
    if (off.width !== dim || off.height !== dim) {
      off.width = dim;
      off.height = dim;
    }
    const octx = off.getContext('2d');
    if (!octx) return off;
    const img = octx.createImageData(dim, dim);
    const data = img.data;
    const mask = wm.landMask;

    // Parse accent hex subtly into coastal highlight blend
    const hex = accentHex.replace('#', '');
    const acR = parseInt(hex.slice(0, 2), 16) || 90;
    const acG = parseInt(hex.slice(2, 4), 16) || 135;
    const acB = parseInt(hex.slice(4, 6), 16) || 112;

    for (let row = 0; row < dim; row++) {
      const rowOff = row * dim;
      for (let col = 0; col < dim; col++) {
        const idx = rowOff + col;
        const p = idx * 4;
        const isLand = mask[idx] === 1;
        if (isLand) {
          const touchesWater =
            row === 0 ||
            row === size ||
            col === 0 ||
            col === size ||
            mask[idx - 1] === 0 ||
            mask[idx + 1] === 0 ||
            mask[idx - dim] === 0 ||
            mask[idx + dim] === 0;
          const touchesSand =
            !touchesWater &&
            (row <= 1 ||
              row >= size - 1 ||
              col <= 1 ||
              col >= size - 1 ||
              mask[idx - 2] === 0 ||
              mask[idx + 2] === 0 ||
              mask[idx - dim * 2] === 0 ||
              mask[idx + dim * 2] === 0);

          if (touchesWater) {
            // Warm sand shore contour
            data[p] = 222;
            data[p + 1] = 195;
            data[p + 2] = 126;
            data[p + 3] = 255;
          } else if (touchesSand) {
            // Coastal rim blended toward setting accent
            data[p] = Math.round(78 * 0.55 + acR * 0.45);
            data[p + 1] = Math.round(122 * 0.55 + acG * 0.45);
            data[p + 2] = Math.round(92 * 0.55 + acB * 0.45);
            data[p + 3] = 255;
          } else {
            // Rich forest glade earth + moss tint
            const subtleNoise = ((row * 17 + col * 31) % 11) - 5;
            data[p] = Math.max(0, Math.min(255, Math.round(72 * 0.72 + acR * 0.28 + subtleNoise)));
            data[p + 1] = Math.max(0, Math.min(255, Math.round(115 * 0.72 + acG * 0.28 + subtleNoise)));
            data[p + 2] = Math.max(0, Math.min(255, Math.round(82 * 0.72 + acB * 0.28 + subtleNoise)));
            data[p + 3] = 255;
          }
        } else {
          // Check shallow coastal water glow within 2 cells
          const nearLand =
            (col > 0 && mask[idx - 1] === 1) ||
            (col < size && mask[idx + 1] === 1) ||
            (row > 0 && mask[idx - dim] === 1) ||
            (row < size && mask[idx + dim] === 1) ||
            (col > 1 && mask[idx - 2] === 1) ||
            (col < size - 1 && mask[idx + 2] === 1) ||
            (row > 1 && mask[idx - dim * 2] === 1) ||
            (row < size - 1 && mask[idx + dim * 2] === 1);
          if (nearLand) {
            data[p] = 74;
            data[p + 1] = 148;
            data[p + 2] = 176;
            data[p + 3] = 155;
          } else {
            data[p] = 0;
            data[p + 1] = 0;
            data[p + 2] = 0;
            data[p + 3] = 0;
          }
        }
      }
    }
    octx.putImageData(img, 0, 0);
    lastCachedRevRef.current = revKey;
    return off;
  }, []);

  // Render bird's-eye canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = containerRef.current;
    if (!canvas || !wrap) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (w < 10 || h < 10) return;

    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Rich ocean seabed gradient
    const bgGrad = ctx.createRadialGradient(w * 0.5 + pan.x, h * 0.5 + pan.y, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    bgGrad.addColorStop(0, '#1B3A4B');
    bgGrad.addColorStop(0.55, '#132B39');
    bgGrad.addColorStop(1, '#0C1A23');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5 + pan.x;
    const cy = h * 0.5 + pan.y;
    const baseHalfPx = Math.min(w, h) * 0.43 * zoom;
    const wmRadius = getWorldMapRadius(draft.worldMap);

    // World boundary frame
    ctx.save();
    ctx.strokeStyle = 'rgba(222, 195, 126, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(cx - baseHalfPx, cy - baseHalfPx, baseHalfPx * 2, baseHalfPx * 2);
    ctx.restore();

    // Subtle metric coordinate grid
    const gridMeters = wmRadius >= 400 ? 80 : 40;
    ctx.strokeStyle = 'rgba(148, 197, 214, 0.08)';
    ctx.lineWidth = 1;
    for (let m = -Math.floor(wmRadius / gridMeters) * gridMeters; m <= wmRadius; m += gridMeters) {
      const px = cx + (m / wmRadius) * baseHalfPx;
      const py = cy + (m / wmRadius) * baseHalfPx;
      ctx.beginPath();
      ctx.moveTo(px, cy - baseHalfPx);
      ctx.lineTo(px, cy + baseHalfPx);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - baseHalfPx, py);
      ctx.lineTo(cx + baseHalfPx, py);
      ctx.stroke();
    }

    // Blit painted landmass raster
    const off = ensureOffscreenLandRaster(draft.worldMap, draft.accentColor);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, cx - baseHalfPx, cy - baseHalfPx, baseHalfPx * 2, baseHalfPx * 2);
    ctx.restore();

    // Center Stage origin marker (0,0)
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy);
    ctx.lineTo(cx + 8, cy);
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx, cy + 8);
    ctx.stroke();
    ctx.fillStyle = '#DEC37E';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(244, 240, 224, 0.78)';
    ctx.fillText('Stage Center (0, 0)', cx + 8, cy - 6);
    ctx.restore();

    // Live brush footprint cursor
    if (hoverWorld) {
      const [hx, hz] = hoverWorld;
      const hpx = cx + (hx / wmRadius) * baseHalfPx;
      const hpy = cy + (hz / wmRadius) * baseHalfPx;
      const brPx = Math.max(4, (brushRadiusMeters / wmRadius) * baseHalfPx);
      ctx.save();
      ctx.strokeStyle = brushMode === 'terrain' ? '#DEC37E' : '#F27272';
      ctx.fillStyle =
        brushMode === 'terrain' ? 'rgba(222, 195, 126, 0.14)' : 'rgba(242, 114, 114, 0.14)';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.arc(hpx, hpy, brPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Bottom-right clean scale bar
    const scaleMeters = wmRadius >= 400 ? 100 : 50;
    const scalePx = (scaleMeters / wmRadius) * baseHalfPx;
    const sbX = w - 24 - scalePx;
    const sbY = h - 22;
    ctx.save();
    ctx.strokeStyle = 'rgba(229, 232, 228, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sbX, sbY - 4);
    ctx.lineTo(sbX, sbY);
    ctx.lineTo(sbX + scalePx, sbY);
    ctx.lineTo(sbX + scalePx, sbY - 4);
    ctx.stroke();
    ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(229, 232, 228, 0.85)';
    ctx.textAlign = 'center';
    ctx.fillText(`${scaleMeters}m`, sbX + scalePx * 0.5, sbY - 6);
    ctx.restore();

    ctx.restore();
  }, [
    brushMode,
    brushRadiusMeters,
    draft.accentColor,
    draft.worldMap,
    ensureOffscreenLandRaster,
    hoverWorld,
    pan.x,
    pan.y,
    zoom,
  ]);

  // Redraw when container resizes
  useEffect(() => {
    const wrap = containerRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(() => {
      setZoom((z) => z);
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.button === 1 || e.button === 2 || e.shiftKey || e.altKey) {
      panActiveRef.current = true;
      panStartRef.current = { sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
      return;
    }
    const worldPt = screenToWorldMeters(e.clientX, e.clientY);
    if (!worldPt) return;
    pushUndoSnapshot(draftRef.current.worldMap);
    strokeActiveRef.current = true;
    paintAt(worldPt[0], worldPt[1]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (panActiveRef.current && panStartRef.current) {
      const dx = e.clientX - panStartRef.current.sx;
      const dy = e.clientY - panStartRef.current.sy;
      setPan({ x: panStartRef.current.px + dx, y: panStartRef.current.py + dy });
      return;
    }
    const worldPt = screenToWorldMeters(e.clientX, e.clientY);
    setHoverWorld(worldPt);
    if (strokeActiveRef.current && worldPt) {
      paintAt(worldPt[0], worldPt[1]);
    }
  };

  const handlePointerUp = () => {
    strokeActiveRef.current = false;
    panActiveRef.current = false;
    panStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(0.55, Math.min(4.2, Number((z * factor).toFixed(3)))));
  };

  return (
    <div
      className="absolute inset-0 z-30 flex flex-col bg-[#DDE6DC] dark:bg-[#1E2C23] p-1.5 gap-1.5 select-none"
      role="dialog"
      aria-label="Story World Map Creator"
    >
      {/* Top Beveled Bar: Saved Story Settings + Name + Add World + Generate 3D */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border bg-[#F3F5F2] dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_2px_4px_rgba(0,0,0,0.16)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_3px_6px_rgba(0,0,0,0.4)]">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <div className="flex items-center gap-1.5 pr-1">
            <Compass size={16} className="text-[#5A8770] dark:text-[#DEC37E] shrink-0" />
            <span className="text-[11px] font-display font-black uppercase tracking-[0.07em] text-slate-800 dark:text-[#E5E8E4]">
              World Map Creator
            </span>
          </div>

          {/* Saved Worlds Switcher Chips */}
          <div className="flex items-center gap-1 flex-wrap bg-[#DCE3DA] dark:bg-[#111613] border border-[#BAC4BB] dark:border-[#2A332D] rounded-lg p-0.5">
            {worlds.map((w) => {
              const isSelected = draft.worldId === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => handleSwitchDraftWorld(w.id)}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-bold transition-all ${
                    isSelected
                      ? 'bg-[#DEC37E] text-[#1B1D19] shadow-sm'
                      : 'text-slate-700 dark:text-[#C8D0C9] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: w.accentColor }}
                  />
                  <span className="truncate max-w-[110px]">{w.name}</span>
                </button>
              );
            })}
            {!draft.worldId && (
              <span className="flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-bold bg-[#DEC37E] text-[#1B1D19]">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: draft.accentColor }}
                />
                <span>{draft.name || 'New Setting'}*</span>
              </span>
            )}
          </div>

          {/* World Name Input */}
          <label className="flex items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#8E9B92]">
              Name
            </span>
            <input
              type="text"
              value={draft.name}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  name: e.target.value,
                  dirty: true,
                }))
              }
              placeholder="e.g. Forest Glade"
              className="h-7 w-40 px-2 rounded-lg text-[11px] font-semibold bg-white dark:bg-[#0F1311] text-slate-900 dark:text-[#E5E8E4] border border-[#BAC4BB] dark:border-[#323C35] focus:outline-none focus:border-[#DEC37E]"
            />
          </label>

          {/* Delete Extra World */}
          {draft.worldId && worlds.length > 1 && onDeleteWorld && (
            <button
              type="button"
              title="Remove this setting from Story"
              onClick={() => {
                const delId = draft.worldId!;
                const fallback = worlds.find((w) => w.id !== delId);
                onDeleteWorld(delId);
                if (fallback) {
                  setUndoStack([]);
                  setDraft(buildDraftForExistingWorld(fallback.id));
                }
              }}
              className="h-7 px-2 rounded-lg text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/30 flex items-center gap-1"
            >
              <Trash2 size={12} />
            </button>
          )}
        </div>

        {/* Right Actions: Save, + Add World, Generate 3D, Close */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {saveFeedback && (
            <span className="text-[10px] font-semibold text-[#3D6A54] dark:text-[#96C7AC] px-2">
              {saveFeedback}
            </span>
          )}
          <button
            type="button"
            onClick={handleSaveOnly}
            className={`h-7 px-2.5 rounded-lg text-[11px] ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            title="Save this world setting to your Story"
          >
            Save
          </button>
          <button
            type="button"
            onClick={handleAddAnotherWorld}
            className={`h-7 px-2.5 rounded-lg text-[11px] flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_GREEN}`}
            title="Save current world and start painting another setting"
          >
            <Plus size={13} strokeWidth={2.6} />
            <span>Add World</span>
          </button>
          <button
            type="button"
            onClick={handleGenerateAndClose}
            className={`h-7 px-3 rounded-lg text-[11px] flex items-center gap-1.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_YELLOW}`}
            title="Compile this map into 3D terrain and open it in the Story viewport"
          >
            <Sparkles size={13} strokeWidth={2.4} />
            <span>Generate & View 3D</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className={`h-7 w-7 rounded-lg flex items-center justify-center ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
            title="Return to 3D viewport (Esc)"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Bird's-Eye Canvas Workspace */}
      <div
        ref={containerRef}
        className="relative flex-1 min-h-0 rounded-xl overflow-hidden border border-[#BAC4BB] dark:border-[#2C352F] shadow-inner bg-[#0C1A23]"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            strokeActiveRef.current = false;
            setHoverWorld(null);
          }}
          onWheel={handleWheel}
          onContextMenu={(e) => e.preventDefault()}
          className="w-full h-full block cursor-crosshair touch-none"
        />

        {/* Compact Top-Left Floating Status Hint */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#111714]/82 backdrop-blur-sm border border-white/10 text-[10px] text-[#DCE4DE] font-medium">
          <span className="tabular-nums font-bold text-[#DEC37E]">{landPct}% Land</span>
          <span className="opacity-45">|</span>
          <span className="tabular-nums">
            {draft.worldRadius * 2}m × {draft.worldRadius * 2}m
          </span>
          <span className="opacity-45 hidden sm:inline">|</span>
          <span className="opacity-75 hidden sm:inline">Drag to paint · Shift/Right-drag to pan · Wheel to zoom</span>
        </div>

        {/* Top-Right Zoom / Reset View Pill */}
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1 p-1 rounded-lg bg-[#161A17]/90 border border-[#2C352F] shadow-md">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.55, Number((z * 0.84).toFixed(2))))}
            className="w-6 h-6 rounded flex items-center justify-center text-[#DCE4DE] hover:bg-white/10"
            title="Zoom Out"
          >
            <ZoomOut size={13} />
          </button>
          <span className="text-[10px] font-bold tabular-nums text-[#DEC37E] px-1">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4.2, Number((z * 1.18).toFixed(2))))}
            className="w-6 h-6 rounded flex items-center justify-center text-[#DCE4DE] hover:bg-white/10"
            title="Zoom In"
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="w-6 h-6 rounded flex items-center justify-center text-[#DCE4DE] hover:bg-white/10"
            title="Fit View"
          >
            <Maximize2 size={12} />
          </button>
        </div>
      </div>

      {/* Bottom Beveled Tool Rail: Brush, Size, World Extent, Templates, Undo */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border bg-[#F3F5F2] dark:bg-[#161A17] border-[#BAC4BB] dark:border-[#2C352F] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_2px_4px_rgba(0,0,0,0.16)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_3px_6px_rgba(0,0,0,0.4)]">
        {/* Paint / Erase + Brush Radius */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setBrushMode('terrain')}
              className={`h-7 px-2.5 rounded-lg text-[11px] flex items-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
                brushMode === 'terrain' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              <Paintbrush size={12} />
              <span>Paint Land</span>
            </button>
            <button
              type="button"
              onClick={() => setBrushMode('eraseTerrain')}
              className={`h-7 px-2.5 rounded-lg text-[11px] flex items-center gap-1.5 ${EMBOSSED_TAB_BASE} ${
                brushMode === 'eraseTerrain' ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
              }`}
            >
              <Eraser size={12} />
              <span>Ocean Eraser</span>
            </button>
          </div>

          <label className="flex items-center gap-2 px-2 py-1 rounded-lg bg-[#E4EAE3] dark:bg-[#111512] border border-[#BAC4BB] dark:border-[#2B342E]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-[#9AA89F]">
              Brush
            </span>
            <input
              type="range"
              min={8}
              max={130}
              step={2}
              value={brushRadiusMeters}
              onChange={(e) => setBrushRadiusMeters(Number(e.target.value))}
              className="w-24 accent-[#DEC37E]"
            />
            <span className="text-[10px] font-bold tabular-nums text-slate-800 dark:text-[#E5E8E4] w-8 text-right">
              {brushRadiusMeters}m
            </span>
          </label>

          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            className={`h-7 px-2.5 rounded-lg text-[11px] flex items-center gap-1 disabled:opacity-40 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            title="Undo paint stroke (Ctrl+Z)"
          >
            <RotateCcw size={12} />
            <span>Undo</span>
          </button>
        </div>

        {/* World Extent & Quick Landform Starters */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-[#E4EAE3] dark:bg-[#111512] border border-[#BAC4BB] dark:border-[#2B342E] rounded-lg p-0.5">
            <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#8E9B92] px-1.5">
              Size
            </span>
            {WORLD_EXTENT_PRESETS.map((preset) => {
              const active = Math.abs(draft.worldRadius - preset.radius) < 12;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleChangeExtent(preset.radius)}
                  title={preset.desc}
                  className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all ${
                    active
                      ? 'bg-[#5A8770] text-white shadow-sm'
                      : 'text-slate-700 dark:text-[#BAC4BD] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            {(
              [
                { id: 'nigelGlade', label: "Nigel's Home", special: true },
                { id: 'island', label: 'Glade' },
                { id: 'twoBanks', label: 'Two Banks' },
                { id: 'meadowClear', label: 'Wide Land' },
                { id: 'emptyOcean', label: 'Ocean' },
              ] as const
            ).map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleApplyTemplate(tpl.id)}
                className={`h-7 px-2 rounded-lg text-[10px] flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${
                  'special' in tpl && tpl.special ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARKER
                }`}
                title={`Fill canvas with ${tpl.label} landmass starter`}
              >
                {'special' in tpl && tpl.special && <Sparkles size={11} strokeWidth={2.4} />}
                <span>{tpl.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
