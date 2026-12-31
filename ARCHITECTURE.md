# StoryMaker — Codebase Architecture & Section Map

Use this index to jump straight to the exact domain folder, file, or line range without scanning unrelated files.

---

## 1. Directory Layout (Sorted by Domain)

### App Shell, Store & Backend Server
- `src/App.tsx` — Root entry, font hydration, password gate, switches `ProjectBrowser` vs `EditorShell`.
- `src/store/useMakerStore.ts` — Central editor state & actions (8,201 lines; see Section Anchors below).
- `src/store/makerStorage.ts` — Project persistence, pruning, and schema migrations.
- `server.ts` — Thin Express + Vite dev/prod entrypoint (57 lines); mounts modular route handlers:
  - `server/helpers.ts` — Gemini & OpenAI-compat clients, SSRF/HTTPS validation, JSON repair, audio/image parsing, model/voice constants.
  - `server/routes/authAndAiConfig.ts` — `/api/auth/{status,setup}`, `/api/ai/{preferences,openai-models,status}`.
  - `server/routes/aiGenerate.ts` — `/api/ai/generate` (Gemini & OpenAI-compatible text/JSON proxy).
  - `server/routes/aiAudio.ts` — `/api/ai/{tts,transcribe,revoice}` and `/api/align-speech`.
  - `server/routes/driveImport.ts` — `/api/drive/{inbox,import}` (Google Drive GLB/FBX inbox import).
  - `server/routes/defaults.ts` — `/api/defaults/{status,character,scene,scene/status}`.

### Editor Stages (`src/components/stages/`)
- `StoryStage.tsx` — Primary 3D storytelling & animation studio (7,327 lines; see Section Anchors below).
- `WorldStage.tsx` — World & glade builder workspace (viewport + left assets + domain inspector).
- `MotionStage.tsx` — Pose/gait/action keyframe & rigging studio (8,003 lines; see Section Anchors below).
- `AudioStage.tsx` — Sound effects, synth patches, voice revoice, and music loops.
- `HeroInspector.tsx` — Hero/character inspector controls.
- `PublishStage.tsx` — Publish checklist & share modal.

### Story Studio (`src/components/story/` & `src/three/story/`)
- Core stage UI: `StoryViewport3D.tsx` (19,018 lines; see Section Anchors), `StoryTimeline.tsx`, `StoryToolbar.tsx`, `StoryLeftPanel.tsx`, `StoryRightPanel.tsx`, `StoryLayersPanel.tsx`, `StoryCurveEditor.tsx`, `StoryMannequinPoser.tsx`, `StoryViewportPoseControls.tsx`, `StoryLiveFaceCamOverlay.tsx`, `StoryAssetSquareViewer.tsx`, `StoryMobileShell.tsx`, `StoryToolHelpContext.tsx`.
- `viewport/` — Pure extracted viewport modules:
  - `viewportTypes.ts` — `StoryViewportActions`, `StoryViewport3DProps`, `TEXTURE_MATERIAL_KEYS`, `LIMB_IK_CHAINS`, `AIM_CHILD_ROLES`.
  - `viewportSceneHelpers.ts` — Triangle/memory estimators, studio camera & light fixture meshes, bone lookup, ortho frustum helpers.
  - `viewportMaterialLook.ts` — PBR texture grading, channel previews, `applyMaterialLookOverrides`.
  - `viewportPinPathVisuals.ts` — Pin path markers, ribbon trail geometry, `createPinPathVisualRig`.
- `leftPanel/` — `StoryLeftSceneTab.tsx`, `StoryLeftAssetsTab.tsx`, `StoryLeftLookTab.tsx`, `StoryLeftAnimateTab.tsx`, `StoryLeftPinPathTab.tsx`, `StoryLeftStoryboardTab.tsx`, `StoryFaceMannequinPicker.tsx`, `StoryLeftShared.tsx`.
- `rightPanel/` — `StoryActionSettingsCard.tsx`, `StoryAnimationImportInspector.tsx`, `StoryBodyCollisionCard.tsx`, `BodyZoneFilterControl.tsx`, `DesignerMiniTimelineScrubber.tsx`, plus specialized inspector cards.
- `springBones/` & `stage/` — Spring-bone chain tools and stage helpers.
- `src/three/story/` — Story 3D runtime helpers (cameras, look/sky/vista, animation evaluation, physics, pin paths, lip-sync/face application).

### UI & Domain Components (`src/components/`)
- `ui/` — Reusable primitives: `MakerUI.tsx`, `IconMap.tsx`, `AssetThumbnail.tsx`, `ItemThumbnailArt.tsx`, `InventoryItemIcon.tsx`.
- `project/` — Shell & lifecycle: `AppPasswordGate.tsx`, `EditorShell.tsx`, `ProjectBrowser.tsx`, `AssetVaultModal.tsx`, `LoadSaveHubModal.tsx`, `SaveCharacterModal.tsx`, `SavePresetsModal.tsx`, `ExportProjectZipModal.tsx`, `CloudSyncControl.tsx`, `CloudSyncProvider.tsx`, `QuickSaveControl.tsx`, `SmartMotionSortModal.tsx`, `MotionCalibrationEditor.tsx`, `IdeasModal.tsx`.
- `world/` — World editor panels & makers: `WorldViewport3D.tsx` (7,568 lines), `WorldDomainInspector.tsx`, `WorldLeftCreationPanel.tsx`, `LeftAssetsPanel.tsx`, `AtmosphereDrawer.tsx`, `AtmosphereInspectorPanel.tsx`, `TerrainEditorModal.tsx`, `SurfaceTextureControls.tsx`, `TextureStudioModal.tsx`, `VertexPaintModal.tsx`, `ObjectMakerModal.tsx`, `PlantMakerModal.tsx`, `CanopyEngineModal.tsx`, `CharacterMakerModal.tsx` (`characterMaker/{constants,helpers,uiControls}.tsx` + `tabs/{BodyTab,LimbsTab,ExtrasTab,CoatTab,EyesFaceTab}.tsx`).
- `character/` — Cast & dialogue: `CharacterOrCreaturePortalModal.tsx`, `CharacterSketchModal.tsx`, `CreatureSketchModal.tsx`, `CreatureTextureModal.tsx`, `MonsterBuilderModal.tsx`, `DialogueVoiceEditor.tsx`, `ChatBubbleRenderer.tsx`, `ChatBubbleStudioModal.tsx`.
- `motion/` — Motion, rigging & lip-sync: `VoiceLipSyncStage.tsx` (5,497 lines; see Section Anchors), `VoiceSpeechAiPanel.tsx`, `FaceSetupPanel.tsx`, `FaceExpressionChart.tsx`, `RigSetupWorkspace.tsx`, `RigPreviewStage.tsx`, `CharacterRigTransferModal.tsx`, `HandPoseControlsCard.tsx`, `HandRigFixPanel.tsx`, `MixamoImportModal.tsx`, `MotionBrowserPanel.tsx`, `MotionEditorPanel.tsx`.
- `audio/` — `AudioLibrarySidebar.tsx`, `AudioMusicLoopCard.tsx`, `AudioSynthGeneratorCard.tsx`, `AudioVoiceRevoiceCard.tsx`, `AudioWaveformAndDetails.tsx`, `audioStageHelpers.tsx`.
- `logic/`, `interface/`, `shared/`, `common/`, `ai/` — `ContextualAiModal.tsx`, `AiPreferencesTab.tsx`, `LightShaftTunePopover.tsx`, `VolumetricFogTunePopover.tsx`, `PreloadReviewModal.tsx`.

### Three.js Engine (`src/three/`)
- Root barrels + folders:
  - `islandScene.ts` + `island/{types,rendererAndAtmosphere,waterAndMaterials,waterfalls,indoorScenes,cavesAndWaterBodies,botwCaveGeometry,scatterAndVista}.ts`
  - `characterMakerBuilder.ts` (5,941 lines) + `characterMaker/{types,materials,defaults,presets,faceGeometry,earGeometry,hairAndAddons,addonBuilder,handBuilder,mouthAnimator,mouthInternalsBuilder,mouthRecessGeometry,surfaceCoat,rigSettings}.ts`
  - `quadrupedMonsterBuilder.ts` + `quadruped/{types,presetsAndResolve,surfaceCoat,attachments,animator}.ts`
  - `proceduralModels.ts` + `procedural/{creaturesAndHero,propsAndPickups,rpgBuildings,warmDrinkCup}.ts`
- `world/` — Terrain chunks, erosion, climate, caves, rocks, stylized grass, snow/weather, volumetric atmosphere, flocking.
- `foliage/` — Canopy clusters, EZ-Tree, tree bark/geometry, bushes, plants, fallen logs, vista/batched scatter.
- `architecture/` — Architectural elements, building blocks, cottage/village meshes, player building runtime.
- `characters/` — Humanoid cast, facial hair, equipment attachments, creature sculpt & segment overlays.
- `animation/` — `proceduralRigAnimator.ts`, `universalMotionAdapter.ts`, `mixamoMotionImporter.ts`, `motionStudioProps.ts`, `motionThumbnailBaker.ts`, `characterFootIK.ts`, `jointBiomechanics.ts`.
- `rendering/` — Post-processing, CSM shadows, WebGL/WebGPU utils, stylized VFX, procedural/custom textures, vertex/fur painting, CSG, glTF asset manager, thumbnails, gizmos, object maker.

### Types, Data, Utilities & AI
- `src/types/story.ts` — Barrel re-exporting 5 focused story type modules in `src/types/story/`:
  - `speechAndFace.ts` — Voice takes, speech clips, lip-sync & jaw calibration, PBR channels, face pose/teeth.
  - `animationAndProps.ts` — Viewport tools/tabs, keyframes, animation layers, attachment keys, puppet joints, hands, gait, motion clips, prop actions, living life defaults.
  - `lookAndRender.ts` — Material finish, cameras, lights, cinema render, sky/weather/panorama vista, look settings, look cues, beat markers, secondary motion, prop physics, FX layers.
  - `sceneAndRig.ts` — Limb pins, ragdoll, body map, contact anchors, smart snap, pose assist, collisions, `StorySceneItem`, live director defaults, spring bone chains.
  - `storyboardAndPath.ts` — Pin paths, storyboard shots/drafts, vertical connectors, action chains, stage sense, light shafts, `StorySceneState`, set presets, default factories.
- `src/types/maker.ts` — Barrel over `src/types/maker/{assets,world,character,creatureAndHero}.ts`, plus `motion.ts`, `inventory.ts`, `playerBuilding.ts`.
- `src/ai/` — `aiAppliers.ts` + `appliers/{shared,objectAndFoliage,characterAndCreature,worldAndGenres,logicAndInterface,audioStudio,storyDirector,creatureQualityControl}.ts`, `aiPreferences.ts`, `audioAi.ts`, `buildingMakerAi.ts`, `buildingStyleLock.ts`, `contextPacks.ts`, `studioBridge.ts`.
- `src/utils/` — `terrain.ts` (`terrain/{core,collision,brushes,presets}.ts`), `audio/`, `vaults/`, `storage/`, `hud/`, `runtime/`, `world/`.
- `src/data/` — `registries.ts` (`registries/{catalogs,inventoryDefaults,starterProjects}.ts`), motion/FX/building/preset catalogs.

---

## 2. Large-File Section Anchors (Jump Directly by Line Range)

### `src/components/story/StoryViewport3D.tsx` (19,018 lines)
- **Imports, constants & lightweight internal helpers**: L1–681
- **Component start, state & refs (`StoryViewport3D`)**: L682–1729
- **Three.js scene, renderer, lights, sky/vista & asset hydration (`useEffect`)**: L1730–2720
- **Core viewport interaction & scene sync effects**: L2721–6408
- **Pointer/gizmo/pin/drag handlers (`onPointerDown` & listeners)**: L6409–8230
- **Pose evaluation, IK, pin paths, live controller & physics helpers**: L8231–15962
- **Main animation frame loop (`const tick =`)**: L15963–16163
- **Secondary sync effects (camera, overlays, stats, exports)**: L16164–17203
- **JSX Canvas & Viewport HUD overlays**: L17204–19018

### `src/store/useMakerStore.ts` (8,201 lines)
- **Story/World camera bridge & tab navigation**: L498–665
- **Persistence, pruning & storage flush**: L683–1182
- **Custom assets, startup character, GLB/zip import & textures**: L1183–1935
- **Project/Level memos, history (`commit`/`undo`/`redo`), Project CRUD**: L1936–2220
- **Universal Motion Library, Mixamo bulk import, Motion Sequences & Poses**: L2222–3237
- **Level, Terrain brushes, Caves, Bridges, Vines, Moss/Lichen, Water, Roads**: L3238–5792
- **Export/Import JSON & ZIP, Default startup scene save/load, Design Presets**: L5793–7135
- **Sync Active Page to Story & returned store object**: L7273–8201

### `src/components/stages/StoryStage.tsx` (7,327 lines)
- **Scene state updates, look presets, unified weather, storyboard shot compiler**: L225–1400
- **Undo/redo, cinema presets, viewport selection, lights/cameras/backdrops, add asset**: L1596–2440
- **Keyframes, Animation Layers, batch timeline delete/paste, camera look cues, beats**: L2441–3330
- **Attachment keys, prop physics bake, Live Motion Director & take commit**: L3372–4345
- **Look/sun/framing/ortho lock, World scenery brush bridge**: L4354–4930
- **JSX Layout & Modals**: L4931–7327

### `src/components/stages/MotionStage.tsx` (8,003 lines)
- **Constants, slots & built-in logic chains**: L1–561
- **State, 3D Rig Stage, keyboard shortcuts & playback loop**: L562–4162
- **JSX Studio Layout (Header, Actor/Move browser, 3D Stage, Inspectors, Timelines)**: L4163–8003

### `src/components/motion/VoiceLipSyncStage.tsx` (5,497 lines)
- **Actor & face anchor setup, facial rig updates, mood presets & voice defaults**: L407–960
- **Audio loading, TTS generation, mic recording & waveform/playback effects**: L1028–1890
- **JSX UI & Lip-Sync Controls**: L2724–5497

### `src/three/characterMakerBuilder.ts` (5,941 lines)
- **`buildCharacterRigAndMesh` entry**: L120
- **Tails**: L2085 · **Ears**: L2540 · **Horns**: L2564 · **Wings**: L2669 · **Whiskers**: L2850
