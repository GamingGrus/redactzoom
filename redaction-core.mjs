export function interpolateKeyframes(item, time) {
  const frames = item.keyframes ?? [];
  if (!frames.length) return { x: item.x, y: item.y, w: item.w, h: item.h };

  const first = frames[0];
  const last = frames.at(-1);
  if (time <= first.t) return geometry(first);
  if (time >= last.t) return geometry(last);

  let low = 1, high = frames.length - 1;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (frames[middle].t < time) low = middle + 1;
    else high = middle;
  }
  const left = frames[low - 1], right = frames[low];
  const amount = (time - left.t) / (right.t - left.t);
  return Object.fromEntries(['x', 'y', 'w', 'h'].map(key => [
    key,
    left[key] + (right[key] - left[key]) * amount
  ]));
}

function geometry(frame) {
  return { x: frame.x, y: frame.y, w: frame.w, h: frame.h };
}

export function paddedGeometry(box, padding, frameWidth = 1280, frameHeight = 720) {
  const amount = Math.max(0, Math.min(24, Number(padding) || 0));
  const x = Math.max(0, box.x - amount);
  const y = Math.max(0, box.y - amount);
  const right = Math.min(frameWidth, box.x + box.w + amount);
  const bottom = Math.min(frameHeight, box.y + box.h + amount);
  return { x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y) };
}

export function isMaskActive(item, time, leadFrames, trailFrames, fps) {
  const rate = Number.isFinite(fps) && fps > 0 ? fps : 30;
  const lead = integerSetting(leadFrames, 3) / rate;
  const trail = integerSetting(trailFrames, 3) / rate;
  return item.a - lead <= time && item.b + trail > time;
}

export function validateCustomRegex(source) {
  if (typeof source !== 'string' || source.length > 240) throw new Error('Invalid custom pattern');
  if (/\\[1-9]|\(\?(?:[=!]|<[=!])/.test(source)) throw new Error('Unsafe custom pattern');
  if (/\([^)]*[+*{][^)]*\)[+*{]/.test(source) || /(?:\.\*|\.\+).*(?:\.\*|\.\+)/.test(source)) {
    throw new Error('Unsafe custom pattern');
  }
  return new RegExp(source, 'giu');
}

export function lineSignature(line, words) {
  const first = words[0], last = words.at(-1);
  const text = line.full.slice(first.start, last.end).trim().toLowerCase();
  let hash = 2166136261;
  for (const character of text) hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
  // Keep OCR text out of project files while stabilizing exclusions across rescans.
  return `${Math.floor(first.x / 16)}:${Math.floor(first.y / 16)}:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function isAllowedDetection(text, signature, allowedTerms, excluded) {
  const normalized = text.trim().toLowerCase();
  return excluded.has(signature) || [...allowedTerms].some(term => term && normalized.includes(term));
}

export const escapeLiteral = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const integerSetting = (value, max) => Math.max(0, Math.min(max, Math.round(Number(value) || 0)));
export const cleanSafety = value => ({
  padding: integerSetting(value?.padding, 24),
  leadFrames: integerSetting(value?.leadFrames, 3),
  trailFrames: integerSetting(value?.trailFrames, 3),
  forceSmartSolid: value?.forceSmartSolid !== false
});

export function trimSelection(start, end, duration) {
  return Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end <= duration && end > start
    ? { in: start, out: end } : null;
}

export function migrateProject(project) {
  if (!project || ![1, 2].includes(project.version) || !Array.isArray(project.items) || project.items.length > 20000) {
    throw new Error('Invalid or unsupported project');
  }
  if (project.version === 2) return project;
  return {
    ...project,
    version: 2,
    safety: cleanSafety(),
    items: project.items.map(item => item?.kind === 's' ? { ...item, keyframes: [] } : item)
  };
}

export function maskAppearance(item, forceAll, forceSmart) {
  return forceAll || (forceSmart && item.smart)
    ? { effect: 'black', opacity: 100, maskRadius: 0 } : item;
}

export function codecString(codec, width, height, fps, bitrate) {
  if (codec === 'avc') {
    const macroblocks = Math.ceil(width / 16) * Math.ceil(height / 16);
    const perSecond = macroblocks * fps;
    const levels = [[10, 1485, 64000], [11, 3000, 192000], [12, 6000, 384000], [13, 11880, 768000], [20, 11880, 2000000], [21, 19800, 4000000], [22, 20250, 4000000], [30, 40500, 10000000], [31, 108000, 14000000], [32, 216000, 20000000], [40, 245760, 20000000], [41, 245760, 50000000], [42, 522240, 50000000], [50, 589824, 135000000], [51, 983040, 240000000], [52, 2073600, 240000000]];
    const level = levels.find(([, maxRate, maxBitrate]) => perSecond <= maxRate && bitrate <= maxBitrate)?.[0] ?? 52;
    return `avc1.6400${level.toString(16).padStart(2, '0')}`;
  }
  if (codec === 'vp9') {
    const pixelsPerSecond = width * height * fps;
    const level = [[10, 829440], [11, 2764800], [20, 4608000], [21, 9216000], [30, 20736000], [31, 36864000], [40, 83558400], [41, 160432128], [50, 311951360], [51, 588251136], [52, 1176502272], [60, 1176502272], [61, 2353004544], [62, 4706009088]].find(([, max]) => pixelsPerSecond <= max)?.[0] ?? 62;
    return `vp09.00.${level.toString().padStart(2, '0')}.08`;
  }
  return 'vp8';
}
