// Height is in centimetres. All other controls are signed and continuous
// from -1 to +1. The values describe the motion, with no links between
// a character's build and their manner of walking.
// These are art-direction controls. Changing presentation leaves the
// body, stature, energy, timing and perceived weight in the artist's hands.
export const variations = [
  ['presentation', 'Presentation', 'Feminine', 'Masculine'],
  ['footwork', 'Footwork', 'Clunky', 'Light-footed'],
  ['confidence', 'Confidence', 'Guarded', 'Confident'],
  ['energy', 'Energy', 'Laid-back', 'Driven'],
  ['fluidity', 'Flow', 'Stiff', 'Fluid'],
  ['swagger', 'Attitude', 'Understated', 'Swaggering'],
  ['walkRoll', 'Walking roll', 'Level', 'Rolling'],
  ['carrySide', 'Guarded arm', 'Left arm', 'Right arm'],
  ['walkDrive', 'Walk timing', 'Lingering', 'Purposeful'],
  ['restWeight', 'Resting weight', 'Left leg', 'Right leg'],
]
export const groups = [
  ['Style', variations],
  [
    'Build',
    [
      ['height', 'Height', '145 cm', '207 cm'],
      ['build', 'Build', 'Slender', 'Stocky'],
      ['proportions', 'Proportions', 'Fuller hips', 'Broader shoulders'],
      ['shoulders', 'Shoulders', 'Narrow', 'Broad'],
      ['torso', 'Torso depth', 'Shallow', 'Deep'],
      ['waist', 'Waist', 'Tapered', 'Full'],
      ['hips', 'Hips', 'Narrow', 'Wide'],
    ],
  ],
  [
    'Steps',
    [
      ['weight', 'Weight', 'Light', 'Heavy'],
      ['footfall', 'Footfall', 'Flat-footed', 'Springy'],
      ['cadence', 'Cadence', 'Unhurried', 'Quick'],
      ['stride', 'Stride', 'Short', 'Long'],
      ['pace', 'Run speed', 'Slower', 'Faster'],
      ['stance', 'Foot spacing', 'Close', 'Wide'],
      ['bounce', 'Vertical motion', 'Level', 'Bouncy'],
    ],
  ],
  [
    'Torso',
    [
      ['sway', 'Hip sway', 'Restrained', 'Loose'],
      ['twist', 'Shoulder rotation', 'Quiet', 'Expressive'],
      ['posture', 'Posture', 'Upright', 'Forward'],
      ['lean', 'Running lean', 'Upright', 'Forward'],
      ['relax', 'Arm looseness', 'Firm', 'Loose'],
      ['swing', 'Arm swing', 'Small', 'Large'],
      ['elbow', 'Elbow bend', 'Relaxed', 'Bent'],
      ['carriage', 'Arm spacing', 'Close', 'Open'],
    ],
  ],
  [
    'React',
    [
      ['bank', 'Turn lean', 'Subtle', 'Deep'],
      ['response', 'Change of pace', 'Gradual', 'Quick'],
      ['expression', 'Breath & gaze', 'Quiet', 'Lively'],
    ],
  ],
]
export const controls = Object.freeze(
  groups
    .flatMap((g) => g[1])
    .map(([key, label, low, high]) =>
      Object.freeze({
        key,
        label,
        low,
        high,
        min: key === 'height' ? 145 : -1,
        max: key === 'height' ? 207 : 1,
        initial: key === 'height' ? 175 : 0,
      }),
    ),
)
export const defaultStyle = Object.freeze(
  Object.fromEntries(controls.map((c) => [c.key, c.initial])),
)
export function normalizeStyle(values, base = defaultStyle) {
  if (!values || typeof values !== 'object' || Array.isArray(values))
    throw new TypeError('Expected a Stride tuning object.')
  const out = {}
  for (const c of controls) {
    const value = values[c.key] === undefined ? base[c.key] : values[c.key]
    if (typeof value !== 'number' || !Number.isFinite(value))
      throw new TypeError('Invalid value for ' + c.label + '.')
    out[c.key] = Math.min(c.max, Math.max(c.min, value))
  }
  return Object.freeze(out)
}

// A fine adjustment always has room to reach either extreme. Leave its
// stored value alone so sweeping a modifier back to neutral is lossless.
function blend(trim, bias) {
  const mag = Math.abs(bias)
  const shift = mag < 0.78 ? bias : Math.sign(bias) * (0.78 + 0.2 * Math.tanh((mag - 0.78) / 0.2))
  return trim + (1 - Math.abs(trim)) * shift
}
const added = new Set(['proportions', ...variations.map((v) => v[0])])
const v3 = controls.filter((c) => !['relax', 'pace', 'lean'].includes(c.key))
const original = v3.filter((c) => !added.has(c.key))
export function resolveStyle(settings) {
  const s = normalizeStyle(settings)
  const {
    presentation: p,
    footwork: f,
    confidence: c,
    energy: e,
    fluidity: l,
    swagger: w,
    proportions: b,
  } = s
  if (!(p || f || c || e || l || w || b)) return s
  return Object.freeze({
    ...s,
    shoulders: blend(s.shoulders, 0.84 * b),
    hips: blend(s.hips, -0.84 * b),
    torso: blend(s.torso, 0.24 * b),
    waist: blend(s.waist, 0.37 * b),
    weight: blend(s.weight, -0.67 * f),
    footfall: blend(s.footfall, 0.91 * f + 0.1 * e),
    cadence: blend(s.cadence, 0.72 * e + 0.23 * f),
    stride: blend(s.stride, 0.53 * e + 0.22 * c - 0.08 * w),
    stance: blend(s.stance, 0.72 * p - 0.22 * f + 0.12 * c + 0.15 * w),
    bounce: blend(s.bounce, 0.3 * f + 0.17 * e + 0.19 * l + 0.2 * w),
    sway: blend(s.sway, -0.84 * p + 0.16 * l + 0.33 * w),
    twist: blend(s.twist, 0.39 * p + 0.33 * l + 0.48 * w),
    posture: blend(s.posture, 0.16 * p - 0.48 * c + 0.23 * e - 0.09 * w),
    swing: blend(s.swing, 0.1 * p + 0.49 * e + 0.19 * c + 0.13 * l + 0.12 * w),
    elbow: blend(s.elbow, 0.11 * p + 0.3 * e - 0.18 * c - 0.1 * l),
    carriage: blend(s.carriage, 0.74 * p + 0.21 * c + 0.16 * w),
    bank: blend(s.bank, 0.35 * l + 0.29 * e + 0.19 * w),
    response: blend(s.response, 0.61 * e + 0.27 * f + 0.13 * c),
    expression: blend(s.expression, 0.52 * l + 0.18 * e + 0.18 * w),
  })
}
// Read older styles without assigning meaning to their unknown fields.
// A version 2 style has the six original performance controls.
const v2 = v3.filter((c) => !['walkRoll', 'carrySide', 'walkDrive', 'restWeight'].includes(c.key))
export function readStyle(text) {
  const d = JSON.parse(text)
  const schema = d?.version === 1 ? original : d?.version === 2 ? v2 : d?.version === 3 ? v3 : d?.version === 4 ? controls : null
  if (
    d?.format !== 'stride-style' ||
    !schema ||
    !d.controls ||
    !schema.every((c) => Object.hasOwn(d.controls, c.key))
  )
    throw new Error('Choose a complete Stride style JSON file.')
  return normalizeStyle(Object.fromEntries(schema.map((c) => [c.key, d.controls[c.key]])))
}
export function writeStyle(style) {
  return (
    JSON.stringify(
      { format: 'stride-style', version: 4, controls: normalizeStyle(style) },
      null,
      2,
    ) + '\n'
  )
}
