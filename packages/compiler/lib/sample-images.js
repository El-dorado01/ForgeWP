import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

/**
 * Sample photos in a new project (and in generated mock entries) are picsum.photos URLs.
 * That site can be down or blocked on the developer's network, which leaves broken images
 * in the local preview. This browser script, injected by the dev server only, swaps those
 * images for a drawn stand-in when the photos do not load. Working photos, other image
 * URLs and exported themes are left alone.
 */

/** How long the first sample photo may take before it counts as unavailable. */
const TIMEOUT_MS = 5000;

/**
 * A drawn landscape as SVG; each seed has its own colours. Also part of the browser
 * script below, so it cannot use anything from this module.
 */
export function drawSampleImage(seed, width, height) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const hue = hash % 360;
  const sunX = 20 + (hash % 60);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 100 100" preserveAspectRatio="none">` +
    `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="hsl(${hue} 55% 45%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 70% 78%)"/>` +
    `</linearGradient></defs><rect width="100" height="100" fill="url(#s)"/>` +
    `<ellipse cx="${sunX}" cy="38" rx="${(9 * height) / Math.max(width, height)}" ry="${(9 * width) / Math.max(width, height)}" fill="hsl(${(hue + 50) % 360} 90% 90%)"/>` +
    `<path d="M0 66 Q25 44 50 62 T100 54 V100 H0Z" fill="hsl(${hue} 40% 38%)"/>` +
    `<path d="M0 82 Q30 62 60 78 T100 72 V100 H0Z" fill="hsl(${hue} 45% 24%)"/></svg>`;
  return svg;
}

/**
 * Browser code. It is serialized with toString(), so it cannot use anything from this module.
 *
 * @param {number} timeoutMs
 * @param {typeof drawSampleImage} draw
 */
function installSampleImageFallback(timeoutMs, draw) {
  const SAMPLE_URL = /^https:\/\/picsum\.photos\/seed\/([^/]+)\/(\d+)(?:\/(\d+))?/;
  let probing = false;
  let unavailable = false;
  let reported = false;

  const replace = (img) => {
    const match = SAMPLE_URL.exec(img.getAttribute('src') || '');
    if (!match) return;
    const svg = draw(match[1], Number(match[2]), Number(match[3] || match[2]));
    img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    if (!reported) {
      reported = true;
      console.info(
        '[ForgeWP] The sample photos from picsum.photos did not load, so the preview shows drawn stand-ins. Your mock data is unchanged.',
      );
    }
  };

  const check = () => {
    const samples = [...document.images].filter((img) => SAMPLE_URL.test(img.getAttribute('src') || ''));
    if (unavailable) {
      samples.forEach(replace);
      return;
    }
    if (probing || samples.length === 0) return;
    // A blocked host can hang instead of failing. Lazy images below the fold also stay
    // incomplete, so time one photo separately rather than the images on the page.
    probing = true;
    const probe = new Image();
    const giveUp = () => {
      unavailable = true;
      check();
    };
    const timer = setTimeout(giveUp, timeoutMs);
    probe.onload = () => {
      clearTimeout(timer);
      unavailable = false;
    };
    probe.onerror = () => {
      clearTimeout(timer);
      giveUp();
    };
    probe.src = samples[0].src;
  };

  // Image errors do not bubble, so listen in the capture phase.
  window.addEventListener(
    'error',
    (event) => {
      if (event.target instanceof HTMLImageElement) replace(event.target);
    },
    true,
  );
  new MutationObserver(check).observe(document, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['src'],
  });
}

/** @param {number} [timeoutMs] */
export function sampleImageFallbackScript(timeoutMs = TIMEOUT_MS) {
  return `(${installSampleImageFallback.toString()})(${Number(timeoutMs)}, ${drawSampleImage.toString()});`;
}

/**
 * Writes a drawn sample image into the project's public folder, for projects without the
 * preview fallback above. Local files also work with next/image without extra settings.
 *
 * @returns {Promise<string>} the image's URL in the project
 */
export async function writeSampleImage(projectRoot, name) {
  const file = path.join(projectRoot, 'public', 'images', `${name}.jpg`);
  if (!existsSync(file)) {
    mkdirSync(path.dirname(file), { recursive: true });
    // Loaded here so that starting the dev server does not load the image library.
    const { default: sharp } = await import('sharp');
    await sharp(Buffer.from(drawSampleImage(name, 1200, 630))).jpeg({ quality: 82 }).toFile(file);
  }
  return `/images/${name}.jpg`;
}
