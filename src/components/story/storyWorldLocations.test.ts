import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultStoryScene } from '../../types/story';
import {
  NIGEL_HOME_GLADE_POSITION,
  STORY_WORLD_ACCENTS,
  applyNigelHomePoseToItem,
  buildStoryWorldTemplateMap,
  compileWorldMapIntoLevel,
  countLandCells,
  doesBelongToWorld,
  doesSceneItemAppearInWorld,
  ensureInitialStoryWorldList,
  getDefaultNigelGladePose,
  isNigelCharacterItem,
  rescaleStoryWorldMap,
  resolveWorldCutAtTime,
  resolveWorldIdAtTime,
  snapCharacterForTargetWorld,
} from './storyWorldLocations';

test('buildStoryWorldTemplateMap builds distinct landmasses and twoBanks cuts a stream channel', () => {
  const island = buildStoryWorldTemplateMap('island', 240, 'Forest Glade', 'lvl_1');
  const twoBanks = buildStoryWorldTemplateMap('twoBanks', 240, 'The Stream', 'lvl_2');
  const emptyOcean = buildStoryWorldTemplateMap('emptyOcean', 160, 'Blank', 'lvl_3');

  assert.equal(island.worldRadius, 240);
  assert.ok(countLandCells(island) > 5000);
  assert.ok(countLandCells(twoBanks) > 5000);
  assert.equal(countLandCells(emptyOcean), 0);

  // Center of twoBanks near x=0, z=0 sits inside the winding stream channel (ocean/water = 0)
  const centerIdx = Math.floor(twoBanks.gridSize / 2) * (twoBanks.gridSize + 1) + Math.floor(twoBanks.gridSize / 2);
  assert.equal(twoBanks.landMask[centerIdx], 0);
  // Center of island is solid land (1)
  assert.equal(island.landMask[centerIdx], 1);
});

test('rescaleStoryWorldMap preserves land across world radius changes', () => {
  const glade = buildStoryWorldTemplateMap('island', 160, 'Glade', 'lvl_1');
  const meadow = rescaleStoryWorldMap(glade, 400, 'Meadow', 'lvl_1', STORY_WORLD_ACCENTS[1]);

  assert.equal(meadow.worldRadius, 400);
  assert.equal(meadow.regions[0]?.worldRadius, 400);
  assert.ok(countLandCells(meadow) > 500);
});

test('compileWorldMapIntoLevel produces a valid 3D GameLevel terrain matching landmass', () => {
  const streamMap = buildStoryWorldTemplateMap('twoBanks', 240, 'The Stream', 'lvl_stream');
  const level = compileWorldMapIntoLevel(null, 'lvl_stream', 'The Stream', streamMap, 240);

  assert.equal(level.id, 'lvl_stream');
  assert.equal(level.name, 'The Stream');
  assert.ok(level.terrain, 'Expected terrain on compiled level');
  assert.equal(level.terrain.worldRadius, 240);
  assert.ok(level.terrain.heights.some((h) => h > 0.5), 'Expected raised land vertices');
  assert.ok(level.terrain.heights.some((h) => h < 0), 'Expected ocean/stream channel vertices');
});

test('doesBelongToWorld defaults untagged legacy items to the primary world while characters span all worlds', () => {
  assert.equal(doesBelongToWorld(undefined, 'world_primary', 'world_primary'), true);
  assert.equal(doesBelongToWorld(undefined, 'world_stream', 'world_primary'), false);
  assert.equal(doesBelongToWorld('world_stream', 'world_stream', 'world_primary'), true);
  assert.equal(doesBelongToWorld('world_stream', 'world_primary', 'world_primary'), false);

  assert.equal(
    doesSceneItemAppearInWorld({ kind: 'character', worldId: 'world_primary' }, 'world_stream', 'world_primary'),
    true
  );
  assert.equal(
    doesSceneItemAppearInWorld({ kind: 'object', worldId: undefined }, 'world_stream', 'world_primary'),
    false
  );
});

test('resolveWorldIdAtTime supports non-linear back-and-forth world cuts across the movie timeline', () => {
  const worlds = [
    {
      id: 'w_glade',
      name: 'Forest Glade',
      levelId: 'lvl_1',
      worldRadius: 160,
      accentColor: STORY_WORLD_ACCENTS[0],
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'w_stream',
      name: 'The Stream',
      levelId: 'lvl_2',
      worldRadius: 240,
      accentColor: STORY_WORLD_ACCENTS[1],
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'w_cave',
      name: 'Bear Cave',
      levelId: 'lvl_3',
      worldRadius: 160,
      accentColor: STORY_WORLD_ACCENTS[3],
      createdAt: '',
      updatedAt: '',
    },
  ];

  const cuts = [
    { id: 'c2', worldId: 'w_stream', time: 0.25 },
    { id: 'c3', worldId: 'w_glade', time: 0.55 },
    { id: 'c4', worldId: 'w_cave', time: 0.8 },
  ];

  assert.equal(resolveWorldIdAtTime(cuts, worlds, 0.1), 'w_glade');
  assert.equal(resolveWorldIdAtTime(cuts, worlds, 0.35), 'w_stream');
  assert.equal(resolveWorldIdAtTime(cuts, worlds, 0.65), 'w_glade');
  assert.equal(resolveWorldIdAtTime(cuts, worlds, 0.92), 'w_cave');
});

test('resolveWorldCutAtTime accurately preserves Cut vs Dissolve transition metadata', () => {
  const worlds = [
    { id: 'w_glade', name: "Nigel's Glade", levelId: 'l1', worldRadius: 160, accentColor: '#5A8770', createdAt: '', updatedAt: '' },
    { id: 'w_stream', name: 'The Stream', levelId: 'l2', worldRadius: 160, accentColor: '#6398B5', createdAt: '', updatedAt: '' },
    { id: 'w_cave', name: 'Bear Cave', levelId: 'l3', worldRadius: 160, accentColor: '#8E7EB0', createdAt: '', updatedAt: '' },
  ];
  const cuts = [
    { id: 'c1', worldId: 'w_stream', time: 0.25, transition: 'dissolve' as const },
    { id: 'c2', worldId: 'w_glade', time: 0.5, transition: 'cut' as const },
    { id: 'c3', worldId: 'w_cave', time: 0.75, transition: 'dissolve' as const },
  ];

  const at0 = resolveWorldCutAtTime(cuts, worlds, 0.1);
  assert.equal(at0.worldId, 'w_glade');
  assert.equal(at0.cut, undefined);

  const at30 = resolveWorldCutAtTime(cuts, worlds, 0.3);
  assert.equal(at30.worldId, 'w_stream');
  assert.equal(at30.cut?.transition, 'dissolve');

  const at60 = resolveWorldCutAtTime(cuts, worlds, 0.6);
  assert.equal(at60.worldId, 'w_glade');
  assert.equal(at60.cut?.transition, 'cut');

  const at80 = resolveWorldCutAtTime(cuts, worlds, 0.8);
  assert.equal(at80.worldId, 'w_cave');
  assert.equal(at80.cut?.transition, 'dissolve');
});

test('snapCharacterForTargetWorld saves previous perWorldPose and restores target pose on revisit', () => {
  const scene = createDefaultStoryScene();
  const baseChar = scene.items[0];
  assert.ok(baseChar);

  const gladeLevel = compileWorldMapIntoLevel(
    null,
    'lvl_glade',
    'Glade',
    buildStoryWorldTemplateMap('island', 160, 'Glade', 'lvl_glade'),
    160
  );
  const streamLevel = compileWorldMapIntoLevel(
    null,
    'lvl_stream',
    'Stream',
    buildStoryWorldTemplateMap('meadowClear', 240, 'Stream', 'lvl_stream'),
    240
  );

  const nigelInGlade = {
    ...baseChar,
    kind: 'character' as const,
    position: [4, 1.5, -3] as [number, number, number],
  };

  const movedToStream = snapCharacterForTargetWorld(
    nigelInGlade,
    'w_glade',
    'w_stream',
    streamLevel
  );
  assert.deepEqual(movedToStream.perWorldPose?.['w_glade']?.position, [4, 1.5, -3]);

  // Simulate moving Nigel inside the Stream world then switching back to Glade
  const posedInStream = {
    ...movedToStream,
    position: [-12, 2.2, 8] as [number, number, number],
  };
  const backInGlade = snapCharacterForTargetWorld(
    posedInStream,
    'w_stream',
    'w_glade',
    gladeLevel
  );
  assert.deepEqual(backInGlade.position, [4, 1.5, -3]);
  assert.deepEqual(backInGlade.perWorldPose?.['w_stream']?.position, [-12, 2.2, 8]);
});

test('ensureInitialStoryWorldList initializes primary world from legacy single-world Story scene', () => {
  const scene = createDefaultStoryScene();
  const level = compileWorldMapIntoLevel(
    null,
    'lvl_existing',
    'Nigel Glade',
    buildStoryWorldTemplateMap('island', 160, 'Nigel Glade', 'lvl_existing'),
    160
  );
  const res = ensureInitialStoryWorldList(scene, level, null);
  assert.equal(res.worlds.length, 1);
  assert.equal(res.activeWorld.levelId, 'lvl_existing');
  assert.equal(res.activeWorld.name, 'Nigel Glade');
});

test('Nigel Glade Home Default grounds character beside mossy log and detects Nigel item', () => {
  const scene = createDefaultStoryScene();
  const heroItem = scene.items[0];
  assert.ok(isNigelCharacterItem(heroItem));
  assert.ok(isNigelCharacterItem({ id: 'char_custom', name: 'Nigel the Silly Unicorn' }));
  assert.ok(!isNigelCharacterItem({ id: 'char_tiny', name: 'Tiny the Lizard' }));

  const homePose = getDefaultNigelGladePose(null);
  assert.equal(homePose.position[0], NIGEL_HOME_GLADE_POSITION[0]);
  assert.equal(homePose.position[2], NIGEL_HOME_GLADE_POSITION[2]);
  assert.ok(homePose.position[1] >= 1.0); // grounded above sea level

  const snapped = applyNigelHomePoseToItem(heroItem, 'w_glade', null);
  assert.deepEqual(snapped.position, homePose.position);
  assert.deepEqual(snapped.perWorldPose?.['w_glade']?.position, homePose.position);
  assert.deepEqual(snapped.keyframes[0]?.position, homePose.position);

  // Template test for nigelGlade
  const gladeMap = buildStoryWorldTemplateMap('nigelGlade', 160, "Nigel's Glade", 'lvl_glade');
  assert.ok(countLandCells(gladeMap) > 100);
  assert.equal(gladeMap.worldRadius, 160);
});
