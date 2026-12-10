import { RESTORE_ID, recolorHtml, schemeFromId } from './color-schemes.js';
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
  surfaces?: boolean;
  manualHtml?: string | null;
  manualSummary?: string | null;
  manualImages?: ManualImageAsset[] | null;
};

export type ManualImageAsset = string | { url: string; fileId: string };

export function manualImageUrls(items?: readonly ManualImageAsset[] | null) {
  return (
    items?.map((item) => (typeof item === 'string' ? item : item.url)) ?? []
  );
}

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
  theme?: { scheme: string; fonts: boolean; surfaces: boolean };
  /** A copy of an older version, made with "Restore this version". */
  restored?: boolean;
  manual?: boolean;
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
        restored: undefined,
        manual: undefined,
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
      if (base && recipe.scheme === 'manual-edit' && recipe.manualHtml) {
        const references = manualImageUrls(recipe.manualImages);
        for (const url of references) images.add(url);
        add({
          ...base,
          anchor,
          id: `edit-${recipe.id}`,
          label: `Edited: ${recipe.manualSummary}`,
          html: recipe.manualHtml,
          images: new Set([...base.images, ...references]),
          edits: [],
          manual: true,
          restored: undefined,
        });
        continue;
      }
      if (base && recipe.scheme === RESTORE_ID) {
        // Same page and same theme as the old version, now the newest one.
        add({
          ...base,
          anchor,
          id: `scheme-${recipe.id}`,
          label: `Restored Version ${versions.indexOf(base) + 1}`,
          restored: true,
          manual: undefined,
        });
        continue;
      }
      const scheme = schemeFromId(recipe.scheme);
      if (!base || !scheme) continue;
      const theme = {
        scheme: scheme.id,
        fonts: recipe.fonts ?? false,
        surfaces: recipe.surfaces ?? false,
      };
      add({
        ...base,
        anchor,
        id: `scheme-${recipe.id}`,
        label: `Theme: ${scheme.name}${theme.fonts ? ' + fonts' : ''}${theme.surfaces ? ' + shapes' : ''}`,
        theme,
        manual: undefined,
        html: recolorHtml(base.html, scheme, undefined, {
          ...theme,
          fixesCss: recipe.fixesCss,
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
