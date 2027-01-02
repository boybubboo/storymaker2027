import React, { useEffect, useMemo, useState } from 'react';
import { Crosshair, Eraser, PaintBucket } from 'lucide-react';
import type {
  BuildingMaterialId,
  BuildingShapeId,
  CurveGuideConfig,
  CurveGuidePresetId,
  TerrainBrush,
  ViewportTool,
} from '../../../types/maker';
import type { MakerStore } from '../../../store/useMakerStore';
import { getBuildingShapeBaseSize } from '../../../three/architecture/buildingBlocks';
import { createDefaultCurveGuide } from '../../../three/rendering/curveGuide';
import type { ActiveBlockToolAdjustments } from '../../world/WorldDomainInspector';

const LazyWorldDomainInspector = React.lazy(() =>
  import('../../world/WorldDomainInspector').then((m) => ({ default: m.WorldDomainInspector }))
);
import type { StorySceneryDomainId } from '../storyHelpers';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';

export interface StoryRightWorldScenerySectionProps {
  store: MakerStore;
  domain: StorySceneryDomainId;
  activeTool: ViewportTool;
  setTool: (t: ViewportTool) => void;
  brush: TerrainBrush;
  setBrush: (b: TerrainBrush) => void;
  brushRadius: number;
  setBrushRadius: (r: number) => void;
  activeBuildShape: BuildingShapeId;
  setActiveBuildShape: (s: BuildingShapeId) => void;
  activeBuildMaterial: BuildingMaterialId;
  setActiveBuildMaterial: (m: BuildingMaterialId) => void;
  activeBlockAdjustments: ActiveBlockToolAdjustments;
  setActiveBlockAdjustments: React.Dispatch<React.SetStateAction<ActiveBlockToolAdjustments>>;
  activeScatterAssetId: string | null;
  setActiveScatterAssetId: (id: string | null) => void;
  eraseActive?: boolean;
  eraseLock?: boolean;
  onToggleEraseLock?: () => void;
  onDisarmBrush: () => void;
}

export const StoryRightWorldScenerySection: React.FC<StoryRightWorldScenerySectionProps> = ({
  store,
  domain,
  activeTool,
  setTool,
  brush,
  setBrush,
  brushRadius,
  setBrushRadius,
  activeBuildShape,
  setActiveBuildShape,
  activeBuildMaterial,
  setActiveBuildMaterial,
  activeBlockAdjustments,
  setActiveBlockAdjustments,
  activeScatterAssetId,
  setActiveScatterAssetId,
  eraseActive = false,
  eraseLock = false,
  onToggleEraseLock,
  onDisarmBrush,
}) => {
  const [keepToolAdjustments, setKeepToolAdjustments] = useState(true);
  const [curveGuideEnabled, setCurveGuideEnabled] = useState(false);
  const [curveSpan, setCurveSpan] = useState(12);
  const [curveBend, setCurveBend] = useState(3);
  const [curvePickMode, setCurvePickMode] = useState(false);
  const [curveBlockCount, setCurveBlockCount] = useState(6);
  const [buildingCurve, setBuildingCurve] = useState<CurveGuideConfig>(() =>
    createDefaultCurveGuide('arc')
  );

  // Ensure store.activeWorldDomain stays synced with Story's active Scenery category
  useEffect(() => {
    if (store.activeWorldDomain !== domain) {
      store.setActiveWorldDomain(domain);
    }
  }, [store, domain]);

  const placementGhostSize = useMemo<[number, number, number]>(() => {
    const [bx, by, bz] = getBuildingShapeBaseSize(activeBuildShape);
    const sc = activeBlockAdjustments.scale || 1;
    return [
      bx * (activeBlockAdjustments.scaleX || 1) * sc,
      by * (activeBlockAdjustments.scaleY || 1) * sc,
      bz * (activeBlockAdjustments.scaleZ || 1) * sc,
    ];
  }, [activeBuildShape, activeBlockAdjustments]);

  const isBrushArmed = activeTool === 'terrain' || (domain === 'buildings' && activeTool === 'add');

  return (
    <div className="flex flex-col min-h-0 -mx-2.5 -mt-2.5">
      {/* Embedded World Domain Inspector (brush/erase/done controls live at the bottom of the viewport) */}
      <React.Suspense
        fallback={
          <div className="px-3 py-6 text-center text-[11px] font-bold text-[#7A6B52] dark:text-[#BFB29A]">
            Loading scenery tools…
          </div>
        }
      >
        <LazyWorldDomainInspector
        store={store}
        embedded
        activeTool={activeTool}
        setTool={setTool}
        brush={brush}
        setBrush={setBrush}
        brushRadius={brushRadius}
        setBrushRadius={setBrushRadius}
        addPaletteMode={domain === 'buildings' ? 'blocks' : 'entities'}
        activeBuildShape={activeBuildShape}
        setActiveBuildShape={(shape) => {
          setActiveBuildShape(shape as BuildingShapeId);
          setTool('add');
        }}
        activeBuildMaterial={activeBuildMaterial}
        setActiveBuildMaterial={(mat) => {
          setActiveBuildMaterial(mat);
          setTool('add');
        }}
        keepToolAdjustments={keepToolAdjustments}
        toggleKeepToolAdjustments={() => setKeepToolAdjustments((v) => !v)}
        activeBlockAdjustments={activeBlockAdjustments}
        setActiveBlockAdjustments={setActiveBlockAdjustments}
        captureEntityIntoActiveTool={(ent) => {
          if (ent.buildingBlock) {
            setActiveBuildShape(ent.buildingBlock.shape);
            setActiveBuildMaterial(ent.buildingBlock.material);
            setActiveBlockAdjustments((prev) => ({
              ...prev,
              rotation: ent.rotation,
              scale: ent.scale,
              scaleX: ent.buildingBlock?.scaleX ?? 1,
              scaleY: ent.buildingBlock?.scaleY ?? 1,
              scaleZ: ent.buildingBlock?.scaleZ ?? 1,
            }));
          }
        }}
        curveGuideEnabled={curveGuideEnabled}
        setCurveGuideEnabled={setCurveGuideEnabled}
        buildingCurve={buildingCurve}
        setBuildingCurve={setBuildingCurve}
        curveSpan={curveSpan}
        setCurveSpan={setCurveSpan}
        curveBend={curveBend}
        setCurveBend={setCurveBend}
        curvePickMode={curvePickMode}
        setCurvePickMode={setCurvePickMode}
        curveBlockCount={curveBlockCount}
        setCurveBlockCount={setCurveBlockCount}
        applyBuildingCurvePreset={(preset: CurveGuidePresetId) => {
          setBuildingCurve(createDefaultCurveGuide(preset));
        }}
        handleStampBuildingCurveBlocks={() => {
          // Stamp blocks along curve directly into current level
          if (buildingCurve.points.length < 2) return;
          const pts = buildingCurve.points;
          for (let i = 0; i < Math.min(curveBlockCount, pts.length); i++) {
            const p =
              pts[
                Math.min(
                  pts.length - 1,
                  Math.floor((i / Math.max(1, curveBlockCount - 1)) * (pts.length - 1))
                )
              ];
            const created = store.addEntity('prop', activeBuildShape, {
              x: 0.5 + p[0] / 100,
              y: 0.5 + p[2] / 100,
            });
            if (created) {
              store.updateEntity(created.id, 'stamp building block', (ent) => ({
                ...ent,
                rotation: activeBlockAdjustments.rotation,
                scale: activeBlockAdjustments.scale,
                buildingBlock: {
                  shape: activeBuildShape,
                  material: activeBuildMaterial,
                  scaleX: activeBlockAdjustments.scaleX,
                  scaleY: activeBlockAdjustments.scaleY,
                  scaleZ: activeBlockAdjustments.scaleZ,
                },
              }));
            }
          }
        }}
        placementGhostSize={placementGhostSize}
        activeScatterAssetId={activeScatterAssetId ?? ''}
        setScatterAssetId={(id) => setActiveScatterAssetId(id || null)}
        onOpenChatBubbleForEntity={() => {}}
        onTriggerFxBurst={() => {}}
        onSaveEntityToFxLibrary={() => {}}
        onAddVistaItem={() => {}}
      />
      </React.Suspense>

      {!isBrushArmed && domain !== 'buildings' && (
        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={() => setTool('terrain')}
            className={`w-full py-2 rounded-xl text-[11px] font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            Resume Brushing
          </button>
        </div>
      )}
    </div>
  );
};
