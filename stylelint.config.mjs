// Workspace Design System: no hard-coded colours, numeric z-index or !important in CSS.
// src/ds holds the token values themselves, so it is not checked.
const config = {
  ignoreFiles: ["src/ds/**"],
  rules: {
    'color-no-hex': [true, { message: 'Hex colors are not allowed. Use a color token: var(--wds-color-…) (see @pongpakbn/tokens).' }],
    'function-disallowed-list': [
      ['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'color-mix'],
      { message: 'Color functions with literal values are not allowed. Use a color token: var(--wds-color-…).' },
    ],
    'color-named': ['never', { message: 'Named colors are not allowed. Use a color token: var(--wds-color-…).' }],
    'declaration-no-important': [true, { message: '!important is not allowed: it defeats the @layer order the design tokens depend on. Fix the specificity instead.' }],
    'declaration-property-value-disallowed-list': [
      {
        'z-index': ['/^-?\\d+$/'],
      },
      { message: 'Use a design token instead of a hard-coded value (z-index: var(--wds-layer-…)).' },
    ],
  },
};

export default config;
