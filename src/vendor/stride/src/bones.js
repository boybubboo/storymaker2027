// Use unambiguous anatomical names only. Never silently animate an extra
// accessory skeleton when several rigs live in one GLTF scene.
const sides = ['Left', 'Right']
const core = ['Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot']
const required = ['Hips', 'Spine', 'Head', ...sides.flatMap((s) => core.map((k) => s + k))]
const names = {
  Hips: ['hips', 'pelvis', 'hip'],
  Spine: ['spine', 'spine0', 'spine01', 'lowerback'],
  Spine1: ['spine1', 'spine02', 'chest', 'midspine'],
  Spine2: ['spine2', 'spine03', 'upperchest', 'upperback'],
  Neck: ['neck', 'neck01'],
  Head: ['head', 'head01'],
}
const limbs = {
  Shoulder: ['shoulder', 'clavicle', 'collar'],
  Arm: ['arm', 'upperarm', 'uparm'],
  ForeArm: ['forearm', 'lowerarm', 'elbow'],
  Hand: ['hand', 'wrist'],
  UpLeg: ['upleg', 'upperleg', 'thigh'],
  Leg: ['leg', 'lowerleg', 'shin', 'calf', 'knee'],
  Foot: ['foot', 'ankle'],
  ToeBase: ['toebase', 'toes', 'toe', 'ball'],
}
for (const side of sides) {
  const full = side.toLowerCase(),
    short = full[0]
  for (const [key, list] of Object.entries(limbs))
    names[side + key] = list.flatMap((name) => [
      full + name,
      short + name,
      name + full,
      name + short,
    ])
}
const normalize = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/^(?:armature)?(?:mixamorig\d*|jbip|bip0*1|def|armature)/, '')
    .replace(/^c(hips|pelvis|spine\d*|head|neck|chest|upperchest)$/, '$1')
const below = (child, ancestor) => {
  for (let p = child.parent; p; p = p.parent) if (p === ancestor) return true
  return false
}
function collect(scene) {
  const out = []
  scene.traverse((b) => {
    if (b.isBone) out.push(b)
  })
  return out
}
export function resolveBones(model, { bones = {} } = {}) {
  const scene = model?.scene ?? model
  if (!scene?.isObject3D) throw new TypeError('Pass a GLTF result or a Three.js character root.')
  if (bones == null || typeof bones !== 'object' || Array.isArray(bones))
    throw new TypeError('Use a map from Stride bone names to your bone objects or exact names.')
  const list = collect(scene),
    nodes = {},
    errors = [],
    missing = [],
    ambiguous = [],
    warnings = []
  const aliases = list.map((b) => normalize(b.name))
  // One-based rigs (including the humanoids in Patch's asset library)
  // use Pelvis → Spine1 → Spine2 → Chest instead of Spine → Spine1 →
  // Spine2. Only switch conventions for a single, ordered chain. Two
  // skeletons, or a chest on another branch, still need explicit roles.
  const spineNodes = (role) => list.filter((_, i) => aliases[i] === role)
  const lower = spineNodes('spine1')
  const upper = spineNodes('spine2')
  const chest = spineNodes('chest')
  const numbered =
    !aliases.some((name) => names.Spine.includes(name)) &&
    lower.length === 1 &&
    upper.length === 1 &&
    chest.length <= 1 &&
    below(upper[0], lower[0]) &&
    (!chest.length || below(chest[0], upper[0]))
  // Some auto-riggers number the back downwards from the shoulders.
  // Derive the order from ancestry, only for a unique continuous family.
  const trunkLabels = ['spine', 'spine01', 'spine02']
  const zeroPadded = trunkLabels.flatMap(spineNodes)
  const singleFamily =
    zeroPadded.length === 3 &&
    trunkLabels.every((key) => spineNodes(key).length === 1) &&
    !aliases.some(
      (name) =>
        !trunkLabels.includes(name) &&
        [names.Spine, names.Spine1, names.Spine2].some((group) => group.includes(name)),
    )
  if (singleFamily) zeroPadded.sort((a, b) => (below(a, b) ? 1 : below(b, a) ? -1 : 0))
  const serial =
    singleFamily && below(zeroPadded[1], zeroPadded[0]) && below(zeroPadded[2], zeroPadded[1])
  const roles = serial
    ? {
        ...names,
        ...Object.fromEntries(
          zeroPadded.map((bone, i) => ['Spine' + (i || ''), [normalize(bone.name)]]),
        ),
      }
    : numbered
      ? {
          ...names,
          Spine: ['spine1'],
          Spine1: ['spine2'],
          Spine2: ['chest', 'spine3', 'upperchest'],
        }
      : names
  const used = new Map()
  for (const key of Object.keys(bones))
    if (!Object.hasOwn(names, key)) errors.push('Unknown bone role ' + key + '.')
  for (const [key, keys] of Object.entries(roles)) {
    const explicit = Object.hasOwn(bones, key)
    const target = bones[key]
    const found = list.filter((bone, i) =>
      explicit ? target === bone || target === bone.name : keys.includes(aliases[i]),
    )
    if (found.length > 1) {
      ambiguous.push(key)
      errors.push('Several bones match ' + key + '. Select one with bones.' + key + '.')
    } else if (!found.length) {
      if (required.includes(key)) missing.push(key)
      else if (explicit && target != null) errors.push('Missing explicit mapping for ' + key + '.')
    } else {
      const b = (nodes[key] = found[0])
      if (used.has(b)) errors.push(key + ' and ' + used.get(b) + ' refer to the same bone.')
      used.set(b, key)
    }
  }
  if (missing.length) errors.push('Missing required bones — ' + missing.join(', ') + '.')
  const chain = (keys) => {
    let parent
    for (const key of keys)
      if (nodes[key]) {
        if (parent && !below(nodes[key], nodes[parent]))
          errors.push(key + ' must descend from ' + parent + '.')
        parent = key
      }
  }
  const trunk = ['Hips', 'Spine', 'Spine1', 'Spine2']
  chain([...trunk, 'Neck', 'Head'])
  for (const s of sides) {
    chain([...trunk, s + 'Shoulder', s + 'Arm', s + 'ForeArm', s + 'Hand'])
    chain(['Hips', s + 'UpLeg', s + 'Leg', s + 'Foot', s + 'ToeBase'])
    if (!nodes[s + 'ToeBase'])
      warnings.push(s + ' toe is missing. The foot will move as one piece.')
    if (!nodes[s + 'Shoulder'])
      warnings.push(s + ' collar is missing. Its rotation will pass to the arm.')
  }
  const parents = new Set()
  for (const n of Object.values(nodes))
    for (let b = n; b; b = b.parent) {
      parents.add(b)
      if (b === scene) break
    }
  for (const b of parents) {
    const { x, y, z } = b.scale
    if (!(
      Number.isFinite(x + y + z) &&
      Math.min(x, y, z) > 0 &&
      Math.max(x, y, z) / Math.min(x, y, z) < 1.0001
    ))
      errors.push(
        (b.name || 'Root') + ' needs a positive uniform scale. Apply the scale in the source file.',
      )
  }
  const contained = new Set(list)
  scene.traverse((mesh) => {
    if (mesh.isSkinnedMesh && mesh.skeleton?.bones.some((b) => !contained.has(b)))
      errors.push('Include the entire skeleton and every skinned mesh under the same root.')
  })
  const unique = [...new Set(errors)]
  const report = {
    valid: !unique.length,
    errors: unique,
    warnings,
    missing,
    ambiguous,
    boneCount: list.length,
    bones: Object.fromEntries(Object.entries(nodes).map(([key, b]) => [key, b.name])),
  }
  return {
    scene,
    report,
    resolveCopy(copy) {
      const ordered = collect(copy)
      return Object.fromEntries(
        Object.entries(nodes).map(([key, b]) => [key, ordered[list.indexOf(b)]]),
      )
    },
  }
}
export function inspectHumanoid(model, options) {
  return resolveBones(model, options).report
}
