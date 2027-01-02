import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  Eye,
  EyeOff,
  Focus,
  Lightbulb,
  Lock,
  Sparkles,
  Square,
  Sun,
  Unlock,
  Video,
} from 'lucide-react';
import type {
  StoryCameraItem,
  StoryLightBodyPart,
  StoryLightItem,
  StoryLightKind,
  StoryLightRole,
  StoryLightSide,
  StorySceneItem,
  StorySceneState,
} from '../../../types/maker';
import {
  buildStudioLightForRole,
  clampAzimuthForSide,
  computeCharacterOrbitWorldPosition,
  getSideBoundsForRole,
  inferLightRole,
  mirrorAzimuthSide,
  STORY_LIGHT_BODY_PARTS,
  STORY_LIGHT_ROLE_ORDER,
  STORY_LIGHT_ROLE_SPECS,
} from '../storyLightHelpers';
import {
  EMBOSSED_TAB_BASE,
  EMBOSSED_TAB_DARK,
  EMBOSSED_TAB_GREEN,
  EMBOSSED_TAB_YELLOW,
} from '../../world/DrawnWorldIcons';
import { SliderNumericPair, Vec3Inputs } from './StoryRightShared';

interface StoryRightLightSectionProps {
  sceneLight: StoryLightItem;
  characterItems: StorySceneItem[];
  allLights?: StoryLightItem[];
  soloLightId?: string | null;
  onToggleSoloLight?: (lightId: string) => void;
  onUpdateLight: (id: string, patch: Partial<StoryLightItem>) => void;
}

const SIDE_AWARE_ORBIT_PRESETS: Array<{
  label: string;
  leftAzimuth: number;
  rightAzimuth: number;
  elevation: number;
}> = [
  { label: 'Front 3/4', leftAzimuth: 38, rightAzimuth: 322, elevation: 38 },
  { label: 'Side Profile', leftAzimuth: 92, rightAzimuth: 268, elevation: 24 },
  { label: 'Back Rim', leftAzimuth: 148, rightAzimuth: 212, elevation: 30 },
  { label: 'Top Hair', leftAzimuth: 18, rightAzimuth: 342, elevation: 74 },
];

const LIGHT_TYPE_OPTIONS: Array<{
  id: StoryLightKind;
  label: string;
  title: string;
}> = [
  { id: 'directional', label: 'Sun', title: 'Directional key sun light' },
  { id: 'spot', label: 'Spot', title: 'Focused theatrical spotlight cone' },
  { id: 'panel', label: 'Panel', title: 'Soft studio area panel (RectAreaLight)' },
  { id: 'point', label: 'Point', title: '360° omnidirectional bulb' },
];

const SUN_TIME_OF_DAY_PRESETS: Array<{
  label: string;
  azimuth: number;
  elevation: number;
  color: string;
  intensity: number;
}> = [
  { label: 'Morning', azimuth: 65, elevation: 24, color: '#FFE7BA', intensity: 1.55 },
  { label: 'Noon', azimuth: 35, elevation: 74, color: '#FFFBF0', intensity: 2.0 },
  { label: 'Golden Hr', azimuth: 248, elevation: 18, color: '#FFCA7A', intensity: 1.75 },
  { label: 'Sunset', azimuth: 268, elevation: 10, color: '#FF8E52', intensity: 1.4 },
];

const STUDIO_COLOR_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#FFF9EE', label: 'Daylight' },
  { hex: '#FFF2D6', label: 'Warm Key' },
  { hex: '#FFD986', label: 'Golden Rim' },
  { hex: '#FF9A5C', label: 'Sunset' },
  { hex: '#CFE3FF', label: 'Cool Fill' },
  { hex: '#9DC2FF', label: 'Moonlight' },
];

export const StoryRightLightSection: React.FC<StoryRightLightSectionProps> = ({
  sceneLight,
  characterItems,
  allLights = [],
  soloLightId = null,
  onToggleSoloLight,
  onUpdateLight,
}) => {
  const assignedId = sceneLight.assignedItemId ?? null;
  const assignedTarget = assignedId
    ? characterItems.find((c) => c.id === assignedId) ?? null
    : null;
  const isAssigned = Boolean(assignedTarget);
  const isCharacterTarget = assignedTarget?.kind === 'character';
  const isIsolated = Boolean(isAssigned && sceneLight.isolateToTarget);
  const isSolo = soloLightId === sceneLight.id;
  const [charLinkOpenForSun, setCharLinkOpenForSun] = useState(false);
  const [coordsOpen, setCoordsOpen] = useState(false);

  const isSun = sceneLight.kind === 'directional';
  const isSpot = sceneLight.kind === 'spot';
  const isPanel = sceneLight.kind === 'panel';
  const isPoint = sceneLight.kind === 'point';

  const currentRole: StoryLightRole = inferLightRole(sceneLight);
  const currentSide: StoryLightSide = sceneLight.lightSide ?? 'free';
  const currentBodyPart: StoryLightBodyPart = sceneLight.targetBodyPart ?? 'head';
  const showCharLinkBody = !isSun || isAssigned || charLinkOpenForSun;

  const dx = sceneLight.position[0] - sceneLight.target[0];
  const dy = sceneLight.position[1] - sceneLight.target[1];
  const dz = sceneLight.position[2] - sceneLight.target[2];
  const sunDist = Math.max(4, Math.hypot(dx, dy, dz));
  const sunAzimuthDeg = Math.round(((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360);
  const sunElevationDeg = Math.round(
    Math.max(8, Math.min(85, (Math.asin(Math.max(-1, Math.min(1, dy / sunDist))) * 180) / Math.PI))
  );

  const characterChoices = characterItems.filter((i) => i.kind === 'character');
  const propChoices = characterItems.filter((i) => i.kind === 'object');

  const commitOrbitUpdate = (patch: Partial<StoryLightItem>) => {
    if (!assignedTarget) {
      onUpdateLight(sceneLight.id, patch);
      return;
    }
    const nextSide = patch.lightSide ?? currentSide;
    const rawAz = patch.orbitAzimuthDeg ?? sceneLight.orbitAzimuthDeg ?? 145;
    const nextAz = clampAzimuthForSide(rawAz, nextSide);
    const nextEl = patch.orbitElevationDeg ?? sceneLight.orbitElevationDeg ?? 30;
    const nextDist = patch.orbitDistance ?? sceneLight.orbitDistance ?? 3.4;
    const nextPart = patch.targetBodyPart ?? currentBodyPart;
    const nextAimOffsetY = patch.aimOffsetY ?? sceneLight.aimOffsetY ?? 0;

    const partSpec = STORY_LIGHT_BODY_PARTS.find((p) => p.id === nextPart);
    const scaleY = Math.max(0.25, Math.abs(assignedTarget.scale[1] || 1));
    const baseHeight =
      assignedTarget.kind === 'character' ? (partSpec?.fallbackHeightFrac ?? 1.0) : 0.65;
    const tgt: [number, number, number] = [
      assignedTarget.position[0],
      Number((assignedTarget.position[1] + baseHeight * scaleY + nextAimOffsetY).toFixed(2)),
      assignedTarget.position[2],
    ];
    const pos = computeCharacterOrbitWorldPosition(
      tgt,
      assignedTarget.rotationDeg[1],
      nextAz,
      nextEl,
      nextDist,
      nextSide
    );
    onUpdateLight(sceneLight.id, {
      ...patch,
      orbitAzimuthDeg: Number(nextAz.toFixed(1)),
      target: tgt,
      position: pos,
    });
  };

  const applyAutoPlaceForRole = (role: StoryLightRole) => {
    const fallbackChar = assignedTarget ?? characterChoices[0] ?? null;
    const others = allLights.filter((l) => l.id !== sceneLight.id);
    const built = buildStudioLightForRole({
      id: sceneLight.id,
      role,
      existingCount: others.length,
      targetItem: fallbackChar,
      worldId: sceneLight.worldId,
      existingLightsOnTarget: fallbackChar
        ? others.filter((l) => l.assignedItemId === fallbackChar.id)
        : others,
    });
    const keepCustomName =
      sceneLight.name.trim().length > 0 &&
      !/^(Key|Fill|Rim|Back|Accent|Studio|Sun)\b/i.test(sceneLight.name.trim());
    onUpdateLight(sceneLight.id, {
      role: built.role,
      kind: built.kind,
      color: built.color,
      intensity: built.intensity,
      softness: built.softness,
      castShadow: built.castShadow,
      assignedItemId: built.assignedItemId,
      targetBodyPart: built.targetBodyPart,
      lightSide: built.lightSide,
      orbitAzimuthDeg: built.orbitAzimuthDeg,
      orbitElevationDeg: built.orbitElevationDeg,
      orbitDistance: built.orbitDistance,
      falloffDistance: built.falloffDistance,
      decay: built.decay,
      spotAngleDeg: built.spotAngleDeg,
      panelWidth: built.panelWidth,
      panelHeight: built.panelHeight,
      position: built.position,
      target: built.target,
      ...(keepCustomName ? {} : { name: built.name }),
    });
  };

  const setSunDirection = (
    nextAzDeg: number,
    nextElDeg: number,
    extraPatch?: Partial<StoryLightItem>
  ) => {
    const azRad = (nextAzDeg * Math.PI) / 180;
    const elRad = (Math.max(8, Math.min(85, nextElDeg)) * Math.PI) / 180;
    const dist = Math.max(8, Math.min(24, sunDist));
    const horiz = Math.cos(elRad) * dist;
    const t = sceneLight.target ?? [0, 0.8, 0];
    onUpdateLight(sceneLight.id, {
      position: [
        Number((t[0] + Math.sin(azRad) * horiz).toFixed(2)),
        Number((t[1] + Math.sin(elRad) * dist).toFixed(2)),
        Number((t[2] + Math.cos(azRad) * horiz).toFixed(2)),
      ],
      ...(extraPatch ?? {}),
    });
  };

  const sideBounds = getSideBoundsForRole(currentSide);
  const clampedOrbitAz = Math.round(
    clampAzimuthForSide(sceneLight.orbitAzimuthDeg ?? 145, currentSide)
  );

  const renderHeaderIcon = () => {
    if (isSun) return <Sun size={14} className="text-[#F3C454] shrink-0" />;
    if (isSpot) return <Focus size={14} className="text-[#F3C454] shrink-0" />;
    if (isPanel) return <Square size={13} className="text-[#F3C454] shrink-0" />;
    return <Lightbulb size={13} className="text-[#F3C454] shrink-0" />;
  };

  return (
    <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
      {/* Header Row */}
      <div className="flex items-center gap-1.5">
        {renderHeaderIcon()}
        <input
          type="text"
          value={sceneLight.name}
          onChange={(e) => onUpdateLight(sceneLight.id, { name: e.target.value })}
          className="min-w-0 flex-1 bg-transparent text-xs font-extrabold border-b border-[#365B43]/60 focus:border-[#F3C454] focus:outline-none"
        />
        {onToggleSoloLight && (
          <button
            type="button"
            onClick={() => {
              if (!isSolo && !sceneLight.visible) {
                onUpdateLight(sceneLight.id, { visible: true });
              }
              onToggleSoloLight(sceneLight.id);
            }}
            title={isSolo ? 'Exit Solo (show all lights)' : 'Solo this light (mute other lights)'}
            className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase ${EMBOSSED_TAB_BASE} ${
              isSolo ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
            }`}
          >
            {isSolo ? 'Solo On' : 'Solo'}
          </button>
        )}
        <button
          type="button"
          onClick={() => onUpdateLight(sceneLight.id, { visible: !sceneLight.visible })}
          title={sceneLight.visible ? 'Turn light off' : 'Light is off — click to turn on'}
          className={`p-1.5 rounded-lg border ${
            sceneLight.visible
              ? 'bg-[#15251B] border-[#365B43] text-[#F3C454]'
              : 'bg-[#3C1B1B] border-[#8A3A3A] text-[#FF9B9B]'
          }`}
        >
          {sceneLight.visible ? <Eye size={12} /> : <EyeOff size={12} />}
        </button>
        <button
          type="button"
          onClick={() => onUpdateLight(sceneLight.id, { locked: !sceneLight.locked })}
          className={`p-1.5 rounded-lg border border-[#365B43] ${
            sceneLight.locked
              ? 'bg-[#3C2C0E] text-[#F3C454]'
              : 'bg-[#15251B] text-[#9CB0A3]'
          }`}
        >
          {sceneLight.locked ? <Lock size={12} /> : <Unlock size={12} />}
        </button>
      </div>

      {!sceneLight.visible && !isSolo && (
        <div className="px-2 py-1.5 rounded-lg bg-[#3C1B1B]/60 border border-[#8A3A3A] flex items-center justify-between gap-2 text-[10px]">
          <span className="font-bold text-[#FFD1D1]">This light is turned off</span>
          <button
            type="button"
            onClick={() => onUpdateLight(sceneLight.id, { visible: true })}
            className="font-black text-[#F3C454] underline underline-offset-2 shrink-0"
          >
            Turn On
          </button>
        </div>
      )}

      {soloLightId && !isSolo && onToggleSoloLight && (
        <div className="px-2 py-1.5 rounded-lg bg-[#F3C454]/15 border border-[#F3C454]/70 flex items-center justify-between gap-2 text-[10px]">
          <span className="font-bold text-amber-950 dark:text-[#FFF3C4] truncate">
            Another light is soloed
          </span>
          <button
            type="button"
            onClick={() => onToggleSoloLight(soloLightId)}
            className="font-black text-amber-900 dark:text-[#F3C454] underline underline-offset-2 shrink-0"
          >
            Show All
          </button>
        </div>
      )}

      {/* Studio Role & Auto-Place */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
            Studio Role
          </span>
          <button
            type="button"
            onClick={() => applyAutoPlaceForRole(currentRole)}
            title={`Auto-stage this light as a ${STORY_LIGHT_ROLE_SPECS[currentRole].label} (sets ideal type, side, angle, softness & intensity)`}
            className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#2D4F3E] dark:text-[#DEC37E] hover:underline"
          >
            <Sparkles size={10} />
            <span>Auto-Place {STORY_LIGHT_ROLE_SPECS[currentRole].shortLabel}</span>
          </button>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {STORY_LIGHT_ROLE_ORDER.map((role) => {
            const spec = STORY_LIGHT_ROLE_SPECS[role];
            const active = currentRole === role;
            return (
              <button
                key={role}
                type="button"
                onClick={() => onUpdateLight(sceneLight.id, { role })}
                className={`py-1 px-1 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                  active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                {spec.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Light Type Switcher: Sun / Spot / Panel / Point */}
      <div className="space-y-1">
        <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
          Light Type
        </span>
        <div className="grid grid-cols-4 gap-1">
          {LIGHT_TYPE_OPTIONS.map((opt) => {
            const active = sceneLight.kind === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                title={opt.title}
                onClick={() => {
                  if (sceneLight.kind === opt.id) return;
                  if (opt.id === 'directional') {
                    const liftPos: [number, number, number] =
                      sceneLight.position[1] < 4 ? [6, 10, 7] : sceneLight.position;
                    onUpdateLight(sceneLight.id, {
                      kind: 'directional',
                      castShadow: !isIsolated,
                      position: liftPos,
                    });
                  } else if (opt.id === 'spot') {
                    onUpdateLight(sceneLight.id, {
                      kind: 'spot',
                      spotAngleDeg: sceneLight.spotAngleDeg ?? 36,
                      falloffDistance: sceneLight.falloffDistance ?? 18,
                      decay: sceneLight.decay ?? 1.35,
                    });
                  } else if (opt.id === 'panel') {
                    onUpdateLight(sceneLight.id, {
                      kind: 'panel',
                      castShadow: false,
                      panelWidth: sceneLight.panelWidth ?? 2.4,
                      panelHeight: sceneLight.panelHeight ?? 1.6,
                    });
                  } else {
                    onUpdateLight(sceneLight.id, {
                      kind: 'point',
                      falloffDistance: sceneLight.falloffDistance ?? 18,
                      decay: sceneLight.decay ?? 1.4,
                    });
                  }
                }}
                className={`py-1.5 px-1 rounded-lg text-[10.5px] font-black inline-flex items-center justify-center gap-1 ${EMBOSSED_TAB_BASE} ${
                  active ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                }`}
              >
                {opt.id === 'directional' ? (
                  <Sun size={10} />
                ) : opt.id === 'spot' ? (
                  <Focus size={10} />
                ) : opt.id === 'panel' ? (
                  <Square size={10} />
                ) : (
                  <Lightbulb size={10} />
                )}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Character & Body Part Focus + Side Lock */}
      <div className="p-2 rounded-lg bg-[#C4D9C1]/70 dark:bg-[#132319] border border-[#365B43] space-y-2">
        {isSun && !isAssigned ? (
          <button
            type="button"
            onClick={() => setCharLinkOpenForSun((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left"
          >
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
              Subject Focus &amp; Side
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
              <span>Everyone</span>
              <ChevronDown
                size={12}
                className={`transition-transform ${showCharLinkBody ? 'rotate-180' : ''}`}
              />
            </span>
          </button>
        ) : (
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            Subject Focus &amp; Side
          </div>
        )}

        {showCharLinkBody && (
          <>
            <label className="block space-y-1 text-[10px] font-bold">
              <span className="text-slate-600 dark:text-[#9CB0A3]">
                Assign to Character or Prop
              </span>
              <select
                value={assignedId ?? ''}
                onChange={(e) => {
                  const nextId = e.target.value || null;
                  if (!nextId) {
                    onUpdateLight(sceneLight.id, {
                      assignedItemId: null,
                      isolateToTarget: false,
                    });
                    return;
                  }
                  const nextTarget = characterItems.find((i) => i.id === nextId) ?? null;
                  const roleSpec = STORY_LIGHT_ROLE_SPECS[currentRole];
                  const nextSide = sceneLight.lightSide ?? roleSpec.side;
                  const nextAz = clampAzimuthForSide(
                    sceneLight.orbitAzimuthDeg ?? roleSpec.azimuthDeg,
                    nextSide
                  );
                  const nextEl = sceneLight.orbitElevationDeg ?? roleSpec.elevationDeg;
                  const nextDist = sceneLight.orbitDistance ?? roleSpec.distance;
                  const nextPart: StoryLightBodyPart =
                    nextTarget?.kind === 'character'
                      ? sceneLight.targetBodyPart ?? roleSpec.targetBodyPart
                      : 'body';
                  const partSpec = STORY_LIGHT_BODY_PARTS.find((p) => p.id === nextPart);
                  const scaleY = nextTarget ? Math.max(0.25, Math.abs(nextTarget.scale[1] || 1)) : 1;
                  const tgt: [number, number, number] = nextTarget
                    ? [
                        nextTarget.position[0],
                        Number(
                          (
                            nextTarget.position[1] +
                            (nextTarget.kind === 'character'
                              ? (partSpec?.fallbackHeightFrac ?? 1.0) * scaleY
                              : 0.65 * scaleY)
                          ).toFixed(2)
                        ),
                        nextTarget.position[2],
                      ]
                    : sceneLight.target;
                  const pos = nextTarget
                    ? computeCharacterOrbitWorldPosition(
                        tgt,
                        nextTarget.rotationDeg[1],
                        nextAz,
                        nextEl,
                        nextDist,
                        nextSide
                      )
                    : sceneLight.position;
                  onUpdateLight(sceneLight.id, {
                    assignedItemId: nextId,
                    targetBodyPart: nextPart,
                    lightSide: nextSide,
                    orbitAzimuthDeg: Number(nextAz.toFixed(1)),
                    orbitElevationDeg: nextEl,
                    orbitDistance: nextDist,
                    falloffDistance: sceneLight.falloffDistance ?? roleSpec.falloffDistance,
                    target: tgt,
                    position: pos,
                  });
                }}
                className="w-full px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold focus:outline-none"
              >
                <option value="">Scene (Free Position)</option>
                {characterChoices.length > 0 && (
                  <optgroup label="Characters">
                    {characterChoices.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {propChoices.length > 0 && (
                  <optgroup label="Props &amp; Set">
                    {propChoices.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>

            {isAssigned && (
              <>
                {isCharacterTarget && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
                      Focus Body Part (Live Tracking)
                    </span>
                    <div className="grid grid-cols-4 gap-1">
                      {STORY_LIGHT_BODY_PARTS.map((part) => (
                        <button
                          key={part.id}
                          type="button"
                          onClick={() => commitOrbitUpdate({ targetBodyPart: part.id })}
                          className={`py-1 px-1 rounded text-[9.5px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                            currentBodyPart === part.id ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                          }`}
                        >
                          {part.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Light Side Assignment */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-slate-600 dark:text-[#9CB0A3]">
                      Assigned Side
                    </span>
                    <span className="text-[9.5px] font-semibold text-emerald-900/75 dark:text-[#9CB0A3]">
                      Stays focused on {isCharacterTarget ? STORY_LIGHT_BODY_PARTS.find((p) => p.id === currentBodyPart)?.shortLabel : 'object'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'left', label: 'Left Side' },
                        { id: 'right', label: 'Right Side' },
                        { id: 'free', label: 'Free Orbit' },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          let nextAz = sceneLight.orbitAzimuthDeg ?? 145;
                          if (
                            (s.id === 'left' && currentSide === 'right') ||
                            (s.id === 'right' && currentSide === 'left')
                          ) {
                            nextAz = mirrorAzimuthSide(nextAz);
                          }
                          commitOrbitUpdate({
                            lightSide: s.id,
                            orbitAzimuthDeg: clampAzimuthForSide(nextAz, s.id),
                          });
                        }}
                        className={`py-1 px-1.5 rounded text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                          currentSide === s.id ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Side-respecting angle presets */}
                <div className="grid grid-cols-2 gap-1">
                  {SIDE_AWARE_ORBIT_PRESETS.map((preset) => {
                    const useRight =
                      currentSide === 'right' ||
                      (currentSide === 'free' && (sceneLight.orbitAzimuthDeg ?? 145) > 180);
                    const targetAz = useRight ? preset.rightAzimuth : preset.leftAzimuth;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          commitOrbitUpdate({
                            orbitAzimuthDeg: targetAz,
                            orbitElevationDeg: preset.elevation,
                          })
                        }
                        className={`py-1 rounded text-[10px] font-bold ${EMBOSSED_TAB_BASE} ${EMBOSSED_TAB_DARK}`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <SliderNumericPair
                  label={currentSide === 'free' ? 'Orbit Angle' : `Side Angle (${currentSide === 'left' ? 'Left' : 'Right'})`}
                  value={clampedOrbitAz}
                  min={sideBounds.min}
                  max={sideBounds.max}
                  step={1}
                  unit="°"
                  onChange={(az) => commitOrbitUpdate({ orbitAzimuthDeg: az })}
                />

                <SliderNumericPair
                  label="Height"
                  value={sceneLight.orbitElevationDeg ?? 30}
                  min={-25}
                  max={85}
                  step={1}
                  unit="°"
                  onChange={(orbitElevationDeg) => commitOrbitUpdate({ orbitElevationDeg })}
                />

                <SliderNumericPair
                  label="Distance"
                  value={sceneLight.orbitDistance ?? 3.4}
                  min={0.6}
                  max={18}
                  step={0.1}
                  unit="m"
                  onChange={(orbitDistance) => commitOrbitUpdate({ orbitDistance })}
                />

                <SliderNumericPair
                  label="Aim Y Offset"
                  value={sceneLight.aimOffsetY ?? 0}
                  min={-0.8}
                  max={0.8}
                  step={0.05}
                  unit="m"
                  onChange={(aimOffsetY) => commitOrbitUpdate({ aimOffsetY })}
                />

                {/* Isolation mode */}
                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onUpdateLight(sceneLight.id, { isolateToTarget: true })}
                    className={`py-1.5 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                      isIsolated ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                    }`}
                  >
                    Only This Subject
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateLight(sceneLight.id, { isolateToTarget: false })}
                    className={`py-1.5 rounded-lg text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
                      !isIsolated ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
                    }`}
                  >
                    Allow Spill
                  </button>
                </div>

                {isIsolated && (
                  <p className="text-[10px] leading-snug text-emerald-900/80 dark:text-[#9CB0A3]">
                    Isolated to this character—no spill or shadows on other objects.
                  </p>
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* Color & Studio Kelvin Swatches */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-700 dark:text-[#DCE8DC]">
            {isSun ? 'Sun Color' : 'Light Color'}
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="color"
              value={sceneLight.color}
              onChange={(e) => onUpdateLight(sceneLight.id, { color: e.target.value })}
              className="w-7 h-7 rounded cursor-pointer border border-[#365B43] bg-transparent p-0"
            />
            <span className="text-[11px] font-mono tabular-nums font-bold text-[#8B5E00] dark:text-[#F3C454]">
              {sceneLight.color.toUpperCase()}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-6 gap-1">
          {STUDIO_COLOR_SWATCHES.map((sw) => {
            const active = sceneLight.color.toUpperCase() === sw.hex.toUpperCase();
            return (
              <button
                key={sw.hex}
                type="button"
                onClick={() => onUpdateLight(sceneLight.id, { color: sw.hex })}
                title={`${sw.label} (${sw.hex})`}
                className={`h-5 rounded-md border transition-transform hover:scale-105 ${
                  active ? 'border-[#F3C454] ring-1 ring-[#F3C454]' : 'border-[#365B43]'
                }`}
                style={{ backgroundColor: sw.hex }}
              />
            );
          })}
        </div>
      </div>

      {!isAssigned && isSun && (
        <div className="p-2 rounded-lg bg-[#C4D9C1]/70 dark:bg-[#132319] border border-[#365B43] space-y-2">
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            Sun Time &amp; Direction
          </div>
          <div className="grid grid-cols-4 gap-1">
            {SUN_TIME_OF_DAY_PRESETS.map((p) => {
              const isClose =
                Math.abs(sunElevationDeg - p.elevation) <= 4 &&
                sceneLight.color.toUpperCase() === p.color.toUpperCase();
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() =>
                    setSunDirection(p.azimuth, p.elevation, {
                      color: p.color,
                      intensity: p.intensity,
                    })
                  }
                  title={`${p.label}: Angle ${p.azimuth}°, Elevation ${p.elevation}°`}
                  className={`py-1 px-1 rounded-md text-[9.5px] font-extrabold whitespace-nowrap ${EMBOSSED_TAB_BASE} ${
                    isClose ? EMBOSSED_TAB_YELLOW : EMBOSSED_TAB_DARK
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <SliderNumericPair
            label="Sun Angle"
            value={sunAzimuthDeg}
            min={0}
            max={360}
            step={1}
            unit="°"
            onChange={(az) => setSunDirection(az, sunElevationDeg)}
          />
          <SliderNumericPair
            label="Sun Elevation"
            value={sunElevationDeg}
            min={8}
            max={85}
            step={1}
            unit="°"
            onChange={(el) => setSunDirection(sunAzimuthDeg, el)}
          />
        </div>
      )}

      {/* Photometric Output Controls */}
      <div className="space-y-2">
        <SliderNumericPair
          label="Intensity"
          value={sceneLight.intensity}
          min={0}
          max={6}
          step={0.05}
          onChange={(intensity) => onUpdateLight(sceneLight.id, { intensity })}
        />

        {isSpot && (
          <SliderNumericPair
            label="Beam Angle"
            value={sceneLight.spotAngleDeg ?? 36}
            min={8}
            max={78}
            step={1}
            unit="°"
            onChange={(spotAngleDeg) => onUpdateLight(sceneLight.id, { spotAngleDeg })}
          />
        )}

        {isPanel && (
          <div className="grid grid-cols-2 gap-2">
            <SliderNumericPair
              label="Panel Width"
              value={sceneLight.panelWidth ?? 2.4}
              min={0.4}
              max={6}
              step={0.1}
              unit="m"
              onChange={(panelWidth) => onUpdateLight(sceneLight.id, { panelWidth })}
            />
            <SliderNumericPair
              label="Panel Height"
              value={sceneLight.panelHeight ?? 1.6}
              min={0.4}
              max={5}
              step={0.1}
              unit="m"
              onChange={(panelHeight) => onUpdateLight(sceneLight.id, { panelHeight })}
            />
          </div>
        )}

        {!isPanel && (
          <SliderNumericPair
            label={isSpot ? 'Beam Softness' : 'Softness'}
            value={sceneLight.softness}
            min={0}
            max={1}
            step={0.05}
            onChange={(softness) => onUpdateLight(sceneLight.id, { softness })}
          />
        )}

        {(isSpot || isPoint) && (
          <>
            <SliderNumericPair
              label="Range"
              value={sceneLight.falloffDistance ?? 18}
              min={1}
              max={35}
              step={0.5}
              unit="m"
              onChange={(falloffDistance) =>
                onUpdateLight(sceneLight.id, { falloffDistance })
              }
            />
            <SliderNumericPair
              label="Falloff Decay"
              value={sceneLight.decay ?? 1.35}
              min={0.5}
              max={2.4}
              step={0.05}
              onChange={(decay) => onUpdateLight(sceneLight.id, { decay })}
            />
          </>
        )}

        <button
          type="button"
          onClick={() => onUpdateLight(sceneLight.id, { castShadow: !sceneLight.castShadow })}
          disabled={isIsolated || isPanel}
          className={`w-full py-1.5 rounded-lg text-[11px] font-extrabold ${EMBOSSED_TAB_BASE} ${
            isIsolated || isPanel
              ? 'opacity-55 cursor-not-allowed ' + EMBOSSED_TAB_DARK
              : sceneLight.castShadow
              ? EMBOSSED_TAB_GREEN
              : EMBOSSED_TAB_DARK
          }`}
        >
          {isPanel
            ? 'Softbox Area (No Cast Shadows)'
            : `Cast Shadow: ${isIsolated ? 'Off (Isolated)' : sceneLight.castShadow ? 'On' : 'Off'}`}
        </button>
      </div>

      {/* World Position & Aim Target when unassigned */}
      {!isAssigned && (
        <div className="p-2 rounded-lg bg-[#C4D9C1]/70 dark:bg-[#132319] border border-[#365B43] space-y-2">
          <button
            type="button"
            onClick={() => setCoordsOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left"
          >
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
              Position &amp; Aim (World)
            </span>
            <ChevronDown
              size={12}
              className={`text-slate-600 dark:text-[#9CB0A3] transition-transform ${
                coordsOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
          {coordsOpen && (
            <div className="space-y-2">
              <Vec3Inputs
                label="Position"
                value={sceneLight.position}
                step={0.25}
                onSnapToGround={() =>
                  onUpdateLight(sceneLight.id, {
                    position: [sceneLight.position[0], 0.5, sceneLight.position[2]],
                  })
                }
                onChange={(position) => onUpdateLight(sceneLight.id, { position })}
              />
              {!isPoint && (
                <Vec3Inputs
                  label="Point At (Target)"
                  value={sceneLight.target}
                  step={0.2}
                  onChange={(target) => onUpdateLight(sceneLight.id, { target })}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface StoryRightCameraSectionProps {
  sceneState: StorySceneState;
  sceneCamera: StoryCameraItem;
  nonAudioTargets: StorySceneItem[];
  onUpdateCamera: (id: string, patch: Partial<StoryCameraItem>) => void;
  onSwitchToCamera: (id: string) => void;
  onMatchCameraToCurrentView: (camId: string) => void;
}

export const StoryRightCameraSection: React.FC<StoryRightCameraSectionProps> = ({
  sceneState,
  sceneCamera,
  nonAudioTargets,
  onUpdateCamera,
  onSwitchToCamera,
  onMatchCameraToCurrentView,
}) => (
  <div className="p-2.5 rounded-xl bg-[#D1E2CE]/75 dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
    <div className="flex items-center justify-between gap-1.5">
      <div className="flex items-center gap-1.5 min-w-0 flex-1">
        <Camera size={13} className="text-[#F3C454] shrink-0" />
        <input
          type="text"
          value={sceneCamera.name}
          onChange={(e) => onUpdateCamera(sceneCamera.id, { name: e.target.value })}
          className="min-w-0 flex-1 bg-transparent text-xs font-extrabold border-b border-[#365B43]/60 focus:border-[#F3C454] focus:outline-none"
        />
      </div>
      <button
        type="button"
        onClick={() =>
          onUpdateCamera(sceneCamera.id, { locked: !sceneCamera.locked })
        }
        title={sceneCamera.locked ? 'Unlock' : 'Lock'}
        className={`p-1.5 rounded-lg border border-[#365B43] ${
          sceneCamera.locked
            ? 'bg-[#3C2C0E] text-[#F3C454]'
            : 'bg-[#15251B] text-[#9CB0A3]'
        }`}
      >
        {sceneCamera.locked ? <Lock size={12} /> : <Unlock size={12} />}
      </button>
      <button
        type="button"
        onClick={() => onSwitchToCamera(sceneCamera.id)}
        className={`px-2 py-1 rounded-lg text-[10px] font-black inline-flex items-center gap-1 shrink-0 ${EMBOSSED_TAB_BASE} ${
          sceneState.activeCameraId === sceneCamera.id
            ? EMBOSSED_TAB_YELLOW
            : EMBOSSED_TAB_DARK
        }`}
      >
        <Video size={11} />
        <span>
          {sceneState.activeCameraId === sceneCamera.id ? 'Viewing' : 'Look Through'}
        </span>
      </button>
    </div>

    <SliderNumericPair
      label="Field of View (FOV)"
      value={sceneCamera.fov}
      min={20}
      max={95}
      step={1}
      unit="°"
      onChange={(fov) => onUpdateCamera(sceneCamera.id, { fov })}
    />

    <button
      type="button"
      onClick={() =>
        onUpdateCamera(sceneCamera.id, { dofEnabled: !sceneCamera.dofEnabled })
      }
      className={`w-full py-1.5 rounded-lg text-[11px] font-extrabold ${EMBOSSED_TAB_BASE} ${
        sceneCamera.dofEnabled ? EMBOSSED_TAB_GREEN : EMBOSSED_TAB_DARK
      }`}
    >
      Depth of Field (DOF): {sceneCamera.dofEnabled ? 'On' : 'Off'}
    </button>

    {sceneCamera.dofEnabled && (
      <div className="p-2 rounded-lg bg-[#C4D9C1]/70 dark:bg-[#132319] border border-[#365B43] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 dark:text-[#F3C454]">
            Lens Focus &amp; Bokeh
          </span>
          <button
            type="button"
            onClick={() =>
              onUpdateCamera(sceneCamera.id, {
                dofFocusDistance:
                  sceneCamera.dofFocusDistance !== undefined ? undefined : 4.5,
              })
            }
            className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${EMBOSSED_TAB_BASE} ${
              sceneCamera.dofFocusDistance === undefined
                ? EMBOSSED_TAB_YELLOW
                : EMBOSSED_TAB_DARK
            }`}
          >
            {sceneCamera.dofFocusDistance === undefined ? 'Auto Focus' : 'Manual Focus'}
          </button>
        </div>

        <SliderNumericPair
          label={
            sceneCamera.dofFocusDistance === undefined
              ? 'Focus Dist (Auto)'
              : 'Focus Distance'
          }
          value={sceneCamera.dofFocusDistance ?? 4.5}
          min={1}
          max={30}
          step={0.25}
          unit="m"
          onChange={(dofFocusDistance) =>
            onUpdateCamera(sceneCamera.id, { dofFocusDistance })
          }
        />

        <SliderNumericPair
          label="Bokeh Blur Scale"
          value={sceneCamera.dofBokehScale ?? 3.0}
          min={0.5}
          max={6.0}
          step={0.1}
          onChange={(dofBokehScale) =>
            onUpdateCamera(sceneCamera.id, { dofBokehScale })
          }
        />

        <SliderNumericPair
          label="Lens Focal Length"
          value={sceneCamera.dofFocalLength ?? 28}
          min={12}
          max={85}
          step={1}
          unit="mm"
          onChange={(dofFocalLength) =>
            onUpdateCamera(sceneCamera.id, { dofFocalLength })
          }
        />
      </div>
    )}

    {sceneCamera.locked && (
      <div className="px-2 py-1.5 rounded-lg bg-[#3C2C0E]/75 border border-[#F3C454]/45 text-[10px] font-bold text-[#F3C454] flex items-center gap-1.5">
        <Lock size={11} className="shrink-0" />
        <span>Position locked — unlock to move, orbit, or snap.</span>
      </div>
    )}

    <label className={`block space-y-1 text-[10px] font-bold ${sceneCamera.locked ? 'opacity-55' : ''}`}>
      <span className="text-slate-600 dark:text-[#9CB0A3]">Look-At Target</span>
      <select
        value={sceneCamera.lookAtItemId ?? ''}
        disabled={Boolean(sceneCamera.locked)}
        onChange={(e) =>
          onUpdateCamera(sceneCamera.id, {
            lookAtItemId: e.target.value || null,
          })
        }
        className="w-full px-2 py-1.5 rounded-lg bg-[#E6F0E4] dark:bg-[#15251B] border border-[#365B43] text-xs font-bold focus:outline-none disabled:cursor-not-allowed"
      >
        <option value="">Manual Coordinates</option>
        {nonAudioTargets.map((item) => (
          <option key={item.id} value={item.id}>
            Track: {item.name}
          </option>
        ))}
      </select>
    </label>

    <Vec3Inputs
      label="Camera Position"
      value={sceneCamera.position}
      step={0.2}
      disabled={Boolean(sceneCamera.locked)}
      onChange={(position) => onUpdateCamera(sceneCamera.id, { position })}
    />

    {!sceneCamera.lookAtItemId && (
      <Vec3Inputs
        label="Look Target"
        value={sceneCamera.target}
        step={0.2}
        disabled={Boolean(sceneCamera.locked)}
        onChange={(target) => onUpdateCamera(sceneCamera.id, { target })}
      />
    )}

    <button
      type="button"
      disabled={Boolean(sceneCamera.locked)}
      onClick={() => onMatchCameraToCurrentView(sceneCamera.id)}
      className={`w-full py-1.5 rounded-xl text-xs font-extrabold ${EMBOSSED_TAB_BASE} ${
        sceneCamera.locked
          ? `${EMBOSSED_TAB_DARK} opacity-50 cursor-not-allowed`
          : EMBOSSED_TAB_GREEN
      }`}
    >
      {sceneCamera.locked ? 'Camera Position Locked' : 'Snap Camera to Current View'}
    </button>
  </div>
);
