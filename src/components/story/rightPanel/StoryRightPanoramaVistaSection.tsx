import React, { useState } from 'react';
import {
  CloudFog,
  Compass,
  Dices,
  Layers,
  Mountain,
  Plus,
  RotateCcw,
  Snowflake,
  Trash2,
  TreePine,
  Trees,
} from 'lucide-react';
import {
  createDefaultStoryPanoramaVista,
  DEFAULT_STORY_PANORAMA_MOUNTAIN_LAYERS,
  DEFAULT_STORY_PANORAMA_TREE_ROWS,
  type StoryLookSettings,
  type StoryPanoramaHorizonConiferLayerConfig,
  type StoryPanoramaMountainLayerConfig,
  type StoryPanoramaMountainLayers,
  type StoryPanoramaTreeRowConfig,
  type StoryPanoramaTreeSpecies,
  type StoryPanoramaVistaSettings,
  type StorySceneState,
} from '../../../types/maker';
import { STORY_PANORAMA_PRESETS } from '../../../three/story/storyPanoramaVista';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_DARKER,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import { SliderNumericPair } from './StoryRightShared';

const MOUNTAIN_SWATCHES = ['#5A6773', '#4A6359', '#5C8253', '#5E606B', '#A85F3B', '#55707A'];
const TREE_SWATCHES = ['#2F5B3A', '#5B8442', '#254C36', '#426F3D', '#7A6332', '#8B4D2B'];

type MountainTierKey = keyof StoryPanoramaMountainLayers;

const MOUNTAIN_TIER_META: Array<{ key: MountainTierKey; label: string; hint: string }> = [
  { key: 'horizonConifers', label: 'Horizon Pines', hint: 'Front treeline using scene conifers' },
  { key: 'foothill', label: 'Foothills', hint: 'Low mossy front slopes' },
  { key: 'midRange', label: 'Mid Peaks', hint: 'Medium rocky ridges' },
  { key: 'alpinePeaks', label: 'Alpine Spires', hint: 'Tall snow-wrapped peaks' },
];

export interface StoryRightPanoramaVistaSectionProps {
  sceneState: StorySceneState;
  onUpdateLook: (patch: Partial<StoryLookSettings>) => void;
}

export const StoryRightPanoramaVistaSection: React.FC<StoryRightPanoramaVistaSectionProps> = ({
  sceneState,
  onUpdateLook,
}) => {
  const look = sceneState.look;
  const panorama: StoryPanoramaVistaSettings = createDefaultStoryPanoramaVista(look.panorama);
  const mountainLayers = panorama.mountainLayers ?? DEFAULT_STORY_PANORAMA_MOUNTAIN_LAYERS;
  const treeRows = panorama.treeRows ?? DEFAULT_STORY_PANORAMA_TREE_ROWS;

  const [activeMountainTier, setActiveMountainTier] = useState<MountainTierKey>('alpinePeaks');
  const [activeTreeRowId, setActiveTreeRowId] = useState<string>(treeRows[0]?.id ?? 'row_pine_front');

  const patchPanorama = (patch: Partial<StoryPanoramaVistaSettings>) =>
    onUpdateLook({ panorama: { ...panorama, ...patch } });

  const patchMountainLayer = (
    tier: MountainTierKey,
    patch: Partial<StoryPanoramaMountainLayerConfig>
  ) => {
    patchPanorama({
      mountainLayers: {
        ...mountainLayers,
        [tier]: { ...mountainLayers[tier], ...patch },
      },
    });
  };

  const patchHorizonConifers = (patch: Partial<StoryPanoramaHorizonConiferLayerConfig>) => {
    patchPanorama({
      mountainLayers: {
        ...mountainLayers,
        horizonConifers: { ...mountainLayers.horizonConifers, ...patch },
      },
    });
  };

  const patchTreeRow = (rowId: string, patch: Partial<StoryPanoramaTreeRowConfig>) => {
    patchPanorama({
      treeRows: treeRows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
    });
  };

  const addTreeRow = (species: StoryPanoramaTreeSpecies) => {
    const id = `row_${species}_${Date.now().toString(36)}`;
    const nextRow: StoryPanoramaTreeRowConfig = {
      id,
      label: species === 'pine' ? `Pine Row ${treeRows.length + 1}` : `Birch/Oak ${treeRows.length + 1}`,
      enabled: true,
      species,
      depth: Math.min(1.4, 0.68 + treeRows.length * 0.1),
      spread: 0.55,
      density: 0.68,
      scale: 1.05,
      color: species === 'pine' ? '#2B5738' : '#5D8743',
    };
    patchPanorama({ treeRows: [...treeRows, nextRow] });
    setActiveTreeRowId(id);
  };

  const removeTreeRow = (rowId: string) => {
    if (treeRows.length <= 1) return;
    const next = treeRows.filter((r) => r.id !== rowId);
    patchPanorama({ treeRows: next });
    if (activeTreeRowId === rowId) {
      setActiveTreeRowId(next[0]?.id ?? '');
    }
  };

  const activeTierCfg = mountainLayers[activeMountainTier];
  const activeTierMeta = MOUNTAIN_TIER_META.find((m) => m.key === activeMountainTier)!;
  const activeTreeRow = treeRows.find((r) => r.id === activeTreeRowId) ?? treeRows[0];

  const enabledTreeRows = treeRows.filter((r) => r.enabled);
  const vistaTreeMode: 'none' | 'pine' | 'birchOak' | 'mixed' =
    enabledTreeRows.length === 0
      ? 'none'
      : enabledTreeRows.every((r) => r.species === 'pine')
      ? 'pine'
      : enabledTreeRows.every((r) => r.species === 'birchOak')
      ? 'birchOak'
      : 'mixed';

  const applyVistaTreeMode = (mode: 'none' | 'pine' | 'birchOak' | 'mixed') => {
    if (mode === 'none') {
      patchPanorama({
        treeDensity: 0,
        treeRows: treeRows.map((r) => ({ ...r, enabled: false })),
      });
      return;
    }
    const nextDensity = panorama.treeDensity > 0.05 ? panorama.treeDensity : 0.78;
    const pinePalette = ['#2F5B3A', '#295136', '#234632', '#1E3D30'];
    const decidPalette = ['#5E8D45', '#4D7B3B', '#6C984C', '#436B36'];
    const nextRows = treeRows.map((r, idx) => {
      const targetSpecies: StoryPanoramaTreeSpecies =
        mode === 'pine'
          ? 'pine'
          : mode === 'birchOak'
          ? 'birchOak'
          : idx % 2 === 1
          ? 'birchOak'
          : 'pine';
      const color =
        targetSpecies === 'pine'
          ? pinePalette[idx % pinePalette.length]
          : decidPalette[idx % decidPalette.length];
      return {
        ...r,
        enabled: true,
        species: targetSpecies,
        color,
      };
    });
    patchPanorama({ treeDensity: nextDensity, treeRows: nextRows });
  };

  return (
    <div className="space-y-3 text-slate-900 dark:text-[#ECEFEA]">
      {/* Enable / Master Toggle */}
      <div className="p-3 rounded-2xl bg-[#E7ECE5]/85 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-base font-display font-black uppercase tracking-[0.06em] text-[#856A28] dark:text-[#DEC37E]">
            <Mountain size={20} strokeWidth={2.5} className="shrink-0" />
            <span>VISTA</span>
          </div>
          <button
            type="button"
            onClick={() => patchPanorama({ enabled: !panorama.enabled })}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase ${EMBOSSED_TAB_BASE} ${
              panorama.enabled ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARKER
            }`}
          >
            {panorama.enabled ? 'On' : 'Off'}
          </button>
        </div>

        {/* Visual Panorama Presets */}
        <div className="grid grid-cols-2 gap-1.5">
          {STORY_PANORAMA_PRESETS.map((preset) => {
            const active = panorama.enabled && panorama.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => patchPanorama({ ...preset.patch, enabled: true })}
                className={`p-2 rounded-xl border text-left space-y-1 transition-colors ${
                  active
                    ? 'bg-[#DEC37E]/18 border-[#DEC37E]'
                    : 'bg-[#DCE3DA]/65 dark:bg-[#1E2420] border-[#BAC4BB] dark:border-[#2C352F] hover:border-[#DEC37E]/65'
                }`}
              >
                <div
                  className="h-5 w-full rounded-lg border border-black/15"
                  style={{
                    background: `linear-gradient(180deg, ${preset.swatchTop} 0%, ${preset.swatchMid} 55%, ${preset.swatchBot} 100%)`,
                  }}
                />
                <div className="text-[11px] font-extrabold leading-tight truncate">
                  {preset.label}
                </div>
                <div className="text-[9.5px] text-slate-600 dark:text-[#9AA39C] truncate">
                  {preset.subtitle}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              patchPanorama({ seed: Math.floor(Math.random() * 90000) + 100, enabled: true })
            }
            className={`flex-1 py-1.5 px-2 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
          >
            <Dices size={12} />
            <span>Re-Roll Peaks</span>
          </button>
          <button
            type="button"
            onClick={() => onUpdateLook({ panorama: createDefaultStoryPanoramaVista({ enabled: true }) })}
            className={`py-1.5 px-2.5 rounded-lg text-[10px] font-extrabold inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARKER}`}
          >
            <RotateCcw size={11} />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Position, Rotation & Framing */}
      <div className="p-3 rounded-2xl bg-[#E7ECE5]/85 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-display font-extrabold uppercase tracking-wider text-[#3E6450] dark:text-[#7FA992]">
          <Compass size={13} />
          <span>Position &amp; Framing</span>
        </div>

        <SliderNumericPair
          label="Rotate Horizon"
          value={panorama.rotationDeg}
          min={0}
          max={360}
          step={1}
          unit="°"
          onChange={(rotationDeg) => patchPanorama({ rotationDeg })}
        />
        <SliderNumericPair
          label="Base Distance"
          value={panorama.distance}
          min={42}
          max={420}
          step={2}
          unit="m"
          onChange={(distance) => patchPanorama({ distance })}
        />
        <SliderNumericPair
          label="Elevation"
          value={panorama.elevationY}
          min={-24}
          max={24}
          step={0.5}
          unit="m"
          onChange={(elevationY) => patchPanorama({ elevationY })}
        />
      </div>

      {/* Multi-Layer Vista (Horizon Conifers + 3 Mountain Ranges) */}
      <div className="p-3 rounded-2xl bg-[#E7ECE5]/85 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-display font-extrabold uppercase tracking-wider text-[#3E6450] dark:text-[#7FA992]">
            <Layers size={13} />
            <span>Vista Layers (4)</span>
          </div>
          <button
            type="button"
            onClick={() => patchMountainLayer(activeMountainTier, { enabled: !activeTierCfg.enabled })}
            className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase ${EMBOSSED_TAB_BASE} ${
              activeTierCfg.enabled ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARKER
            }`}
          >
            {activeTierCfg.enabled ? 'Layer On' : 'Layer Off'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1">
          {MOUNTAIN_TIER_META.map((t) => {
            const selected = activeMountainTier === t.key;
            const on = mountainLayers[t.key].enabled;
            return (
              <button
                key={t.key}
                type="button"
                data-testid={`vista-layer-${t.key}`}
                onClick={() => setActiveMountainTier(t.key)}
                className={`px-2 py-1.5 rounded-lg text-[10px] font-extrabold truncate inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                  selected ? EMBOSSED_TAB_YELLOW : on ? EMBOSSED_TAB_DARK : EMBOSSED_TAB_DARKER
                }`}
              >
                {t.key === 'horizonConifers' && <TreePine size={11} className="shrink-0" />}
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="text-[10px] text-slate-600 dark:text-[#9AA39C] -mt-1">
          {activeTierMeta.hint}
        </div>

        <SliderNumericPair
          label="Layer Depth"
          value={Number(activeTierCfg.depth.toFixed(2))}
          min={activeMountainTier === 'horizonConifers' ? 0.35 : 0.5}
          max={2.2}
          step={0.02}
          unit="×"
          onChange={(depth) => patchMountainLayer(activeMountainTier, { depth })}
        />
        <SliderNumericPair
          label="Layer Spread"
          value={Number(activeTierCfg.spread.toFixed(2))}
          min={activeMountainTier === 'horizonConifers' ? 0.1 : 0.35}
          max={2.0}
          step={0.04}
          unit="×"
          onChange={(spread) => patchMountainLayer(activeMountainTier, { spread })}
        />
        <SliderNumericPair
          label={activeMountainTier === 'horizonConifers' ? 'Tree Height' : 'Layer Height'}
          value={Number(activeTierCfg.height.toFixed(2))}
          min={0.2}
          max={2.2}
          step={0.05}
          unit="×"
          onChange={(height) => patchMountainLayer(activeMountainTier, { height })}
        />

        {activeMountainTier === 'horizonConifers' && (
          <>
            <SliderNumericPair
              label="Tree Density"
              value={Math.round((mountainLayers.horizonConifers.density ?? 0.85) * 100)}
              min={0}
              max={100}
              step={2}
              unit="%"
              onChange={(v) => patchHorizonConifers({ density: v / 100 })}
            />
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-700 dark:text-[#CBD4CC]">
                  Conifer Tint
                </span>
                {mountainLayers.horizonConifers.color && (
                  <button
                    type="button"
                    onClick={() => patchHorizonConifers({ color: '' })}
                    className="text-[9.5px] font-bold text-[#3E6450] dark:text-[#7FA992] underline underline-offset-2"
                  >
                    Match Scene
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1">
                {TREE_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => patchHorizonConifers({ color: hex })}
                    style={{ backgroundColor: hex }}
                    className={`w-4 h-4 rounded-full border ${
                      mountainLayers.horizonConifers.color.toLowerCase() === hex.toLowerCase()
                        ? 'border-white ring-2 ring-[#DEC37E]'
                        : 'border-black/25'
                    }`}
                    aria-label={`Horizon conifer color ${hex}`}
                  />
                ))}
                <input
                  type="color"
                  value={mountainLayers.horizonConifers.color || '#2F5B3A'}
                  onChange={(e) => patchHorizonConifers({ color: e.target.value })}
                  className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Mountains, Rock & Peak-Wrapped Snow Realism */}
      <div className="p-3 rounded-2xl bg-[#E7ECE5]/85 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-display font-extrabold uppercase tracking-wider text-[#3E6450] dark:text-[#7FA992]">
            <Mountain size={13} />
            <span>Rock &amp; Snow Texture</span>
          </div>
          <button
            type="button"
            onClick={() => patchPanorama({ snowCapped: !panorama.snowCapped })}
            className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${
              panorama.snowCapped ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
            }`}
          >
            <Snowflake size={10} />
            <span>{panorama.snowCapped ? 'Snow On' : 'Snow Off'}</span>
          </button>
        </div>

        <SliderNumericPair
          label="Overall Peak Scale"
          value={panorama.mountainScale}
          min={0.25}
          max={2.5}
          step={0.05}
          unit="×"
          onChange={(mountainScale) => patchPanorama({ mountainScale })}
        />
        <SliderNumericPair
          label="Mountain Fullness"
          value={Math.round(panorama.mountainDensity * 100)}
          min={0}
          max={100}
          step={2}
          unit="%"
          onChange={(v) => patchPanorama({ mountainDensity: v / 100 })}
        />
        <SliderNumericPair
          label="Rock Texture Detail"
          value={Math.round((panorama.rockTextureStrength ?? 1.0) * 100)}
          min={0}
          max={150}
          step={5}
          unit="%"
          onChange={(v) => patchPanorama({ rockTextureStrength: v / 100 })}
        />
        {panorama.snowCapped && (
          <>
            <SliderNumericPair
              label="Peak Snow Wrap"
              value={Math.round(panorama.snowAmount * 100)}
              min={0}
              max={100}
              step={2}
              unit="%"
              onChange={(v) => patchPanorama({ snowAmount: v / 100 })}
            />
            <SliderNumericPair
              label="Snow Texture Detail"
              value={Math.round((panorama.snowTextureStrength ?? 1.0) * 100)}
              min={0}
              max={150}
              step={5}
              unit="%"
              onChange={(v) => patchPanorama({ snowTextureStrength: v / 100 })}
            />
          </>
        )}

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] font-bold text-slate-700 dark:text-[#CBD4CC]">
            Rock Tint
          </span>
          <div className="flex items-center gap-1">
            {MOUNTAIN_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => patchPanorama({ mountainColor: hex })}
                style={{ backgroundColor: hex }}
                className={`w-4 h-4 rounded-full border ${
                  panorama.mountainColor.toLowerCase() === hex.toLowerCase()
                    ? 'border-white ring-2 ring-[#DEC37E]'
                    : 'border-black/25'
                }`}
                aria-label={`Mountain color ${hex}`}
              />
            ))}
            <input
              type="color"
              value={panorama.mountainColor}
              onChange={(e) => patchPanorama({ mountainColor: e.target.value })}
              className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-700 dark:text-[#CBD4CC]">
            {panorama.presetId === 'mesaCanyon' ? 'Dusty Ledge Tint' : 'Foothill Moss Tint'}
          </span>
          <input
            type="color"
            value={panorama.foothillGreenTint ?? '#466838'}
            onChange={(e) => patchPanorama({ foothillGreenTint: e.target.value })}
            className="w-6 h-5 rounded cursor-pointer border-0 bg-transparent"
          />
        </div>
      </div>

      {/* Multi-Row Distant Forest (Vista Tree Selection + Pine & Birch/Oak Rows) */}
      <div className="p-3 rounded-2xl bg-[#E7ECE5]/85 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-display font-extrabold uppercase tracking-wider text-[#3E6450] dark:text-[#7FA992]">
            <Trees size={13} />
            <span>Vista Trees &amp; Rows ({treeRows.length})</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => addTreeRow('pine')}
              title="Add a new Pine tree row"
              className={`px-1.5 py-0.5 rounded-lg text-[9.5px] font-extrabold inline-flex items-center gap-0.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            >
              <Plus size={10} />
              <span>Pine</span>
            </button>
            <button
              type="button"
              onClick={() => addTreeRow('birchOak')}
              title="Add a new Birch / Oak tree row"
              className={`px-1.5 py-0.5 rounded-lg text-[9.5px] font-extrabold inline-flex items-center gap-0.5 ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
            >
              <Plus size={10} />
              <span>Birch/Oak</span>
            </button>
          </div>
        </div>

        {/* Quick Vista Tree Type Selector */}
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { id: 'pine', label: 'Pines' },
              { id: 'birchOak', label: 'Birch/Oak' },
              { id: 'mixed', label: 'Mixed' },
              { id: 'none', label: 'None' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`vista-tree-mode-${opt.id}`}
              onClick={() => applyVistaTreeMode(opt.id)}
              className={`py-1 px-1.5 rounded-lg text-[10px] font-extrabold truncate ${EMBOSSED_TAB_BASE} ${
                vistaTreeMode === opt.id ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARKER
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Row selector pills */}
        <div className="flex flex-wrap gap-1">
          {treeRows.map((row) => {
            const selected = activeTreeRow?.id === row.id;
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => setActiveTreeRowId(row.id)}
                className={`px-2 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 ${EMBOSSED_TAB_BASE} ${
                  selected ? EMBOSSED_TAB_YELLOW : row.enabled ? EMBOSSED_TAB_DARK : EMBOSSED_TAB_DARKER
                }`}
              >
                {row.species === 'pine' ? <TreePine size={10} /> : <Trees size={10} />}
                <span>{row.label}</span>
              </button>
            );
          })}
        </div>

        {activeTreeRow && (
          <div className="space-y-2 pt-1 border-t border-black/10 dark:border-white/10">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => patchTreeRow(activeTreeRow.id, { species: 'pine' })}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                    activeTreeRow.species === 'pine' ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARKER
                  }`}
                >
                  Pines
                </button>
                <button
                  type="button"
                  onClick={() => patchTreeRow(activeTreeRow.id, { species: 'birchOak' })}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                    activeTreeRow.species === 'birchOak' ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARKER
                  }`}
                >
                  Birch / Oak
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => patchTreeRow(activeTreeRow.id, { enabled: !activeTreeRow.enabled })}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase ${EMBOSSED_TAB_BASE} ${
                    activeTreeRow.enabled ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARKER
                  }`}
                >
                  {activeTreeRow.enabled ? 'On' : 'Off'}
                </button>
                {treeRows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeTreeRow(activeTreeRow.id)}
                    title={`Delete ${activeTreeRow.label}`}
                    className="p-1 rounded-md text-slate-500 dark:text-[#9AA39C] hover:text-[#B4535A]"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>

            <SliderNumericPair
              label="Row Depth"
              value={Number(activeTreeRow.depth.toFixed(2))}
              min={0.42}
              max={2.2}
              step={0.02}
              unit="×"
              onChange={(depth) => patchTreeRow(activeTreeRow.id, { depth })}
            />
            <SliderNumericPair
              label="Row Spread"
              value={Number(activeTreeRow.spread.toFixed(2))}
              min={0.15}
              max={1.8}
              step={0.05}
              unit="×"
              onChange={(spread) => patchTreeRow(activeTreeRow.id, { spread })}
            />
            <SliderNumericPair
              label="Row Density"
              value={Math.round(activeTreeRow.density * 100)}
              min={0}
              max={100}
              step={2}
              unit="%"
              onChange={(v) => patchTreeRow(activeTreeRow.id, { density: v / 100 })}
            />
            <SliderNumericPair
              label="Tree Scale"
              value={Number(activeTreeRow.scale.toFixed(2))}
              min={0.4}
              max={2.2}
              step={0.05}
              unit="×"
              onChange={(scale) => patchTreeRow(activeTreeRow.id, { scale })}
            />
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] font-bold text-slate-700 dark:text-[#CBD4CC]">
                Row Tint
              </span>
              <div className="flex items-center gap-1">
                {TREE_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => patchTreeRow(activeTreeRow.id, { color: hex })}
                    style={{ backgroundColor: hex }}
                    className={`w-4 h-4 rounded-full border ${
                      activeTreeRow.color.toLowerCase() === hex.toLowerCase()
                        ? 'border-white ring-2 ring-[#5A8770]'
                        : 'border-black/25'
                    }`}
                    aria-label={`Tree row color ${hex}`}
                  />
                ))}
                <input
                  type="color"
                  value={activeTreeRow.color}
                  onChange={(e) => patchTreeRow(activeTreeRow.id, { color: e.target.value })}
                  className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Realistic Distance Fade & Horizon Valley Fog */}
      <div className="p-3 rounded-2xl bg-[#E7ECE5]/85 dark:bg-[#161A17] border border-[#BAC4BB] dark:border-[#2C352F] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-display font-extrabold uppercase tracking-wider text-[#3E6450] dark:text-[#7FA992]">
            <CloudFog size={13} />
            <span>Distance Fade &amp; Fog</span>
          </div>
          <button
            type="button"
            onClick={() => patchPanorama({ fadeColor: '' })}
            className="text-[10px] font-bold text-[#3E6450] dark:text-[#7FA992] underline underline-offset-2"
          >
            Match Sky
          </button>
        </div>
        <SliderNumericPair
          label="Distance Fade"
          value={Math.round(panorama.distanceFade * 100)}
          min={0}
          max={100}
          step={2}
          unit="%"
          onChange={(v) => patchPanorama({ distanceFade: v / 100 })}
        />
        <SliderNumericPair
          label="Fade Falloff Curve"
          value={panorama.fadeFalloff}
          min={0.25}
          max={2.2}
          step={0.05}
          onChange={(fadeFalloff) => patchPanorama({ fadeFalloff })}
        />
        <SliderNumericPair
          label="Valley Mist / Fog"
          value={Math.round(panorama.horizonFog * 100)}
          min={0}
          max={100}
          step={2}
          unit="%"
          onChange={(v) => patchPanorama({ horizonFog: v / 100 })}
        />
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] font-bold text-slate-700 dark:text-[#CBD4CC]">
            Haze / Fade Color
          </span>
          <input
            type="color"
            value={panorama.fadeColor || look.fogColor || look.skyColor || '#A8C4D8'}
            onChange={(e) => patchPanorama({ fadeColor: e.target.value })}
            className="w-7 h-6 rounded-lg cursor-pointer border border-[#BAC4BB] dark:border-[#2C352F] bg-transparent p-0"
          />
        </div>
      </div>
    </div>
  );
};
