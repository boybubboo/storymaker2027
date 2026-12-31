import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Compass,
  Dice5,
  Layers,
  Mountain,
  PenTool,
  Plus,
  RotateCw,
  Scissors,
  Sparkles,
  Sprout,
  Trash2,
  Waves,
} from 'lucide-react';
import type { MakerStore } from '../../store/useMakerStore';
import type { TerrainBrush, ViewportTool } from '../../types/maker';
import type {
  GeoloCliffLineKind,
  GeoloFormationForm,
  GeoloFormationKind,
  GeoloGorgeMaterial,
  GeoloLod,
  GeoloOutcropForm,
  GeoloPlacedFeature,
  GeoloRock,
  GeoloSoilPreset,
  GeoloStoneKind,
  GeoloStoneSurface,
} from '../../types/maker';
import {
  GEOLO_CLIFF_LINE_KINDS,
  GEOLO_FORMATIONS,
  GEOLO_FORMATION_GROUPS,
  GEOLO_GORGE_MATERIALS,
  GEOLO_OUTCROP_FORMS,
  GEOLO_ROCK_OPTIONS,
  GEOLO_SOIL_PRESETS,
  GEOLO_STONE_KINDS,
  GEOLO_STONE_SURFACES,
  findGeoloFormationEntry,
} from '../../data/geoloCatalog';
import {
  carveGeoloCliffEdgeIntoTerrain,
  carveGeoloGorgeIntoTerrain,
  countGeoloGrowthSites,
} from '../../three/world/geoloBridge';
import { createInitialTerrain } from '../../utils/terrain';
import { SkeuoHoverTip } from './WorldBuilderGuide';

type GeoloTab = 'gorge' | 'edges' | 'forms' | 'soil' | 'stone';
type EdgeMode = 'cliffLine' | 'slateFace' | 'outcrop';

function getCurrentViewTarget(): { x: number; z: number; yaw: number } {
  type ViewTarget = { x: number; y: number; z: number; camX: number; camZ: number };
  const win = window as unknown as {
    __makerGetStoryViewTarget?: () => ViewTarget | null | undefined;
    __makerWorldViewTarget?: ViewTarget;
  };
  const t = win.__makerGetStoryViewTarget?.() ?? win.__makerWorldViewTarget;
  if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.z)) {
    return { x: 0, z: 0, yaw: 0 };
  }
  const dx = t.x - t.camX;
  const dz = t.z - t.camZ;
  const yaw = Math.hypot(dx, dz) > 0.5 ? Math.atan2(dx, dz) : 0;
  return { x: Math.round(t.x * 10) / 10, z: Math.round(t.z * 10) / 10, yaw };
}

function makeId(prefix: string): string {
  return `geo_${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

const TAB_ITEMS: {
  id: GeoloTab;
  label: string;
  sub: string;
  tipTitle: string;
  tipDesc: string;
  tipHint?: string;
}[] = [
  {
    id: 'gorge',
    label: 'Gorge',
    sub: 'dry carve',
    tipTitle: 'Dry Gorge & Canyon',
    tipDesc:
      'Carves a dry winding ravine or canyon straight into your terrain and frames the walls in **3D GeoloJS rock**.',
    tipHint:
      'Looking for flowing creeks, brooks, or waterfalls? Use **Lock → Water → Draw Spline** so water, foam, banks & foliage stay together.',
  },
  {
    id: 'edges',
    label: 'Edges',
    sub: 'banks',
    tipTitle: 'Banks, Cliffs & Outcrops',
    tipDesc:
      'Builds stepped **river banks**, cleaved **slate cliff walls**, and rocky **shelf outcrops** that cut neatly into the hillside.',
    tipHint: 'Great for framing the edge of a stream, pond, or forest clearing.',
  },
  {
    id: 'forms',
    label: 'Forms',
    sub: '28 shapes',
    tipTitle: '28 Rock Formations',
    tipDesc:
      'Places hero 3D shapes like **arches**, **hoodoos**, **basalt columns**, **tsingy spires**, **tufa**, and **landforms** with real rock grain.',
    tipHint: 'These sit on the ground where your camera is aiming and auto-match ground height.',
  },
  {
    id: 'soil',
    label: 'Soil',
    sub: 'strata',
    tipTitle: 'Soil Cut-Banks',
    tipDesc:
      'Carves a layered earth bank showing **topsoil**, **clay**, **gravel**, and **bedrock** bands — ideal for eroded creek banks or trail cuts.',
  },
  {
    id: 'stone',
    label: 'Stone',
    sub: 'scatter',
    tipTitle: 'Stone Scatter',
    tipDesc:
      'Drops realistic **clusters**, **talus rockfalls**, or **Bank Lining** stones along a channel edge with optional river wear and moss.',
    tipHint: 'Use **Bank Lining** after carving a stream to dress the edges with smooth river stones.',
  },
];

export const TerrainGeoloSection: React.FC<{
  store: MakerStore;
  embedded?: boolean;
  activeTool?: ViewportTool;
  setTool?: (tool: ViewportTool) => void;
  brush?: TerrainBrush;
  setBrush?: (brush: TerrainBrush) => void;
  setBrushRadius?: (radius: number) => void;
}> = ({
  store,
  embedded = false,
  activeTool,
  setTool,
  brush,
  setBrush,
  setBrushRadius,
}) => {
  const level = store.currentLevel;
  const features = useMemo(() => level?.terrain?.geoloFeatures ?? [], [level?.terrain?.geoloFeatures]);

  const [expanded, setExpanded] = useState(true);
  const [tab, setTab] = useState<GeoloTab>('gorge');

  // Shared controls
  const [seed, setSeed] = useState(42);
  const [scale, setScale] = useState(1.0);
  const [lod, setLod] = useState<GeoloLod>('mid');
  const [rock, setRock] = useState<GeoloRock>('sandstone');
  const [stoneSurface, setStoneSurface] = useState<GeoloStoneSurface | 'none'>('none');
  const [moss, setMoss] = useState(0.35);

  // Gorge controls
  const [gorgeMat, setGorgeMat] = useState<GeoloGorgeMaterial>('gohrisch');
  const [gorgeLen, setGorgeLen] = useState(38);
  const [gorgeWidth, setGorgeWidth] = useState(7.5);
  const [gorgeDepth, setGorgeDepth] = useState(2.6);
  const [gorgeWallH, setGorgeWallH] = useState(7.2);
  const [gorgeMeander, setGorgeMeander] = useState(0.35);
  const [gorgeRockfall, setGorgeRockfall] = useState(true);
  const [gorgeChock, setGorgeChock] = useState(false);
  const [gorgeRecess, setGorgeRecess] = useState<'none' | 'left' | 'right'>('left');
  const [gorgeScree, setGorgeScree] = useState(24);
  const [gorgeCarve, setGorgeCarve] = useState(true);

  const isSplineArmed = activeTool === 'terrain' && brush === 'carveGeoloGorge';
  const isEdgeSplineArmed = activeTool === 'terrain' && brush === 'carveGeoloEdge';
  const isStoneSplineArmed = activeTool === 'terrain' && brush === 'carveGeoloStones';

  useEffect(() => {
    (window as unknown as Record<string, unknown>).__makerGeoloDrawConfig = {
      gorgeMat,
      width: gorgeWidth,
      depth: gorgeDepth,
      wallHeight: gorgeWallH,
      rockfall: gorgeRockfall,
      recess: gorgeRecess,
      chock: gorgeChock,
      scree: gorgeScree,
      carve: gorgeCarve,
      fillWater: false,
      rock,
      stoneSurface,
      moss,
      seed,
      lod,
    };
  }, [
    gorgeMat,
    gorgeWidth,
    gorgeDepth,
    gorgeWallH,
    gorgeRockfall,
    gorgeRecess,
    gorgeChock,
    gorgeScree,
    gorgeCarve,
    rock,
    stoneSurface,
    moss,
    seed,
    lod,
  ]);

  // Edge controls (cliff-line / slate / outcrop)
  const [edgeMode, setEdgeMode] = useState<EdgeMode>('cliffLine');
  const [cliffKind, setCliffKind] = useState<GeoloCliffLineKind>('sandstone');
  const [edgeLen, setEdgeLen] = useState(18);
  const [edgeHeight, setEdgeHeight] = useState(3.8);
  const [edgeSetback, setEdgeSetback] = useState(1.3);
  const [edgeErosion, setEdgeErosion] = useState(0.45);
  const [edgeCurve, setEdgeCurve] = useState(0.28);
  const [edgeCarve, setEdgeCarve] = useState(true);
  const [slateDip, setSlateDip] = useState(28);
  const [slateRough, setSlateRough] = useState(0.5);
  const [slateJoint, setSlateJoint] = useState(0.52);
  const [slatePlate, setSlatePlate] = useState(0.7);
  const [slateSheer, setSlateSheer] = useState(false);
  const [outcropForm, setOutcropForm] = useState<GeoloOutcropForm>('shelf');
  const [outcropCut, setOutcropCut] = useState(false);
  const [outcropDetach, setOutcropDetach] = useState(false);

  // Formations (7 families / 28 forms)
  const [formKind, setFormKind] = useState<GeoloFormationKind>('landform');
  const [formId, setFormId] = useState<GeoloFormationForm>('fold');
  const [formProcess, setFormProcess] = useState(0.55);
  const [formBend, setFormBend] = useState(0.35);

  // Soil profile
  const [soilPreset, setSoilPreset] = useState<GeoloSoilPreset>('forestBrownEarth');
  const [soilLen, setSoilLen] = useState(12);
  const [soilHeight, setSoilHeight] = useState(2.8);
  const [soilToolMarks, setSoilToolMarks] = useState(false);
  const [soilSlumps, setSoilSlumps] = useState(true);

  // Stone scatter
  const [stoneKind, setStoneKind] = useState<GeoloStoneKind>('boulder');
  const [scatterMode, setScatterMode] = useState<'cluster' | 'talusFan' | 'lining'>('cluster');
  const [stoneCount, setStoneCount] = useState(12);
  const [stoneSpread, setStoneSpread] = useState(6.5);
  const [stoneMinDia, setStoneMinDia] = useState(0.45);
  const [stoneMaxDia, setStoneMaxDia] = useState(1.45);
  const [stoneWeathering, setStoneWeathering] = useState(0.45);
  const [stoneAge, setStoneAge] = useState(0.6);
  const [stoneTransport, setStoneTransport] = useState(0.3);
  const [stoneToolMarks, setStoneToolMarks] = useState(false);

  useEffect(() => {
    (window as unknown as Record<string, unknown>).__makerGeoloEdgeConfig = {
      edgeCategory: edgeMode === 'slateFace' ? 'slateFace' : 'cliffLine',
      cliffKind,
      edgeHeight,
      setback: edgeSetback,
      edgeErosion,
      dipAngle: slateDip,
      soilPreset,
      carveEdge: edgeCarve,
      rock,
      stoneSurface,
      moss,
      seed,
      lod,
    };
  }, [
    edgeMode,
    cliffKind,
    edgeHeight,
    edgeSetback,
    edgeErosion,
    slateDip,
    soilPreset,
    edgeCarve,
    rock,
    stoneSurface,
    moss,
    seed,
    lod,
  ]);

  useEffect(() => {
    (window as unknown as Record<string, unknown>).__makerGeoloStoneConfig = {
      stoneKind,
      scatterMode,
      stoneCount,
      stoneSpread,
      rock,
      stoneSurface,
      moss,
      seed,
      lod,
    };
  }, [
    stoneKind,
    scatterMode,
    stoneCount,
    stoneSpread,
    rock,
    stoneSurface,
    moss,
    seed,
    lod,
  ]);

  if (!level) return null;

  const visibleForms = GEOLO_FORMATIONS.filter((f) => f.kind === formKind);
  const selectedForm = findGeoloFormationEntry(
    formKind,
    (visibleForms.some((f) => f.form === formId) ? formId : visibleForms[0].form)
  );
  const activeSoil =
    GEOLO_SOIL_PRESETS.find((p) => p.id === soilPreset) ?? GEOLO_SOIL_PRESETS[0];

  const randomizeSeed = () => setSeed(Math.floor(10 + Math.random() * 9990));

  const addFeature = (feat: GeoloPlacedFeature, carveFn?: 'gorge' | 'edge') => {
    const sites = countGeoloGrowthSites(feat);
    const enriched: GeoloPlacedFeature = sites > 0 ? { ...feat, growthSiteCount: sites } : feat;

    store.updateLevel(`add ${feat.label}`, (lvl) => {
      let nextTerrain = lvl.terrain ?? createInitialTerrain();
      if (carveFn === 'gorge') {
        nextTerrain = carveGeoloGorgeIntoTerrain(nextTerrain, enriched);
      } else if (carveFn === 'edge') {
        nextTerrain = carveGeoloCliffEdgeIntoTerrain(nextTerrain, enriched);
      }
      const nextList = [...(nextTerrain.geoloFeatures ?? []), enriched];
      return {
        ...lvl,
        terrain: {
          ...nextTerrain,
          geoloFeatures: nextList,
          revision: nextTerrain.revision + 1,
        },
      };
    });
  };

  const patchFeature = (id: string, patch: Partial<GeoloPlacedFeature>, label = 'edit geology') => {
    store.updateLevel(label, (lvl) => {
      const base = lvl.terrain ?? createInitialTerrain();
      const nextList = (base.geoloFeatures ?? []).map((f) =>
        f.id === id ? { ...f, ...patch } : f
      );
      return {
        ...lvl,
        terrain: {
          ...base,
          geoloFeatures: nextList,
          revision: base.revision + 1,
        },
      };
    });
  };

  const removeFeature = (id: string) => {
    store.updateLevel('remove geology feature', (lvl) => {
      const base = lvl.terrain ?? createInitialTerrain();
      return {
        ...lvl,
        terrain: {
          ...base,
          geoloFeatures: (base.geoloFeatures ?? []).filter((f) => f.id !== id),
          revision: base.revision + 1,
        },
      };
    });
  };

  const recarveFeature = (feat: GeoloPlacedFeature) => {
    store.updateLevel(`carve ${feat.label}`, (lvl) => {
      let base = lvl.terrain ?? createInitialTerrain();
      if (feat.category === 'gorge') {
        base = carveGeoloGorgeIntoTerrain(base, feat);
      } else if (
        feat.category === 'cliffLine' ||
        feat.category === 'slateFace' ||
        feat.category === 'soilProfile'
      ) {
        base = carveGeoloCliffEdgeIntoTerrain(base, feat);
      }
      return {
        ...lvl,
        terrain: {
          ...base,
          geoloFeatures: (base.geoloFeatures ?? []).map((f) =>
            f.id === feat.id ? { ...f, carved: true } : f
          ),
          revision: base.revision + 1,
        },
      };
    });
  };

  const applyGorgePreset = (preset: 'shallowRavine' | 'canyon') => {
    if (preset === 'shallowRavine') {
      setGorgeMat('limestone');
      setRock('limestone');
      setGorgeLen(34);
      setGorgeWidth(5.5);
      setGorgeDepth(1.8);
      setGorgeWallH(3.2);
      setGorgeMeander(0.45);
      setGorgeScree(38);
      setGorgeCarve(true);
      setGorgeRockfall(false);
      setGorgeChock(false);
      setGorgeRecess('none');
      setMoss(0.6);
      if (isSplineArmed) setBrushRadius?.(2.75);
    } else {
      setGorgeMat('gohrisch');
      setRock('gohrisch');
      setGorgeLen(44);
      setGorgeWidth(7.5);
      setGorgeDepth(3.4);
      setGorgeWallH(8.5);
      setGorgeMeander(0.35);
      setGorgeScree(28);
      setGorgeCarve(true);
      setGorgeRockfall(true);
      setGorgeChock(true);
      setGorgeRecess('left');
      setMoss(0.35);
      if (isSplineArmed) setBrushRadius?.(3.75);
    }
  };

  const toggleDrawSpline = () => {
    if (!setTool || !setBrush) return;
    if (isSplineArmed) {
      setTool('move');
    } else {
      setTool('terrain');
      setBrush('carveGeoloGorge');
      setBrushRadius?.(Math.max(1.8, gorgeWidth * 0.5));
    }
  };

  const toggleDrawEdgeSpline = () => {
    if (!setTool || !setBrush) return;
    if (isEdgeSplineArmed) {
      setTool('move');
    } else {
      setTool('terrain');
      setBrush('carveGeoloEdge');
      setBrushRadius?.(Math.max(1.2, edgeSetback * 1.15));
    }
  };

  const toggleDrawStoneSpline = () => {
    if (!setTool || !setBrush) return;
    if (isStoneSplineArmed) {
      setTool('move');
    } else {
      setTool('terrain');
      setBrush('carveGeoloStones');
      setBrushRadius?.(Math.max(1.4, stoneSpread * 0.55));
    }
  };

  const handlePlaceGorge = () => {
    const view = getCurrentViewTarget();
    addFeature(
      {
        id: makeId('gorge'),
        label: `${gorgeMat === 'gohrisch' ? 'Gohrisch' : gorgeMat === 'limestone' ? 'Limestone' : 'Sandstone'} Gorge`,
        category: 'gorge',
        x: view.x,
        yOffset: 0,
        z: view.z,
        yaw: view.yaw,
        scale,
        seed,
        lod,
        rock: gorgeMat,
        stoneSurface,
        moss,
        weathering: 0.5,
        gorgeMaterial: gorgeMat,
        length: gorgeLen,
        width: gorgeWidth,
        depth: gorgeDepth,
        wallHeight: gorgeWallH,
        meander: gorgeMeander,
        rockfall: gorgeRockfall,
        recess: gorgeRecess,
        chock: gorgeChock,
        scree: gorgeScree,
        carved: gorgeCarve,
      },
      gorgeCarve ? 'gorge' : undefined
    );
  };

  const handlePlaceEdge = () => {
    const view = getCurrentViewTarget();
    if (edgeMode === 'cliffLine') {
      addFeature(
        {
          id: makeId('bank'),
          label: `${cliffKind.charAt(0).toUpperCase() + cliffKind.slice(1)} Bank`,
          category: 'cliffLine',
          x: view.x,
          yOffset: 0,
          z: view.z,
          yaw: view.yaw,
          scale,
          seed,
          lod,
          rock: cliffKind === 'loess' ? 'badland' : cliffKind === 'chalk' ? 'limestone' : cliffKind === 'slate' ? 'granite' : 'sandstone',
          stoneSurface,
          moss,
          weathering: edgeErosion,
          cliffLineKind: cliffKind,
          length: edgeLen,
          height: edgeHeight,
          setback: edgeSetback,
          depth: Math.max(0.8, edgeHeight * 0.45),
          erosion: edgeErosion,
          curve: edgeCurve,
          carved: edgeCarve,
        },
        edgeCarve ? 'edge' : undefined
      );
      return;
    }
    if (edgeMode === 'slateFace') {
      addFeature(
        {
          id: makeId('slate'),
          label: 'Slate Wall',
          category: 'slateFace',
          x: view.x,
          yOffset: 0,
          z: view.z,
          yaw: view.yaw,
          scale,
          seed,
          lod,
          rock: 'granite',
          stoneSurface: stoneSurface === 'none' ? 'slate' : stoneSurface,
          moss,
          weathering: 0.45,
          length: edgeLen,
          height: edgeHeight,
          curve: edgeCurve,
          dipAngle: slateDip,
          rough: slateRough,
          joint: slateJoint,
          plate: slatePlate,
          sheer: slateSheer,
          carved: edgeCarve,
        },
        edgeCarve ? 'edge' : undefined
      );
      return;
    }
    addFeature({
      id: makeId('outcrop'),
      label: `${outcropForm.charAt(0).toUpperCase() + outcropForm.slice(1)} Outcrop`,
      category: 'outcrop',
      x: view.x,
      yOffset: 0,
      z: view.z,
      yaw: view.yaw,
      scale,
      seed,
      lod,
      rock,
      stoneSurface,
      moss,
      weathering: 0.5,
      outcropForm,
      cut: outcropCut,
      detach: outcropDetach,
    });
  };

  const handlePlaceFormation = () => {
    const view = getCurrentViewTarget();
    addFeature({
      id: makeId(selectedForm.form),
      label: selectedForm.label,
      category: 'formation',
      x: view.x,
      yOffset: 0,
      z: view.z,
      yaw: view.yaw,
      scale,
      seed,
      lod,
      rock,
      stoneSurface,
      moss,
      weathering: 0.5,
      formationKind: selectedForm.kind,
      formationForm: selectedForm.form,
      process: formProcess,
      bend: formBend,
      root: 1.2,
    });
  };

  const handlePlaceSoil = () => {
    const view = getCurrentViewTarget();
    addFeature(
      {
        id: makeId('soil'),
        label: activeSoil.label,
        category: 'soilProfile',
        x: view.x,
        yOffset: 0,
        z: view.z,
        yaw: view.yaw,
        scale,
        seed,
        lod,
        rock: 'sandstone',
        moss: 0.25,
        weathering: 0.4,
        soilPreset,
        length: soilLen,
        height: soilHeight,
        curve: 0.16,
        toolMarks: soilToolMarks,
        slumps: soilSlumps,
        carved: true,
      },
      'edge'
    );
  };

  const handlePlaceStone = () => {
    const view = getCurrentViewTarget();
    addFeature({
      id: makeId('stones'),
      label: `${stoneKind.charAt(0).toUpperCase() + stoneKind.slice(1)} ${scatterMode === 'talusFan' ? 'Talus' : scatterMode === 'lining' ? 'Lining' : 'Cluster'}`,
      category: 'stoneScatter',
      x: view.x,
      yOffset: 0,
      z: view.z,
      yaw: view.yaw,
      scale,
      seed,
      lod,
      rock,
      stoneSurface,
      moss,
      weathering: stoneWeathering,
      stoneKind,
      scatterMode,
      count: stoneCount,
      spread: stoneSpread,
      minDia: stoneMinDia,
      maxDia: stoneMaxDia,
      age: stoneAge,
      transport: stoneTransport,
      toolMarks: stoneToolMarks,
    });
  };

  const showBody = embedded || expanded;

  return (
    <section
      className={
        embedded
          ? 'space-y-3'
          : 'p-3 rounded-2xl bg-[#E7ECE5] dark:bg-[#161A17] border border-[#5A8770]/45 space-y-2.5'
      }
    >
      {/* Header */}
      {embedded ? (
        <div className="flex items-center justify-between gap-2 pb-1">
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1A201B] dark:text-[#EEF0EC] leading-tight">
              Geology &amp; Carving
            </div>
            <div className="text-[10px] font-medium text-[#6F7970] dark:text-[#8E9690]">
              GeoloJS · gorges, banks, 28 landforms, slate, soil
            </div>
          </div>
          {features.length > 0 && (
            <span className="text-[10px] font-bold tabular-nums text-[#3E6450] dark:text-[#7FA992]">
              {features.length} placed
            </span>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-full flex items-center justify-between gap-2 text-left"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {expanded ? (
              <ChevronDown size={13} className="text-[#3E6450] dark:text-[#7FA992] shrink-0" />
            ) : (
              <ChevronRight size={13} className="text-[#3E6450] dark:text-[#7FA992] shrink-0" />
            )}
            <Mountain size={13} className="text-[#CF8B57] shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1A201B] dark:text-[#EEF0EC] leading-tight">
                Geology &amp; Carving
              </div>
              <div className="text-[9px] font-semibold tracking-wide text-[#6F7970] dark:text-[#8E9690]">
                GeoloJS · gorges, banks, 28 landforms, slate, soil
              </div>
            </div>
          </div>
          {features.length > 0 && (
            <span className="text-[10px] font-bold tabular-nums text-[#3E6450] dark:text-[#7FA992]">
              {features.length}
            </span>
          )}
        </button>
      )}

      {showBody && (
        <div className="space-y-2.5">
          {/* Category Tabs */}
          <div className="grid grid-cols-5 gap-1">
            {TAB_ITEMS.map((item) => {
              const active = tab === item.id;
              return (
                <SkeuoHoverTip
                  key={item.id}
                  title={item.tipTitle}
                  description={item.tipDesc}
                  tip={item.tipHint}
                  placement="left"
                >
                  <button
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`w-full py-1.5 px-1 rounded-xl border text-center transition-colors ${
                      active
                        ? 'bg-[#5A8770] text-[#F4F7F4] border-[#5A8770]'
                        : 'bg-[#F3F5F2] dark:bg-[#111412] border-transparent text-[#555F56] dark:text-[#CBD4CC] hover:text-[#1A201B] dark:hover:text-[#EEF0EC]'
                    }`}
                  >
                    <div className="text-[10px] font-extrabold leading-tight">{item.label}</div>
                    <div
                      className={`text-[8px] leading-tight ${
                        active ? 'text-[#DCE8E0]' : 'text-[#7A847B] dark:text-[#7B847E]'
                      }`}
                    >
                      {item.sub}
                    </div>
                  </button>
                </SkeuoHoverTip>
              );
            })}
          </div>

          {/* GORGE TAB */}
          {tab === 'gorge' && (
            <div className="space-y-2">
              {/* Quick Dry Shape Presets: Shallow Ravine vs Deep Canyon */}
              <div className="grid grid-cols-2 gap-1.5">
                <SkeuoHoverTip
                  title="Shallow Ravine Preset"
                  description="Loads a **gentle dry rocky gully** lined with mossy limestone walls and loose scree stones."
                  tip="To carve a creek with moving water, switch to **Lock → Water → River** so water, banks & irises sync cleanly."
                  placement="left"
                >
                  <button
                    type="button"
                    onClick={() => applyGorgePreset('shallowRavine')}
                    className={`w-full py-1.5 px-2 rounded-xl border text-left transition-colors ${
                      gorgeWallH <= 3.6 && gorgeDepth <= 2.2
                        ? 'border-[#5A8770] bg-[#5A8770]/15 text-[#2E5440] dark:text-[#9FD1B5]'
                        : 'border-transparent bg-[#F3F5F2] dark:bg-[#111412] text-[#555F56] dark:text-[#CBD4CC]'
                    }`}
                  >
                    <div className="text-[10px] font-extrabold leading-tight">Shallow Ravine</div>
                    <div className="text-[8px] opacity-80 leading-tight">Gentle dry rock gully</div>
                  </button>
                </SkeuoHoverTip>
                <SkeuoHoverTip
                  title="Deep Canyon Preset"
                  description="Loads a **tall dramatic cliff gorge** with rockfall, a chockstone bridge, and an alcove recess."
                  tip="Rotate after placing using the **↻** button in Placed Geology below."
                  placement="left"
                >
                  <button
                    type="button"
                    onClick={() => applyGorgePreset('canyon')}
                    className={`w-full py-1.5 px-2 rounded-xl border text-left transition-colors ${
                      gorgeWallH >= 6 && gorgeDepth >= 2.5
                        ? 'border-[#CF8B57] bg-[#CF8B57]/15 text-[#9A5B2A] dark:text-[#F4C49B]'
                        : 'border-transparent bg-[#F3F5F2] dark:bg-[#111412] text-[#555F56] dark:text-[#CBD4CC]'
                    }`}
                  >
                    <div className="text-[10px] font-extrabold leading-tight">Deep Canyon</div>
                    <div className="text-[8px] opacity-80 leading-tight">Tall dramatic walls</div>
                  </button>
                </SkeuoHoverTip>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {GEOLO_GORGE_MATERIALS.map((gm) => {
                  const active = gorgeMat === gm.id;
                  return (
                    <SkeuoHoverTip
                      key={gm.id}
                      title={gm.label}
                      description={`Uses GeoloJS **${gm.label.replace(' Gorge', '')}** rock textures (${gm.note}) with real layering, fractures, and moss.`}
                      tip="Click to switch the carved walls and bed material before placing."
                      placement="left"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setGorgeMat(gm.id);
                          setRock(gm.id);
                        }}
                        className={`w-full p-1.5 rounded-xl border text-left transition-colors ${
                          active
                            ? 'border-[#CF8B57] bg-[#CF8B57]/15'
                            : 'border-transparent bg-[#F3F5F2] dark:bg-[#111412]'
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/20"
                            style={{ backgroundColor: gm.swatch }}
                          />
                          <span className="text-[10px] font-bold truncate">{gm.label.replace(' Gorge', '')}</span>
                        </div>
                        <div className="text-[8px] text-[#6F7970] dark:text-[#8E9690] truncate mt-0.5">
                          {gm.note}
                        </div>
                      </button>
                    </SkeuoHoverTip>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <SkeuoHoverTip title="Length" description="Total distance the carved stream bed or gorge stretches across your stage." placement="left">
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] font-semibold">
                      <span>Length</span>
                      <span className="tabular-nums text-[#856A28] dark:text-[#DEC37E]">{gorgeLen}m</span>
                    </div>
                    <input type="range" min={16} max={72} step={2} value={gorgeLen} onChange={(e) => setGorgeLen(Number(e.target.value))} className="w-full accent-[#CF8B57]" />
                  </label>
                </SkeuoHoverTip>
                <SkeuoHoverTip title="Width" description="How wide the channel floor is between the two banks." placement="left">
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] font-semibold">
                      <span>Width</span>
                      <span className="tabular-nums text-[#856A28] dark:text-[#DEC37E]">{gorgeWidth.toFixed(1)}m</span>
                    </div>
                    <input type="range" min={3.5} max={16} step={0.5} value={gorgeWidth} onChange={(e) => setGorgeWidth(Number(e.target.value))} className="w-full accent-[#CF8B57]" />
                  </label>
                </SkeuoHoverTip>
                <SkeuoHoverTip title="Carve Depth" description="How deeply the channel cuts down into the terrain heightmap." tip="Keep around **1.0–1.8m** for a gentle forest stream, or **3m+** for a deep ravine." placement="left">
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] font-semibold">
                      <span>Carve Depth</span>
                      <span className="tabular-nums text-[#0EA5E9]">{gorgeDepth.toFixed(1)}m</span>
                    </div>
                    <input type="range" min={0.8} max={8} step={0.2} value={gorgeDepth} onChange={(e) => setGorgeDepth(Number(e.target.value))} className="w-full accent-[#0EA5E9]" />
                  </label>
                </SkeuoHoverTip>
                <SkeuoHoverTip title="Cliff Height" description="Height of the 3D rocky side walls lining the carved channel." tip="Set low (**2.5m**) for stream banks; raise higher for dramatic canyon walls." placement="left">
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] font-semibold">
                      <span>Cliff Height</span>
                      <span className="tabular-nums text-[#856A28] dark:text-[#DEC37E]">{gorgeWallH.toFixed(1)}m</span>
                    </div>
                    <input type="range" min={2.5} max={14} step={0.5} value={gorgeWallH} onChange={(e) => setGorgeWallH(Number(e.target.value))} className="w-full accent-[#CF8B57]" />
                  </label>
                </SkeuoHoverTip>
                <SkeuoHoverTip title="Meander" description="Controls how much the stream or gorge bends in a natural S-curve." placement="left">
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] font-semibold">
                      <span>Meander</span>
                      <span className="tabular-nums">{Math.round(gorgeMeander * 100)}%</span>
                    </div>
                    <input type="range" min={0} max={0.8} step={0.05} value={gorgeMeander} onChange={(e) => setGorgeMeander(Number(e.target.value))} className="w-full accent-[#5A8770]" />
                  </label>
                </SkeuoHoverTip>
                <SkeuoHoverTip title="Scree Stones" description="Number of loose rocks and cobbles scattered along the bottom edges of the channel." placement="left">
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-[10px] font-semibold">
                      <span>Scree Stones</span>
                      <span className="tabular-nums">{gorgeScree}</span>
                    </div>
                    <input type="range" min={0} max={96} step={4} value={gorgeScree} onChange={(e) => setGorgeScree(Number(e.target.value))} className="w-full accent-[#5A8770]" />
                  </label>
                </SkeuoHoverTip>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                <SkeuoHoverTip title="Carve Terrain" description="When checked, actually cuts the ground heightmap and paints rocky cobble/sand along the floor so the 3D walls blend into your terrain." placement="left">
                  <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] cursor-pointer">
                    <input type="checkbox" checked={gorgeCarve} onChange={(e) => setGorgeCarve(e.target.checked)} className="accent-[#0EA5E9]" />
                    <span>Carve terrain</span>
                  </label>
                </SkeuoHoverTip>
                <SkeuoHoverTip title="Rockfall" description="Adds tumbled boulders spilling down from one bank into the channel." placement="left">
                  <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] cursor-pointer">
                    <input type="checkbox" checked={gorgeRockfall} onChange={(e) => setGorgeRockfall(e.target.checked)} className="accent-[#CF8B57]" />
                    <span>Rockfall</span>
                  </label>
                </SkeuoHoverTip>
                <SkeuoHoverTip title="Chockstone" description="Wedges a giant boulder across the channel like a natural stepping stone or mini arch." placement="left">
                  <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] cursor-pointer">
                    <input type="checkbox" checked={gorgeChock} onChange={(e) => setGorgeChock(e.target.checked)} className="accent-[#CF8B57]" />
                    <span>Chockstone</span>
                  </label>
                </SkeuoHoverTip>
                <SkeuoHoverTip title="Erosion Recess" description="Carves a curved overhang alcove into the left or right bank wall." placement="left">
                  <select
                    value={gorgeRecess}
                    onChange={(e) => setGorgeRecess(e.target.value as 'none' | 'left' | 'right')}
                    className="px-1.5 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] text-[10px] font-bold border border-[#BAC4BB]/50 dark:border-white/[0.08]"
                  >
                    <option value="none">No Recess</option>
                    <option value="left">Left Recess</option>
                    <option value="right">Right Recess</option>
                  </select>
                </SkeuoHoverTip>
              </div>

              {setTool && setBrush ? (
                <div className="space-y-1.5">
                  <SkeuoHoverTip
                    title={isSplineArmed ? 'Spline Drawing Active' : 'Draw Gorge Spline'}
                    description="Click this, then **left-click & drag a curve directly on the 3D ground** to trace the path of a dry canyon or rocky ravine."
                    tip="Need moving water, creeks, or waterfalls? Use **Lock → Water → Draw Spline** so banks, foam, ice & foliage stay unified."
                    placement="left"
                  >
                    <button
                      type="button"
                      data-testid="geolo-draw-spline-btn"
                      onClick={toggleDrawSpline}
                      className={`w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-extrabold transition-all border-2 ${
                        isSplineArmed
                          ? 'bg-[#DEC37E] text-[#171C18] border-[#3B2E0D] shadow-[inset_0_2px_0_rgba(255,255,255,0.65),0_3px_0_rgba(10,20,14,0.45)]'
                          : 'bg-[#CF8B57] hover:opacity-95 text-white border-[#9A5B2A]'
                      }`}
                    >
                      <PenTool size={13} />
                      <span>
                        {isSplineArmed
                          ? 'Drawing Active — Drag on Stage (Click to Stop)'
                          : 'Draw Gorge Spline'}
                      </span>
                    </button>
                  </SkeuoHoverTip>

                  <SkeuoHoverTip
                    title="Quick Stamp in View"
                    description="Instantly drops a straight/meandering dry gorge preset right at the center of your camera without drawing a spline."
                    placement="left"
                  >
                    <button
                      type="button"
                      onClick={handlePlaceGorge}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/60 dark:border-white/[0.1] hover:border-[#CF8B57] text-[10px] font-bold text-[#3C463E] dark:text-[#CBD4CC]"
                    >
                      <Mountain size={11} />
                      <span>Or Stamp Gorge in View</span>
                    </button>
                  </SkeuoHoverTip>
                </div>
              ) : (
                <SkeuoHoverTip
                  title="Carve in Viewfinder"
                  description="Aim your Story camera at the spot you want, then click here to **carve the terrain** and place the matching 3D GeoloJS rock walls and bed."
                  tip="Need water & river foliage? Open **Lock → Water** instead."
                  placement="left"
                >
                  <button
                    type="button"
                    onClick={handlePlaceGorge}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#CF8B57] hover:opacity-95 text-white text-xs font-extrabold transition-opacity"
                  >
                    <Mountain size={13} />
                    <span>Carve Gorge in View</span>
                    <span className="text-[9px] font-semibold opacity-80">GeoloJS</span>
                  </button>
                </SkeuoHoverTip>
              )}

              <p className="text-[9px] leading-snug text-[#555F56] dark:text-[#98A69B] px-0.5">
                {isSplineArmed
                  ? 'Drag a smooth path across the ground and release to carve. Right-click drag to orbit.'
                  : 'Use **Lock → Water** for creeks, rivers & waterfalls with matching banks and foliage.'}
              </p>
            </div>
          )}

          {/* EDGES TAB (Banks, Cliff-Lines, Slate, Outcrops) */}
          {tab === 'edges' && (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    {
                      id: 'cliffLine',
                      label: 'Bank Cut',
                      sub: 'loess·chalk·sand',
                      tip: 'Stepped cliff-line bank ideal for **stream edges**, bluffs, and chalk or sandstone cuts. Can raise a terrace behind it.',
                    },
                    {
                      id: 'slateFace',
                      label: 'Slate Wall',
                      sub: 'cleaved plates',
                      tip: 'Sharp layered **slate cliff** with angled rock plates, joints, and optional sheer drop.',
                    },
                    {
                      id: 'outcrop',
                      label: 'Outcrop',
                      sub: 'shelf·alcove',
                      tip: 'Standalone **rock shelf**, overhang, or mossy alcove you can tuck beside Nigel’s log or a stream bend.',
                    },
                  ] as { id: EdgeMode; label: string; sub: string; tip: string }[]
                ).map((m) => (
                  <SkeuoHoverTip key={m.id} title={m.label} description={m.tip} placement="left">
                    <button
                      type="button"
                      onClick={() => setEdgeMode(m.id)}
                      className={`w-full py-1.5 px-1 rounded-xl border text-center transition-colors ${
                        edgeMode === m.id
                          ? 'border-[#CF8B57] bg-[#CF8B57]/15 text-[#1A201B] dark:text-[#EEF0EC]'
                          : 'border-transparent bg-[#F3F5F2] dark:bg-[#111412] text-[#555F56] dark:text-[#CBD4CC]'
                      }`}
                    >
                      <div className="text-[10px] font-extrabold">{m.label}</div>
                      <div className="text-[8px] text-[#6F7970] dark:text-[#8E9690]">{m.sub}</div>
                    </button>
                  </SkeuoHoverTip>
                ))}
              </div>

              {edgeMode === 'cliffLine' && (
                <>
                  <div className="grid grid-cols-2 gap-1.5">
                    {GEOLO_CLIFF_LINE_KINDS.map((ck) => (
                      <button
                        key={ck.id}
                        type="button"
                        onClick={() => setCliffKind(ck.id)}
                        className={`flex items-center gap-1.5 p-1.5 rounded-xl border text-left ${
                          cliffKind === ck.id
                            ? 'border-[#5A8770] bg-[#5A8770]/15'
                            : 'border-transparent bg-[#F3F5F2] dark:bg-[#111412]'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/20" style={{ backgroundColor: ck.swatch }} />
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold truncate">{ck.label}</div>
                          <div className="text-[8px] text-[#6F7970] dark:text-[#8E9690] truncate">{ck.note}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-0.5">
                      <div className="flex justify-between text-[10px] font-semibold">
                        <span>Length</span><span className="tabular-nums">{edgeLen}m</span>
                      </div>
                      <input type="range" min={6} max={42} step={1} value={edgeLen} onChange={(e) => setEdgeLen(Number(e.target.value))} className="w-full accent-[#CF8B57]" />
                    </label>
                    <label className="space-y-0.5">
                      <div className="flex justify-between text-[10px] font-semibold">
                        <span>Height</span><span className="tabular-nums">{edgeHeight.toFixed(1)}m</span>
                      </div>
                      <input type="range" min={1.2} max={10} step={0.2} value={edgeHeight} onChange={(e) => setEdgeHeight(Number(e.target.value))} className="w-full accent-[#CF8B57]" />
                    </label>
                    <label className="space-y-0.5">
                      <div className="flex justify-between text-[10px] font-semibold">
                        <span>Setback</span><span className="tabular-nums">{edgeSetback.toFixed(1)}m</span>
                      </div>
                      <input type="range" min={0.2} max={4} step={0.1} value={edgeSetback} onChange={(e) => setEdgeSetback(Number(e.target.value))} className="w-full accent-[#5A8770]" />
                    </label>
                    <label className="space-y-0.5">
                      <div className="flex justify-between text-[10px] font-semibold">
                        <span>Erosion</span><span className="tabular-nums">{Math.round(edgeErosion * 100)}%</span>
                      </div>
                      <input type="range" min={0} max={1} step={0.05} value={edgeErosion} onChange={(e) => setEdgeErosion(Number(e.target.value))} className="w-full accent-[#5A8770]" />
                    </label>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] font-semibold">
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={edgeCarve} onChange={(e) => setEdgeCarve(e.target.checked)} className="accent-[#5A8770]" />
                      <span>Raise bank terrace</span>
                    </label>
                    <label className="flex items-center gap-1.5 w-32">
                      <span>Curve</span>
                      <input type="range" min={-0.6} max={0.6} step={0.05} value={edgeCurve} onChange={(e) => setEdgeCurve(Number(e.target.value))} className="w-full accent-[#856A28]" />
                    </label>
                  </div>
                </>
              )}

              {edgeMode === 'slateFace' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-0.5">
                      <div className="flex justify-between text-[10px] font-semibold">
                        <span>Length</span><span className="tabular-nums">{edgeLen}m</span>
                      </div>
                      <input type="range" min={5} max={32} step={1} value={edgeLen} onChange={(e) => setEdgeLen(Number(e.target.value))} className="w-full accent-[#5A8770]" />
                    </label>
                    <label className="space-y-0.5">
                      <div className="flex justify-between text-[10px] font-semibold">
                        <span>Height</span><span className="tabular-nums">{edgeHeight.toFixed(1)}m</span>
                      </div>
                      <input type="range" min={1.5} max={10} step={0.2} value={edgeHeight} onChange={(e) => setEdgeHeight(Number(e.target.value))} className="w-full accent-[#5A8770]" />
                    </label>
                    <label className="space-y-0.5">
                      <div className="flex justify-between text-[10px] font-semibold">
                        <span>Dip Angle</span><span className="tabular-nums">{slateDip}°</span>
                      </div>
                      <input type="range" min={0} max={70} step={2} value={slateDip} onChange={(e) => setSlateDip(Number(e.target.value))} className="w-full accent-[#CF8B57]" />
                    </label>
                    <label className="space-y-0.5">
                      <div className="flex justify-between text-[10px] font-semibold">
                        <span>Plate Size</span><span className="tabular-nums">{slatePlate.toFixed(2)}m</span>
                      </div>
                      <input type="range" min={0.2} max={1.6} step={0.05} value={slatePlate} onChange={(e) => setSlatePlate(Number(e.target.value))} className="w-full accent-[#CF8B57]" />
                    </label>
                    <label className="space-y-0.5">
                      <div className="flex justify-between text-[10px] font-semibold">
                        <span>Roughness</span><span className="tabular-nums">{Math.round(slateRough * 100)}%</span>
                      </div>
                      <input type="range" min={0} max={1} step={0.05} value={slateRough} onChange={(e) => setSlateRough(Number(e.target.value))} className="w-full accent-[#5A8770]" />
                    </label>
                    <label className="space-y-0.5">
                      <div className="flex justify-between text-[10px] font-semibold">
                        <span>Jointing</span><span className="tabular-nums">{Math.round(slateJoint * 100)}%</span>
                      </div>
                      <input type="range" min={0.1} max={1} step={0.05} value={slateJoint} onChange={(e) => setSlateJoint(Number(e.target.value))} className="w-full accent-[#5A8770]" />
                    </label>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] font-semibold">
                    <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] cursor-pointer">
                      <input type="checkbox" checked={slateSheer} onChange={(e) => setSlateSheer(e.target.checked)} className="accent-[#5A8770]" />
                      <span>Sheer cliff</span>
                    </label>
                    <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] cursor-pointer">
                      <input type="checkbox" checked={edgeCarve} onChange={(e) => setEdgeCarve(e.target.checked)} className="accent-[#5A8770]" />
                      <span>Raise bank behind</span>
                    </label>
                  </div>
                </div>
              )}

              {edgeMode === 'outcrop' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-4 gap-1">
                    {GEOLO_OUTCROP_FORMS.map((of) => (
                      <button
                        key={of.id}
                        type="button"
                        onClick={() => setOutcropForm(of.id)}
                        className={`p-1.5 rounded-xl border text-center ${
                          outcropForm === of.id
                            ? 'border-[#CF8B57] bg-[#CF8B57]/15'
                            : 'border-transparent bg-[#F3F5F2] dark:bg-[#111412]'
                        }`}
                      >
                        <div className="text-[10px] font-bold">{of.label}</div>
                        <div className="text-[7px] text-[#6F7970] dark:text-[#8E9690] leading-tight mt-0.5">{of.note}</div>
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] font-semibold">
                    <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] cursor-pointer">
                      <input type="checkbox" checked={outcropCut} onChange={(e) => setOutcropCut(e.target.checked)} className="accent-[#CF8B57]" />
                      <span>Quarried cut</span>
                    </label>
                    <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] cursor-pointer">
                      <input type="checkbox" checked={outcropDetach} onChange={(e) => setOutcropDetach(e.target.checked)} className="accent-[#CF8B57]" />
                      <span>Detached slab</span>
                    </label>
                  </div>
                </div>
              )}

              {setTool && setBrush && edgeMode !== 'outcrop' ? (
                <div className="space-y-1.5">
                  <SkeuoHoverTip
                    title={
                      isEdgeSplineArmed
                        ? 'Drawing Edge Spline'
                        : edgeMode === 'slateFace'
                          ? 'Draw Slate Wall Spline'
                          : 'Draw Bank Edge Spline'
                    }
                    description="Click this, then **left-click & drag along a hillside or stream shore** to sculpt a curved bank cut or slate wall right where you draw."
                    tip="With **Raise bank terrace** checked, it lifts the ground smoothly behind the wall."
                    placement="left"
                  >
                    <button
                      type="button"
                      data-testid="geolo-draw-edge-spline-btn"
                      onClick={toggleDrawEdgeSpline}
                      className={`w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-extrabold transition-all border-2 ${
                        isEdgeSplineArmed
                          ? 'bg-[#DEC37E] text-[#171C18] border-[#3B2E0D] shadow-[inset_0_2px_0_rgba(255,255,255,0.65),0_3px_0_rgba(10,20,14,0.45)]'
                          : 'bg-[#CF8B57] hover:opacity-95 text-white border-[#9A5B2A]'
                      }`}
                    >
                      <PenTool size={13} />
                      <span>
                        {isEdgeSplineArmed
                          ? 'Drawing Active — Drag on Stage (Click to Stop)'
                          : edgeMode === 'slateFace'
                            ? 'Draw Slate Wall Spline'
                            : 'Draw Bank Edge Spline'}
                      </span>
                    </button>
                  </SkeuoHoverTip>

                  <SkeuoHoverTip
                    title="Quick Stamp in View"
                    description="Drops this edge straight at your camera center without drawing a spline."
                    placement="left"
                  >
                    <button
                      type="button"
                      onClick={handlePlaceEdge}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/60 dark:border-white/[0.1] hover:border-[#CF8B57] text-[10px] font-bold text-[#3C463E] dark:text-[#CBD4CC]"
                    >
                      <Scissors size={11} />
                      <span>Or Stamp {edgeMode === 'slateFace' ? 'Slate Wall' : 'Bank Cut'} in View</span>
                    </button>
                  </SkeuoHoverTip>
                </div>
              ) : (
                <SkeuoHoverTip
                  title={`Place ${edgeMode === 'cliffLine' ? 'Bank Cut' : edgeMode === 'slateFace' ? 'Slate Wall' : 'Outcrop'}`}
                  description="Drops this edge right at your Story viewfinder target. If **Raise bank terrace** is checked, it also shapes the ground behind it."
                  tip="Rotate it 30° at a time in **Placed Geology** below to line it up along your stream."
                  placement="left"
                >
                  <button
                    type="button"
                    onClick={handlePlaceEdge}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#CF8B57] hover:opacity-95 text-white text-xs font-extrabold transition-opacity"
                  >
                    <Scissors size={13} />
                    <span>
                      Place {edgeMode === 'cliffLine' ? 'Bank Cut' : edgeMode === 'slateFace' ? 'Slate Wall' : 'Outcrop'} in View
                    </span>
                    <span className="text-[9px] font-semibold opacity-80">GeoloJS</span>
                  </button>
                </SkeuoHoverTip>
              )}
            </div>
          )}

          {/* FORMS TAB (All 7 families, 28 formations) */}
          {tab === 'forms' && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1">
                {GEOLO_FORMATION_GROUPS.map((g) => {
                  const active = formKind === g.kind;
                  return (
                    <button
                      key={g.kind}
                      type="button"
                      onClick={() => {
                        setFormKind(g.kind);
                        const first = GEOLO_FORMATIONS.find((f) => f.kind === g.kind);
                        if (first) {
                          setFormId(first.form);
                          setRock(first.defaultRock);
                          setFormProcess(first.defaultProcess);
                        }
                      }}
                      className={`px-2 py-1 rounded-lg border text-[10px] font-bold transition-colors ${
                        active
                          ? 'bg-[#DEC37E] text-[#1B1D19] border-[#DEC37E]'
                          : 'bg-[#F3F5F2] dark:bg-[#111412] border-transparent text-[#555F56] dark:text-[#CBD4CC]'
                      }`}
                    >
                      <span>{g.label}</span>
                      <span className="ml-1 text-[8px] opacity-70">{g.smallType}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
                {visibleForms.map((f) => {
                  const active = selectedForm.form === f.form;
                  return (
                    <button
                      key={f.form}
                      type="button"
                      onClick={() => {
                        setFormId(f.form);
                        setRock(f.defaultRock);
                        setFormProcess(f.defaultProcess);
                      }}
                      className={`p-1.5 rounded-xl border text-left transition-colors ${
                        active
                          ? 'border-[#5A8770] bg-[#5A8770]/15'
                          : 'border-transparent bg-[#F3F5F2] dark:bg-[#111412] hover:border-[#BAC4BB]/60'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/20" style={{ backgroundColor: f.swatch }} />
                        <span className="text-[10px] font-extrabold truncate">{f.label}</span>
                      </div>
                      <div className="text-[8px] text-[#6F7970] dark:text-[#8E9690] truncate mt-0.5">
                        {f.tag} · {f.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>{selectedForm.processLabel}</span>
                    <span className="tabular-nums text-[#3E6450] dark:text-[#7FA992]">
                      {Math.round(formProcess * 100)}%
                    </span>
                  </div>
                  <input type="range" min={0} max={1} step={0.05} value={formProcess} onChange={(e) => setFormProcess(Number(e.target.value))} className="w-full accent-[#5A8770]" />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>Bend / Lean</span>
                    <span className="tabular-nums">{formBend.toFixed(2)}</span>
                  </div>
                  <input type="range" min={-1} max={1} step={0.05} value={formBend} onChange={(e) => setFormBend(Number(e.target.value))} className="w-full accent-[#DEC37E]" />
                </label>
              </div>

              <SkeuoHoverTip
                title={`Place ${selectedForm.label}`}
                description={`Places **${selectedForm.label}** (${selectedForm.desc}) right where your camera is aiming, textured with the **Rock Lithology** & **Surface Grain** below.`}
                tip="After placing, check how many natural **growth sites** it has for ferns & moss."
                placement="left"
              >
                <button
                  type="button"
                  onClick={handlePlaceFormation}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#5A8770] hover:opacity-95 text-[#F4F7F4] text-xs font-extrabold transition-opacity"
                >
                  <Plus size={13} />
                  <span>Place {selectedForm.label} in View</span>
                  <span className="text-[9px] font-semibold opacity-80">GeoloJS</span>
                </button>
              </SkeuoHoverTip>
            </div>
          )}

          {/* SOIL PROFILE TAB */}
          {tab === 'soil' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                {GEOLO_SOIL_PRESETS.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => setSoilPreset(sp.id)}
                    className={`p-1.5 rounded-xl border text-left ${
                      soilPreset === sp.id
                        ? 'border-[#8C623D] bg-[#8C623D]/15'
                        : 'border-transparent bg-[#F3F5F2] dark:bg-[#111412]'
                    }`}
                  >
                    <div className="text-[10px] font-extrabold truncate">{sp.label}</div>
                    <div className="flex h-2 w-full rounded overflow-hidden mt-1 border border-black/15">
                      {sp.horizons.map((h) => (
                        <span key={h.label} style={{ backgroundColor: h.color, flex: h.ratio }} />
                      ))}
                    </div>
                  </button>
                ))}
              </div>

              {/* Cross-Section Inspector */}
              <div className="p-2 rounded-xl bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/50 dark:border-white/[0.06] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
                    Horizon Cross-Section
                  </span>
                  <span className="text-[8px] text-[#6F7970] dark:text-[#8E9690]">{activeSoil.tag}</span>
                </div>
                <div className="w-full h-14 rounded-lg overflow-hidden border border-black/20 flex flex-col">
                  {activeSoil.horizons.map((h) => (
                    <div
                      key={h.label}
                      className="flex items-center justify-between px-2 text-[8px] font-bold text-white/95"
                      style={{
                        backgroundColor: h.color,
                        flex: h.ratio,
                        textShadow: '0 1px 2px rgba(0,0,0,0.6)',
                      }}
                    >
                      <span>{h.label}</span>
                      <span className="tabular-nums opacity-85">{Math.round(h.ratio * 100)}%</span>
                    </div>
                  ))}
                </div>
                <p className="text-[9px] text-[#6F7970] dark:text-[#8E9690] leading-snug">
                  {activeSoil.desc}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>Length</span><span className="tabular-nums">{soilLen}m</span>
                  </div>
                  <input type="range" min={5} max={28} step={1} value={soilLen} onChange={(e) => setSoilLen(Number(e.target.value))} className="w-full accent-[#8C623D]" />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>Cut Height</span><span className="tabular-nums">{soilHeight.toFixed(1)}m</span>
                  </div>
                  <input type="range" min={1.2} max={6} step={0.2} value={soilHeight} onChange={(e) => setSoilHeight(Number(e.target.value))} className="w-full accent-[#8C623D]" />
                </label>
              </div>

              <div className="flex items-center gap-2 text-[10px] font-semibold">
                <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] cursor-pointer">
                  <input type="checkbox" checked={soilSlumps} onChange={(e) => setSoilSlumps(e.target.checked)} className="accent-[#8C623D]" />
                  <span>Slumps</span>
                </label>
                <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] cursor-pointer">
                  <input type="checkbox" checked={soilToolMarks} onChange={(e) => setSoilToolMarks(e.target.checked)} className="accent-[#8C623D]" />
                  <span>Excavation tool marks</span>
                </label>
              </div>

              <SkeuoHoverTip
                title="Place Soil Cut-Bank"
                description="Carves a stepped terrace and places a sliced earth bank showing real geological **soil horizons** (topsoil, subsoil, clay, bedrock)."
                tip="Looks wonderful along eroded forest paths and curving creek bends."
                placement="left"
              >
                <button
                  type="button"
                  onClick={handlePlaceSoil}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#8C623D] hover:opacity-95 text-white text-xs font-extrabold transition-opacity"
                >
                  <Layers size={13} />
                  <span>Place Soil Cut-Bank</span>
                  <span className="text-[9px] font-semibold opacity-80">GeoloJS</span>
                </button>
              </SkeuoHoverTip>
            </div>
          )}

          {/* STONE SCATTER TAB */}
          {tab === 'stone' && (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    {
                      id: 'cluster',
                      label: 'Cluster',
                      sub: 'area scatter',
                      tip: 'Scatters natural boulders and pebbles across a mossy patch in front of your camera.',
                    },
                    {
                      id: 'talusFan',
                      label: 'Talus Fan',
                      sub: 'cliff fall',
                      tip: 'Fans fallen angular rock debris down from the base of a cliff or gorge wall.',
                    },
                    {
                      id: 'lining',
                      label: 'Bank Lining',
                      sub: 'channel edge',
                      tip: 'Lines rocks in a natural row right along a **stream bed** or river bank. Try raising **River Wear** for smooth rounded pebbles!',
                    },
                  ] as { id: 'cluster' | 'talusFan' | 'lining'; label: string; sub: string; tip: string }[]
                ).map((m) => (
                  <SkeuoHoverTip key={m.id} title={m.label} description={m.tip} placement="left">
                    <button
                      type="button"
                      onClick={() => setScatterMode(m.id)}
                      className={`w-full py-1.5 px-1 rounded-xl border text-center ${
                        scatterMode === m.id
                          ? 'border-[#5A8770] bg-[#5A8770]/15'
                          : 'border-transparent bg-[#F3F5F2] dark:bg-[#111412]'
                      }`}
                    >
                      <div className="text-[10px] font-bold">{m.label}</div>
                      <div className="text-[8px] text-[#6F7970] dark:text-[#8E9690]">{m.sub}</div>
                    </button>
                  </SkeuoHoverTip>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-1">
                {GEOLO_STONE_KINDS.map((sk) => (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() => setStoneKind(sk.id)}
                    className={`p-1 rounded-lg border text-center ${
                      stoneKind === sk.id
                        ? 'border-[#DEC37E] bg-[#DEC37E]/20 text-[#1A201B] dark:text-[#EEF0EC]'
                        : 'border-transparent bg-[#F3F5F2] dark:bg-[#111412] text-[#555F56] dark:text-[#CBD4CC]'
                    }`}
                  >
                    <div className="text-[9px] font-bold">{sk.label}</div>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>Count</span><span className="tabular-nums">{stoneCount}</span>
                  </div>
                  <input type="range" min={1} max={36} step={1} value={stoneCount} onChange={(e) => setStoneCount(Number(e.target.value))} className="w-full accent-[#5A8770]" />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>Spread</span><span className="tabular-nums">{stoneSpread.toFixed(1)}m</span>
                  </div>
                  <input type="range" min={2.5} max={16} step={0.5} value={stoneSpread} onChange={(e) => setStoneSpread(Number(e.target.value))} className="w-full accent-[#5A8770]" />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>Min / Max Ø</span><span className="tabular-nums">{stoneMinDia.toFixed(1)}–{stoneMaxDia.toFixed(1)}m</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <input type="range" min={0.15} max={1.2} step={0.05} value={stoneMinDia} onChange={(e) => setStoneMinDia(Number(e.target.value))} className="w-full accent-[#DEC37E]" />
                    <input type="range" min={0.4} max={3.0} step={0.1} value={stoneMaxDia} onChange={(e) => setStoneMaxDia(Number(e.target.value))} className="w-full accent-[#DEC37E]" />
                  </div>
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>Weathering</span><span className="tabular-nums">{Math.round(stoneWeathering * 100)}%</span>
                  </div>
                  <input type="range" min={0} max={1} step={0.05} value={stoneWeathering} onChange={(e) => setStoneWeathering(Number(e.target.value))} className="w-full accent-[#CF8B57]" />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>Age / Patina</span><span className="tabular-nums">{Math.round(stoneAge * 100)}%</span>
                  </div>
                  <input type="range" min={0} max={1} step={0.05} value={stoneAge} onChange={(e) => setStoneAge(Number(e.target.value))} className="w-full accent-[#CF8B57]" />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold">
                    <span>River Wear</span><span className="tabular-nums">{Math.round(stoneTransport * 100)}%</span>
                  </div>
                  <input type="range" min={0} max={1} step={0.05} value={stoneTransport} onChange={(e) => setStoneTransport(Number(e.target.value))} className="w-full accent-[#0EA5E9]" />
                </label>
              </div>

              <label className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] cursor-pointer">
                <input type="checkbox" checked={stoneToolMarks} onChange={(e) => setStoneToolMarks(e.target.checked)} className="accent-[#5A8770]" />
                <span>Chisel / tool marks</span>
              </label>

              {setTool && setBrush ? (
                <div className="space-y-1.5">
                  <SkeuoHoverTip
                    title={isStoneSplineArmed ? 'Drawing Stone Path' : 'Draw Stone Path Spline'}
                    description="Click this, then **left-click & drag along a stream bank, trail, or cliff base** to scatter GeoloJS stones & boulders along that exact curve."
                    tip="Pick **Bank Lining** above and higher **River Wear** to lay smooth mossy cobbles beside water!"
                    placement="left"
                  >
                    <button
                      type="button"
                      data-testid="geolo-draw-stone-spline-btn"
                      onClick={toggleDrawStoneSpline}
                      className={`w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-extrabold transition-all border-2 ${
                        isStoneSplineArmed
                          ? 'bg-[#DEC37E] text-[#171C18] border-[#3B2E0D] shadow-[inset_0_2px_0_rgba(255,255,255,0.65),0_3px_0_rgba(10,20,14,0.45)]'
                          : 'bg-[#5A8770] hover:opacity-95 text-[#F4F7F4] border-[#3E6450]'
                      }`}
                    >
                      <PenTool size={13} />
                      <span>
                        {isStoneSplineArmed
                          ? 'Drawing Active — Drag on Stage (Click to Stop)'
                          : 'Draw Stone Path Spline'}
                      </span>
                    </button>
                  </SkeuoHoverTip>

                  <SkeuoHoverTip
                    title="Scatter Stones in View"
                    description="Drops a cluster or talus fan straight at your camera target without drawing a path."
                    placement="left"
                  >
                    <button
                      type="button"
                      onClick={handlePlaceStone}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/60 dark:border-white/[0.1] hover:border-[#5A8770] text-[10px] font-bold text-[#3C463E] dark:text-[#CBD4CC]"
                    >
                      <Sparkles size={11} />
                      <span>Or Scatter Stones in View</span>
                    </button>
                  </SkeuoHoverTip>
                </div>
              ) : (
                <SkeuoHoverTip
                  title="Scatter Stones in View"
                  description="Drops your chosen stones right where your camera is aiming."
                  tip="Switch to **Bank Lining** + higher **River Wear** to frame a stream bank beautifully."
                  placement="left"
                >
                  <button
                    type="button"
                    onClick={handlePlaceStone}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#5A8770] hover:opacity-95 text-[#F4F7F4] text-xs font-extrabold transition-opacity"
                  >
                    <Sparkles size={13} />
                    <span>Scatter GeoloJS Stones</span>
                    <span className="text-[9px] font-semibold opacity-80">in view</span>
                  </button>
                </SkeuoHoverTip>
              )}
            </div>
          )}

          {/* Shared Material / Surface / Scale / Seed Bar */}
          <div className="pt-2 border-t border-[#BAC4BB]/60 dark:border-white/[0.06] space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <SkeuoHoverTip
                title="Rock Lithology"
                description="Chooses the geological **stone type** (color bands, cracks, roughness) for newly placed GeoloJS features."
                placement="left"
              >
                <label className="block space-y-0.5">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-[#6F7970] dark:text-[#8E9690]">
                    Rock Lithology
                  </span>
                  <select
                    value={rock}
                    onChange={(e) => setRock(e.target.value as GeoloRock)}
                    className="w-full px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/60 dark:border-white/[0.08] text-[10px] font-bold"
                  >
                    {GEOLO_ROCK_OPTIONS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label} — {r.note}
                      </option>
                    ))}
                  </select>
                </label>
              </SkeuoHoverTip>
              <SkeuoHoverTip
                title="Surface Grain"
                description="Layers an extra close-up micro-texture (like **slate**, **marble**, **dune**, or **fractured**) over the rock."
                placement="left"
              >
                <label className="block space-y-0.5">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-[#6F7970] dark:text-[#8E9690]">
                    Surface Grain
                  </span>
                  <select
                    value={stoneSurface}
                    onChange={(e) => setStoneSurface(e.target.value as GeoloStoneSurface | 'none')}
                    className="w-full px-2 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/60 dark:border-white/[0.08] text-[10px] font-bold"
                  >
                    {GEOLO_STONE_SURFACES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              </SkeuoHoverTip>
            </div>

            <div className="grid grid-cols-3 gap-2 items-end">
              <SkeuoHoverTip title="Scale" description="Overall size multiplier applied when you place the next feature." placement="left">
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[9px] font-bold text-[#6F7970] dark:text-[#8E9690]">
                    <span>SCALE</span><span className="tabular-nums">{scale.toFixed(1)}×</span>
                  </div>
                  <input type="range" min={0.4} max={2.5} step={0.1} value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full accent-[#DEC37E]" />
                </label>
              </SkeuoHoverTip>
              <SkeuoHoverTip title="Moss Coverage" description="Blends soft woodland moss onto upward-facing rock ledges — perfect for damp forest glades and stream banks." placement="left">
                <label className="block space-y-0.5">
                  <div className="flex justify-between text-[9px] font-bold text-[#6F7970] dark:text-[#8E9690]">
                    <span>MOSS</span><span className="tabular-nums">{Math.round(moss * 100)}%</span>
                  </div>
                  <input type="range" min={0} max={1} step={0.05} value={moss} onChange={(e) => setMoss(Number(e.target.value))} className="w-full accent-[#5A8770]" />
                </label>
              </SkeuoHoverTip>
              <SkeuoHoverTip title="Seed Number" description="Controls the random rock shape. Hit the dice button to roll a fresh natural variation." placement="left">
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(Number.isFinite(Number(e.target.value)) ? Math.round(Number(e.target.value)) : 42)}
                    className="w-full min-w-0 px-1.5 py-1 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/60 dark:border-white/[0.08] text-[10px] font-mono font-bold tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={randomizeSeed}
                    aria-label="Randomize seed"
                    className="p-1.5 rounded-lg bg-[#F3F5F2] dark:bg-[#111412] hover:text-[#CF8B57] border border-[#BAC4BB]/60 dark:border-white/[0.08]"
                  >
                    <Dice5 size={11} />
                  </button>
                </div>
              </SkeuoHoverTip>
            </div>

            <div className="flex items-center justify-between text-[9px] font-semibold text-[#6F7970] dark:text-[#8E9690]">
              <span className="inline-flex items-center gap-1">
                <Compass size={10} />
                Places at viewfinder target
              </span>
              <SkeuoHoverTip
                title="Mesh Detail (LOD)"
                description="**Near** = highest hero detail for close-ups. **Mid** = balanced. **Far** = lightest geometry for distant hills."
                placement="left"
              >
                <div className="flex items-center gap-1">
                  {(['near', 'mid', 'far'] as GeoloLod[]).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setLod(tier)}
                      className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase ${
                        lod === tier
                          ? 'bg-[#DEC37E]/25 text-[#856A28] dark:text-[#DEC37E]'
                          : 'bg-[#F3F5F2] dark:bg-[#111412]'
                      }`}
                    >
                      {tier}
                    </button>
                  ))}
                </div>
              </SkeuoHoverTip>
            </div>
          </div>

          {/* Placed GeoloJS Features Manager */}
          {features.length > 0 && (
            <div className="pt-2 border-t border-[#BAC4BB]/60 dark:border-white/[0.06] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#5F6960] dark:text-[#9CA69D]">
                  Placed Geology ({features.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    store.updateLevel('clear geolo features', (lvl) => {
                      const base = lvl.terrain ?? createInitialTerrain();
                      return {
                        ...lvl,
                        terrain: { ...base, geoloFeatures: [], revision: base.revision + 1 },
                      };
                    })
                  }
                  className="text-[9px] font-bold text-[#8E9690] hover:text-[#C95E5E]"
                >
                  Clear all
                </button>
              </div>
              <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
                {features.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl bg-[#F3F5F2] dark:bg-[#111412] border border-[#BAC4BB]/40 dark:border-white/[0.06]"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold truncate">{f.label}</div>
                      <div className="text-[8px] text-[#6F7970] dark:text-[#8E9690] flex items-center gap-1.5">
                        <span>{f.rock} · #{f.seed} · {f.scale.toFixed(1)}×</span>
                        {f.growthSiteCount ? (
                          <span className="inline-flex items-center gap-0.5 text-[#3E6450] dark:text-[#7FA992]">
                            <Sprout size={8} />
                            {f.growthSiteCount} sites
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {(f.category === 'gorge' ||
                        f.category === 'cliffLine' ||
                        f.category === 'slateFace' ||
                        f.category === 'soilProfile') && (
                        <SkeuoHoverTip
                          title="Re-Carve Terrain"
                          description="Cuts the terrain ground underneath this piece again — useful right after rotating it."
                          placement="left"
                        >
                          <button
                            type="button"
                            onClick={() => recarveFeature(f)}
                            aria-label="Re-carve terrain under this feature"
                            className="p-1 rounded-md hover:bg-[#0EA5E9]/15 text-[#0EA5E9]"
                          >
                            <Waves size={11} />
                          </button>
                        </SkeuoHoverTip>
                      )}
                      <SkeuoHoverTip
                        title="Rotate 30°"
                        description="Turns this rock feature 30° clockwise so you can aim a stream, bank, or cliff face."
                        placement="left"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            patchFeature(f.id, { yaw: f.yaw + Math.PI / 6 }, 'rotate geology')
                          }
                          aria-label="Rotate 30 degrees"
                          className="p-1 rounded-md hover:bg-black/10 dark:hover:bg-white/10 text-[#555F56] dark:text-[#CBD4CC]"
                        >
                          <RotateCw size={11} />
                        </button>
                      </SkeuoHoverTip>
                      <SkeuoHoverTip
                        title="New Variation"
                        description="Picks a new random seed so this rock reshapes into a fresh natural silhouette."
                        placement="left"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            patchFeature(
                              f.id,
                              { seed: Math.floor(10 + Math.random() * 9990) },
                              're-seed geology'
                            )
                          }
                          aria-label="New seed variation"
                          className="p-1 rounded-md hover:bg-black/10 dark:hover:bg-white/10 text-[#555F56] dark:text-[#CBD4CC]"
                        >
                          <Dice5 size={11} />
                        </button>
                      </SkeuoHoverTip>
                      <SkeuoHoverTip
                        title="Remove"
                        description="Deletes this 3D geology piece from your scene."
                        placement="left"
                      >
                        <button
                          type="button"
                          onClick={() => removeFeature(f.id)}
                          aria-label="Delete"
                          className="p-1 rounded-md hover:bg-[#C95E5E]/15 text-[#8E9690] hover:text-[#C95E5E]"
                        >
                          <Trash2 size={11} />
                        </button>
                      </SkeuoHoverTip>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
