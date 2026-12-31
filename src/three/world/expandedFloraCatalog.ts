import * as THREE from 'three';
import {
  createWeedsJsArrowheadRushGeometry,
  createWeedsJsBlackthornBrambleGeometry,
  createWeedsJsBlueFescueGeometry,
  createWeedsJsBrackenFernGeometry,
  createWeedsJsButterburGeometry,
  createWeedsJsChicoryBurnetGeometry,
  createWeedsJsDuckweedFrogbitGeometry,
  createWeedsJsFoxgloveMulleinGeometry,
  createWeedsJsHazelScrubGeometry,
  createWeedsJsHeritageWheatGeometry,
  createWeedsJsHorsetailGeometry,
  createWeedsJsLavenderLupineGeometry,
  createWeedsJsMarshMarigoldGeometry,
  createWeedsJsMeadowWildflowerGeometry,
  createWeedsJsMeadowsweetLoosestrifeGeometry,
  createWeedsJsVariegatedSedgeGeometry,
  createWeedsJsWaterLilyGeometry,
  createWeedsJsWildCarrotYarrowGeometry,
  createWeedsJsWildGarlicGeometry,
  createWeedsJsWoodAnemoneGeometry,
  createWeedsJsWoodlandFernGeometry,
} from './weedsJsFloraBuilders';

export type ExpandedFloraCategory =
  | 'forest'
  | 'water'
  | 'field'
  | 'shrubs'
  | 'crops'
  | 'climbers';

export interface ExpandedFloraMeta {
  id: string;
  label: string;
  category: ExpandedFloraCategory;
  groupLabel: string;
  swatch: string;
  accent?: string;
  /** Show in the Flowers brush list as well */
  isFlower?: boolean;
  /** Hint shown on hover */
  hint: string;
  /** True if floating aquatic plant */
  floating?: boolean;
  /** True if submerged lagoon/reef plant */
  submerged?: boolean;
}

export const EXPANDED_FLORA_CATEGORIES: Array<{ id: ExpandedFloraCategory; label: string }> = [
  { id: 'forest', label: 'Forest' },
  { id: 'water', label: 'Water' },
  { id: 'field', label: 'Field' },
  { id: 'shrubs', label: 'Shrubs' },
  { id: 'crops', label: 'Crops' },
  { id: 'climbers', label: 'Climbers' },
];

export const EXPANDED_FLORA_CATALOG: ExpandedFloraMeta[] = [
  // WILD SHRUBS
  { id: 'hazel', label: 'Hazel', category: 'shrubs', groupLabel: 'Shrub', swatch: '#528238', hint: 'Wild multi-stem woodland hazel understory shrub' },
  { id: 'blackthorn', label: 'Blackthorn', category: 'shrubs', groupLabel: 'Shrub', swatch: '#3C5F30', accent: '#F4F3EB', hint: 'Spiny dark canes dotted with white blossom & sloes' },
  { id: 'bramble', label: 'Bramble', category: 'shrubs', groupLabel: 'Shrub', swatch: '#477634', accent: '#2D1D36', hint: 'Arching leafy berry canes with ripening blackberries' },

  // CLIPPED HEDGES
  { id: 'boxHedge', label: 'Box Hedge', category: 'shrubs', groupLabel: 'Hedge', swatch: '#386B2D', hint: 'Dense trimmed boxwood hedge cushion' },
  { id: 'yewHedge', label: 'Yew Hedge', category: 'shrubs', groupLabel: 'Hedge', swatch: '#224426', accent: '#C83737', hint: 'Dark sculpted evergreen yew hedge with crimson berries' },
  { id: 'hornbeamHedge', label: 'Hornbeam Hedge', category: 'shrubs', groupLabel: 'Hedge', swatch: '#7A6B33', accent: '#A27834', hint: 'Warm russet-olive pleated woodland hedge' },

  // FOREST: SPRING WOODLAND
  { id: 'wildGarlic', label: 'Wild Garlic', category: 'forest', groupLabel: 'Spring', swatch: '#4B8E38', accent: '#F9FAF5', hint: 'Broad glossy ramsons leaves & crisp white star umbels' },
  { id: 'woodAnemone', label: 'Wood Anemone', category: 'forest', groupLabel: 'Spring', swatch: '#F4F2EC', accent: '#E8C547', isFlower: true, hint: 'Delicate cream-white star woodland spring blossoms' },
  { id: 'fiddlehead', label: 'Fiddlehead', category: 'forest', groupLabel: 'Spring', swatch: '#68A43F', hint: 'Tightly coiled spring fern croziers emerging from humus' },

  // FOREST: PRIMEVAL WOODLAND
  { id: 'woodFern', label: 'Wood Fern', category: 'forest', groupLabel: 'Fern', swatch: '#457F35', hint: 'Classic arching woodland fern rosette' },
  { id: 'ostrichFern', label: 'Ostrich Fern', category: 'forest', groupLabel: 'Fern', swatch: '#599E3D', hint: 'Tall vase-shaped shuttlecock crown of feathery plumes' },
  { id: 'bracken', label: 'Bracken', category: 'forest', groupLabel: 'Fern', swatch: '#648F35', accent: '#8E7B3B', hint: 'Broad triangular tiered forest bracken fronds' },
  { id: 'royalFern', label: 'Royal Fern', category: 'forest', groupLabel: 'Fern', swatch: '#6BA043', accent: '#B98C47', hint: 'Tall regal fern crowned with rusty-gold spore plumes' },
  { id: 'butterbur', label: 'Butterbur', category: 'forest', groupLabel: 'Glade', swatch: '#4E8232', hint: 'Giant parasol-like shady brook-bank leaves' },
  { id: 'giantHorsetail', label: 'Giant Horsetail', category: 'forest', groupLabel: 'Primeval', swatch: '#5D8F44', hint: 'Tall jointed damp-bank stems with emerald needle whorls' },
  { id: 'hartsTongue', label: "Hart's Tongue", category: 'forest', groupLabel: 'Fern', swatch: '#3C7B32', hint: 'Glossy undulating strap-like woodland fern blades' },

  // FOREST: WINTER MARGINS
  { id: 'teasel', label: 'Teasel', category: 'forest', groupLabel: 'Winter', swatch: '#8E7952', accent: '#B98AC7', hint: 'Spiky egg-shaped seed cones on rigid forked stems' },
  { id: 'thistle', label: 'Thistle', category: 'forest', groupLabel: 'Margin', swatch: '#8C52A6', isFlower: true, hint: 'Spiny basal leaves topped by tufted magenta-violet heads' },
  { id: 'dryStems', label: 'Dry Stems', category: 'forest', groupLabel: 'Winter', swatch: '#9E8B63', hint: 'Crisp pale-straw winter stalks and dried seed pods' },

  // WATER: QUIET WATER
  { id: 'meadowsweet', label: 'Meadowsweet', category: 'water', groupLabel: 'Water', swatch: '#F0EAD8', isFlower: true, hint: 'Frothy cream plumed waterside flower clouds' },
  { id: 'purpleLoosestrife', label: 'Purple Loosestrife', category: 'water', groupLabel: 'Water', swatch: '#A243A6', isFlower: true, hint: 'Tall glowing magenta-violet marshland spires' },
  { id: 'duckweed', label: 'Duckweed', category: 'water', groupLabel: 'Surface', swatch: '#6FB842', floating: true, hint: 'Velvety emerald floating pond carpet mats' },

  // WATER: POND SURFACE
  { id: 'whiteWaterLily', label: 'White Water Lily', category: 'water', groupLabel: 'Surface', swatch: '#F7F6F0', accent: '#EAB938', isFlower: true, floating: true, hint: 'Cleft floating lilypads with layered ivory lotus blooms' },
  { id: 'yellowPondLily', label: 'Yellow Pond Lily', category: 'water', groupLabel: 'Surface', swatch: '#E9C632', isFlower: true, floating: true, hint: 'Broad shiny pads with golden cup-shaped pond lilies' },
  { id: 'frogbit', label: 'Frogbit', category: 'water', groupLabel: 'Surface', swatch: '#69A83B', accent: '#FFFFFF', floating: true, hint: 'Mini floating heart pads with tiny three-petal white blooms' },
  { id: 'pondweed', label: 'Pondweed', category: 'water', groupLabel: 'Surface', swatch: '#4B7A37', floating: true, hint: 'Wavy drifting olive-green aquatic leaf ribbons' },
  { id: 'waterCrowfoot', label: 'Water Crowfoot', category: 'water', groupLabel: 'Surface', swatch: '#F7F8F2', accent: '#E9C94A', isFlower: true, floating: true, hint: 'Lacy aquatic mats starred with bright white buttercups' },

  // WATER: SHALLOW WATER & WET GROUND
  { id: 'arrowhead', label: 'Arrowhead', category: 'water', groupLabel: 'Shallow', swatch: '#4C8B3B', accent: '#F4F5EF', hint: 'Crisp arrow-shaped emerald blades & white spikes' },
  { id: 'floweringRush', label: 'Flowering Rush', category: 'water', groupLabel: 'Shallow', swatch: '#DF8AA6', isFlower: true, hint: 'Tall slender stems topped by rosy pink umbel stars' },
  { id: 'marshMarigold', label: 'Marsh Marigold', category: 'water', groupLabel: 'Shallow', swatch: '#F0BC24', isFlower: true, hint: 'Glossy heart leaves crowned with sunny golden cups' },
  { id: 'sedge', label: 'Sedge', category: 'water', groupLabel: 'Wet', swatch: '#598A42', hint: 'Arching three-ranked wet-ground sedge tussock' },
  { id: 'rush', label: 'Soft Rush', category: 'water', groupLabel: 'Wet', swatch: '#4E7C3A', hint: 'Dense radiating fountain of cylindrical green rush stems' },
  { id: 'cattail', label: 'Cattail', category: 'water', groupLabel: 'Wet', swatch: '#5E3E26', accent: '#5D873A', hint: 'Tall marsh blades with dark velvety bulrush heads' },
  { id: 'yellowIris', label: 'Yellow Iris', category: 'water', groupLabel: 'Wet', swatch: '#F2C92B', isFlower: true, hint: 'Upright sword leaves with bold golden flag iris blooms' },
  { id: 'reeds', label: 'Reeds', category: 'water', groupLabel: 'Wet', swatch: '#7A9A52', accent: '#C8B994', hint: 'Tall swaying bankside reeds with feathery plumes' },

  // WATER: SUBMERGED LAGOON & REEF GARDEN
  { id: 'turtleGrass', label: 'Turtle Grass', category: 'water', groupLabel: 'Lagoon', swatch: '#4A9C58', submerged: true, hint: 'Dense swaying underwater lagoon seagrass ribbons' },
  { id: 'seaFeather', label: 'Sea Feather', category: 'water', groupLabel: 'Reef', swatch: '#3C9E8C', accent: '#9ADEC8', submerged: true, hint: 'Delicate feathery teal underwater gorgonian plume' },
  { id: 'scrollAlga', label: 'Scroll Alga', category: 'water', groupLabel: 'Lagoon', swatch: '#B39B5A', submerged: true, hint: 'Ruffled bronze-ochre fan seaweed curls' },
  { id: 'seaCactus', label: 'Sea Cactus', category: 'water', groupLabel: 'Lagoon', swatch: '#56A486', submerged: true, hint: 'Branching segmented teal Halimeda paddle chains' },
  { id: 'redOgo', label: 'Red Ogo', category: 'water', groupLabel: 'Reef', swatch: '#C23B4B', submerged: true, hint: 'Branching ruby-crimson Gracilaria reef seaweed' },
  { id: 'blueFork', label: 'Blue Fork', category: 'water', groupLabel: 'Reef', swatch: '#3B78C4', accent: '#7BC8F0', submerged: true, hint: 'Luminous cobalt dichotomous reef fork alga' },
  { id: 'reefRose', label: 'Reef Rose', category: 'water', groupLabel: 'Reef', swatch: '#E26A7B', accent: '#F7C2C7', submerged: true, hint: 'Layered coral-rose underwater calcified rosette' },
  { id: 'coralWeed', label: 'Coral Weed', category: 'water', groupLabel: 'Reef', swatch: '#D98AB3', submerged: true, hint: 'Tufted rose-lavender branching coralline reef weed' },

  // FIELD: LOW COVER
  { id: 'whiteClover', label: 'White Clover', category: 'field', groupLabel: 'Cover', swatch: '#4B8E38', accent: '#F7F5EE', hint: 'Soft trefoil clover mat dotted with ivory puffs' },
  { id: 'daisy', label: 'Oxeye Daisy', category: 'field', groupLabel: 'Cover', swatch: '#F8F7F2', accent: '#EAB926', isFlower: true, hint: 'Cheerful white daisy petals around sunny gold disks' },
  { id: 'plantain', label: 'Plantain', category: 'field', groupLabel: 'Cover', swatch: '#467D38', accent: '#9B8E64', hint: 'Broad ribbed ground rosette with upright seed spikes' },
  { id: 'dandelion', label: 'Dandelion', category: 'field', groupLabel: 'Cover', swatch: '#F2C522', isFlower: true, hint: 'Golden jagged rosettes with bright yellow dandelion blooms' },

  // FIELD: MARGINS & FARMYARD EDGES
  { id: 'wildCarrot', label: 'Wild Carrot', category: 'field', groupLabel: 'Margin', swatch: '#F4F3EC', isFlower: true, hint: 'Lacy white Queen Anne’s lace meadow umbels' },
  { id: 'chicory', label: 'Chicory', category: 'field', groupLabel: 'Margin', swatch: '#6B9AE8', isFlower: true, hint: 'Airy sky-blue star blossoms on wiry stems' },
  { id: 'bugloss', label: "Viper's Bugloss", category: 'field', groupLabel: 'Margin', swatch: '#355EC9', accent: '#D85E9E', isFlower: true, hint: 'Cobalt-blue spires accented with rose buds' },
  { id: 'mullein', label: 'Great Mullein', category: 'field', groupLabel: 'Margin', swatch: '#E8CC48', accent: '#8DA378', isFlower: true, hint: 'Velvety sage rosette with towering golden flower wand' },
  { id: 'yarrow', label: 'Yarrow', category: 'field', groupLabel: 'Margin', swatch: '#EFE4D8', accent: '#E2B4C2', isFlower: true, hint: 'Feathery foliage crowned with flat cream-blush clusters' },
  { id: 'dock', label: 'Dock', category: 'field', groupLabel: 'Farmyard', swatch: '#8F5832', accent: '#487634', hint: 'Broad crinkled dock leaves with tall rust-brown seed spires' },
  { id: 'burdock', label: 'Burdock', category: 'field', groupLabel: 'Farmyard', swatch: '#436E31', accent: '#A6468C', hint: 'Huge wavy farmyard leaves topped with purple burr globes' },

  // FIELD: FLOWERS, BORDERS & GRASS STANDS
  { id: 'poppy', label: 'Poppy', category: 'field', groupLabel: 'Border', swatch: '#DC3228', accent: '#1F1B18', isFlower: true, hint: 'Silky scarlet cupped poppies with jet-black centers' },
  { id: 'cornflower', label: 'Cornflower', category: 'field', groupLabel: 'Border', swatch: '#2E62DA', isFlower: true, hint: 'Vivid sapphire-blue fringed cottage blossoms' },
  { id: 'chamomile', label: 'Chamomile', category: 'field', groupLabel: 'Border', swatch: '#F5F4EC', accent: '#F0BC24', isFlower: true, hint: 'Feathery fragrant mats starred with tiny white daisies' },
  { id: 'nettle', label: 'Stinging Nettle', category: 'field', groupLabel: 'Border', swatch: '#3E6B2C', hint: 'Upright square stems with tiered serrated green leaves' },
  { id: 'hollyhock', label: 'Hollyhock', category: 'field', groupLabel: 'Border', swatch: '#DF5D8C', accent: '#F2B84B', isFlower: true, hint: 'Towering cottage spires studded with rosy-pink blooms' },
  { id: 'sage', label: 'Wild Sage', category: 'field', groupLabel: 'Border', swatch: '#7D6AB8', accent: '#8FA38A', isFlower: true, hint: 'Silvery-sage leaf mounds with violet flower spikes' },
  { id: 'meadow', label: 'Meadow Stand', category: 'field', groupLabel: 'Stand', swatch: '#67A344', hint: 'Tall swaying mixed summer meadow grass tuft' },
  { id: 'painterly', label: 'Painterly Tuft', category: 'field', groupLabel: 'Stand', swatch: '#7BB642', hint: 'Broad sunlit painterly storybook grass clump' },
  { id: 'lawn', label: 'Lawn Clump', category: 'field', groupLabel: 'Stand', swatch: '#4B9638', hint: 'Short lush tidy garden grass clump' },
  { id: 'hay', label: 'Golden Hay', category: 'field', groupLabel: 'Stand', swatch: '#D6B152', hint: 'Warm sun-cured autumn pasture hay stand' },

  // CROPS & VINES
  { id: 'maize', label: 'Maize', category: 'crops', groupLabel: 'Crop', swatch: '#6B9F38', accent: '#EBC84A', hint: 'Tall tasseled corn stalks with arching blades & golden cobs' },
  { id: 'wheat', label: 'Wheat', category: 'crops', groupLabel: 'Crop', swatch: '#E2BA4E', hint: 'Arched golden heritage wheat heads with fine awns' },
  { id: 'barley', label: 'Barley', category: 'crops', groupLabel: 'Crop', swatch: '#D8B85C', hint: 'Nodding pale-gold bearded barley spikes' },
  { id: 'rapeseed', label: 'Rapeseed', category: 'crops', groupLabel: 'Crop', swatch: '#F0D32B', isFlower: true, hint: 'Bright sunny yellow brassica canola sprays' },
  { id: 'sunflower', label: 'Sunflower', category: 'crops', groupLabel: 'Crop', swatch: '#F2C11E', accent: '#422B18', isFlower: true, hint: 'Tall sturdy stalks crowned with broad golden sun disks' },
  { id: 'potato', label: 'Potato', category: 'crops', groupLabel: 'Crop', swatch: '#4A7F35', accent: '#F2EDF7', hint: 'Lush ridged leafy mound with tiny star blossoms' },
  { id: 'beet', label: 'Beet', category: 'crops', groupLabel: 'Crop', swatch: '#4F843A', accent: '#A8264C', hint: 'Glossy ruby-veined beet foliage crowning red root tops' },
  { id: 'oats', label: 'Oats', category: 'crops', groupLabel: 'Crop', swatch: '#CEBA68', hint: 'Graceful nodding oat panicles in warm buff-gold' },
  { id: 'rye', label: 'Rye', category: 'crops', groupLabel: 'Crop', swatch: '#B3AA60', hint: 'Tall slender blue-gold swaying heritage rye stand' },
  { id: 'flax', label: 'Flax', category: 'crops', groupLabel: 'Crop', swatch: '#7FA9E6', isFlower: true, hint: 'Delicate airy linen stalks tipped with sky-blue petals' },
  { id: 'buckwheat', label: 'Buckwheat', category: 'crops', groupLabel: 'Crop', swatch: '#F4EAE8', accent: '#A63A48', isFlower: true, hint: 'Red-stemmed mounds topped with lacy blush-white florets' },
  { id: 'vineyard', label: 'Vineyard', category: 'crops', groupLabel: 'Crop', swatch: '#588232', accent: '#4E265E', hint: 'Staked wooden grapevine laden with hanging purple clusters' },

  // WALL CLIMBERS & MASONRY JOINTS
  { id: 'ivy', label: 'English Ivy', category: 'climbers', groupLabel: 'Climber', swatch: '#3C6E2A', hint: 'Glossy trailing 3-lobed woodland ivy spray' },
  { id: 'bostonIvy', label: 'Boston Ivy', category: 'climbers', groupLabel: 'Climber', swatch: '#B8402C', accent: '#5D8030', hint: 'Overlapping maple-like ivy leaves turning blazing crimson' },
  { id: 'virginiaCreeper', label: 'Virginia Creeper', category: 'climbers', groupLabel: 'Climber', swatch: '#C93832', accent: '#36446E', hint: 'Scarlet-burgundy five-leaflet climber with dark blue berries' },
  { id: 'honeysuckle', label: 'Honeysuckle', category: 'climbers', groupLabel: 'Climber', swatch: '#F2DE82', accent: '#4B7D38', isFlower: true, hint: 'Twining foliage bursting with cream-gold tubular blooms' },
  { id: 'clematis', label: 'Clematis', category: 'climbers', groupLabel: 'Climber', swatch: '#8B5CC7', accent: '#F2DF74', isFlower: true, hint: 'Climber adorned with starry violet-lavender petals' },
  { id: 'houseVine', label: 'House Vine', category: 'climbers', groupLabel: 'Climber', swatch: '#568B38', hint: 'Soft cascading heart-leaf cottage wall vine' },
  { id: 'climbingRose', label: 'Climbing Rose', category: 'climbers', groupLabel: 'Climber', swatch: '#D6456B', accent: '#F7C2D0', isFlower: true, hint: 'Arching rose canes crowded with lush crimson & blush roses' },
  { id: 'stonecrop', label: 'Stonecrop', category: 'climbers', groupLabel: 'Masonry', swatch: '#7A9A58', accent: '#F0CB3E', hint: 'Fleshy succulent sedum rosettes for stone joints' },
  { id: 'wallFern', label: 'Wall Fern', category: 'climbers', groupLabel: 'Masonry', swatch: '#4B7F36', hint: 'Compact feathery fern fan tucked into mossy masonry' },
];

export function getExpandedFloraMeta(id: string): ExpandedFloraMeta | null {
  const clean = id.startsWith('flora:') ? id.slice('flora:'.length) : id;
  return EXPANDED_FLORA_CATALOG.find((f) => f.id === clean) ?? null;
}

// ---------------------------------------------------------------------------
// LIGHTWEIGHT PROCEDURAL 3D VERTEX-COLORED BOTANICAL BUILDER HELPERS
// ---------------------------------------------------------------------------

class GeoBuilder {
  pos: number[] = [];
  col: number[] = [];
  private tmpC = new THREE.Color();

  tri(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    hexA: string | number,
    hexB?: string | number,
    hexC?: string | number
  ) {
    this.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    const cA = this.tmpC.set(hexA);
    this.col.push(cA.r, cA.g, cA.b);
    const cB = this.tmpC.set(hexB ?? hexA);
    this.col.push(cB.r, cB.g, cB.b);
    const cC = this.tmpC.set(hexC ?? hexA);
    this.col.push(cC.r, cC.g, cC.b);
  }

  quad(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    cBottom: string | number,
    cTop?: string | number
  ) {
    const t = cTop ?? cBottom;
    this.tri(ax, ay, az, bx, by, bz, cx, cy, cz, cBottom, cBottom, t);
    this.tri(ax, ay, az, cx, cy, cz, dx, dy, dz, cBottom, t, t);
  }

  /** V-tapered arched botanical leaf or blade */
  blade(
    ox: number, oy: number, oz: number,
    yaw: number, lean: number, len: number, width: number,
    baseHex: string, tipHex: string, droop = 0.25, segs = 3
  ) {
    const ca = Math.cos(yaw);
    const sa = Math.sin(yaw);
    const cBase = new THREE.Color(baseHex);
    const cTip = new THREE.Color(tipHex);
    const c0 = new THREE.Color();
    const c1 = new THREE.Color();

    let px = ox;
    let py = oy;
    let pz = oz;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const w0 = width * Math.sin(Math.min(1, t0 * 0.85 + 0.15) * Math.PI * 0.92);
      const w1 = s === segs - 1 ? 0.002 : width * Math.sin(Math.min(1, t1 * 0.85 + 0.15) * Math.PI * 0.92);
      const a0 = lean + t0 * droop;
      const a1 = lean + t1 * droop;
      const stepL = len / segs;
      const nx = px + sa * Math.sin(a1) * stepL;
      const ny = py + Math.cos(a1) * stepL;
      const nz = pz + ca * Math.sin(a1) * stepL;
      c0.copy(cBase).lerp(cTip, t0);
      c1.copy(cBase).lerp(cTip, t1);
      const wx = ca;
      const wz = -sa;
      const h0 = s === 0 ? c0.getHex() : c0.getHex();
      const h1 = c1.getHex();
      void a0;
      if (s === segs - 1) {
        this.tri(
          px - wx * w0 * 0.5, py, pz - wz * w0 * 0.5,
          px + wx * w0 * 0.5, py, pz + wz * w0 * 0.5,
          nx, ny, nz,
          h0, h0, h1
        );
      } else {
        this.quad(
          px - wx * w0 * 0.5, py, pz - wz * w0 * 0.5,
          px + wx * w0 * 0.5, py, pz + wz * w0 * 0.5,
          nx + wx * w1 * 0.5, ny, nz + wz * w1 * 0.5,
          nx - wx * w1 * 0.5, ny, nz - wz * w1 * 0.5,
          h0, h1
        );
      }
      px = nx; py = ny; pz = nz;
    }
  }

  /** Slender tapered stem */
  stem(
    ox: number, oy: number, oz: number,
    tx: number, ty: number, tz: number,
    r0: number, r1: number,
    baseHex: string, tipHex: string
  ) {
    const dx = tx - ox;
    const dz = tz - oz;
    const dLen = Math.hypot(dx, dz) || 1;
    const wx = -dz / dLen;
    const wz = dx / dLen;
    this.quad(
      ox - wx * r0, oy, oz - wz * r0,
      ox + wx * r0, oy, oz + wz * r0,
      tx + wx * r1, ty, tz + wz * r1,
      tx - wx * r1, ty, tz - wz * r1,
      baseHex, tipHex
    );
    this.quad(
      ox - wz * r0, oy, oz + wx * r0,
      ox + wz * r0, oy, oz - wx * r0,
      tx + wz * r1, ty, tz - wx * r1,
      tx - wz * r1, ty, tz + wx * r1,
      baseHex, tipHex
    );
  }

  /** Layered radial blossom head */
  bloom(
    cx: number, cy: number, cz: number,
    petalCount: number, radius: number, cupLift: number,
    petalHex: string, innerHex: string, centerHex: string, yawOffset = 0
  ) {
    for (let i = 0; i < petalCount; i++) {
      const a0 = yawOffset + (i / petalCount) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2) / petalCount * 0.68;
      const am = (a0 + a1) * 0.5;
      const rIn = radius * 0.16;
      this.tri(
        cx + Math.cos(am) * rIn, cy + 0.008, cz + Math.sin(am) * rIn,
        cx + Math.cos(a0) * radius, cy + cupLift, cz + Math.sin(a0) * radius,
        cx + Math.cos(a1) * radius, cy + cupLift, cz + Math.sin(a1) * radius,
        innerHex, petalHex, petalHex
      );
    }
    // Center disk puff
    const cr = radius * 0.28;
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * Math.PI * 2;
      const a1 = ((i + 1) / 6) * Math.PI * 2;
      this.tri(
        cx, cy + Math.max(0.015, cupLift * 0.45), cz,
        cx + Math.cos(a0) * cr, cy + 0.006, cz + Math.sin(a0) * cr,
        cx + Math.cos(a1) * cr, cy + 0.006, cz + Math.sin(a1) * cr,
        centerHex, centerHex, centerHex
      );
    }
  }

  /** Chunky organic octahedral puff/berry/bud/segment */
  puff(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, hexTop: string, hexBot: string) {
    const pts = [
      [cx, cy + ry, cz],
      [cx + rx, cy, cz],
      [cx, cy, cz + rz],
      [cx - rx, cy, cz],
      [cx, cy, cz - rz],
      [cx, cy - ry, cz],
    ];
    for (let i = 0; i < 4; i++) {
      const p1 = pts[1 + i];
      const p2 = pts[1 + ((i + 1) % 4)];
      this.tri(pts[0][0], pts[0][1], pts[0][2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], hexTop, hexTop, hexBot);
      this.tri(pts[5][0], pts[5][1], pts[5][2], p2[0], p2[1], p2[2], p1[0], p1[1], p1[2], hexBot, hexBot, hexTop);
    }
  }

  /** Build Box/Hedge cushion with outer leaf bristles */
  hedgeBlock(w: number, h: number, d: number, darkHex: string, midHex: string, lightHex: string, berryHex?: string) {
    const hw = w * 0.5;
    const hd = d * 0.5;
    const topY = h;
    // Beveled cushion top + sides
    const inset = 0.08;
    // Front/back/left/right faces
    this.quad(-hw, 0, hd, hw, 0, hd, hw - inset, topY, hd - inset, -hw + inset, topY, hd - inset, darkHex, midHex);
    this.quad(hw, 0, -hd, -hw, 0, -hd, -hw + inset, topY, -hd + inset, hw - inset, topY, -hd + inset, darkHex, midHex);
    this.quad(-hw, 0, -hd, -hw, 0, hd, -hw + inset, topY, hd - inset, -hw + inset, topY, -hd + inset, darkHex, midHex);
    this.quad(hw, 0, hd, hw, 0, -hd, hw - inset, topY, -hd + inset, hw - inset, topY, hd - inset, darkHex, midHex);
    // Top cap
    this.quad(-hw + inset, topY, hd - inset, hw - inset, topY, hd - inset, hw - inset, topY, -hd + inset, -hw + inset, topY, -hd + inset, midHex, lightHex);
    // Leaf platelets sprouting across crown & sides for organic clipped texture
    for (let i = 0; i < 28; i++) {
      const r0 = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const r1 = ((Math.sin(i * 78.233 + 1.3) * 43758.5453) % 1 + 1) % 1;
      const lx = (r0 - 0.5) * (w - 0.08);
      const lz = (r1 - 0.5) * (d - 0.08);
      this.blade(lx, topY - 0.03, lz, i * 2.39, 0.45, 0.14 + r0 * 0.06, 0.085, midHex, lightHex, 0.35, 2);
    }
    for (let i = 0; i < 20; i++) {
      const side = i % 4;
      const f = ((i / 20) * 1.7 % 1) - 0.5;
      const hFrac = 0.22 + (((Math.sin(i * 41.7) * 9999) % 1 + 1) % 1) * 0.65;
      const py = hFrac * topY;
      const sx = side === 0 || side === 1 ? f * (w - 0.1) : side === 2 ? -hw : hw;
      const sz = side === 2 || side === 3 ? f * (d - 0.1) : side === 0 ? hd : -hd;
      const yaw = side === 0 ? 0 : side === 1 ? Math.PI : side === 2 ? -Math.PI / 2 : Math.PI / 2;
      this.blade(sx, py, sz, yaw + (i % 3 - 1) * 0.3, 0.95, 0.12, 0.08, darkHex, lightHex, 0.25, 2);
      if (berryHex && i % 4 === 0) {
        this.puff(sx + Math.sin(yaw) * 0.04, py + 0.02, sz + Math.cos(yaw) * 0.04, 0.028, 0.028, 0.028, berryHex, '#7A1F23');
      }
    }
  }

  toGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }
}

/** Recolors an existing WeedsJS geometry toward a target tint hue/saturation for distinct sister species */
function tintGeometry(
  geo: THREE.BufferGeometry,
  targetHex: string,
  strength: number,
  scaleX = 1,
  scaleY = 1,
  scaleZ = 1
): THREE.BufferGeometry {
  if (scaleX !== 1 || scaleY !== 1 || scaleZ !== 1) {
    geo.scale(scaleX, scaleY, scaleZ);
  }
  const col = geo.attributes.color as THREE.BufferAttribute | undefined;
  if (col && strength > 0) {
    const target = new THREE.Color(targetHex);
    const c = new THREE.Color();
    for (let i = 0; i < col.count; i++) {
      c.setRGB(col.getX(i), col.getY(i), col.getZ(i));
      const lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
      if (lum > 0.38) {
        c.lerp(target, strength * Math.min(1, (lum - 0.32) * 1.9));
        col.setXYZ(i, c.r, c.g, c.b);
      }
    }
    col.needsUpdate = true;
  }
  return geo;
}

const geoCache = new Map<string, THREE.BufferGeometry>();

export function buildExpandedFloraGeometry(rawId: string, variant: 0 | 1 = 0): THREE.BufferGeometry {
  const id = rawId.startsWith('flora:') ? rawId.slice('flora:'.length) : rawId;
  const cacheKey = `${id}:${variant}`;
  const hit = geoCache.get(cacheKey);
  if (hit) return hit;

  let geo: THREE.BufferGeometry;
  switch (id) {
    // --- DIRECT REUSE OF WEEDSJS 3D BUILDERS (plus sister species tints) ---
    case 'hazel':
      geo = createWeedsJsHazelScrubGeometry(variant);
      break;
    case 'blackthorn':
      geo = createWeedsJsBlackthornBrambleGeometry(variant);
      break;
    case 'bramble':
      geo = tintGeometry(createWeedsJsBlackthornBrambleGeometry(variant), '#3A2342', 0.45, 1.08, 0.85, 1.08);
      break;
    case 'meadowsweet':
      geo = createWeedsJsMeadowsweetLoosestrifeGeometry(0);
      break;
    case 'purpleLoosestrife':
      geo = tintGeometry(createWeedsJsMeadowsweetLoosestrifeGeometry(1), '#A63CB0', 0.55, 0.92, 1.15, 0.92);
      break;
    case 'duckweed':
      geo = createWeedsJsDuckweedFrogbitGeometry(0);
      break;
    case 'frogbit':
      geo = createWeedsJsDuckweedFrogbitGeometry(1);
      break;
    case 'whiteWaterLily':
      geo = createWeedsJsWaterLilyGeometry(0);
      break;
    case 'yellowPondLily':
      geo = tintGeometry(createWeedsJsWaterLilyGeometry(1), '#F0C424', 0.72, 0.95, 1.05, 0.95);
      break;
    case 'arrowhead':
      geo = createWeedsJsArrowheadRushGeometry(0);
      break;
    case 'floweringRush':
      geo = createWeedsJsArrowheadRushGeometry(1);
      break;
    case 'marshMarigold':
      geo = createWeedsJsMarshMarigoldGeometry(variant);
      break;
    case 'wildGarlic':
      geo = createWeedsJsWildGarlicGeometry(variant);
      break;
    case 'woodAnemone':
      geo = createWeedsJsWoodAnemoneGeometry(variant);
      break;
    case 'woodFern':
      geo = createWeedsJsWoodlandFernGeometry(variant);
      break;
    case 'bracken':
      geo = createWeedsJsBrackenFernGeometry(variant);
      break;
    case 'butterbur':
      geo = createWeedsJsButterburGeometry(variant);
      break;
    case 'giantHorsetail':
      geo = createWeedsJsHorsetailGeometry(variant);
      break;
    case 'wildCarrot':
      geo = createWeedsJsWildCarrotYarrowGeometry(0);
      break;
    case 'yarrow':
      geo = tintGeometry(createWeedsJsWildCarrotYarrowGeometry(1), '#F0CBD8', 0.38, 0.92, 0.9, 0.92);
      break;
    case 'chicory':
      geo = createWeedsJsChicoryBurnetGeometry(0);
      break;
    case 'mullein':
      geo = createWeedsJsFoxgloveMulleinGeometry(0);
      break;
    case 'sedge':
      geo = createWeedsJsVariegatedSedgeGeometry(variant);
      break;
    case 'wheat':
      geo = createWeedsJsHeritageWheatGeometry(0);
      break;
    case 'barley':
      geo = tintGeometry(createWeedsJsHeritageWheatGeometry(1), '#DFC66C', 0.42, 0.95, 0.88, 0.95);
      break;
    case 'oats':
      geo = tintGeometry(createWeedsJsHeritageWheatGeometry(0), '#C8B96A', 0.5, 1.05, 1.08, 1.05);
      break;
    case 'rye':
      geo = tintGeometry(createWeedsJsHeritageWheatGeometry(1), '#9FA660', 0.52, 0.9, 1.28, 0.9);
      break;

    // --- NEW DEDICATED 3D PROCEDURAL BUILDERS ---
    case 'boxHedge': {
      const b = new GeoBuilder();
      b.hedgeBlock(1.15, 0.82, 0.62, '#224A1B', '#386B2D', '#589444');
      geo = b.toGeometry();
      break;
    }
    case 'yewHedge': {
      const b = new GeoBuilder();
      b.hedgeBlock(1.18, 0.95, 0.64, '#132818', '#224426', '#366039', '#C83737');
      geo = b.toGeometry();
      break;
    }
    case 'hornbeamHedge': {
      const b = new GeoBuilder();
      b.hedgeBlock(1.15, 0.88, 0.58, '#4E4421', '#7A6B33', '#A8823A');
      geo = b.toGeometry();
      break;
    }
    case 'fiddlehead': {
      const b = new GeoBuilder();
      for (let i = 0; i < 6; i++) {
        const yaw = (i / 6) * Math.PI * 2 + 0.3;
        const r = 0.06 + (i % 2) * 0.05;
        const h = 0.24 + (i % 3) * 0.09;
        const ox = Math.cos(yaw) * r;
        const oz = Math.sin(yaw) * r;
        const tx = ox + Math.cos(yaw) * 0.06;
        const tz = oz + Math.sin(yaw) * 0.06;
        b.stem(ox, 0, oz, tx, h, tz, 0.015, 0.01, '#2E5924', '#68A43F');
        b.puff(tx + Math.cos(yaw) * 0.025, h + 0.02, tz + Math.sin(yaw) * 0.025, 0.042, 0.046, 0.036, '#87C44F', '#46782B');
      }
      geo = b.toGeometry();
      break;
    }
    case 'ostrichFern': {
      const b = new GeoBuilder();
      for (let i = 0; i < 11; i++) {
        const yaw = (i / 11) * Math.PI * 2 + variant * 0.25;
        const len = 0.72 + (i % 3) * 0.14;
        b.blade(Math.cos(yaw) * 0.04, 0, Math.sin(yaw) * 0.04, yaw, 0.38, len, 0.18, '#2C5C24', '#72B84A', 0.65, 5);
      }
      geo = b.toGeometry();
      break;
    }
    case 'royalFern': {
      const b = new GeoBuilder();
      for (let i = 0; i < 9; i++) {
        const yaw = (i / 9) * Math.PI * 2;
        const len = 0.8 + (i % 2) * 0.16;
        b.blade(Math.cos(yaw) * 0.05, 0, Math.sin(yaw) * 0.05, yaw, 0.32, len, 0.22, '#346128', '#79AD4B', 0.52, 5);
        if (i % 3 === 0) {
          const sx = Math.cos(yaw) * 0.26;
          const sz = Math.sin(yaw) * 0.26;
          b.stem(0, 0.02, 0, sx, 0.72, sz, 0.014, 0.008, '#4F7A33', '#B98C47');
          b.puff(sx, 0.76, sz, 0.045, 0.14, 0.045, '#CFA052', '#8F6A2E');
        }
      }
      geo = b.toGeometry();
      break;
    }
    case 'hartsTongue': {
      const b = new GeoBuilder();
      for (let i = 0; i < 8; i++) {
        const yaw = (i / 8) * Math.PI * 2 + 0.15;
        b.blade(Math.cos(yaw) * 0.03, 0, Math.sin(yaw) * 0.03, yaw, 0.52, 0.52 + (i % 2) * 0.12, 0.125, '#255220', '#4D943D', 0.82, 4);
      }
      geo = b.toGeometry();
      break;
    }
    case 'teasel': {
      const b = new GeoBuilder();
      for (let i = 0; i < 6; i++) {
        b.blade(0, 0, 0, (i / 6) * Math.PI * 2, 1.05, 0.34, 0.11, '#58663B', '#8E855B', 0.45, 3);
      }
      for (const [tx, tz, h] of [[0, 0, 0.92], [0.18, 0.08, 0.72], [-0.15, -0.1, 0.68]]) {
        b.stem(0, 0, 0, tx, h, tz, 0.018, 0.011, '#615B3E', '#8E7952');
        b.puff(tx, h + 0.05, tz, 0.05, 0.095, 0.05, '#B29668', '#6B5939');
        b.puff(tx, h + 0.06, tz, 0.054, 0.025, 0.054, '#B98AC7', '#8E619A');
      }
      geo = b.toGeometry();
      break;
    }
    case 'thistle': {
      const b = new GeoBuilder();
      for (let i = 0; i < 7; i++) {
        b.blade(0, 0, 0, (i / 7) * Math.PI * 2, 1.15, 0.36, 0.11, '#34582E', '#5D7D48', 0.35, 3);
      }
      for (const [tx, tz, h] of [[0, 0, 0.78], [0.14, -0.08, 0.62], [-0.12, 0.12, 0.56]]) {
        b.stem(0, 0, 0, tx, h, tz, 0.016, 0.01, '#416634', '#5A7B48');
        b.puff(tx, h + 0.02, tz, 0.048, 0.052, 0.048, '#54733D', '#374D28');
        b.bloom(tx, h + 0.065, tz, 8, 0.065, 0.025, '#A966C4', '#85429E', '#D9A8EA');
      }
      geo = b.toGeometry();
      break;
    }
    case 'dryStems': {
      const b = new GeoBuilder();
      for (let i = 0; i < 12; i++) {
        const yaw = (i / 12) * Math.PI * 2;
        const ox = Math.cos(yaw) * 0.12;
        const oz = Math.sin(yaw) * 0.12;
        const h = 0.42 + (i % 4) * 0.16;
        const tx = ox + Math.cos(yaw + 0.4) * 0.14;
        const tz = oz + Math.sin(yaw + 0.4) * 0.14;
        b.stem(ox, 0, oz, tx, h, tz, 0.01, 0.004, '#6A5B40', '#C4B184');
        if (i % 3 === 0) b.puff(tx, h + 0.01, tz, 0.026, 0.042, 0.026, '#D6C499', '#8A7652');
      }
      geo = b.toGeometry();
      break;
    }
    case 'pondweed': {
      const b = new GeoBuilder();
      for (let i = 0; i < 10; i++) {
        const yaw = (i / 10) * Math.PI * 2;
        b.blade(Math.cos(yaw) * 0.06, 0.01, Math.sin(yaw) * 0.06, yaw, 1.48, 0.48 + (i % 3) * 0.14, 0.09, '#2C5225', '#5B8F41', 0.18, 4);
      }
      geo = b.toGeometry();
      break;
    }
    case 'waterCrowfoot': {
      const b = new GeoBuilder();
      for (let i = 0; i < 10; i++) {
        const yaw = (i / 10) * Math.PI * 2;
        const r = 0.08 + (i % 3) * 0.1;
        b.blade(Math.cos(yaw) * r * 0.5, 0.01, Math.sin(yaw) * r * 0.5, yaw, 1.45, 0.24, 0.1, '#325E2C', '#5E9844', 0.1, 2);
        if (i % 2 === 0) {
          b.bloom(Math.cos(yaw) * r * 1.4, 0.045, Math.sin(yaw) * r * 1.4, 5, 0.062, 0.012, '#FAFBF6', '#F2F3EA', '#E9C94A', i);
        }
      }
      geo = b.toGeometry();
      break;
    }
    case 'rush': {
      const b = new GeoBuilder();
      for (let i = 0; i < 20; i++) {
        const yaw = (i / 20) * Math.PI * 2 + (i % 3) * 0.15;
        b.blade(Math.cos(yaw) * 0.08, 0, Math.sin(yaw) * 0.08, yaw, 0.22 + (i % 4) * 0.11, 0.72 + (i % 3) * 0.22, 0.028, '#2C4E24', '#639447', 0.42, 4);
      }
      geo = b.toGeometry();
      break;
    }
    case 'cattail': {
      const b = new GeoBuilder();
      for (let i = 0; i < 9; i++) {
        b.blade(0, 0, 0, (i / 9) * Math.PI * 2, 0.2, 0.85 + (i % 3) * 0.16, 0.055, '#345D29', '#679942', 0.32, 4);
      }
      for (const [tx, tz, h] of [[0, 0, 1.18], [0.13, 0.08, 1.02]]) {
        b.stem(0, 0, 0, tx, h + 0.18, tz, 0.018, 0.008, '#467032', '#6B8B42');
        b.puff(tx, h - 0.04, tz, 0.044, 0.16, 0.044, '#6A4428', '#3F2716');
      }
      geo = b.toGeometry();
      break;
    }
    case 'yellowIris': {
      const b = new GeoBuilder();
      for (let i = 0; i < 8; i++) {
        b.blade(0, 0, 0, (i / 8) * Math.PI * 2, 0.16 + (i % 2) * 0.08, 0.78 + (i % 3) * 0.12, 0.072, '#2C5C29', '#5E9844', 0.24, 4);
      }
      for (const [tx, tz, h] of [[0, 0, 0.88], [0.14, -0.06, 0.72]]) {
        b.stem(0, 0, 0, tx, h, tz, 0.018, 0.012, '#3C6E33', '#568B40');
        b.bloom(tx, h + 0.02, tz, 6, 0.11, -0.02, '#F7D236', '#D99E1C', '#7A4F10');
        b.bloom(tx, h + 0.05, tz, 3, 0.075, 0.065, '#FCE05A', '#F2C222', '#FCE05A', 0.5);
      }
      geo = b.toGeometry();
      break;
    }
    case 'reeds':
    case 'meadow':
    case 'painterly':
    case 'lawn':
    case 'hay': {
      const baseH = id === 'reeds' ? 1.12 : id === 'meadow' ? 0.65 : id === 'painterly' ? 0.56 : id === 'hay' ? 0.72 : 0.28;
      const bCol = id === 'hay' ? '#8A6F32' : id === 'reeds' ? '#416332' : '#2C5C25';
      const tCol = id === 'hay' ? '#E4C466' : id === 'reeds' ? '#A4B872' : id === 'painterly' ? '#90CB4E' : '#6AAE44';
      const b = new GeoBuilder();
      for (let i = 0; i < 16; i++) {
        const yaw = (i / 16) * Math.PI * 2;
        const r = 0.04 + (i % 3) * 0.06;
        b.blade(Math.cos(yaw) * r, 0, Math.sin(yaw) * r, yaw, 0.22 + (i % 3) * 0.12, baseH * (0.78 + (i % 4) * 0.12), id === 'painterly' ? 0.065 : 0.045, bCol, tCol, 0.45, 4);
      }
      if (id === 'reeds') {
        for (const [tx, tz, h] of [[0, 0, 1.28], [0.14, 0.09, 1.08]]) {
          b.stem(0, 0, 0, tx, h, tz, 0.014, 0.006, '#5D7A3C', '#9E9365');
          b.puff(tx, h + 0.04, tz, 0.055, 0.15, 0.055, '#D8CAA6', '#8F805E');
        }
      }
      geo = b.toGeometry();
      break;
    }

    // --- SUBMERGED LAGOON & REEF GARDEN ---
    case 'turtleGrass': {
      const b = new GeoBuilder();
      for (let i = 0; i < 18; i++) {
        const yaw = (i / 18) * Math.PI * 2;
        const r = (i % 3) * 0.06;
        b.blade(Math.cos(yaw) * r, 0, Math.sin(yaw) * r, yaw, 0.28, 0.56 + (i % 4) * 0.16, 0.055, '#1F5C3C', '#5CB870', 0.65, 5);
      }
      geo = b.toGeometry();
      break;
    }
    case 'seaFeather': {
      const b = new GeoBuilder();
      for (let s = 0; s < 3; s++) {
        const yaw = (s / 3) * Math.PI * 2;
        const tx = Math.cos(yaw) * 0.16;
        const tz = Math.sin(yaw) * 0.16;
        b.stem(0, 0, 0, tx, 0.68, tz, 0.016, 0.006, '#1E5B55', '#6FC9B8');
        for (let k = 1; k <= 5; k++) {
          const f = k / 5.6;
          const bx = tx * f;
          const by = 0.68 * f;
          const bz = tz * f;
          b.blade(bx, by, bz, yaw + Math.PI * 0.5, 1.05, 0.18 * (1.2 - f * 0.5), 0.042, '#2B8073', '#9AE4CE', 0.2, 2);
          b.blade(bx, by, bz, yaw - Math.PI * 0.5, 1.05, 0.18 * (1.2 - f * 0.5), 0.042, '#2B8073', '#9AE4CE', 0.2, 2);
        }
      }
      geo = b.toGeometry();
      break;
    }
    case 'scrollAlga': {
      const b = new GeoBuilder();
      for (let i = 0; i < 6; i++) {
        const yaw = (i / 6) * Math.PI * 2;
        b.blade(Math.cos(yaw) * 0.04, 0, Math.sin(yaw) * 0.04, yaw, 0.65, 0.36 + (i % 2) * 0.08, 0.24, '#6A5830', '#C9B16E', 0.55, 3);
      }
      geo = b.toGeometry();
      break;
    }
    case 'seaCactus': {
      const b = new GeoBuilder();
      for (let arm = 0; arm < 5; arm++) {
        const yaw = (arm / 5) * Math.PI * 2;
        let cx = Math.cos(yaw) * 0.05;
        let cy = 0.07;
        let cz = Math.sin(yaw) * 0.05;
        for (let seg = 0; seg < 4; seg++) {
          b.puff(cx, cy, cz, 0.068, 0.09, 0.028, '#6EC4A4', '#2C6F56');
          cx += Math.cos(yaw) * 0.04;
          cy += 0.125;
          cz += Math.sin(yaw) * 0.04;
        }
      }
      geo = b.toGeometry();
      break;
    }
    case 'redOgo':
    case 'blueFork':
    case 'coralWeed': {
      const cDark = id === 'blueFork' ? '#1E4680' : id === 'coralWeed' ? '#8C4D72' : '#781E2B';
      const cLight = id === 'blueFork' ? '#6CC0F5' : id === 'coralWeed' ? '#F09DC6' : '#E04B5E';
      const b = new GeoBuilder();
      for (let i = 0; i < 8; i++) {
        const yaw = (i / 8) * Math.PI * 2;
        const bx = Math.cos(yaw) * 0.12;
        const bz = Math.sin(yaw) * 0.12;
        const h = 0.32 + (i % 3) * 0.12;
        b.stem(0, 0, 0, bx, h * 0.65, bz, 0.015, 0.01, cDark, cLight);
        b.stem(bx, h * 0.65, bz, bx + Math.cos(yaw + 0.55) * 0.1, h, bz + Math.sin(yaw + 0.55) * 0.1, 0.01, 0.005, cLight, cLight);
        b.stem(bx, h * 0.65, bz, bx + Math.cos(yaw - 0.55) * 0.1, h * 0.96, bz + Math.sin(yaw - 0.55) * 0.1, 0.01, 0.005, cLight, cLight);
      }
      geo = b.toGeometry();
      break;
    }
    case 'reefRose': {
      const b = new GeoBuilder();
      b.bloom(0, 0.04, 0, 8, 0.24, 0.09, '#E26A7B', '#B84058', '#F7C2C7', 0);
      b.bloom(0, 0.09, 0, 7, 0.16, 0.11, '#F2929E', '#CC4C62', '#FCE1E4', 0.45);
      b.bloom(0, 0.14, 0, 5, 0.09, 0.08, '#F9C4CB', '#E26A7B', '#FFFFFF', 0.9);
      geo = b.toGeometry();
      break;
    }

    // --- LOW COVER, FIELD MARGINS, FARMYARD & BORDER FLOWERS ---
    case 'whiteClover': {
      const b = new GeoBuilder();
      for (let i = 0; i < 12; i++) {
        const yaw = (i / 12) * Math.PI * 2;
        const r = 0.08 + (i % 3) * 0.09;
        const lx = Math.cos(yaw) * r;
        const lz = Math.sin(yaw) * r;
        b.blade(lx, 0, lz, yaw, 1.3, 0.12, 0.08, '#2C6324', '#589C42', 0.15, 2);
        if (i % 3 === 0) {
          b.stem(lx, 0, lz, lx, 0.16, lz, 0.008, 0.006, '#3D7A30', '#5B9A40');
          b.puff(lx, 0.17, lz, 0.036, 0.032, 0.036, '#FAF9F4', '#D7E2CF');
        }
      }
      geo = b.toGeometry();
      break;
    }
    case 'daisy':
    case 'chamomile': {
      const b = new GeoBuilder();
      for (let i = 0; i < 8; i++) {
        b.blade(0, 0, 0, (i / 8) * Math.PI * 2, 1.05, 0.22, 0.06, '#2E6327', '#589640', 0.35, 2);
      }
      const n = id === 'chamomile' ? 6 : 4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = 0.06 + (i % 2) * 0.09;
        const h = id === 'chamomile' ? 0.28 + (i % 3) * 0.07 : 0.36 + (i % 2) * 0.1;
        b.stem(0, 0, 0, Math.cos(a) * r, h, Math.sin(a) * r, 0.009, 0.006, '#366E2D', '#589440');
        b.bloom(Math.cos(a) * r, h + 0.01, Math.sin(a) * r, id === 'chamomile' ? 7 : 10, id === 'chamomile' ? 0.055 : 0.082, 0.008, '#FAFBF6', '#ECECE2', '#EAB926', i);
      }
      geo = b.toGeometry();
      break;
    }
    case 'plantain': {
      const b = new GeoBuilder();
      for (let i = 0; i < 9; i++) {
        b.blade(0, 0, 0, (i / 9) * Math.PI * 2, 1.25, 0.28 + (i % 2) * 0.06, 0.12, '#2B5B26', '#558C42', 0.18, 3);
      }
      for (const [tx, tz, h] of [[0, 0, 0.44], [0.08, 0.05, 0.38], [-0.07, -0.04, 0.34]]) {
        b.stem(0, 0, 0, tx, h, tz, 0.009, 0.006, '#3E6E30', '#7D744E');
        b.puff(tx, h + 0.05, tz, 0.022, 0.09, 0.022, '#A89B6A', '#6A6141');
      }
      geo = b.toGeometry();
      break;
    }
    case 'dandelion': {
      const b = new GeoBuilder();
      for (let i = 0; i < 8; i++) {
        b.blade(0, 0, 0, (i / 8) * Math.PI * 2, 1.22, 0.26, 0.068, '#2C6327', '#5C9840', 0.2, 3);
      }
      for (const [tx, tz, h] of [[0, 0, 0.32], [0.1, 0.07, 0.26], [-0.09, -0.06, 0.28]]) {
        b.stem(0, 0, 0, tx, h, tz, 0.01, 0.007, '#417033', '#608F44');
        b.bloom(tx, h + 0.01, tz, 10, 0.068, 0.016, '#F9D636', '#E8AE1A', '#C98A12', h * 3);
      }
      geo = b.toGeometry();
      break;
    }
    case 'bugloss':
    case 'sage': {
      const isSage = id === 'sage';
      const b = new GeoBuilder();
      for (let i = 0; i < 7; i++) {
        b.blade(0, 0, 0, (i / 7) * Math.PI * 2, 1.0, 0.28, 0.078, isSage ? '#586E58' : '#33582B', isSage ? '#8FA38A' : '#588242', 0.35, 3);
      }
      for (const [tx, tz, h] of [[0, 0, 0.72], [0.14, 0.06, 0.58], [-0.12, -0.08, 0.62]]) {
        b.stem(0, 0, 0, tx, h, tz, 0.012, 0.007, isSage ? '#5E755B' : '#3E6B36', isSage ? '#7F967B' : '#507D42');
        for (let k = 0; k < 5; k++) {
          const f = 0.52 + (k / 5) * 0.48;
          b.puff(
            tx * f + (k % 2 ? 0.025 : -0.025),
            h * f,
            tz * f,
            0.036, 0.038, 0.036,
            isSage ? '#8E78CC' : '#3B6EE0',
            isSage ? '#5D4C91' : '#24449E'
          );
        }
      }
      geo = b.toGeometry();
      break;
    }
    case 'dock':
    case 'burdock': {
      const isBurdock = id === 'burdock';
      const b = new GeoBuilder();
      for (let i = 0; i < 7; i++) {
        b.blade(0, 0, 0, (i / 7) * Math.PI * 2, 0.92, isBurdock ? 0.62 : 0.48, isBurdock ? 0.38 : 0.2, '#2B4E23', isBurdock ? '#4E7D36' : '#5B873A', 0.45, 4);
      }
      for (const [tx, tz, h] of [[0, 0, isBurdock ? 0.95 : 0.88], [0.16, -0.06, 0.72]]) {
        b.stem(0, 0, 0, tx, h, tz, 0.02, 0.011, '#446830', isBurdock ? '#5B7C3E' : '#8F5832');
        if (isBurdock) {
          b.puff(tx, h + 0.02, tz, 0.062, 0.056, 0.062, '#A6468C', '#4B5E31');
          b.puff(tx + 0.08, h - 0.14, tz + 0.04, 0.046, 0.044, 0.046, '#9B3F82', '#4B5E31');
        } else {
          for (let k = 0; k < 5; k++) {
            const f = 0.55 + k * 0.1;
            b.puff(tx * f, h * f, tz * f, 0.042, 0.055, 0.042, '#A66A3B', '#6A3E20');
          }
        }
      }
      geo = b.toGeometry();
      break;
    }
    case 'poppy': {
      const b = new GeoBuilder();
      for (let i = 0; i < 6; i++) {
        b.blade(0, 0, 0, (i / 6) * Math.PI * 2, 0.95, 0.28, 0.08, '#2F5C26', '#568E40', 0.35, 2);
      }
      for (const [tx, tz, h] of [[0, 0, 0.58], [0.14, 0.08, 0.48], [-0.12, -0.07, 0.52]]) {
        b.stem(0, 0, 0, tx, h, tz, 0.01, 0.006, '#3C6E2E', '#5E9244');
        b.bloom(tx, h + 0.015, tz, 5, 0.115, 0.052, '#E53528', '#B81D18', '#1F1B18', h * 4);
      }
      geo = b.toGeometry();
      break;
    }
    case 'cornflower': {
      const b = new GeoBuilder();
      for (let i = 0; i < 8; i++) {
        b.blade(0, 0, 0, (i / 8) * Math.PI * 2, 0.65, 0.34, 0.04, '#34632C', '#5B8F48', 0.3, 2);
      }
      for (const [tx, tz, h] of [[0, 0, 0.56], [0.14, -0.07, 0.48], [-0.11, 0.1, 0.44]]) {
        b.stem(0, 0, 0, tx, h, tz, 0.009, 0.006, '#3C6E32', '#5A8D46');
        b.bloom(tx, h + 0.012, tz, 8, 0.075, 0.02, '#356AE6', '#2144A8', '#7FA9F5', h * 5);
      }
      geo = b.toGeometry();
      break;
    }
    case 'nettle': {
      const b = new GeoBuilder();
      for (const [ox, oz, h] of [[0, 0, 0.62], [0.12, 0.07, 0.48], [-0.1, -0.06, 0.54]]) {
        b.stem(ox, 0, oz, ox, h, oz, 0.014, 0.009, '#2A4E20', '#487A34');
        for (let k = 1; k <= 4; k++) {
          const ly = (k / 4.5) * h;
          const sc = 1.15 - k * 0.15;
          for (let j = 0; j < 2; j++) {
            b.blade(ox, ly, oz, k * 1.57 + j * Math.PI, 1.05, 0.18 * sc, 0.11 * sc, '#2B5221', '#53863C', 0.35, 2);
          }
        }
      }
      geo = b.toGeometry();
      break;
    }
    case 'hollyhock': {
      const b = new GeoBuilder();
      for (let i = 0; i < 6; i++) {
        b.blade(0, 0, 0, (i / 6) * Math.PI * 2, 1.05, 0.34, 0.16, '#2E5825', '#4E8238', 0.3, 2);
      }
      for (const [tx, tz, h] of [[0, 0, 1.28], [0.15, -0.08, 1.02]]) {
        b.stem(0, 0, 0, tx, h, tz, 0.022, 0.011, '#3C6A2E', '#5E8D42');
        for (let k = 0; k < 6; k++) {
          const fy = 0.4 + k * ((h - 0.42) / 5);
          const a = k * 2.1;
          b.bloom(tx + Math.cos(a) * 0.06, fy, tz + Math.sin(a) * 0.06, 6, 0.105, 0.032, '#E86C9B', '#B83666', '#F4C84E', a);
        }
      }
      geo = b.toGeometry();
      break;
    }

    // --- CROPS & VINES ---
    case 'maize': {
      const b = new GeoBuilder();
      for (const [ox, oz, h] of [[0, 0, 1.65], [0.22, 0.08, 1.48], [-0.18, -0.1, 1.54]]) {
        b.stem(ox, 0, oz, ox, h, oz, 0.032, 0.014, '#447228', '#78A842');
        for (let k = 1; k <= 6; k++) {
          b.blade(ox, k * (h / 7), oz, k * 2.2 + ox * 4, 0.85, 0.48, 0.095, '#3E6E28', '#7EB544', 0.65, 3);
        }
        b.puff(ox + 0.06, h * 0.48, oz, 0.052, 0.15, 0.052, '#EBC84A', '#B88F24');
        b.puff(ox, h + 0.08, oz, 0.045, 0.11, 0.045, '#DFCA6E', '#9B8942');
      }
      geo = b.toGeometry();
      break;
    }
    case 'rapeseed': {
      const b = new GeoBuilder();
      for (let i = 0; i < 6; i++) {
        b.blade(0, 0, 0, (i / 6) * Math.PI * 2, 0.9, 0.28, 0.09, '#3A6628', '#5D8F3B', 0.3, 2);
      }
      for (const [tx, tz, h] of [[0, 0, 0.88], [0.16, 0.09, 0.78], [-0.14, -0.07, 0.82]]) {
        b.stem(0, 0, 0, tx, h, tz, 0.014, 0.008, '#467432', '#6B993C');
        for (let k = 0; k < 5; k++) {
          const a = k * 1.25;
          b.bloom(tx + Math.cos(a) * 0.07, h - 0.1 + k * 0.035, tz + Math.sin(a) * 0.07, 4, 0.065, 0.012, '#F7DB34', '#E5B818', '#A68818', a);
        }
      }
      geo = b.toGeometry();
      break;
    }
    case 'sunflower': {
      const b = new GeoBuilder();
      for (const [ox, oz, h] of [[0, 0, 1.42], [0.22, -0.1, 1.18]]) {
        b.stem(ox, 0, oz, ox, h, oz, 0.028, 0.018, '#3B6626', '#588B38');
        for (let k = 1; k <= 4; k++) {
          b.blade(ox, k * (h / 5.5), oz, k * 2.4, 0.98, 0.36, 0.2, '#355E22', '#5A923A', 0.38, 2);
        }
        // Iconic bold sunflower disk tilted slightly outward
        b.bloom(ox, h + 0.02, oz + 0.05, 14, 0.24, 0.018, '#F7C924', '#E09B12', '#422B18', 0.2);
        b.puff(ox, h + 0.04, oz + 0.05, 0.095, 0.036, 0.095, '#4A311C', '#2E1E11');
      }
      geo = b.toGeometry();
      break;
    }
    case 'potato': {
      const b = new GeoBuilder();
      for (let i = 0; i < 14; i++) {
        const yaw = (i / 14) * Math.PI * 2;
        const r = 0.06 + (i % 3) * 0.09;
        b.blade(Math.cos(yaw) * r * 0.4, 0.02, Math.sin(yaw) * r * 0.4, yaw, 0.72, 0.32, 0.14, '#2A5422', '#568C3B', 0.55, 3);
        if (i % 4 === 0) b.bloom(Math.cos(yaw) * 0.18, 0.34, Math.sin(yaw) * 0.18, 5, 0.046, 0.012, '#F7F4FC', '#E3D4F0', '#EAB926', i);
      }
      geo = b.toGeometry();
      break;
    }
    case 'beet': {
      const b = new GeoBuilder();
      b.puff(0, 0.04, 0, 0.12, 0.085, 0.12, '#A8264C', '#68142E');
      for (let i = 0; i < 10; i++) {
        b.blade(0, 0.08, 0, (i / 10) * Math.PI * 2, 0.48 + (i % 2) * 0.18, 0.38, 0.17, '#9E2A48', '#4F8C38', 0.38, 3);
      }
      geo = b.toGeometry();
      break;
    }
    case 'flax': {
      const b = new GeoBuilder();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const r = 0.06 + (i % 3) * 0.07;
        const h = 0.52 + (i % 3) * 0.11;
        const tx = Math.cos(a) * (r + 0.06);
        const tz = Math.sin(a) * (r + 0.06);
        b.stem(Math.cos(a) * r, 0, Math.sin(a) * r, tx, h, tz, 0.008, 0.004, '#3E6E30', '#6A9A4E');
        b.bloom(tx, h + 0.01, tz, 5, 0.056, 0.015, '#89B4F2', '#5A85D6', '#F4F6FA', i);
      }
      geo = b.toGeometry();
      break;
    }
    case 'buckwheat': {
      const b = new GeoBuilder();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const r = 0.08 + (i % 2) * 0.08;
        const h = 0.44 + (i % 3) * 0.09;
        b.stem(0, 0, 0, Math.cos(a) * r, h, Math.sin(a) * r, 0.012, 0.007, '#A63A48', '#C45A62');
        b.blade(Math.cos(a) * r * 0.5, h * 0.48, Math.sin(a) * r * 0.5, a, 0.9, 0.22, 0.14, '#3B6E2E', '#649844', 0.25, 2);
        b.bloom(Math.cos(a) * r, h + 0.015, Math.sin(a) * r, 6, 0.068, 0.01, '#FAF0F2', '#F0CFD6', '#D46E82', a);
      }
      geo = b.toGeometry();
      break;
    }
    case 'vineyard': {
      const b = new GeoBuilder();
      // Wooden trellis stake + crossbar
      b.stem(0, 0, 0, 0, 1.25, 0, 0.045, 0.038, '#543A24', '#755336');
      b.stem(-0.55, 0.92, 0, 0.55, 0.92, 0, 0.025, 0.025, '#5E4229', '#755336');
      // Woody climbing grapevine trunk & leafy draping foliage
      b.stem(0.06, 0, 0.04, 0.02, 0.95, 0.02, 0.032, 0.02, '#4E3522', '#68482F');
      for (let i = 0; i < 16; i++) {
        const x = (i / 15 - 0.5) * 1.05;
        const y = 0.86 + Math.sin(i * 1.7) * 0.16;
        b.blade(x, y, (i % 2 ? 0.08 : -0.08), i * 1.9, 1.1, 0.24, 0.19, '#335E24', '#669B42', 0.45, 2);
      }
      // Hanging purple grape clusters
      for (const gx of [-0.34, -0.08, 0.22, 0.42]) {
        b.puff(gx, 0.72, 0.08, 0.065, 0.095, 0.065, '#68307E', '#3A184A');
      }
      geo = b.toGeometry();
      break;
    }

    // --- WALL CLIMBERS & MASONRY JOINTS (standalone scatter sprigs) ---
    case 'ivy':
    case 'bostonIvy':
    case 'virginiaCreeper':
    case 'honeysuckle':
    case 'clematis':
    case 'houseVine':
    case 'climbingRose': {
      const leafDark =
        id === 'bostonIvy' ? '#6E261C' : id === 'virginiaCreeper' ? '#7D2220' : id === 'climbingRose' ? '#244A22' : '#285220';
      const leafLight =
        id === 'bostonIvy' ? '#D65B2B' : id === 'virginiaCreeper' ? '#E04238' : id === 'houseVine' ? '#6CA844' : id === 'honeysuckle' ? '#5E8E46' : '#4E8A38';
      const bloomHex =
        id === 'climbingRose' ? '#E04870' : id === 'clematis' ? '#8B5CC7' : id === 'honeysuckle' ? '#F7E286' : null;
      const b = new GeoBuilder();
      b.stem(0, 0, 0, 0.04, 0.92, 0.02, 0.022, 0.012, '#4E3824', '#6A5236');
      for (let k = 0; k < 14; k++) {
        const y = 0.08 + k * 0.062;
        const yaw = k * 2.25;
        b.blade(0, y, 0, yaw, 0.95, 0.24, 0.16, leafDark, leafLight, 0.45, 2);
        if (bloomHex && k % 3 === 1) {
          const bx = Math.sin(yaw) * 0.16;
          const bz = Math.cos(yaw) * 0.16;
          b.bloom(bx, y + 0.04, bz, id === 'climbingRose' ? 7 : 6, 0.095, 0.036, bloomHex, id === 'climbingRose' ? '#A62244' : bloomHex, '#F2D65E', yaw);
        } else if ((id === 'virginiaCreeper' || id === 'bostonIvy') && k % 4 === 2) {
          b.puff(Math.sin(yaw) * 0.12, y - 0.02, Math.cos(yaw) * 0.12, 0.036, 0.036, 0.036, '#36446E', '#1D2540');
        }
      }
      geo = b.toGeometry();
      break;
    }
    case 'stonecrop': {
      const b = new GeoBuilder();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = (i % 2) * 0.09;
        const rx = Math.cos(a) * r;
        const rz = Math.sin(a) * r;
        b.puff(rx, 0.03, rz, 0.062, 0.035, 0.062, '#7EA058', '#4E6B38');
        if (i % 2 === 0) b.bloom(rx, 0.075, rz, 5, 0.045, 0.012, '#F7D638', '#D9AE1C', '#8C6A12', a);
      }
      geo = b.toGeometry();
      break;
    }
    case 'wallFern': {
      const b = new GeoBuilder();
      for (let i = 0; i < 7; i++) {
        const yaw = -1.1 + (i / 6) * 2.2;
        b.blade(0, 0.02, 0, yaw, 0.85, 0.34 + (i % 2) * 0.08, 0.09, '#2A5824', '#5C9840', 0.55, 3);
      }
      geo = b.toGeometry();
      break;
    }
    default: {
      geo = createWeedsJsMeadowWildflowerGeometry(0);
      break;
    }
  }

  geoCache.set(cacheKey, geo);
  return geo;
}

/** Shared ultra-matte vertex-colored botanical material for expanded flora scatter items */
let sharedExpandedFloraMat: THREE.MeshStandardMaterial | null = null;
export function getSharedExpandedFloraMaterial(): THREE.MeshStandardMaterial {
  if (!sharedExpandedFloraMat) {
    sharedExpandedFloraMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.14,
      side: THREE.DoubleSide,
    });
  }
  return sharedExpandedFloraMat;
}

/** Keep unused import tidy in case caller inspects blue fescue preset */
export const _unusedWeedsRef = createWeedsJsBlueFescueGeometry;
