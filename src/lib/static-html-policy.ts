// An AI reply is untrusted. Parse it inertly and rebuild only presentational
// markup. The only img we emit uses decoded bytes from an approved tool file.
export const staticTags = new Set(
  'a abbr article aside b blockquote br button caption cite code dd details div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hr i kbd li main mark meter nav ol p pre progress s samp section small span strong sub summary sup table tbody td th thead time tr u ul'.split(
    ' '
  )
);
export const attributes = new Set(
  'class colspan datetime dir id lang max min open role rowspan scope style tabindex title value'.split(
    ' '
  )
);
export const discard = new Set([
  'audio',
  'canvas',
  'embed',
  'iframe',
  'math',
  'noscript',
  'object',
  'script',
  'template',
  'video',
]);
export const svgNamespace = 'http://www.w3.org/2000/svg';
export const staticSvg = new Set(
  'svg g defs symbol use path circle rect ellipse line polyline polygon text tspan title desc linearGradient radialGradient stop clipPath mask pattern filter feFlood feGaussianBlur feOffset feComposite feColorMatrix feMerge feMergeNode feDiffuseLighting feSpecularLighting feDistantLight fePointLight feSpotLight'.split(
    ' '
  )
);
export const svgAttributes = new Set(
  'viewBox preserveAspectRatio width height x y x1 y1 x2 y2 cx cy r rx ry fx fy fr d points transform gradientTransform gradientUnits spreadMethod offset fill fill-opacity fill-rule stroke stroke-opacity stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset stop-color stop-opacity color clip-path clip-rule clipPathUnits mask maskUnits maskContentUnits opacity display visibility vector-effect text-anchor dominant-baseline dx dy patternUnits patternContentUnits patternTransform filter filterUnits primitiveUnits in in2 result stdDeviation operator type values flood-color flood-opacity lighting-color surfaceScale diffuseConstant specularConstant specularExponent azimuth elevation z'.split(
    ' '
  )
);
