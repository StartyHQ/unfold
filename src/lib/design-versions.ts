import { COLOR_SCHEMES, recolorHtml } from './color-schemes.js';
import { designImageUrls } from './design-image.ts';
import {
  completeDesignReply,
  designImagePlacements,
  htmlDesignOf,
  isDesignImageReply,
} from './design-studio.ts';
import type { ChatFile } from './chat-files.ts';
import type { DesignImageEdit } from './static-design-document.ts';

export type SchemeRevision = {
  id: number;
  anchor: number;
  base: string;
  scheme: string;
  fixesCss: string;
  fonts?: boolean;
};

type DesignMessage = {
  role: string;
  content: string;
  files?: ChatFile[];
  stopped?: boolean;
  failed?: boolean;
};

type DesignVersion = {
  id: string;
  anchor: number;
  label?: string;
  html: string;
  viewport: 'desktop' | 'mobile';
  images: ReadonlySet<string>;
  edits: readonly DesignImageEdit[];
};

// Generated replies, image-only revisions and manual palettes all feed the
// same version picker and latest-artboard projection.
export function designVersions(
  messages: readonly DesignMessage[],
  recipes: readonly SchemeRevision[],
  unfinished = false
) {
  let viewport: DesignVersion['viewport'] = 'desktop';
  const images = new Set<string>();
  const versions: DesignVersion[] = [];
  const byId = new Map<string, DesignVersion>();
  const byAnchor = new Map<number, SchemeRevision[]>();
  for (const recipe of recipes) {
    const siblings = byAnchor.get(recipe.anchor) ?? [];
    siblings.push(recipe);
    byAnchor.set(recipe.anchor, siblings);
  }
  function add(version: DesignVersion) {
    versions.push(version);
    byId.set(version.id, version);
  }
  for (const [anchor, message] of messages.entries()) {
    if (message.role === 'user') {
      if (message.content.startsWith('Target viewport: mobile.'))
        viewport = 'mobile';
      if (message.content.startsWith('Target viewport: desktop.'))
        viewport = 'desktop';
    }
    if (
      !completeDesignReply(message) ||
      (unfinished && anchor === messages.length - 1)
    )
      continue;
    const newImages = new Set(designImageUrls(message.files));
    for (const url of newImages) images.add(url);
    const previous = versions.at(-1);
    const identity = { id: String(anchor), anchor, images: new Set(images) };
    if (isDesignImageReply(message.content) && previous) {
      add({
        ...previous,
        ...identity,
        label: undefined,
        edits: [
          ...previous.edits,
          {
            placements: designImagePlacements(message.content),
            newImages,
          },
        ],
      });
    } else {
      const html = htmlDesignOf(message.content);
      if (html) add({ ...identity, html, viewport, edits: [] });
    }
    if (versions.at(-1)?.id !== identity.id) continue;
    for (const recipe of byAnchor.get(anchor) ?? []) {
      const base = byId.get(recipe.base);
      const scheme = COLOR_SCHEMES.find(({ id }) => id === recipe.scheme);
      if (!base || !scheme) continue;
      add({
        ...base,
        anchor,
        id: `scheme-${recipe.id}`,
        label: `Theme: ${scheme.name}${recipe.fonts ? ' + fonts' : ''}`,
        html: recolorHtml(base.html, scheme, undefined, {
          fixesCss: recipe.fixesCss,
          fonts: recipe.fonts ?? false,
        }),
      });
    }
  }
  return versions;
}

export function designCover(version: DesignVersion) {
  const { html, viewport, images, edits } = version;
  return {
    html,
    viewport,
    images: [...images].filter(
      (url) =>
        html.includes(url) ||
        html.includes(url.replaceAll('&', '&amp;')) ||
        edits.some(({ placements }) =>
          placements.some((item) => item.url === url)
        )
    ),
    edits: edits.map(({ placements, newImages }) => ({
      placements,
      images: [...newImages],
    })),
  };
}
