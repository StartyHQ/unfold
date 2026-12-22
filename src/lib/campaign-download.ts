import { platformSize, type IdeaKit, type Platform } from './campaign-ideas';
import { downloadDesignFile } from './design-export';
import { snapshotPagesPdf } from './design-export-files';

function imageFrom(blob: Blob) {
  return createImageBitmap(blob);
}

const jpeg = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('Could not export the slide')),
      'image/jpeg',
      0.94
    )
  );

async function file(url: string) {
  const result = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!result.ok) throw new Error('Could not download media');
  return result.blob();
}

const inkFor = (hex: string) => {
  const parts = hex.match(/[\da-f]{2}/gi) ?? [];
  const light = parts.reduce((total, value, i) => {
    const c = parseInt(value, 16) / 255;
    return (
      total +
      ([0.2126, 0.7152, 0.0722][i] ?? 0) *
        (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    );
  }, 0);
  return light > 0.179 ? 'black' : 'white';
};

async function slidesFor(cover: Blob, kit: IdeaKit, lines: string[]) {
  const size = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const drawing = canvas.getContext('2d');
  if (!drawing) throw new Error('No image canvas');
  const context = drawing;
  const artwork = await imageFrom(cover);
  const logo = kit.logoUrl
    ? await file(kit.logoUrl)
        .then(imageFrom)
        .catch(() => null)
    : null;
  const background = kit.colors[0] ?? 'white';
  const ink = inkFor(background);
  const font = (kit.fonts.split(',')[0] ?? '')
    .replace(/[^ \p{L}\p{N}-]/gu, '')
    .trim();
  const family = font ? `"${font}", sans-serif` : 'sans-serif';
  const sizeOnCover = Math.min(artwork.width, artwork.height);
  context.drawImage(
    artwork,
    (artwork.width - sizeOnCover) / 2,
    (artwork.height - sizeOnCover) / 2,
    sizeOnCover,
    sizeOnCover,
    0,
    0,
    size,
    size
  );
  function imprint(y: number) {
    if (!logo) return;
    const scale = Math.min(172 / logo.width, 70 / logo.height);
    context.fillStyle = 'white';
    context.fillRect(
      72,
      y - 12,
      24 + logo.width * scale,
      24 + logo.height * scale
    );
    context.drawImage(logo, 84, y, logo.width * scale, logo.height * scale);
  }
  imprint(84);
  const pages = [await jpeg(canvas)];
  for (const [index, text] of lines.entries()) {
    context.fillStyle = background;
    context.fillRect(0, 0, size, size);
    context.fillStyle = ink;
    context.font = `500 60px ${family}`;
    const wrap: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      const next = [line, word].filter(Boolean).join(' ');
      if (line && context.measureText(next).width > 900) {
        wrap.push(line);
        line = word;
      } else line = next;
    }
    if (line) wrap.push(line);
    wrap.forEach((part, row) =>
      context.fillText(part, 86, 500 - (wrap.length - 1) * 39 + row * 78, 900)
    );
    context.fillRect(86, 909, 908, 2);
    context.font = `400 26px ${family}`;
    context.fillText(kit.name, 86, 966, 750);
    context.textAlign = 'right';
    context.fillText(`${index + 2} / ${lines.length + 1}`, 994, 966);
    context.textAlign = 'left';
    imprint(84);
    pages.push(await jpeg(canvas));
  }
  artwork.close();
  logo?.close();
  return pages.map((page) => ({ jpeg: page, width: size, height: size }));
}

async function archive(files: Blob[]) {
  // ZIP's store method: JPEGs are already compressed.
  const local: BlobPart[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  const encoder = new TextEncoder();
  let offset = 0;
  for (const [index, blob] of files.entries()) {
    const name = encoder.encode(
      `slide-${String(index + 1).padStart(2, '0')}.jpg`
    );
    const data = new Uint8Array(await blob.arrayBuffer());
    let crc = 0xffffffff;
    for (const byte of data) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++)
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    crc ^= 0xffffffff;
    const front = new DataView(new ArrayBuffer(30));
    front.setUint32(0, 0x04034b50, true);
    front.setUint16(4, 20, true);
    front.setUint32(14, crc, true);
    front.setUint32(18, data.length, true);
    front.setUint32(22, data.length, true);
    front.setUint16(26, name.length, true);
    const entry = new Uint8Array(46 + name.length);
    const tail = new DataView(entry.buffer);
    tail.setUint32(0, 0x02014b50, true);
    tail.setUint16(4, 20, true);
    tail.setUint16(6, 20, true);
    tail.setUint32(16, crc, true);
    tail.setUint32(20, data.length, true);
    tail.setUint32(24, data.length, true);
    tail.setUint16(28, name.length, true);
    tail.setUint32(42, offset, true);
    entry.set(name, 46);
    local.push(front.buffer, name, data);
    central.push(entry);
    offset += 30 + name.length + data.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(
    12,
    central.reduce((length, entry) => length + entry.length, 0),
    true
  );
  end.setUint32(16, offset, true);
  return new Blob([...local, ...central, end.buffer], {
    type: 'application/zip',
  });
}

export async function downloadCampaignMedia(
  url: string,
  kind: 'image' | 'video',
  filename: string,
  artwork: { format: string; kit: IdeaKit; slides?: string[] } | null
) {
  const media = await file(url);
  if (
    artwork?.slides?.length &&
    ['carousel', 'document'].includes(artwork.format)
  ) {
    const pages = await slidesFor(media, artwork.kit, artwork.slides);
    if (artwork.format === 'document')
      downloadDesignFile(snapshotPagesPdf(pages), `${filename}.pdf`);
    else
      downloadDesignFile(
        await archive(pages.map((page) => page.jpeg)),
        `${filename}.zip`
      );
  } else {
    const ext =
      kind === 'video'
        ? media.type.includes('webm')
          ? 'webm'
          : 'mp4'
        : media.type.includes('png')
          ? 'png'
          : 'jpg';
    downloadDesignFile(media, `${filename}.${ext}`);
  }
}

export async function renderPlatformImage(
  url: string,
  platform: Platform,
  artworkText: string,
  keepWhole: boolean
) {
  const image = await imageFrom(await file(url));
  try {
    const [width, height] = platformSize[platform];
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const drawing = canvas.getContext('2d');
    if (!drawing) throw new Error('No image canvas');
    function draw(context: CanvasRenderingContext2D, scale: number) {
      const w = image.width * scale;
      const h = image.height * scale;
      context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
    }
    const cover = Math.max(width / image.width, height / image.height);
    if (keepWhole) drawing.filter = 'blur(24px)';
    draw(drawing, keepWhole ? cover * 1.12 : cover);
    if (keepWhole) {
      drawing.filter = 'none';
      draw(drawing, Math.min(width / image.width, height / image.height));
    } else if (artworkText && platform !== 'x') {
      const font =
        getComputedStyle(document.documentElement)
          .getPropertyValue('--font-calm')
          .trim() || 'sans-serif';
      const size = width * 0.09;
      await document.fonts.load(`${size}px ${font}`);
      drawing.font = `${size}px ${font}`;
      const lines: string[] = [];
      let line = '';
      for (const char of artworkText.toUpperCase()) {
        if (
          char === '\n' ||
          drawing.measureText(line + char).width > width * 0.86
        ) {
          const breakAt = char === '\n' ? -1 : line.lastIndexOf(' ');
          lines.push(breakAt > 0 ? line.slice(0, breakAt) : line);
          line = breakAt > 0 ? line.slice(breakAt + 1) : '';
        }
        if (char !== '\n') line += char;
      }
      if (line) lines.push(line);
      const step = size * 1.12;
      const top = height - lines.length * step - width * 0.1;
      drawing.fillStyle = 'black';
      drawing.globalAlpha = 0.55;
      drawing.fillRect(0, top, width, height - top);
      drawing.fillStyle = 'white';
      drawing.globalAlpha = 1;
      drawing.textBaseline = 'middle';
      lines.forEach((text, index) =>
        drawing.fillText(
          text.trim(),
          width * 0.07,
          top + width * 0.05 + step * (index + 0.5),
          width * 0.86
        )
      );
    }
    return await jpeg(canvas);
  } finally {
    image.close();
  }
}

export async function downloadPlatformImage(
  url: string,
  platform: Platform,
  artworkText: string,
  keepWhole: boolean
) {
  const image = await renderPlatformImage(
    url,
    platform,
    artworkText,
    keepWhole
  );
  downloadDesignFile(image, `unfold-${platform}.jpg`);
}
