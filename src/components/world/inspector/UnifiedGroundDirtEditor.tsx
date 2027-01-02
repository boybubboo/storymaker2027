import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type {
  DirtAndRoadConfig,
  DirtNoiseKind,
  GroundTexturePresetId,
  RoadSurfaceTextureStyle,
  TerrainTexturePaletteSettings,
  TerrainTextureSlotId,
} from '../../../types/maker';
import {
  getGroundPresetThumbnailUrl,
  subscribeTerrainThumbnailUpdates,
} from '../../../three/rendering/proceduralTextures';

export interface UnifiedGroundDirtEditorProps {
  dc: DirtAndRoadConfig;
  pal: TerrainTexturePaletteSettings;
  mode: 'terrain' | 'paths';
  activeSlot?: TerrainTextureSlotId;
  atmosphereMoistureTint?: boolean;
  onPatchDirt: (label: string, patch: Partial<DirtAndRoadConfig>, recordUndo?: boolean) => void;
  onPatchTexturePalette: (
    label: string,
    updater: (cur: TerrainTexturePaletteSettings) => TerrainTexturePaletteSettings,
    recordUndo?: boolean
  ) => void;
  onApplyPreset?: (
    label: string,
    dirtPatch: Partial<DirtAndRoadConfig>,
    paletteUpdater: (cur: TerrainTexturePaletteSettings) => TerrainTexturePaletteSettings
  ) => void;
}

interface GroundDirtPreset {
  id: GroundTexturePresetId;
  label: string;
  subtitle: string;
  swatchTop: string;
  swatchBottom: string;
  dirtPatch: Partial<DirtAndRoadConfig>;
  dirtStyle: TerrainTexturePaletteSettings['dirt'];
  soilStyle: TerrainTexturePaletteSettings['soil'];
}

const GROUND_DIRT_PRESETS: GroundDirtPreset[] = [
  {
    id: 'deepRockyLoam',
    label: 'Deep Rocky Loam',
    subtitle: 'Default • Rocklike umber earth',
    swatchTop: '#4A3020',
    swatchBottom: '#2B1B11',
    dirtPatch: {
      dirtTextureId: 'deepRockyLoam',
      heroColor: '#4A3020',
      secondaryColor: '#2B1B11',
      shoreEarthColor: '#362216',
      heroAltitudeMix: 0.50,
      secondaryAltitudeMix: 0.68,
      shoreAltitudeMix: 0.48,
      surfaceTextureStyle: 'rocky',
      noiseKind: 'rockyGritty',
      noiseContrast: 0.86,
      bumpStrength: 0.94,
      degradeAmount: 0.54,
    },
    dirtStyle: { warmthTone: 0.88, trailGrit: 0.90, bumpRelief: 0.94 },
    soilStyle: { earthTone: 0.16, clumpFurrow: 0.92, gritRelief: 0.95 },
  },
  {
    id: 'forestGround',
    label: 'Forest Ground',
    subtitle: 'Humus, pine needles & bark',
    swatchTop: '#4E3522',
    swatchBottom: '#2A1B10',
    dirtPatch: {
      dirtTextureId: 'forestGround',
      heroColor: '#4E3522',
      secondaryColor: '#2E1D12',
      shoreEarthColor: '#382416',
      heroAltitudeMix: 0.52,
      secondaryAltitudeMix: 0.64,
      shoreAltitudeMix: 0.46,
      surfaceTextureStyle: 'bumpy',
      noiseKind: 'patchy',
      noiseContrast: 0.82,
      bumpStrength: 0.88,
      degradeAmount: 0.48,
    },
    dirtStyle: { warmthTone: 0.80, trailGrit: 0.78, bumpRelief: 0.88 },
    soilStyle: { earthTone: 0.22, clumpFurrow: 0.86, gritRelief: 0.90 },
  },
  {
    id: 'wetMud',
    label: 'Wet Slick Mud',
    subtitle: 'Dark damp ruts & slick hollows',
    swatchTop: '#3E291C',
    swatchBottom: '#1F130C',
    dirtPatch: {
      dirtTextureId: 'wetMud',
      heroColor: '#3E291C',
      secondaryColor: '#22150D',
      shoreEarthColor: '#291A10',
      heroAltitudeMix: 0.46,
      secondaryAltitudeMix: 0.72,
      shoreAltitudeMix: 0.58,
      surfaceTextureStyle: 'puddles',
      noiseKind: 'patchy',
      noiseContrast: 0.80,
      bumpStrength: 0.86,
      degradeAmount: 0.58,
    },
    dirtStyle: { warmthTone: 0.92, trailGrit: 0.66, bumpRelief: 0.84 },
    soilStyle: { earthTone: 0.14, clumpFurrow: 0.88, gritRelief: 0.82 },
  },
  {
    id: 'crackedEarth',
    label: 'Cracked Clay Earth',
    subtitle: 'Baked plates & deep fissures',
    swatchTop: '#6C4B34',
    swatchBottom: '#392417',
    dirtPatch: {
      dirtTextureId: 'crackedEarth',
      heroColor: '#6C4B34',
      secondaryColor: '#3D2719',
      shoreEarthColor: '#4A3121',
      heroAltitudeMix: 0.55,
      secondaryAltitudeMix: 0.62,
      shoreAltitudeMix: 0.40,
      surfaceTextureStyle: 'bumpy',
      noiseKind: 'crackedEarth',
      noiseContrast: 0.88,
      bumpStrength: 0.92,
      degradeAmount: 0.54,
    },
    dirtStyle: { warmthTone: 0.68, trailGrit: 0.76, bumpRelief: 0.92 },
    soilStyle: { earthTone: 0.34, clumpFurrow: 0.88, gritRelief: 0.92 },
  },
  {
    id: 'rockySoil',
    label: 'Rocky Gravel Soil',
    subtitle: 'Angular stone chips & grit',
    swatchTop: '#564234',
    swatchBottom: '#2F231B',
    dirtPatch: {
      dirtTextureId: 'rockySoil',
      heroColor: '#564234',
      secondaryColor: '#33261D',
      shoreEarthColor: '#403025',
      heroAltitudeMix: 0.54,
      secondaryAltitudeMix: 0.64,
      shoreAltitudeMix: 0.44,
      surfaceTextureStyle: 'rocky',
      noiseKind: 'rockyGritty',
      noiseContrast: 0.90,
      bumpStrength: 0.96,
      degradeAmount: 0.46,
    },
    dirtStyle: { warmthTone: 0.74, trailGrit: 0.96, bumpRelief: 0.96 },
    soilStyle: { earthTone: 0.24, clumpFurrow: 0.84, gritRelief: 0.96 },
  },
  {
    id: 'farmSoil',
    label: 'Rich Garden Soil',
    subtitle: 'Dark aerated tilled loam',
    swatchTop: '#452C1D',
    swatchBottom: '#23140C',
    dirtPatch: {
      dirtTextureId: 'farmSoil',
      heroColor: '#452C1D',
      secondaryColor: '#26170E',
      shoreEarthColor: '#311E13',
      heroAltitudeMix: 0.48,
      secondaryAltitudeMix: 0.68,
      shoreAltitudeMix: 0.42,
      surfaceTextureStyle: 'bumpy',
      noiseKind: 'fineLoam',
      noiseContrast: 0.78,
      bumpStrength: 0.86,
      degradeAmount: 0.42,
    },
    dirtStyle: { warmthTone: 0.84, trailGrit: 0.58, bumpRelief: 0.86 },
    soilStyle: { earthTone: 0.12, clumpFurrow: 0.92, gritRelief: 0.88 },
  },
  {
    id: 'countryTrail',
    label: 'Sunlit Story Trail',
    subtitle: 'Warm packed country path',
    swatchTop: '#7D583C',
    swatchBottom: '#523724',
    dirtPatch: {
      dirtTextureId: 'countryTrail',
      heroColor: '#7D583C',
      secondaryColor: '#523724',
      shoreEarthColor: '#5E402B',
      heroAltitudeMix: 0.60,
      secondaryAltitudeMix: 0.46,
      shoreAltitudeMix: 0.34,
      surfaceTextureStyle: 'grooved',
      noiseKind: 'fineLoam',
      noiseContrast: 0.58,
      bumpStrength: 0.68,
      degradeAmount: 0.30,
    },
    dirtStyle: { warmthTone: 0.44, trailGrit: 0.48, bumpRelief: 0.68 },
    soilStyle: { earthTone: 0.52, clumpFurrow: 0.56, gritRelief: 0.68 },
  },
  {
    id: 'fallenLeaves',
    label: 'Leaves & Humus',
    subtitle: 'Oak litter on damp woodland bed',
    swatchTop: '#7E4B27',
    swatchBottom: '#3A2112',
    dirtPatch: {
      dirtTextureId: 'fallenLeaves',
      heroColor: '#7E4B27',
      secondaryColor: '#3E2414',
      shoreEarthColor: '#4A2B18',
      heroAltitudeMix: 0.56,
      secondaryAltitudeMix: 0.60,
      shoreAltitudeMix: 0.42,
      surfaceTextureStyle: 'bumpy',
      noiseKind: 'patchy',
      noiseContrast: 0.76,
      bumpStrength: 0.84,
      degradeAmount: 0.44,
    },
    dirtStyle: { warmthTone: 0.56, trailGrit: 0.64, bumpRelief: 0.84 },
    soilStyle: { earthTone: 0.38, clumpFurrow: 0.76, gritRelief: 0.82 },
  },
];

const SURFACE_STYLES: { id: RoadSurfaceTextureStyle; label: string }[] = [
  { id: 'smooth', label: 'Smooth' },
  { id: 'grooved', label: 'Grooved' },
  { id: 'bumpy', label: 'Bumpy' },
  { id: 'puddles', label: 'Puddles' },
  { id: 'rocky', label: 'Rocky' },
];

export const UnifiedGroundDirtEditor: React.FC<UnifiedGroundDirtEditorProps> = ({
  dc,
  pal,
  mode,
  activeSlot = 'dirt',
  atmosphereMoistureTint = pal.atmosphereMoistureTint !== false,
  onPatchDirt,
  onPatchTexturePalette,
  onApplyPreset,
}) => {
  const [altitudeMixOpen, setAltitudeMixOpen] = useState(false);
  const [thumbTick, setThumbTick] = useState(0);

  useEffect(() => {
    return subscribeTerrainThumbnailUpdates(() => {
      setThumbTick((n) => n + 1);
    });
  }, []);

  const presetThumbs = useMemo(() => {
    const map: Partial<Record<GroundTexturePresetId, string>> = {};
    for (const preset of GROUND_DIRT_PRESETS) {
      map[preset.id] = getGroundPresetThumbnailUrl(preset.id, 64);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thumbTick]);

  const activeSurfaceStyle: RoadSurfaceTextureStyle = dc.surfaceTextureStyle ?? 'rocky';
  const activeTextureId: GroundTexturePresetId = dc.dirtTextureId ?? 'deepRockyLoam';
  const showSoilControls = mode === 'terrain' && activeSlot === 'soil';

  const applyDirtPreset = (preset: GroundDirtPreset) => {
    const paletteUpdater = (cur: TerrainTexturePaletteSettings): TerrainTexturePaletteSettings => ({
      ...cur,
      dirt: { ...preset.dirtStyle },
      soil: { ...preset.soilStyle },
    });
    if (onApplyPreset) {
      onApplyPreset(`apply ${preset.label} ground dirt`, preset.dirtPatch, paletteUpdater);
    } else {
      onPatchDirt(`apply ${preset.label} ground dirt`, preset.dirtPatch, true);
      onPatchTexturePalette(`apply ${preset.label} detail`, paletteUpdater, true);
    }
  };

  return (
    <div className="space-y-2.5">
      <p className="text-[10.5px] leading-snug text-slate-600 dark:text-[#9CB0A3] font-semibold">
        Pick any ground texture to update dirt &amp; bare earth live without repainting.
      </p>

      {/* One-Click Real 512px Ground Texture Library */}
      <div className="grid grid-cols-2 gap-1.5">
        {GROUND_DIRT_PRESETS.map((preset) => {
          const isMatched = activeTextureId === preset.id;
          const thumbUrl = presetThumbs[preset.id];
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyDirtPreset(preset)}
              className={`p-2 rounded-xl text-left border-2 transition flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3C454] ${
                isMatched
                  ? 'bg-[#F3C454]/20 border-[#C2854E] dark:border-[#F3C454]'
                  : 'bg-white dark:bg-[#171A23] border-slate-200/80 dark:border-white/10 hover:border-[#C2854E]'
              }`}
            >
              <span
                className="relative w-9 h-9 rounded-lg shrink-0 overflow-hidden border border-black/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]"
                style={{
                  background: `linear-gradient(145deg, ${preset.swatchTop} 0%, ${preset.swatchBottom} 100%)`,
                }}
              >
                {thumbUrl && (
                  <img
                    src={thumbUrl}
                    alt=""
                    aria-hidden="true"
                    className="w-full h-full object-cover block"
                  />
                )}
                {atmosphereMoistureTint && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none bg-gradient-to-br from-[#FDE68A]/18 via-transparent to-[#1B4332]/32 mix-blend-soft-light"
                  />
                )}
              </span>
              <div className="min-w-0">
                <div className="text-[10.5px] font-display font-black leading-tight truncate text-slate-900 dark:text-[#F6F2E7]">
                  {preset.label}
                </div>
                <div className="text-[9px] font-semibold text-slate-500 dark:text-slate-400 leading-tight mt-0.5 truncate">
                  {preset.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* 3-Tone Earth Palette */}
      <div className="grid grid-cols-3 gap-1.5">
        <label className="flex items-center justify-between px-2 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-[10px] font-semibold text-slate-800 dark:text-slate-200">
          <span>Hero</span>
          <input
            type="color"
            value={dc.heroColor}
            onChange={(e) => onPatchDirt('dirt hero color', { heroColor: e.target.value })}
            className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
          />
        </label>
        <label className="flex items-center justify-between px-2 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-[10px] font-semibold text-slate-800 dark:text-slate-200">
          <span>Deep</span>
          <input
            type="color"
            value={dc.secondaryColor}
            onChange={(e) => onPatchDirt('dirt deep color', { secondaryColor: e.target.value })}
            className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
          />
        </label>
        <label className="flex items-center justify-between px-2 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-[10px] font-semibold text-slate-800 dark:text-slate-200">
          <span>Shore</span>
          <input
            type="color"
            value={dc.shoreEarthColor ?? '#5C3E2B'}
            onChange={(e) => onPatchDirt('dirt shore color', { shoreEarthColor: e.target.value })}
            className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
          />
        </label>
      </div>

      {/* Collapsible Color Altitude Mix */}
      <div className="rounded-xl bg-white/70 dark:bg-[#171A23]/80 border border-slate-200/70 dark:border-white/10">
        <button
          type="button"
          onClick={() => setAltitudeMixOpen((v) => !v)}
          aria-expanded={altitudeMixOpen}
          className="w-full px-2.5 py-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
        >
          <span className="flex items-center gap-1">
            {altitudeMixOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
            <span>Color Altitude Mix</span>
          </span>
          <span className="tabular-nums text-[9.5px] font-semibold text-slate-400">
            {Math.round((dc.heroAltitudeMix ?? 0.55) * 100)} / {Math.round((dc.secondaryAltitudeMix ?? 0.45) * 100)} / {Math.round((dc.shoreAltitudeMix ?? 0.35) * 100)}
          </span>
        </button>
        {altitudeMixOpen && (
          <div className="px-2.5 pb-2 space-y-1.5 border-t border-slate-200/60 dark:border-white/10 pt-1.5">
            {(
              [
                { key: 'heroAltitudeMix', label: 'Hero Altitude', fallback: 0.55 },
                { key: 'secondaryAltitudeMix', label: 'Deep Altitude', fallback: 0.45 },
                { key: 'shoreAltitudeMix', label: 'Shore Altitude', fallback: 0.35 },
              ] as const
            ).map((s) => {
              const val = typeof dc[s.key] === 'number' ? (dc[s.key] as number) : s.fallback;
              return (
                <label key={s.key} className="block space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                    <span>{s.label}</span>
                    <span className="tabular-nums text-slate-500">{Math.round(val * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={val}
                    onChange={(e) => onPatchDirt(`adjust ${s.label}`, { [s.key]: Number(e.target.value) })}
                    className="w-full accent-[#C2854E]"
                  />
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Surface Style (Smooth / Grooved / Bumpy / Puddles / Rocky) */}
      <div className="space-y-1">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Surface Texture Style
        </div>
        <div className="grid grid-cols-5 gap-1">
          {SURFACE_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => onPatchDirt(`road texture ${st.label}`, { surfaceTextureStyle: st.id }, true)}
              className={`py-1.5 rounded-lg text-[9.5px] font-bold border transition whitespace-nowrap ${
                activeSurfaceStyle === st.id
                  ? 'bg-[#C2854E] border-[#C2854E] text-white'
                  : 'bg-white dark:bg-[#171A23] border-transparent text-slate-600 dark:text-slate-300 hover:border-[#C2854E]/40'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Surface Grain Pattern */}
      <select
        value={dc.noiseKind}
        onChange={(e) => onPatchDirt('dirt noise kind', { noiseKind: e.target.value as DirtNoiseKind }, true)}
        aria-label="Dirt grain pattern"
        className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#171A23] text-xs font-semibold text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-white/10"
      >
        <option value="rockyGritty">Grain: Rocky Gritty Grit</option>
        <option value="crackedEarth">Grain: Cracked Dry Earth</option>
        <option value="patchy">Grain: Patchy Wild Trail</option>
        <option value="fineLoam">Grain: Fine Loam Soil</option>
      </select>

      {/* Core Surface Contrast, Relief & Weathering */}
      {[
        { key: 'noiseContrast', label: 'Rock & Clod Texture Contrast', min: 0, max: 1, fallback: 0.56 },
        { key: 'bumpStrength', label: 'Soil & Pebble 3D Relief', min: 0, max: 1, fallback: 0.65 },
        { key: 'degradeAmount', label: 'Dark Humus & Weathering', min: 0, max: 1, fallback: 0.34 },
      ].map((s) => {
        const raw = (dc as unknown as Record<string, number | undefined>)[s.key];
        const val = typeof raw === 'number' ? raw : s.fallback;
        return (
          <label key={s.key} className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-semibold text-slate-800 dark:text-[#EFE9DB]">
              <span>{s.label}</span>
              <span className="tabular-nums text-slate-500 dark:text-[#F3C454]">{Math.round(val * 100)}%</span>
            </div>
            <input
              type="range"
              min={s.min}
              max={s.max}
              step={0.05}
              value={val}
              onChange={(e) => onPatchDirt(`adjust ${s.label}`, { [s.key]: Number(e.target.value) })}
              className="w-full accent-[#C2854E]"
            />
          </label>
        );
      })}

      {/* Layer-Specific Tactile Detail (Trail Dirt vs Dark Soil Bed) */}
      {showSoilControls ? (
        <div className="pt-1.5 border-t border-slate-300/60 dark:border-white/10 space-y-2">
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-semibold text-slate-800 dark:text-[#EFE9DB]">
              <span>Soil Tone (Dark Loam ↔ Peat ↔ Clay)</span>
              <span className="tabular-nums text-[#C2854E] dark:text-[#F3C454]">
                {pal.soil.earthTone < 0.34
                  ? 'Dark Loam'
                  : pal.soil.earthTone < 0.68
                  ? 'Rich Peat'
                  : 'Red Clay'}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.04}
              value={pal.soil.earthTone}
              onChange={(e) =>
                onPatchTexturePalette('adjust soil tone', (cur) => ({
                  ...cur,
                  soil: { ...cur.soil, earthTone: Number(e.target.value) },
                }))
              }
              className="w-full accent-[#F3C454]"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-semibold text-slate-800 dark:text-[#EFE9DB]">
              <span>Clumpy Earth &amp; Dark Cavities</span>
              <span className="tabular-nums text-[#C2854E] dark:text-[#F3C454]">
                {Math.round(pal.soil.clumpFurrow * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.04}
              value={pal.soil.clumpFurrow}
              onChange={(e) =>
                onPatchTexturePalette('adjust soil clump furrow', (cur) => ({
                  ...cur,
                  soil: { ...cur.soil, clumpFurrow: Number(e.target.value) },
                }))
              }
              className="w-full accent-[#F3C454]"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-semibold text-slate-800 dark:text-[#EFE9DB]">
              <span>Up-Close Tactile Grit Bump</span>
              <span className="tabular-nums text-[#C2854E] dark:text-[#F3C454]">
                {Math.round(pal.soil.gritRelief * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.04}
              value={pal.soil.gritRelief}
              onChange={(e) =>
                onPatchTexturePalette('adjust soil grit relief', (cur) => ({
                  ...cur,
                  soil: { ...cur.soil, gritRelief: Number(e.target.value) },
                }))
              }
              className="w-full accent-[#F3C454]"
            />
          </label>
        </div>
      ) : (
        <div className="pt-1.5 border-t border-slate-300/60 dark:border-white/10 space-y-2">
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-semibold text-slate-800 dark:text-[#EFE9DB]">
              <span>Dirt Warmth (Golden ↔ Sienna ↔ Umber)</span>
              <span className="tabular-nums text-[#C2854E] dark:text-[#F3C454]">
                {pal.dirt.warmthTone < 0.34
                  ? 'Golden Trail'
                  : pal.dirt.warmthTone < 0.68
                  ? 'Rich Sienna'
                  : 'Deep Umber'}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.04}
              value={pal.dirt.warmthTone}
              onChange={(e) =>
                onPatchTexturePalette('adjust dirt warmth tone', (cur) => ({
                  ...cur,
                  dirt: { ...cur.dirt, warmthTone: Number(e.target.value) },
                }))
              }
              className="w-full accent-[#F3C454]"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-semibold text-slate-800 dark:text-[#EFE9DB]">
              <span>Embedded Rock Grit &amp; Clods</span>
              <span className="tabular-nums text-[#C2854E] dark:text-[#F3C454]">
                {Math.round(pal.dirt.trailGrit * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.04}
              value={pal.dirt.trailGrit}
              onChange={(e) =>
                onPatchTexturePalette('adjust dirt trail grit', (cur) => ({
                  ...cur,
                  dirt: { ...cur.dirt, trailGrit: Number(e.target.value) },
                }))
              }
              className="w-full accent-[#F3C454]"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-semibold text-slate-800 dark:text-[#EFE9DB]">
              <span>Up-Close Tactile Bump</span>
              <span className="tabular-nums text-[#C2854E] dark:text-[#F3C454]">
                {Math.round(pal.dirt.bumpRelief * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.04}
              value={pal.dirt.bumpRelief}
              onChange={(e) =>
                onPatchTexturePalette('adjust dirt bump relief', (cur) => ({
                  ...cur,
                  dirt: { ...cur.dirt, bumpRelief: Number(e.target.value) },
                }))
              }
              className="w-full accent-[#F3C454]"
            />
          </label>
        </div>
      )}

      {/* Edge Line Detail in Paths Mode */}
      {mode === 'paths' && (
        <label className="block space-y-0.5 pt-1 border-t border-slate-300/60 dark:border-white/10">
          <div className="flex justify-between text-[11px] font-semibold text-slate-800 dark:text-[#EFE9DB]">
            <span>Color Edge Line</span>
            <span className="tabular-nums text-slate-500">
              {(dc.edgeRoughness ?? 0.62) < 0.25
                ? 'Smooth'
                : (dc.edgeRoughness ?? 0.62) > 0.72
                ? 'Fine Debris'
                : 'Natural'}{' '}
              ({Math.round((dc.edgeRoughness ?? 0.62) * 100)}%)
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={dc.edgeRoughness ?? 0.62}
            onChange={(e) => onPatchDirt('adjust edge roughness', { edgeRoughness: Number(e.target.value) })}
            className="w-full accent-[#C2854E]"
          />
          <div className="flex justify-between text-[9px] text-slate-400">
            <span>Smooth</span>
            <span>Fine Rough Debris</span>
          </div>
        </label>
      )}
    </div>
  );
};
