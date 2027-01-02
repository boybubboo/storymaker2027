import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudFog,
  CloudHail,
  CloudRain,
  Flower2,
  Leaf,
  Moon,
  Palette,
  Plus,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { unlockWeatherAudioContext } from '../../../three/world/weatherAudioContext';
import type { StoryLookSettings } from '../../../types/maker';
import {
  DEFAULT_SKY_LAYERS,
  HERO_CLOUD_FORM_OPTIONS,
  WEATHER_SEASON_PRESETS,
  mapCloudTypeToAllWeatherPatch,
  type HeroCloudFormId,
  type SkyColorBandStop,
  type UnifiedWeatherConfig,
  type WeatherSeasonId,
  type WeatherSkyQualityMode,
} from '../../../types/weatherDirector';
import {
  CLOUD_CATEGORIES,
  STORY_CLOUD_CATALOG,
  CloudTypeThumbnail,
  resolveActiveCloudTypeId,
  type CloudCategoryId,
} from '../cloudCatalog';
import { SliderNumericPair } from './StoryRightShared';

type ActiveFxPanelId = 'rain' | 'snow' | 'hail' | 'fog' | 'wind' | 'lightning' | 'tornado';

const SEASONS: Array<{
  id: WeatherSeasonId;
  label: string;
  Icon: React.FC<{ size?: number; className?: string; style?: React.CSSProperties }>;
  accent: string;
}> = [
  { id: 'spring', label: 'Spring', Icon: Flower2, accent: '#6EE7B7' },
  { id: 'summer', label: 'Summer', Icon: Sun, accent: '#FBBF24' },
  { id: 'autumn', label: 'Autumn', Icon: Leaf, accent: '#F97316' },
  { id: 'winter', label: 'Winter', Icon: Snowflake, accent: '#7DD3FC' },
];

const MIST_SWATCHES = [
  { hex: '#B8D0DC', label: 'Valley Blue' },
  { hex: '#9AC2AE', label: 'Forest Mist' },
  { hex: '#E8D5B7', label: 'Heat Haze' },
  { hex: '#CFE1F2', label: 'Winter Frost' },
  { hex: '#7C8B99', label: 'Storm Gray' },
];

const CLOUD_SHAPE_LABELS: Record<string, string> = {
  cumulus: 'Shape (Soft → Sculpted)',
  pixar: 'Shape (Plush → Sculpted)',
  cirrus: 'Shape (Wisps → Plumes)',
  cirrocumulus: 'Shape (Grain → Ripples)',
  cirrostratus: 'Shape (Veil → Fibers + Halo)',
  altocumulus: 'Shape (Patches → Bands)',
  altostratus: 'Shape (Flat → Ribbed)',
  nimbostratus: 'Shape (Sheet → Breaks + Virga)',
  stratus: 'Shape (Thin → Layered Scud)',
  stratocumulus: 'Shape (Soft → Rolling Swells)',
  cumulonimbus: 'Shape (Tower → Wide Anvil)',
  contrails: 'Shape (Crisp → Diffused)',
  lenticular: 'Shape (Single → Stacked)',
  mammatus: 'Shape (Shallow → Deep Pouches)',
  asperitas: 'Shape (Swell → Sharp Ridges)',
  volutus: 'Shape (Slim → Thick Roller)',
};

function formatHourClock(h: number): string {
  const wrapped = ((h % 24) + 24) % 24;
  const hh = Math.floor(wrapped);
  const mm = Math.round((wrapped - hh) * 60) % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export interface StoryRightUnifiedWeatherControlsProps {
  weather: UnifiedWeatherConfig;
  look?: StoryLookSettings;
  onChangeWeather: (patch: Partial<UnifiedWeatherConfig>) => void;
  onUpdateLook: (patch: Partial<StoryLookSettings>) => void;
}

export const StoryRightUnifiedWeatherControls: React.FC<
  StoryRightUnifiedWeatherControlsProps
> = ({ weather, look, onChangeWeather, onUpdateLook }) => {
  const [selectedFx, setSelectedFx] = useState<ActiveFxPanelId>('rain');
  const [cloudCategory, setCloudCategory] = useState<CloudCategoryId>('all');
  const [cloudTuneOpen, setCloudTuneOpen] = useState(false);
  const [celestialOpen, setCelestialOpen] = useState(false);
  const [skyLayersOpen, setSkyLayersOpen] = useState(false);

  const activeCloudId = resolveActiveCloudTypeId(look ?? {});
  const isVolumetricMode =
    weather.volumetricSkyEnabled !== false && !weather.customSkyLayersEnabled;
  const effectiveCover = weather.cloudCoverage ?? look?.cloudDensity ?? 0.42;
  const cloudsVisible =
    effectiveCover > 0.01 ||
    (weather.cloudCirrus ?? 0) > 0.02 ||
    (weather.cloudRipples ?? 0) > 0.02 ||
    (weather.cloudStratus ?? 0) > 0.02 ||
    (weather.heroCloudForm && weather.heroCloudForm !== 'none');
  const activeCloudDef = useMemo(
    () => STORY_CLOUD_CATALOG.find((c) => c.id === activeCloudId) ?? STORY_CLOUD_CATALOG[0],
    [activeCloudId]
  );
  const activeCategoryMeta = useMemo(
    () => CLOUD_CATEGORIES.find((c) => c.id === cloudCategory) ?? CLOUD_CATEGORIES[0],
    [cloudCategory]
  );
  const filteredClouds = useMemo(
    () =>
      cloudCategory === 'all'
        ? STORY_CLOUD_CATALOG
        : STORY_CLOUD_CATALOG.filter((c) => c.category === cloudCategory),
    [cloudCategory]
  );

  const seasonPresets = useMemo(
    () => WEATHER_SEASON_PRESETS.filter((p) => p.season === weather.season),
    [weather.season]
  );

  const handleSelectSeason = (season: WeatherSeasonId) => {
    const firstPreset = WEATHER_SEASON_PRESETS.find((p) => p.season === season);
    if (firstPreset) {
      onChangeWeather({
        season,
        activePresetId: firstPreset.id,
        ...firstPreset.patch,
      });
      if (firstPreset.cloudPatch) {
        onUpdateLook({
          ...firstPreset.cloudPatch,
          fogDensity: firstPreset.patch.fogDensity ?? 0,
        });
      } else {
        onUpdateLook({ fogDensity: firstPreset.patch.fogDensity ?? 0 });
      }
      if (season === 'winter') setSelectedFx('snow');
    } else {
      onChangeWeather({ season });
    }
  };

  const handleSelectPreset = (presetId: string) => {
    const found = WEATHER_SEASON_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    onChangeWeather({
      activePresetId: found.id,
      ...found.patch,
    });
    if (found.cloudPatch) {
      onUpdateLook({
        ...found.cloudPatch,
        fogDensity: found.patch.fogDensity ?? 0,
      });
    } else {
      onUpdateLook({ fogDensity: found.patch.fogDensity ?? 0 });
    }
    if (found.patch.snowEnabled) setSelectedFx('snow');
    else if (found.patch.tornadoEnabled) setSelectedFx('tornado');
    else if (found.patch.lightningEnabled) setSelectedFx('lightning');
    else if (found.patch.rainEnabled) setSelectedFx('rain');
    else if (found.patch.hailEnabled) setSelectedFx('hail');
    else if ((found.patch.mistBanks ?? 0) > 0.25 || (found.patch.fogDensity ?? 0) > 0.2) {
      setSelectedFx('fog');
    }
  };

  const handleClearAllFx = () => {
    onChangeWeather({
      rainEnabled: false,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      squallEnabled: false,
      stormFrontActive: false,
      rainbowIntensity: 0,
      fogDensity: 0,
      mistBanks: 0,
    });
    onUpdateLook({
      weatherKind: 'none',
      stormClouds: false,
      stormIntensity: 0,
      fogDensity: 0,
    });
  };

  const handleClearToSunny = () => {
    const sunnyPreset = WEATHER_SEASON_PRESETS.find((p) => p.id === 'summer_clear');
    onChangeWeather({
      season: 'summer',
      activePresetId: sunnyPreset?.id ?? 'summer_clear',
      ...(sunnyPreset?.patch ?? {}),
      timeOfDay: sunnyPreset?.patch.timeOfDay ?? 14.5,
      windStrength: sunnyPreset?.patch.windStrength ?? 0.12,
      rainEnabled: false,
      snowEnabled: false,
      hailEnabled: false,
      lightningEnabled: false,
      tornadoEnabled: false,
      squallEnabled: false,
      stormFrontActive: false,
      rainbowIntensity: 0,
      heroCloudForm: 'none',
      fogDensity: 0,
      mistBanks: 0,
      customSkyLayersEnabled: false,
    });
    onUpdateLook({
      weatherKind: 'none',
      skyMoodId: 'clear',
      skyColor: '',
      skyMidColor: '',
      skyZenithColor: '',
      cloudTopColor: '',
      cloudShadowColor: '',
      cloudType: 'cumulus',
      cloudDensity: sunnyPreset?.cloudPatch?.cloudDensity ?? 0.12,
      stormClouds: false,
      stormIntensity: 0,
      fogDensity: 0,
    });
  };

  const hasAnyActiveFx = Boolean(
    weather.rainEnabled ||
      weather.snowEnabled ||
      weather.hailEnabled ||
      weather.lightningEnabled ||
      weather.tornadoEnabled ||
      weather.squallEnabled ||
      weather.stormFrontActive ||
      weather.fogDensity > 0.02 ||
      weather.mistBanks > 0.02
  );

  const isAlreadySunny =
    !hasAnyActiveFx &&
    weather.season === 'summer' &&
    weather.activePresetId === 'summer_clear' &&
    !weather.customSkyLayersEnabled;

  const updateSkyLayer = (id: string, patch: Partial<SkyColorBandStop>) => {
    onChangeWeather({
      customSkyLayersEnabled: true,
      skyLayers: weather.skyLayers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  };

  const addSkyLayer = () => {
    const nextIdx = weather.skyLayers.length + 1;
    const midAlt = 0.42;
    onChangeWeather({
      customSkyLayersEnabled: true,
      skyLayers: [
        ...weather.skyLayers,
        {
          id: `sky_custom_${Date.now()}`,
          label: `Band ${nextIdx}`,
          color: '#A7C7E7',
          altitude: midAlt,
          transition: 0.45,
        },
      ],
    });
  };

  const removeSkyLayer = (id: string) => {
    if (weather.skyLayers.length <= 2) return;
    onChangeWeather({
      skyLayers: weather.skyLayers.filter((l) => l.id !== id),
    });
  };

  const fxTiles: Array<{
    id: ActiveFxPanelId;
    label: string;
    active: boolean;
    Icon: React.FC<{ size?: number; className?: string }>;
    onQuickToggle: () => void;
  }> = [
    {
      id: 'rain',
      label: 'Rain',
      active: weather.rainEnabled,
      Icon: CloudRain,
      onQuickToggle: () => onChangeWeather({ rainEnabled: !weather.rainEnabled }),
    },
    {
      id: 'snow',
      label: 'Snow',
      active: weather.snowEnabled,
      Icon: Snowflake,
      onQuickToggle: () => onChangeWeather({ snowEnabled: !weather.snowEnabled }),
    },
    {
      id: 'hail',
      label: 'Hail',
      active: weather.hailEnabled,
      Icon: CloudHail,
      onQuickToggle: () => onChangeWeather({ hailEnabled: !weather.hailEnabled }),
    },
    {
      id: 'fog',
      label: 'Fog/Mist',
      active: weather.fogDensity > 0.02 || weather.mistBanks > 0.02,
      Icon: CloudFog,
      onQuickToggle: () => {
        const isOn = weather.fogDensity > 0.02 || weather.mistBanks > 0.02;
        const nextFog = isOn ? 0 : 0.25;
        onChangeWeather({ fogDensity: nextFog, mistBanks: isOn ? 0 : 0.45 });
        onUpdateLook({ fogDensity: nextFog });
      },
    },
    {
      id: 'wind',
      label: 'Wind',
      active: weather.windStrength > 0.35,
      Icon: Wind,
      onQuickToggle: () =>
        onChangeWeather({ windStrength: weather.windStrength > 0.35 ? 0.15 : 0.65 }),
    },
    {
      id: 'lightning',
      label: 'Lightning',
      active: weather.lightningEnabled,
      Icon: Zap,
      onQuickToggle: () => onChangeWeather({ lightningEnabled: !weather.lightningEnabled }),
    },
    {
      id: 'tornado',
      label: 'Tornado',
      active: weather.tornadoEnabled,
      Icon: Sparkles,
      onQuickToggle: () => onChangeWeather({ tornadoEnabled: !weather.tornadoEnabled }),
    },
  ];

  return (
    <div className="space-y-2.5">
      {/* 1. MACRO: SEASON SELECTOR */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/70 dark:bg-[#0F1C14] border border-[#365B43] space-y-2">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-800 dark:text-[#E5ECE6] truncate">
            1 · Season &amp; Preset
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !weather.weatherSoundEnabled;
                if (next) {
                  unlockWeatherAudioContext();
                }
                onChangeWeather({ weatherSoundEnabled: next });
              }}
              title="Procedural spatial weather sound (rain, wind gusts, thunder & canopy shelter muffling)"
              className={`px-2 py-0.5 rounded-md border inline-flex items-center gap-1 text-[9.5px] font-black transition-all ${
                weather.weatherSoundEnabled
                  ? 'bg-[#2BB673] border-[#208A56] text-[#0D1A12]'
                  : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43] text-slate-700 dark:text-[#BFD4C5] hover:border-[#DEC37E]'
              }`}
            >
              {weather.weatherSoundEnabled ? <Volume2 size={10} /> : <VolumeX size={10} />}
              <span>Sound</span>
            </button>
            <button
              type="button"
              onClick={handleClearToSunny}
              title="Clear all weather effects and return to a bright sunny day"
              className={`px-2 py-0.5 rounded-md border inline-flex items-center gap-1 text-[9.5px] font-black transition-all ${
                isAlreadySunny
                  ? 'bg-[#DEC37E] border-[#856A28] text-[#171C18]'
                  : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43] text-slate-800 dark:text-[#DEC37E] hover:border-[#DEC37E]'
              }`}
            >
              <Sun size={10} />
              <span>{isAlreadySunny ? 'Sunny' : 'Reset to Sunny'}</span>
            </button>
          </div>
        </div>

        {weather.weatherSoundEnabled && (
          <div className="px-2 py-1.5 rounded-lg bg-[#E6F0E4]/90 dark:bg-[#132018] border border-[#2BB673]/50">
            <SliderNumericPair
              label="Weather Ambience Volume"
              value={Math.round((weather.weatherSoundVolume ?? 0.65) * 100)}
              min={0}
              max={100}
              step={5}
              unit="%"
              onChange={(v) => {
                unlockWeatherAudioContext();
                onChangeWeather({ weatherSoundVolume: v / 100 });
              }}
            />
          </div>
        )}

        <div className="grid grid-cols-4 gap-1">
          {SEASONS.map(({ id, label, Icon, accent }) => {
            const active = weather.season === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectSeason(id)}
                className={`py-1.5 px-1 rounded-lg border flex flex-col items-center gap-0.5 text-[10px] font-black transition-all ${
                  active
                    ? 'bg-[#DEC37E] border-[#856A28] text-[#171C18] shadow-sm'
                    : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43]/80 text-slate-700 dark:text-[#BFD4C5] hover:border-[#DEC37E]/70'
                }`}
              >
                <Icon size={13} style={active ? undefined : { color: accent }} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Optional Seasonal Preset Suggestions Dropdown */}
        <div className="space-y-1">
          <label className="text-[9.5px] font-bold uppercase tracking-wider text-slate-600 dark:text-[#9CB0A3]">
            Suggested Preset (optional)
          </label>
          <select
            value={weather.activePresetId}
            onChange={(e) => handleSelectPreset(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-[#F3F5F2] dark:bg-[#132018] border border-[#365B43] text-[11px] font-extrabold text-slate-900 dark:text-[#ECEFEA] focus:outline-none focus:border-[#DEC37E]"
          >
            {seasonPresets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} — {p.blurb}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 2. CLOUDS: VOLUMETRIC 3D CLOUDSCAPE + 16 METEOROLOGICAL & PIXAR FORMATIONS */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/70 dark:bg-[#0F1C14] border border-[#365B43] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-800 dark:text-[#E5ECE6] inline-flex items-center gap-1.5">
            <Cloud size={12} className="text-[#7DD3FC]" />
            <span>2 · 3D Clouds &amp; Sky</span>
          </span>
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[9.5px] font-bold text-slate-600 dark:text-[#BFD4C5] truncate max-w-[110px]">
              {cloudsVisible ? activeCloudDef.label : 'Clear sky'}
            </span>
            {cloudsVisible && (
              <button
                type="button"
                onClick={() => {
                  onUpdateLook({
                    cloudDensity: 0,
                    stormClouds: false,
                    stormIntensity: 0,
                  });
                  onChangeWeather({
                    cloudCoverage: 0,
                    cloudCirrus: 0,
                    cloudRipples: 0,
                    cloudStratus: 0,
                    cloudShelf: 0,
                    heroCloudForm: 'none',
                  });
                }}
                title="Clear all clouds from the sky"
                className="px-1.5 py-0.5 rounded-md border border-[#365B43] bg-[#E6F0E4] dark:bg-[#15251B] text-[9px] font-black text-slate-700 dark:text-[#DEC37E] hover:border-[#DEC37E] transition-colors shrink-0"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Sky Engine & Animation Performance Bar */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="grid grid-cols-2 gap-1 flex-1">
            <button
              type="button"
              onClick={() =>
                onChangeWeather({ volumetricSkyEnabled: true, customSkyLayersEnabled: false })
              }
              className={`py-1 px-1.5 rounded-md border text-[9px] font-black transition-all ${
                isVolumetricMode
                  ? 'bg-[#2BB673] border-[#208A56] text-[#0D1A12]'
                  : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43]/70 text-slate-700 dark:text-[#9CB0A3]'
              }`}
              title="AllWeatherJS raymarched 3D volumetric sky & layered clouds (auto-falls back on WebGL2)"
            >
              3D Volumetric
            </button>
            <button
              type="button"
              onClick={() => onChangeWeather({ volumetricSkyEnabled: false })}
              className={`py-1 px-1.5 rounded-md border text-[9px] font-black transition-all ${
                !isVolumetricMode
                  ? 'bg-[#DEC37E] border-[#856A28] text-[#171C18]'
                  : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43]/70 text-slate-700 dark:text-[#9CB0A3]'
              }`}
              title="Stylized painted gradient skydome"
            >
              Painted Sky
            </button>
          </div>
          {isVolumetricMode && (
            <div className="flex items-center gap-0.5 bg-[#E6F0E4]/80 dark:bg-[#132018] p-0.5 rounded-md border border-[#365B43]/70">
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'low', label: 'Fast' },
                  { id: 'high', label: 'Cine' },
                ] as Array<{ id: WeatherSkyQualityMode; label: string }>
              ).map((q) => {
                const active = (weather.skyQuality ?? 'auto') === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onChangeWeather({ skyQuality: q.id })}
                    title={
                      q.id === 'auto'
                        ? 'Auto: fast while animating/posing, sharper at rest, high on render'
                        : q.id === 'low'
                        ? 'Fast: lightest GPU cost while animating'
                        : 'Cinema: maximum volumetric cloud detail'
                    }
                    className={`px-1.5 py-0.5 rounded text-[8.5px] font-black transition-colors ${
                      active
                        ? 'bg-[#DEC37E] text-[#171C18]'
                        : 'text-slate-600 dark:text-[#9CB0A3] hover:text-white'
                    }`}
                  >
                    {q.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Altitude / Style Category Filter Pills */}
        <div className="grid grid-cols-6 gap-1">
          {CLOUD_CATEGORIES.map((cat) => {
            const active = cloudCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                title={`${cat.label}: ${cat.altitudeInfo}`}
                onClick={() => setCloudCategory(cat.id)}
                className={`py-1 px-0.5 rounded-md border text-[9px] font-black transition-all truncate ${
                  active
                    ? 'bg-[#DEC37E] border-[#856A28] text-[#171C18]'
                    : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43]/70 text-slate-700 dark:text-[#9CB0A3] hover:border-[#DEC37E]/70'
                }`}
              >
                {cat.shortLabel}
              </button>
            );
          })}
        </div>

        <p className="text-[9.5px] font-bold text-slate-600 dark:text-[#9CB0A3] leading-tight">
          {activeCategoryMeta.altitudeInfo}
        </p>

        {/* Visual Cloud Formation Grid */}
        <div className="grid grid-cols-3 gap-1.5 max-h-[252px] overflow-y-auto pr-0.5">
          {filteredClouds.map((cloud) => {
            const isSelected = cloudsVisible && activeCloudId === cloud.id;
            return (
              <button
                key={cloud.id}
                type="button"
                title={`${cloud.label} — ${cloud.subtitle} (${cloud.altitudeTag})`}
                onClick={() => {
                  onUpdateLook({ skyDomeEnabled: true, ...cloud.patch });
                  onChangeWeather({
                    ...mapCloudTypeToAllWeatherPatch(cloud.id),
                  });
                }}
                className={`p-1 rounded-lg border-2 text-left flex flex-col gap-1 transition-all group ${
                  isSelected
                    ? 'bg-[#DEC37E]/25 border-[#DEC37E] shadow-[0_0_8px_rgba(222,195,126,0.28)]'
                    : 'bg-[#E6F0E4]/85 dark:bg-[#132018] border-[#365B43]/75 hover:border-[#DEC37E]/70'
                }`}
              >
                <div className="w-full h-8 rounded border border-black/25 overflow-hidden bg-[#0F172A] shrink-0">
                  <CloudTypeThumbnail id={cloud.id} />
                </div>
                <div className="min-w-0 leading-tight px-0.5">
                  <div className="text-[9.5px] font-black text-slate-900 dark:text-[#F3F5FA] truncate">
                    {cloud.label}
                  </div>
                  <div className="text-[8px] font-bold text-slate-600 dark:text-[#9CB0A3] truncate">
                    {cloud.altitudeTag}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Quick Cover & Puff/Altitude Tuning + Contextual 3D Volumetric Sculptor */}
        {look && (
          <div className="pt-1.5 border-t border-[#365B43]/50 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <SliderNumericPair
                label="Cover"
                value={Math.round(effectiveCover * 100)}
                min={0}
                max={100}
                step={2}
                unit="%"
                onChange={(v) => {
                  const norm = v / 100;
                  onUpdateLook({ skyDomeEnabled: true, cloudDensity: norm });
                  onChangeWeather({ cloudCoverage: norm });
                }}
              />
              {isVolumetricMode ? (
                <SliderNumericPair
                  label="Puff Height"
                  value={Math.round((weather.cloudDevelopment ?? 0.48) * 100)}
                  min={0}
                  max={100}
                  step={2}
                  unit="%"
                  onChange={(v) => onChangeWeather({ cloudDevelopment: v / 100 })}
                />
              ) : (
                <SliderNumericPair
                  label="Altitude"
                  value={Math.round(look.cloudHeight ?? 0)}
                  min={-15}
                  max={45}
                  step={1}
                  onChange={(v) => onUpdateLook({ skyDomeEnabled: true, cloudHeight: v })}
                />
              )}
            </div>

            <div className="rounded-lg bg-[#E6F0E4]/80 dark:bg-[#132018] border border-[#365B43]/75 overflow-hidden">
              <button
                type="button"
                onClick={() => setCloudTuneOpen((o) => !o)}
                className="w-full px-2 py-1.5 flex items-center justify-between text-[9.5px] font-black uppercase tracking-wider text-slate-800 dark:text-[#DCE8DC] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <SlidersHorizontal size={11} className="text-[#DEC37E]" />
                  <span>
                    {isVolumetricMode
                      ? '3D Layers, Hero Form & Shadows'
                      : 'Painted Dome Shape & Light'}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 text-[9px] font-bold text-slate-600 dark:text-[#9CB0A3] normal-case tracking-normal">
                  <span>
                    {isVolumetricMode
                      ? weather.heroCloudForm && weather.heroCloudForm !== 'none'
                        ? weather.heroCloudForm
                        : 'Sculpt'
                      : (look.cloudSunRays ?? 0) > 0.05
                      ? 'Rays On'
                      : 'Tune'}
                  </span>
                  {cloudTuneOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </span>
              </button>

              {cloudTuneOpen && isVolumetricMode && (
                <div className="px-2 pb-2.5 pt-2 space-y-2.5 border-t border-[#365B43]/50">
                  {/* 3-Altitude Volumetric Layers */}
                  <div className="space-y-1.5">
                    <div className="text-[8.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#DEC37E]">
                      3-Altitude Cloud Layers
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <SliderNumericPair
                        label="High Cirrus"
                        value={Math.round((weather.cloudCirrus ?? 0.22) * 100)}
                        min={0}
                        max={100}
                        step={2}
                        unit="%"
                        onChange={(v) => onChangeWeather({ cloudCirrus: v / 100 })}
                      />
                      <SliderNumericPair
                        label="Mid Ripples"
                        value={Math.round((weather.cloudRipples ?? 0.14) * 100)}
                        min={0}
                        max={100}
                        step={2}
                        unit="%"
                        onChange={(v) => onChangeWeather({ cloudRipples: v / 100 })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <SliderNumericPair
                        label="Stratus Veil"
                        value={Math.round((weather.cloudStratus ?? 0) * 100)}
                        min={0}
                        max={100}
                        step={2}
                        unit="%"
                        onChange={(v) => onChangeWeather({ cloudStratus: v / 100 })}
                      />
                      <SliderNumericPair
                        label="Storm Shelf"
                        value={Math.round((weather.cloudShelf ?? 0) * 100)}
                        min={0}
                        max={100}
                        step={2}
                        unit="%"
                        onChange={(v) => onChangeWeather({ cloudShelf: v / 100 })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <SliderNumericPair
                        label="Cloud Streets"
                        value={Math.round((weather.cloudStreets ?? 0.28) * 100)}
                        min={0}
                        max={100}
                        step={2}
                        unit="%"
                        onChange={(v) => onChangeWeather({ cloudStreets: v / 100 })}
                      />
                      <SliderNumericPair
                        label="Vertical Depth"
                        value={Number((weather.cloudVerticalScale ?? 1.25).toFixed(2))}
                        min={1.0}
                        max={3.0}
                        step={0.05}
                        unit="×"
                        onChange={(v) => onChangeWeather({ cloudVerticalScale: v })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <SliderNumericPair
                        label="Spacing"
                        value={Math.round(weather.cloudSpacing ?? 460)}
                        min={180}
                        max={1200}
                        step={20}
                        unit="m"
                        onChange={(v) => onChangeWeather({ cloudSpacing: v })}
                      />
                      <SliderNumericPair
                        label="Air Haze"
                        value={Number((weather.skyTurbidity ?? 2.6).toFixed(1))}
                        min={1.0}
                        max={8.5}
                        step={0.5}
                        onChange={(v) => onChangeWeather({ skyTurbidity: v })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <SliderNumericPair
                        label="Storm Green"
                        value={Math.round((weather.cloudGreenCast ?? 0) * 100)}
                        min={0}
                        max={100}
                        step={4}
                        unit="%"
                        onChange={(v) => onChangeWeather({ cloudGreenCast: v / 100 })}
                      />
                      <SliderNumericPair
                        label="Rainbow"
                        value={Math.round((weather.rainbowIntensity ?? 0) * 100)}
                        min={0}
                        max={100}
                        step={5}
                        unit="%"
                        onChange={(v) => onChangeWeather({ rainbowIntensity: v / 100 })}
                      />
                    </div>
                    <label className="flex items-center justify-between gap-2 pt-0.5 text-[10px] font-extrabold text-slate-800 dark:text-[#CBE0D2] cursor-pointer">
                      <span>Live Cloud Shadows on Glade</span>
                      <input
                        type="checkbox"
                        checked={weather.cloudShadowsEnabled !== false}
                        onChange={(e) =>
                          onChangeWeather({ cloudShadowsEnabled: e.target.checked })
                        }
                        className="accent-[#2BB673]"
                      />
                    </label>
                    <div
                      className="pt-1"
                      title="Multi-pass R2 cloud refinement averaged during Cinema Renders for silky, grain-free volumetric clouds without slowing down live animation"
                    >
                      <SliderNumericPair
                        label="Cinema Multi-Pass Refine"
                        value={Math.round(weather.cloudCinemaSettlePasses ?? 12)}
                        min={0}
                        max={32}
                        step={4}
                        unit="×"
                        onChange={(v) => onChangeWeather({ cloudCinemaSettlePasses: v })}
                      />
                    </div>
                  </div>

                  {/* On-Demand 3D Hero Cloud Volume */}
                  <div className="pt-2 border-t border-[#365B43]/50 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[8.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#DEC37E]">
                        3D Hero Cloud Sculpture
                      </span>
                      {(weather.heroCloudForm ?? 'none') !== 'none' && (
                        <button
                          type="button"
                          onClick={() =>
                            onChangeWeather({
                              heroCloudLighting:
                                weather.heroCloudLighting === 'neural' ? 'analytic' : 'neural',
                            })
                          }
                          title="Switch between fast analytic indirect lighting and neural multi-scatter lighting for the hero 3D cloud"
                          className="px-1.5 py-0.5 rounded bg-[#D1E2CE] dark:bg-[#192B20] border border-[#365B43] text-[8.5px] font-black text-slate-800 dark:text-[#DEC37E]"
                        >
                          Light: {weather.heroCloudLighting === 'neural' ? 'Neural' : 'Analytic'}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {HERO_CLOUD_FORM_OPTIONS.map((opt) => {
                        const active = (weather.heroCloudForm ?? 'none') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            title={opt.blurb}
                            onClick={() =>
                              onChangeWeather({ heroCloudForm: opt.id as HeroCloudFormId })
                            }
                            className={`py-1 px-1 rounded-md border text-[8.5px] font-black truncate transition-all ${
                              active
                                ? 'bg-[#DEC37E] border-[#856A28] text-[#171C18]'
                                : 'bg-[#D1E2CE]/60 dark:bg-[#0F1C14] border-[#365B43]/70 text-slate-700 dark:text-[#BFD4C5] hover:border-[#DEC37E]/70'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    {(weather.heroCloudForm ?? 'none') !== 'none' && (
                      <div className="space-y-1.5 pt-1">
                        <SliderNumericPair
                          label="Hero Bearing"
                          value={Math.round(weather.heroCloudBearingDeg ?? 18)}
                          min={-180}
                          max={180}
                          step={4}
                          unit="°"
                          onChange={(v) => onChangeWeather({ heroCloudBearingDeg: v })}
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <SliderNumericPair
                            label="Density"
                            value={Number((weather.heroCloudDensity ?? 1.25).toFixed(2))}
                            min={0.3}
                            max={2.6}
                            step={0.05}
                            onChange={(v) => onChangeWeather({ heroCloudDensity: v })}
                          />
                          <SliderNumericPair
                            label="Scale"
                            value={Number((weather.heroCloudScale ?? 1.0).toFixed(2))}
                            min={0.5}
                            max={1.9}
                            step={0.05}
                            unit="×"
                            onChange={(v) => onChangeWeather({ heroCloudScale: v })}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {cloudTuneOpen && !isVolumetricMode && (
                <div className="px-2 pb-2 pt-1.5 space-y-2 border-t border-[#365B43]/50">
                  {/* One-click cinematic lighting look + Reset */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLook({
                          skyDomeEnabled: true,
                          cloudContrast: 1.38,
                          cloudBacklight: 1.28,
                          cloudPowder: 0.92,
                          cloudSunRays: 0.85,
                          cloudHazeBlend: 0.65,
                          cloudShadowDepth: Math.max(look.cloudShadowDepth ?? 0.65, 0.92),
                          cloudTopLight: Math.max(look.cloudTopLight ?? 1.1, 1.26),
                        })
                      }
                      title="Apply golden-ray backlighting, deeper cool-slate undersides, powder lift, and horizon haze to the current cloud type"
                      className={`flex-1 py-1 px-2 rounded-md border text-[9.5px] font-black inline-flex items-center justify-center gap-1 transition-all ${
                        (look.cloudSunRays ?? 0) >= 0.6 && (look.cloudBacklight ?? 0) >= 1.1
                          ? 'bg-[#DEC37E] border-[#856A28] text-[#171C18]'
                          : 'bg-[#D1E2CE] dark:bg-[#192B20] border-[#365B43] text-slate-800 dark:text-[#DEC37E] hover:border-[#DEC37E]'
                      }`}
                    >
                      <Sun size={10} />
                      <span>Sunbeam Look</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLook({
                          skyDomeEnabled: true,
                          ...activeCloudDef.patch,
                          cloudShapeMorph: 0.5,
                          cloudContrast: 1.0,
                          cloudBacklight: 0.65,
                          cloudPowder: 0.55,
                          cloudSunRays: 0.0,
                          cloudHazeBlend: 0.45,
                        })
                      }
                      title="Restore curated defaults for this cloud type"
                      className="px-2 py-1 rounded-md border border-[#365B43] bg-[#D1E2CE]/60 dark:bg-[#0F1C14] text-[9px] font-black text-slate-700 dark:text-[#9CB0A3] hover:text-white hover:border-[#DEC37E]/70"
                    >
                      Reset
                    </button>
                  </div>

                  {/* Formation Shaping */}
                  <div className="space-y-1.5">
                    <div className="text-[8.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#DEC37E]">
                      Shape &amp; Edges
                    </div>
                    <SliderNumericPair
                      label={CLOUD_SHAPE_LABELS[activeCloudId] ?? 'Shape'}
                      value={Math.round((look.cloudShapeMorph ?? 0.5) * 100)}
                      min={0}
                      max={100}
                      step={2}
                      unit="%"
                      onChange={(v) =>
                        onUpdateLook({ skyDomeEnabled: true, cloudShapeMorph: v / 100 })
                      }
                    />
                    <SliderNumericPair
                      label="Edge Strength"
                      value={Math.round((look.cloudEdgeDetail ?? 0.65) * 100)}
                      min={0}
                      max={100}
                      step={2}
                      unit="%"
                      onChange={(v) =>
                        onUpdateLook({ skyDomeEnabled: true, cloudEdgeDetail: v / 100 })
                      }
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <SliderNumericPair
                        label="Softness"
                        value={Math.round((look.cloudSoftness ?? 0.62) * 100)}
                        min={5}
                        max={100}
                        step={2}
                        unit="%"
                        onChange={(v) =>
                          onUpdateLook({ skyDomeEnabled: true, cloudSoftness: v / 100 })
                        }
                      />
                      <SliderNumericPair
                        label="Scale"
                        value={Number((look.cloudScale ?? 1.0).toFixed(2))}
                        min={0.5}
                        max={2.0}
                        step={0.05}
                        unit="×"
                        onChange={(v) => onUpdateLook({ skyDomeEnabled: true, cloudScale: v })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <SliderNumericPair
                        label="Opacity"
                        value={Math.round((look.cloudOpacity ?? 0.88) * 100)}
                        min={10}
                        max={100}
                        step={2}
                        unit="%"
                        onChange={(v) =>
                          onUpdateLook({ skyDomeEnabled: true, cloudOpacity: v / 100 })
                        }
                      />
                      <SliderNumericPair
                        label="Drift"
                        value={Number((look.cloudSpeed ?? 0.85).toFixed(2))}
                        min={0}
                        max={2.5}
                        step={0.05}
                        onChange={(v) => onUpdateLook({ skyDomeEnabled: true, cloudSpeed: v })}
                      />
                    </div>
                  </div>

                  {/* Atmospheric Lighting & Scattering */}
                  <div className="pt-1.5 border-t border-[#365B43]/45 space-y-1.5">
                    <div className="text-[8.5px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#DEC37E]">
                      Light, Contrast &amp; Scattering
                    </div>
                    <SliderNumericPair
                      label="Contrast"
                      value={Math.round((look.cloudContrast ?? 1.0) * 100)}
                      min={40}
                      max={200}
                      step={4}
                      unit="%"
                      onChange={(v) =>
                        onUpdateLook({ skyDomeEnabled: true, cloudContrast: v / 100 })
                      }
                    />
                    <SliderNumericPair
                      label="Backlighting (Silver Lining)"
                      value={Math.round((look.cloudBacklight ?? 0.65) * 100)}
                      min={0}
                      max={180}
                      step={4}
                      unit="%"
                      onChange={(v) =>
                        onUpdateLook({ skyDomeEnabled: true, cloudBacklight: v / 100 })
                      }
                    />
                    <SliderNumericPair
                      label="Powder Bounce (Multi-Scatter)"
                      value={Math.round((look.cloudPowder ?? 0.55) * 100)}
                      min={0}
                      max={150}
                      step={4}
                      unit="%"
                      onChange={(v) =>
                        onUpdateLook({ skyDomeEnabled: true, cloudPowder: v / 100 })
                      }
                    />
                    <SliderNumericPair
                      label="Sun Rays (Crepuscular Beams)"
                      value={Math.round((look.cloudSunRays ?? 0.0) * 100)}
                      min={0}
                      max={150}
                      step={5}
                      unit="%"
                      onChange={(v) =>
                        onUpdateLook({ skyDomeEnabled: true, cloudSunRays: v / 100 })
                      }
                    />
                    <SliderNumericPair
                      label="Horizon Haze"
                      value={Math.round((look.cloudHazeBlend ?? 0.45) * 100)}
                      min={0}
                      max={100}
                      step={2}
                      unit="%"
                      onChange={(v) =>
                        onUpdateLook({ skyDomeEnabled: true, cloudHazeBlend: v / 100 })
                      }
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <SliderNumericPair
                        label="Top Light"
                        value={Math.round((look.cloudTopLight ?? 1.05) * 100)}
                        min={35}
                        max={185}
                        step={5}
                        unit="%"
                        onChange={(v) =>
                          onUpdateLook({ skyDomeEnabled: true, cloudTopLight: v / 100 })
                        }
                      />
                      <SliderNumericPair
                        label="Shadow Depth"
                        value={Math.round((look.cloudShadowDepth ?? 0.55) * 100)}
                        min={0}
                        max={140}
                        step={4}
                        unit="%"
                        onChange={(v) =>
                          onUpdateLook({ skyDomeEnabled: true, cloudShadowDepth: v / 100 })
                        }
                      />
                    </div>

                    {/* Sunlit Top & Shadow Base Tints */}
                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <label className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-md bg-[#D1E2CE]/60 dark:bg-[#0F1C14] border border-[#365B43]/70 cursor-pointer">
                        <span className="text-[9px] font-bold text-slate-700 dark:text-[#CBE0D2]">
                          Lit Tint
                        </span>
                        <input
                          type="color"
                          aria-label="Cloud sunlit tint"
                          value={look.cloudTopColor || '#FFFDF7'}
                          onChange={(e) =>
                            onUpdateLook({ skyDomeEnabled: true, cloudTopColor: e.target.value })
                          }
                          className="w-5 h-4 rounded cursor-pointer border border-white/30 bg-transparent p-0"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-md bg-[#D1E2CE]/60 dark:bg-[#0F1C14] border border-[#365B43]/70 cursor-pointer">
                        <span className="text-[9px] font-bold text-slate-700 dark:text-[#CBE0D2]">
                          Shadow Tint
                        </span>
                        <input
                          type="color"
                          aria-label="Cloud shadow tint"
                          value={look.cloudShadowColor || '#6B7C96'}
                          onChange={(e) =>
                            onUpdateLook({ skyDomeEnabled: true, cloudShadowColor: e.target.value })
                          }
                          className="w-5 h-4 rounded cursor-pointer border border-white/30 bg-transparent p-0"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 3. MICRO: WEATHER FX SELECTOR + EXPANDED SUB-CONTROLS */}
      <div className="p-2.5 rounded-xl bg-[#D1E2CE]/70 dark:bg-[#0F1C14] border border-[#365B43] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-800 dark:text-[#E5ECE6]">
            3 · Weather FX
          </span>
          {hasAnyActiveFx ? (
            <button
              type="button"
              onClick={handleClearAllFx}
              title="Turn off all active weather effects while keeping your season and time of day"
              className="px-2 py-0.5 rounded-md border border-[#DEC37E]/80 bg-[#DEC37E]/20 text-[9.5px] font-black text-slate-900 dark:text-[#F4E3B4] hover:bg-[#DEC37E]/35 transition-colors"
            >
              Clear FX
            </button>
          ) : (
            <span className="text-[9.5px] font-bold text-slate-600 dark:text-[#9CB0A3]">
              Click icon to tune
            </span>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1">
          {fxTiles.map(({ id, label, active, Icon }) => {
            const focused = selectedFx === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedFx(id)}
                className={`py-1.5 px-1 rounded-lg border flex flex-col items-center gap-0.5 text-[9.5px] font-black transition-all relative ${
                  focused
                    ? 'bg-[#DEC37E] border-[#856A28] text-[#171C18]'
                    : active
                    ? 'bg-[#2BB673]/25 border-[#2BB673] text-slate-900 dark:text-white'
                    : 'bg-[#E6F0E4] dark:bg-[#15251B] border-[#365B43]/70 text-slate-700 dark:text-[#9CB0A3]'
                }`}
              >
                {active && (
                  <span
                    className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                      focused ? 'bg-[#171C18]' : 'bg-[#2BB673]'
                    }`}
                  />
                )}
                <Icon size={13} />
                <span className="truncate max-w-full">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Selected FX Deep Controls */}
        <div className="p-2.5 rounded-lg bg-[#E6F0E4]/85 dark:bg-[#142219] border border-[#365B43]/80 space-y-2">
          {selectedFx === 'rain' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-black text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <CloudRain size={13} className="text-[#60A5FA]" />
                  <span>Rain &amp; Puddles</span>
                </span>
                <button
                  type="button"
                  onClick={() => onChangeWeather({ rainEnabled: !weather.rainEnabled })}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${
                    weather.rainEnabled
                      ? 'bg-[#2BB673] border-[#208A56] text-[#0D1A12]'
                      : 'bg-[#DCE3DA] dark:bg-[#1D2D23] border-[#365B43] text-slate-700 dark:text-[#9CB0A3]'
                  }`}
                >
                  {weather.rainEnabled ? 'On' : 'Off'}
                </button>
              </div>
              <SliderNumericPair
                label="Intensity"
                value={Math.round(weather.rainIntensity * 100)}
                min={5}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ rainEnabled: true, rainIntensity: v / 100 })}
              />
              <SliderNumericPair
                label="Drop Size (Drizzle → Heavy)"
                value={Math.round(weather.rainDropSize * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ rainDropSize: v / 100 })}
              />
              <SliderNumericPair
                label="Size Variation"
                value={Math.round(weather.rainVariation * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ rainVariation: v / 100 })}
              />
              <div className="pt-0.5 space-y-1">
                <label className="flex items-center gap-1.5 text-[10px] font-bold text-slate-800 dark:text-[#CBE0D2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={weather.rainAutoPuddles}
                    onChange={(e) => onChangeWeather({ rainAutoPuddles: e.target.checked })}
                    className="accent-[#2BB673]"
                  />
                  <span>Auto Ground Puddles &amp; Wetness</span>
                </label>
                <label
                  className="flex items-center gap-1.5 text-[10px] font-bold text-slate-800 dark:text-[#CBE0D2] cursor-pointer"
                  title="Raindrops stop on Nigel & Tiny's head, shoulders, and umbrella, kicking up micro-splashes, glistening drips, and a subtle damp coat sheen"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(weather.rainCharacterDrips)}
                    onChange={(e) => onChangeWeather({ rainCharacterDrips: e.target.checked })}
                    className="accent-[#2BB673]"
                  />
                  <span>Character Rain Impacts &amp; Drips</span>
                </label>
                {weather.rainCharacterDrips && (
                  <div className="pl-4 pt-0.5 pb-1">
                    <SliderNumericPair
                      label="Impact &amp; Drip Strength"
                      value={Math.round((weather.rainCharacterIntensity ?? 0.65) * 100)}
                      min={0}
                      max={100}
                      step={5}
                      unit="%"
                      onChange={(v) => onChangeWeather({ rainCharacterIntensity: v / 100 })}
                    />
                  </div>
                )}
                <label
                  className="flex items-center gap-1.5 text-[10px] font-bold text-slate-800 dark:text-[#CBE0D2] cursor-pointer"
                  title="Stops rain, snow & hail beneath glade tree canopies and overhanging roofs, and softly muffles weather audio with canopy drips"
                >
                  <input
                    type="checkbox"
                    checked={weather.rainShelterEnabled !== false}
                    onChange={(e) => onChangeWeather({ rainShelterEnabled: e.target.checked })}
                    className="accent-[#2BB673]"
                  />
                  <span>Tree Canopy &amp; Roof Shelter</span>
                </label>
                {weather.rainShelterEnabled !== false && (
                  <label
                    className="flex items-center gap-1.5 pl-4 text-[10px] font-bold text-slate-700 dark:text-[#9CB0A3] cursor-pointer"
                    title="Creates a personal rain/hail shelter canopy over active characters (like Nigel's umbrella)"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(weather.umbrellaShelterEnabled)}
                      onChange={(e) =>
                        onChangeWeather({ umbrellaShelterEnabled: e.target.checked })
                      }
                      className="accent-[#2BB673]"
                    />
                    <span>Character Umbrella Shelter</span>
                  </label>
                )}
              </div>
            </>
          )}

          {selectedFx === 'snow' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-black text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Snowflake size={13} className="text-[#7DD3FC]" />
                  <span>Snow &amp; Accumulation</span>
                </span>
                <button
                  type="button"
                  onClick={() => onChangeWeather({ snowEnabled: !weather.snowEnabled })}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${
                    weather.snowEnabled
                      ? 'bg-[#2BB673] border-[#208A56] text-[#0D1A12]'
                      : 'bg-[#DCE3DA] dark:bg-[#1D2D23] border-[#365B43] text-slate-700 dark:text-[#9CB0A3]'
                  }`}
                >
                  {weather.snowEnabled ? 'On' : 'Off'}
                </button>
              </div>
              <SliderNumericPair
                label="Intensity"
                value={Math.round(weather.snowIntensity * 100)}
                min={5}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ snowEnabled: true, snowIntensity: v / 100 })}
              />
              <SliderNumericPair
                label="Flake Size (Small → Large)"
                value={Math.round(weather.snowFlakeSize * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ snowFlakeSize: v / 100 })}
              />
              <SliderNumericPair
                label="Flake Style (Round → Stylized)"
                value={Math.round(weather.snowFlakeStyle * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ snowFlakeStyle: v / 100 })}
              />
              <SliderNumericPair
                label="Flake Weight (Light → Heavy)"
                value={Math.round(weather.snowFlakeWeight * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ snowFlakeWeight: v / 100 })}
              />
              <SliderNumericPair
                label="Varied Size & Weight"
                value={Math.round(weather.snowVariation * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ snowVariation: v / 100 })}
              />
              <div className="grid grid-cols-2 gap-1 pt-0.5">
                <button
                  type="button"
                  onClick={() => onChangeWeather({ snowSticking: true })}
                  className={`py-1 px-2 rounded-lg text-[10px] font-black border ${
                    weather.snowSticking
                      ? 'bg-[#7DD3FC] border-[#0284C7] text-[#0B1926]'
                      : 'bg-[#DCE3DA] dark:bg-[#1D2D23] border-[#365B43] text-slate-700 dark:text-[#9CB0A3]'
                  }`}
                >
                  Sticking (Ground &amp; Props)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeWeather({ snowSticking: false })}
                  className={`py-1 px-2 rounded-lg text-[10px] font-black border ${
                    !weather.snowSticking
                      ? 'bg-[#DEC37E] border-[#856A28] text-[#171C18]'
                      : 'bg-[#DCE3DA] dark:bg-[#1D2D23] border-[#365B43] text-slate-700 dark:text-[#9CB0A3]'
                  }`}
                >
                  Melting on Contact
                </button>
              </div>
            </>
          )}

          {selectedFx === 'hail' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-black text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <CloudHail size={13} className="text-[#BAE6FD]" />
                  <span>Hail &amp; Sleet</span>
                </span>
                <button
                  type="button"
                  onClick={() => onChangeWeather({ hailEnabled: !weather.hailEnabled })}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${
                    weather.hailEnabled
                      ? 'bg-[#2BB673] border-[#208A56] text-[#0D1A12]'
                      : 'bg-[#DCE3DA] dark:bg-[#1D2D23] border-[#365B43] text-slate-700 dark:text-[#9CB0A3]'
                  }`}
                >
                  {weather.hailEnabled ? 'On' : 'Off'}
                </button>
              </div>
              <SliderNumericPair
                label="Intensity"
                value={Math.round(weather.hailIntensity * 100)}
                min={5}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ hailEnabled: true, hailIntensity: v / 100 })}
              />
              <SliderNumericPair
                label="Pellet Size (Sleet → Hail)"
                value={Math.round(weather.hailSize * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ hailSize: v / 100 })}
              />
              <SliderNumericPair
                label="Size Variation"
                value={Math.round(weather.hailVariation * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ hailVariation: v / 100 })}
              />
              <SliderNumericPair
                label="Ground Bounce"
                value={Math.round(weather.hailBounce * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ hailBounce: v / 100 })}
              />
            </>
          )}

          {selectedFx === 'fog' && (
            <>
              <span className="text-[10.5px] font-black text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <CloudFog size={13} className="text-[#94A3B8]" />
                <span>Fog &amp; Valley Mist Banks</span>
              </span>
              <SliderNumericPair
                label="Atmospheric Fog"
                value={Math.round(weather.fogDensity * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => {
                  const norm = v / 100;
                  onChangeWeather({ fogDensity: norm });
                  onUpdateLook({ fogDensity: norm });
                }}
              />
              <SliderNumericPair
                label="AllWeatherJS Mist Banks"
                value={Math.round(weather.mistBanks * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ mistBanks: v / 100 })}
              />
              <div className="flex items-center gap-1.5 pt-0.5">
                {MIST_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    title={sw.label}
                    onClick={() => {
                      onChangeWeather({ mistColor: sw.hex });
                      onUpdateLook({ fogColor: sw.hex });
                    }}
                    className={`w-5 h-5 rounded-full border-2 ${
                      weather.mistColor.toLowerCase() === sw.hex.toLowerCase()
                        ? 'border-[#DEC37E] scale-110'
                        : 'border-white/40'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </>
          )}

          {selectedFx === 'wind' && (
            <>
              <span className="text-[10.5px] font-black text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Wind size={13} className="text-[#5EEAD4]" />
                <span>Unified Wind, Squall &amp; Storm Front</span>
              </span>
              <SliderNumericPair
                label="Wind Strength"
                value={Math.round(weather.windStrength * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ windStrength: v / 100 })}
              />
              <SliderNumericPair
                label="Wind Direction"
                value={Math.round(weather.windDirectionDeg)}
                min={0}
                max={360}
                step={15}
                unit="°"
                onChange={(v) => onChangeWeather({ windDirectionDeg: v })}
              />
              <SliderNumericPair
                label="Gustiness"
                value={Math.round(weather.windGustiness * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ windGustiness: v / 100 })}
              />
              <label className="flex items-center justify-between gap-2 pt-1 border-t border-[#365B43]/40 text-[10px] font-extrabold text-slate-800 dark:text-[#CBE0D2] cursor-pointer">
                <span>Windborne Squall (Leaves / Petals / Spray)</span>
                <input
                  type="checkbox"
                  checked={Boolean(weather.squallEnabled)}
                  onChange={(e) => onChangeWeather({ squallEnabled: e.target.checked })}
                  className="accent-[#2BB673]"
                />
              </label>
              <div className="pt-1 border-t border-[#365B43]/40 space-y-1.5">
                <SliderNumericPair
                  label="Passing Storm Front Duration"
                  value={Math.round(weather.stormFrontDurationSec ?? 65)}
                  min={30}
                  max={180}
                  step={5}
                  unit="s"
                  onChange={(v) => onChangeWeather({ stormFrontDurationSec: v })}
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeWeather({
                        stormFrontActive: true,
                        stormFrontNonce: (weather.stormFrontNonce ?? 0) + 1,
                        squallEnabled: true,
                      })
                    }
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#2BB673] hover:bg-[#34C982] text-[#0D1A12] border border-[#208A56] text-[10px] font-black"
                  >
                    {weather.stormFrontActive ? 'Replay Passing Storm Front' : 'Play Passing Storm Front'}
                  </button>
                  {weather.stormFrontActive && (
                    <button
                      type="button"
                      onClick={() => onChangeWeather({ stormFrontActive: false })}
                      className="px-2 py-1.5 rounded-lg bg-[#DCE3DA] dark:bg-[#1D2D23] border border-[#365B43] text-[10px] font-black text-slate-800 dark:text-[#DEC37E]"
                    >
                      Stop
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          {selectedFx === 'lightning' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-black text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Zap size={13} className="text-[#FDE047]" />
                  <span>Cloud-Lit Forked Lightning</span>
                </span>
                <button
                  type="button"
                  onClick={() => onChangeWeather({ lightningEnabled: !weather.lightningEnabled })}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${
                    weather.lightningEnabled
                      ? 'bg-[#2BB673] border-[#208A56] text-[#0D1A12]'
                      : 'bg-[#DCE3DA] dark:bg-[#1D2D23] border-[#365B43] text-slate-700 dark:text-[#9CB0A3]'
                  }`}
                >
                  {weather.lightningEnabled ? 'Auto On' : 'Off'}
                </button>
              </div>
              <SliderNumericPair
                label="Strike Frequency"
                value={Math.round(weather.lightningFrequency * 100)}
                min={5}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChangeWeather({ lightningFrequency: v / 100 })}
              />
              <button
                type="button"
                onClick={() =>
                  onChangeWeather({
                    lightningStrikeNonce: (weather.lightningStrikeNonce ?? 0) + 1,
                  })
                }
                className="w-full py-1.5 px-2.5 rounded-lg bg-[#F3C454] hover:bg-[#F7D275] text-[#171C18] border border-[#856A28] text-[10.5px] font-black inline-flex items-center justify-center gap-1.5"
              >
                <Zap size={12} />
                <span>Strike Lightning Now</span>
              </button>
            </>
          )}

          {selectedFx === 'tornado' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-black text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Sparkles size={13} className="text-[#CBD5E1]" />
                  <span>AllWeatherJS 3D Tornado</span>
                </span>
                <button
                  type="button"
                  onClick={() => onChangeWeather({ tornadoEnabled: !weather.tornadoEnabled })}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${
                    weather.tornadoEnabled
                      ? 'bg-[#2BB673] border-[#208A56] text-[#0D1A12]'
                      : 'bg-[#DCE3DA] dark:bg-[#1D2D23] border-[#365B43] text-slate-700 dark:text-[#9CB0A3]'
                  }`}
                >
                  {weather.tornadoEnabled ? 'Active' : 'Off'}
                </button>
              </div>
              <SliderNumericPair
                label="Funnel Wind"
                value={Math.round(weather.tornadoWindMs)}
                min={25}
                max={90}
                step={5}
                unit="m/s"
                onChange={(v) => onChangeWeather({ tornadoEnabled: true, tornadoWindMs: v })}
              />
              <SliderNumericPair
                label="Funnel Radius"
                value={Math.round(weather.tornadoRadius)}
                min={12}
                max={48}
                step={2}
                unit="m"
                onChange={(v) => onChangeWeather({ tornadoRadius: v })}
              />
              <div className="grid grid-cols-2 gap-2">
                <SliderNumericPair
                  label="Distance"
                  value={Math.round(weather.tornadoDistance)}
                  min={35}
                  max={160}
                  step={5}
                  unit="m"
                  onChange={(v) => onChangeWeather({ tornadoDistance: v })}
                />
                <SliderNumericPair
                  label="Direction"
                  value={Math.round(weather.tornadoAngleDeg)}
                  min={-180}
                  max={180}
                  step={10}
                  unit="°"
                  onChange={(v) => onChangeWeather({ tornadoAngleDeg: v })}
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* 3. TIME OF DAY, SUN, MOON & STARS (Collapsible) */}
      <div className="rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={() => setCelestialOpen((o) => !o)}
          className="w-full px-2.5 py-2 flex items-center justify-between text-[10.5px] font-black uppercase tracking-wider text-slate-800 dark:text-[#E5ECE6]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Moon size={12} className="text-[#DEC37E]" />
            <span>Time, Sun, Moon &amp; Stars</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
            <span>{formatHourClock(weather.timeOfDay)}</span>
            {celestialOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </span>
        </button>
        {celestialOpen && (
          <div className="px-2.5 pb-2.5 space-y-2 border-t border-[#365B43]/50 pt-2">
            <SliderNumericPair
              label={`Time of Day (${formatHourClock(weather.timeOfDay)})`}
              value={Number(weather.timeOfDay.toFixed(1))}
              min={0}
              max={24}
              step={0.5}
              unit="h"
              onChange={(v) => onChangeWeather({ timeOfDay: v })}
            />
            <SliderNumericPair
              label="Sun Shape (Disc → Soft Halo)"
              value={Math.round(weather.sunShape * 100)}
              min={0}
              max={100}
              step={5}
              unit="%"
              onChange={(v) => onChangeWeather({ sunShape: v / 100 })}
            />
            <SliderNumericPair
              label="Moon Phase (New → Full)"
              value={Math.round(weather.moonPhase * 100)}
              min={0}
              max={100}
              step={5}
              unit="%"
              onChange={(v) => onChangeWeather({ moonPhase: v / 100 })}
            />
            <SliderNumericPair
              label="Night Starfield"
              value={Math.round(weather.starDensity * 100)}
              min={0}
              max={100}
              step={5}
              unit="%"
              onChange={(v) => onChangeWeather({ starDensity: v / 100 })}
            />
          </div>
        )}
      </div>

      {/* 4. CUSTOM MULTI-LAYER SKY COLORS (Collapsible) */}
      <div className="rounded-xl bg-[#D1E2CE]/65 dark:bg-[#0F1C14] border border-[#365B43] overflow-hidden">
        <button
          type="button"
          onClick={() => setSkyLayersOpen((o) => !o)}
          className="w-full px-2.5 py-2 flex items-center justify-between text-[10.5px] font-black uppercase tracking-wider text-slate-800 dark:text-[#E5ECE6]"
        >
          <span className="inline-flex items-center gap-1.5">
            <Palette size={12} className="text-[#7DD3FC]" />
            <span>Multi-Layer Sky Colors</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
            <span>{weather.customSkyLayersEnabled ? `${weather.skyLayers.length} bands` : 'Auto'}</span>
            {skyLayersOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </span>
        </button>
        {skyLayersOpen && (
          <div className="px-2.5 pb-2.5 space-y-2 border-t border-[#365B43]/50 pt-2">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-[10px] font-extrabold text-slate-800 dark:text-[#CBE0D2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={weather.customSkyLayersEnabled}
                  onChange={(e) =>
                    onChangeWeather({ customSkyLayersEnabled: e.target.checked })
                  }
                  className="accent-[#2BB673]"
                />
                <span>Use Custom Sky Bands</span>
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={addSkyLayer}
                  className="px-2 py-0.5 rounded-md bg-[#2BB673]/25 border border-[#2BB673] text-[9.5px] font-black text-slate-900 dark:text-white inline-flex items-center gap-1"
                >
                  <Plus size={10} />
                  <span>Add Band</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeWeather({ skyLayers: DEFAULT_SKY_LAYERS.map((s) => ({ ...s })) })
                  }
                  className="px-1.5 py-0.5 rounded-md bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-[9.5px] font-bold text-slate-700 dark:text-[#9CB0A3]"
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              {weather.skyLayers.map((band) => (
                <div
                  key={band.id}
                  className="p-2 rounded-lg bg-[#E6F0E4]/85 dark:bg-[#142219] border border-[#365B43]/70 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <input
                        type="color"
                        value={band.color}
                        onChange={(e) => updateSkyLayer(band.id, { color: e.target.value })}
                        className="w-5 h-5 rounded cursor-pointer border border-white/30 bg-transparent"
                      />
                      <span className="text-[10px] font-black text-slate-900 dark:text-[#ECEFEA] truncate">
                        {band.label}
                      </span>
                    </div>
                    {weather.skyLayers.length > 2 && (
                      <button
                        type="button"
                        onClick={() => removeSkyLayer(band.id)}
                        className="p-0.5 text-slate-500 hover:text-rose-400"
                        title="Remove sky color band"
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[9.5px] font-bold text-slate-700 dark:text-[#9CB0A3]">
                    <label className="block">
                      <div className="flex justify-between">
                        <span>Depth / Height</span>
                        <span>{Math.round(band.altitude * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={band.altitude}
                        onChange={(e) =>
                          updateSkyLayer(band.id, { altitude: Number(e.target.value) })
                        }
                        className="w-full accent-[#7DD3FC]"
                      />
                    </label>
                    <label className="block">
                      <div className="flex justify-between">
                        <span>Transition</span>
                        <span>{Math.round(band.transition * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.05}
                        value={band.transition}
                        onChange={(e) =>
                          updateSkyLayer(band.id, { transition: Number(e.target.value) })
                        }
                        className="w-full accent-[#DEC37E]"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
