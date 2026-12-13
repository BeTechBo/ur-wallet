import type { RecapSlide, RecapStoryboard } from './semesterRecap';
import { RecapAudioController } from './recapAudio';

export type RecapAspectRatio = '16:9' | '9:16';

export type ExportProgress = {
  phase: 'loading' | 'recording' | 'finalizing';
  percent: number;
  label: string;
};

type LoadedImages = Map<string, HTMLImageElement>;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
}

function easeInOutQuad(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function loadImageCors(url: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function pickSupportedMimeType(): { mimeType: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: '', ext: 'webm' };
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  scale = 1,
  panX = 0,
  panY = 0
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let drawW = w;
  let drawH = h;
  if (imgRatio > boxRatio) {
    drawH = h * scale;
    drawW = drawH * imgRatio;
  } else {
    drawW = w * scale;
    drawH = drawW / imgRatio;
  }
  const dx = x + (w - drawW) / 2 + panX;
  const dy = y + (h - drawH) / 2 + panY;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

function drawFramedPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  zoom: number,
  panX: number,
  panY: number,
  radius = 22
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = boxW / Math.max(1, boxH);

  // Fit inside box cleanly without cropping faces
  let frameW = boxW;
  let frameH = boxH;
  if (imgRatio > boxRatio) {
    frameW = boxW;
    frameH = boxW / imgRatio;
  } else {
    frameH = boxH;
    frameW = boxH * imgRatio;
  }
  const fx = boxX + (boxW - frameW) / 2;
  const fy = boxY + (boxH - frameH) / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, fx, fy, frameW, frameH, radius);
  ctx.fillStyle = '#18221B';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, fx, fy, frameW, frameH, radius);
  ctx.clip();
  drawImageCover(ctx, img, fx, fy, frameW, frameH, zoom, panX, panY);
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, fx, fy, frameW, frameH, radius);
  ctx.strokeStyle = 'rgba(252, 248, 242, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawWarmBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bgImg?: HTMLImageElement | null,
  blurOpacity = 0.28
) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#18241C');
  grad.addColorStop(0.5, '#24352A');
  grad.addColorStop(1, '#141E17');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (bgImg) {
    ctx.save();
    ctx.globalAlpha = blurOpacity;
    ctx.filter = 'blur(28px)';
    drawImageCover(ctx, bgImg, -40, -40, w + 80, h + 80, 1.08);
    ctx.restore();
  }

  // Soft warm terracotta radial vignette
  const glow = ctx.createRadialGradient(w * 0.5, h * 0.35, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  glow.addColorStop(0, 'rgba(217, 119, 70, 0.14)');
  glow.addColorStop(0.65, 'rgba(20, 30, 23, 0.35)');
  glow.addColorStop(1, 'rgba(10, 16, 12, 0.78)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
}

function drawCopticCross(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.12);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy - size / 2);
  ctx.lineTo(cx, cy + size / 2);
  ctx.moveTo(cx - size * 0.38, cy - size * 0.08);
  ctx.lineTo(cx + size * 0.38, cy - size * 0.08);
  ctx.stroke();
  ctx.restore();
}

function renderSlideToCanvas(
  ctx: CanvasRenderingContext2D,
  slide: RecapSlide,
  progress: number,
  w: number,
  h: number,
  images: LoadedImages
) {
  const isPortrait = h > w;
  const p = Math.min(1, Math.max(0, progress));
  const enter = easeOutCubic(Math.min(1, p / 0.25));

  if (slide.kind === 'intro') {
    const heroImg = slide.heroUrl ? images.get(slide.heroUrl) || null : null;
    drawWarmBackground(ctx, w, h, heroImg, 0.35);

    ctx.save();
    ctx.globalAlpha = enter;
    const centerY = h * 0.5;
    drawCopticCross(ctx, w / 2, centerY - (isPortrait ? 230 : 145), isPortrait ? 44 : 36, '#D97746');

    ctx.textAlign = 'center';
    ctx.fillStyle = '#D97746';
    ctx.font = `800 ${isPortrait ? 22 : 18}px system-ui, sans-serif`;
    ctx.fillText('THE UPPER ROOM FAMILY', w / 2, centerY - (isPortrait ? 165 : 95));

    ctx.fillStyle = '#FCF8F2';
    ctx.font = `900 ${isPortrait ? 68 : 64}px system-ui, sans-serif`;
    ctx.fillText(slide.seasonTitle, w / 2, centerY - (isPortrait ? 85 : 22));

    ctx.fillStyle = 'rgba(252, 248, 242, 0.78)';
    ctx.font = `600 ${isPortrait ? 26 : 22}px system-ui, sans-serif`;
    ctx.fillText(slide.subtitle, w / 2, centerY - (isPortrait ? 30 : -26));

    // English verse
    ctx.fillStyle = 'rgba(252, 248, 242, 0.9)';
    ctx.font = `italic 600 ${isPortrait ? 24 : 20}px Georgia, serif`;
    const enLines = wrapText(ctx, `"${slide.verseEn}"`, w * (isPortrait ? 0.82 : 0.68));
    let vy = centerY + (isPortrait ? 45 : 75);
    for (const line of enLines) {
      ctx.fillText(line, w / 2, vy);
      vy += isPortrait ? 34 : 28;
    }

    // Arabic verse
    ctx.save();
    ctx.direction = 'rtl';
    ctx.fillStyle = '#F3C7A4';
    ctx.font = `700 ${isPortrait ? 25 : 22}px system-ui, sans-serif`;
    const arLines = wrapText(ctx, `«${slide.verseAr}»`, w * (isPortrait ? 0.82 : 0.68));
    vy += 12;
    for (const line of arLines) {
      ctx.fillText(line, w / 2, vy);
      vy += isPortrait ? 36 : 30;
    }
    ctx.restore();

    ctx.fillStyle = 'rgba(217, 119, 70, 0.95)';
    ctx.font = `700 ${isPortrait ? 20 : 16}px system-ui, sans-serif`;
    ctx.fillText(`${slide.refEn}  •  ${slide.refAr}`, w / 2, vy + 18);
    ctx.restore();
    return;
  }

  if (slide.kind === 'chapter') {
    const coverImg = slide.coverUrl ? images.get(slide.coverUrl) || null : null;
    drawWarmBackground(ctx, w, h, coverImg, 0.42);

    ctx.save();
    ctx.globalAlpha = enter;
    ctx.textAlign = 'center';

    const pillW = isPortrait ? 250 : 210;
    const pillH = 38;
    const pillX = w / 2 - pillW / 2;
    const pillY = h * 0.5 - (isPortrait ? 135 : 105);
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 999);
    ctx.fillStyle = 'rgba(217, 119, 70, 0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 119, 70, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#F3C7A4';
    ctx.font = `800 ${isPortrait ? 16 : 14}px system-ui, sans-serif`;
    ctx.fillText(
      `CHAPTER ${String(slide.chapterNumber).padStart(2, '0')} OF ${String(slide.totalChapters).padStart(2, '0')}`,
      w / 2,
      pillY + 24
    );

    ctx.fillStyle = '#FCF8F2';
    ctx.font = `900 ${isPortrait ? 48 : 46}px system-ui, sans-serif`;
    const titleLines = wrapText(ctx, slide.title, w * 0.82);
    let ty = h * 0.5 - ((titleLines.length - 1) * (isPortrait ? 28 : 26));
    for (const line of titleLines) {
      ctx.fillText(line, w / 2, ty);
      ty += isPortrait ? 58 : 54;
    }

    ctx.fillStyle = 'rgba(252, 248, 242, 0.75)';
    ctx.font = `600 ${isPortrait ? 24 : 20}px system-ui, sans-serif`;
    ctx.fillText(slide.dateLabel, w / 2, ty + 10);

    if (slide.description) {
      ctx.fillStyle = 'rgba(252, 248, 242, 0.65)';
      ctx.font = `500 ${isPortrait ? 20 : 18}px system-ui, sans-serif`;
      const descLines = wrapText(ctx, slide.description, w * 0.72);
      let dy = ty + 48;
      for (const line of descLines.slice(0, 2)) {
        ctx.fillText(line, w / 2, dy);
        dy += 26;
      }
    }
    ctx.restore();
    return;
  }

  if (slide.kind === 'photo') {
    const img = images.get(slide.photoUrl) || null;
    drawWarmBackground(ctx, w, h, img, 0.34);

    const padX = isPortrait ? 44 : 84;
    const topPad = isPortrait ? 120 : 48;
    const bottomReserve = isPortrait ? 200 : 120;
    const boxW = w - padX * 2;
    const boxH = h - topPad - bottomReserve;

    if (img) {
      const k = easeInOutQuad(p);
      const zoom = 1 + k * 0.065;
      const panDirections = [
        [k * 16 - 8, k * 8 - 4],
        [-k * 16 + 8, k * 8 - 4],
        [0, k * 14 - 7],
        [k * 12 - 6, -k * 10 + 5],
      ];
      const [panX, panY] = panDirections[slide.motionVariant % 4];
      drawFramedPhoto(ctx, img, padX, topPad, boxW, boxH, zoom, panX, panY, 24);
    }

    // Bottom caption bar
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.textAlign = 'left';
    const captionY = h - (isPortrait ? 118 : 66);
    ctx.fillStyle = '#D97746';
    ctx.font = `800 ${isPortrait ? 16 : 13}px system-ui, sans-serif`;
    ctx.fillText(
      `CHAPTER ${String(slide.chapterNumber).padStart(2, '0')}  •  ${slide.dateLabel.toUpperCase()}`,
      padX,
      captionY
    );
    ctx.fillStyle = '#FCF8F2';
    ctx.font = `800 ${isPortrait ? 30 : 26}px system-ui, sans-serif`;
    ctx.fillText(slide.albumTitle, padX, captionY + (isPortrait ? 38 : 32));
    ctx.restore();
    return;
  }

  if (slide.kind === 'diptych') {
    const imgA = images.get(slide.photoUrls[0]) || null;
    const imgB = images.get(slide.photoUrls[1]) || null;
    drawWarmBackground(ctx, w, h, imgA || imgB, 0.32);

    const padX = isPortrait ? 44 : 72;
    const topPad = isPortrait ? 110 : 54;
    const bottomReserve = isPortrait ? 190 : 120;
    const gap = isPortrait ? 24 : 30;
    const availW = w - padX * 2;
    const availH = h - topPad - bottomReserve;

    const k = easeInOutQuad(p);
    if (isPortrait) {
      const slotH = (availH - gap) / 2;
      if (imgA) drawFramedPhoto(ctx, imgA, padX, topPad, availW, slotH, 1 + k * 0.05, -6 + k * 12, 0, 20);
      if (imgB) drawFramedPhoto(ctx, imgB, padX, topPad + slotH + gap, availW, slotH, 1 + k * 0.05, 6 - k * 12, 0, 20);
    } else {
      const slotW = (availW - gap) / 2;
      if (imgA) drawFramedPhoto(ctx, imgA, padX, topPad, slotW, availH, 1 + k * 0.05, 0, -6 + k * 12, 20);
      if (imgB) drawFramedPhoto(ctx, imgB, padX + slotW + gap, topPad, slotW, availH, 1 + k * 0.05, 0, 6 - k * 12, 20);
    }

    ctx.save();
    ctx.globalAlpha = enter;
    ctx.textAlign = 'left';
    const captionY = h - (isPortrait ? 110 : 64);
    ctx.fillStyle = '#D97746';
    ctx.font = `800 ${isPortrait ? 16 : 13}px system-ui, sans-serif`;
    ctx.fillText(
      `CHAPTER ${String(slide.chapterNumber).padStart(2, '0')}  •  ${slide.dateLabel.toUpperCase()}`,
      padX,
      captionY
    );
    ctx.fillStyle = '#FCF8F2';
    ctx.font = `800 ${isPortrait ? 30 : 26}px system-ui, sans-serif`;
    ctx.fillText(slide.albumTitle, padX, captionY + (isPortrait ? 38 : 32));
    ctx.restore();
    return;
  }

  if (slide.kind === 'stats') {
    drawWarmBackground(ctx, w, h, null, 0);
    const countFactor = easeOutCubic(Math.min(1, p / 0.55));
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.textAlign = 'center';

    ctx.fillStyle = '#D97746';
    ctx.font = `800 ${isPortrait ? 18 : 15}px system-ui, sans-serif`;
    ctx.fillText(`${slide.seasonTitle.toUpperCase()} IN NUMBERS`, w / 2, isPortrait ? 140 : 88);

    ctx.fillStyle = '#FCF8F2';
    ctx.font = `900 ${isPortrait ? 44 : 42}px system-ui, sans-serif`;
    ctx.fillText('Together as One Family', w / 2, isPortrait ? 195 : 136);

    const items = [
      { value: slide.stats.gatheringsCount, label: 'Gatherings' },
      { value: slide.stats.photosCount, label: 'Captured Memories' },
      { value: slide.stats.memberCount, label: 'Family Members' },
      { value: slide.stats.versesCount, label: 'Verses Shared' },
      { value: slide.stats.giftsCount, label: 'Gifts of Love' },
      { value: slide.stats.challengeSolvesCount, label: 'Quests Solved' },
    ].filter(item => item.value > 0);

    const cols = isPortrait ? 2 : 3;
    const rows = Math.ceil(items.length / cols);
    const gridPadX = isPortrait ? 52 : 120;
    const gap = isPortrait ? 18 : 24;
    const cardW = (w - gridPadX * 2 - gap * (cols - 1)) / cols;
    const cardH = isPortrait ? 165 : 135;
    const startY = isPortrait ? 255 : 185;

    items.forEach((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = gridPadX + col * (cardW + gap);
      const cy = startY + row * (cardH + gap);

      drawRoundedRect(ctx, cx, cy, cardW, cardH, 20);
      ctx.fillStyle = 'rgba(252, 248, 242, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(252, 248, 242, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const animatedNum = Math.round(item.value * countFactor).toLocaleString();
      ctx.fillStyle = '#F3C7A4';
      ctx.font = `900 ${isPortrait ? 46 : 44}px system-ui, sans-serif`;
      ctx.fillText(animatedNum, cx + cardW / 2, cy + (isPortrait ? 78 : 68));

      ctx.fillStyle = 'rgba(252, 248, 242, 0.78)';
      ctx.font = `700 ${isPortrait ? 18 : 16}px system-ui, sans-serif`;
      ctx.fillText(item.label, cx + cardW / 2, cy + (isPortrait ? 118 : 102));
    });

    const verseY = startY + rows * (cardH + gap) + (isPortrait ? 52 : 36);
    ctx.fillStyle = 'rgba(252, 248, 242, 0.88)';
    ctx.font = `italic 600 ${isPortrait ? 22 : 18}px Georgia, serif`;
    const enLines = wrapText(ctx, `"${slide.verseEn}"`, w * 0.8);
    let vy = verseY;
    for (const line of enLines) {
      ctx.fillText(line, w / 2, vy);
      vy += 28;
    }

    ctx.save();
    ctx.direction = 'rtl';
    ctx.fillStyle = '#F3C7A4';
    ctx.font = `700 ${isPortrait ? 23 : 20}px system-ui, sans-serif`;
    ctx.fillText(`«${slide.verseAr}»`, w / 2, vy + 14);
    ctx.restore();

    ctx.fillStyle = 'rgba(217, 119, 70, 0.95)';
    ctx.font = `700 ${isPortrait ? 17 : 15}px system-ui, sans-serif`;
    ctx.fillText(`${slide.refEn}  •  ${slide.refAr}`, w / 2, vy + 48);
    ctx.restore();
    return;
  }

  // Outro
  drawWarmBackground(ctx, w, h, null, 0);
  const logoImg = images.get(slide.logoUrl) || null;
  ctx.save();
  ctx.globalAlpha = enter;
  ctx.textAlign = 'center';

  const cy = h * 0.5;
  if (logoImg) {
    const logoSize = isPortrait ? 132 : 112;
    ctx.save();
    drawRoundedRect(ctx, w / 2 - logoSize / 2, cy - (isPortrait ? 250 : 185), logoSize, logoSize, 26);
    ctx.clip();
    drawImageCover(ctx, logoImg, w / 2 - logoSize / 2, cy - (isPortrait ? 250 : 185), logoSize, logoSize, 1);
    ctx.restore();
  } else {
    drawCopticCross(ctx, w / 2, cy - 150, 44, '#D97746');
  }

  ctx.fillStyle = '#FCF8F2';
  ctx.font = `900 ${isPortrait ? 40 : 42}px system-ui, sans-serif`;
  const msgLines = wrapText(ctx, slide.messageEn, w * 0.8);
  let my = cy - (isPortrait ? 65 : 22);
  for (const line of msgLines) {
    ctx.fillText(line, w / 2, my);
    my += isPortrait ? 48 : 50;
  }

  ctx.save();
  ctx.direction = 'rtl';
  ctx.fillStyle = '#F3C7A4';
  ctx.font = `800 ${isPortrait ? 32 : 30}px system-ui, sans-serif`;
  ctx.fillText(slide.messageAr, w / 2, my + 10);
  ctx.restore();

  ctx.fillStyle = 'rgba(252, 248, 242, 0.72)';
  ctx.font = `500 ${isPortrait ? 22 : 19}px system-ui, sans-serif`;
  const blessLines = wrapText(ctx, slide.blessingEn, w * 0.78);
  let by = my + 62;
  for (const line of blessLines) {
    ctx.fillText(line, w / 2, by);
    by += 28;
  }

  ctx.save();
  ctx.direction = 'rtl';
  ctx.fillStyle = 'rgba(243, 199, 164, 0.85)';
  ctx.font = `600 ${isPortrait ? 22 : 19}px system-ui, sans-serif`;
  ctx.fillText(slide.blessingAr, w / 2, by + 10);
  ctx.restore();

  ctx.restore();
}

export async function exportRecapVideo(params: {
  storyboard: RecapStoryboard;
  aspectRatio: RecapAspectRatio;
  customAudioFile: File | null;
  onProgress: (p: ExportProgress) => void;
  signal: AbortSignal;
}): Promise<{ blob: Blob; filename: string }> {
  const { storyboard, aspectRatio, customAudioFile, onProgress, signal } = params;
  const width = aspectRatio === '9:16' ? 720 : 1280;
  const height = aspectRatio === '9:16' ? 1280 : 720;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser. Try Chrome or Edge on desktop.');
  }

  // 1. Preload all image URLs with CORS
  const images: LoadedImages = new Map();
  const urls = storyboard.photoUrls;
  for (let i = 0; i < urls.length; i++) {
    if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
    onProgress({
      phase: 'loading',
      percent: Math.round(((i + 1) / Math.max(1, urls.length)) * 18),
      label: `Loading memories (${i + 1}/${urls.length})...`,
    });
    const img = await loadImageCors(urls[i]);
    if (img) images.set(urls[i], img);
  }

  // 2. Setup offscreen canvas & Web Audio stream
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize video canvas.');

  const audioCtrl = new RecapAudioController();
  if (customAudioFile) {
    audioCtrl.setCustomAudioFile(customAudioFile);
  }

  const videoStream = canvas.captureStream(30);
  const audioStream = audioCtrl.getAudioStream();
  const combinedTracks = [
    ...videoStream.getVideoTracks(),
    ...(audioStream ? audioStream.getAudioTracks() : []),
  ];
  const combinedStream = new MediaStream(combinedTracks);

  const { mimeType, ext } = pickSupportedMimeType();
  const recorder = new MediaRecorder(
    combinedStream,
    mimeType ? { mimeType, videoBitsPerSecond: 4_500_000 } : { videoBitsPerSecond: 4_500_000 }
  );

  const chunks: Blob[] = [];
  recorder.ondataavailable = e => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  // Precompute cumulative slide intervals
  const timeline: Array<{ slide: RecapSlide; startMs: number; endMs: number }> = [];
  let cursor = 0;
  for (const slide of storyboard.slides) {
    timeline.push({ slide, startMs: cursor, endMs: cursor + slide.durationMs });
    cursor += slide.durationMs;
  }
  const totalMs = Math.max(1000, cursor);
  const fadeMs = 500;

  return new Promise<{ blob: Blob; filename: string }>((resolve, reject) => {
    let rafId = 0;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      audioCtrl.dispose();
    };

    const handleAbort = () => {
      cleanup();
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignore stop errors on abort
        }
      }
      reject(new DOMException('Export cancelled', 'AbortError'));
    };

    signal.addEventListener('abort', handleAbort, { once: true });

    recorder.onstop = () => {
      signal.removeEventListener('abort', handleAbort);
      cleanup();
      if (signal.aborted) return;
      onProgress({ phase: 'finalizing', percent: 100, label: 'Finalizing video file...' });
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      const slug = storyboard.seasonAlbum.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const ratioTag = aspectRatio === '9:16' ? 'vertical' : 'widescreen';
      resolve({ blob, filename: `${slug}-recap-${ratioTag}.${ext}` });
    };

    recorder.onerror = () => {
      signal.removeEventListener('abort', handleAbort);
      cleanup();
      reject(new Error('MediaRecorder encountered an error while encoding video.'));
    };

    // Draw initial frame before starting recorder so frame 0 is crisp
    renderSlideToCanvas(ctx, timeline[0].slide, 0, width, height, images);

    recorder.start(250);
    audioCtrl.start(true).catch(() => {});
    const startedAt = performance.now();

    const tick = () => {
      if (signal.aborted) return;
      const elapsed = performance.now() - startedAt;
      const clamped = Math.min(elapsed, totalMs);

      const idx = timeline.findIndex(t => clamped < t.endMs);
      const currentIdx = idx === -1 ? timeline.length - 1 : idx;
      const current = timeline[currentIdx];
      const slideProgress = (clamped - current.startMs) / Math.max(1, current.slide.durationMs);

      renderSlideToCanvas(ctx, current.slide, slideProgress, width, height, images);

      // Soft crossfade out at end of slide into next slide
      const timeLeft = current.endMs - clamped;
      if (currentIdx < timeline.length - 1 && timeLeft < fadeMs) {
        const next = timeline[currentIdx + 1];
        const alpha = 1 - timeLeft / fadeMs;
        ctx.save();
        ctx.globalAlpha = alpha;
        renderSlideToCanvas(ctx, next.slide, 0, width, height, images);
        ctx.restore();
      }

      const recPct = 18 + Math.round((clamped / totalMs) * 80);
      onProgress({
        phase: 'recording',
        percent: Math.min(98, recPct),
        label: `Recording recap (${Math.round(clamped / 1000)}s / ${Math.round(totalMs / 1000)}s)...`,
      });

      if (elapsed >= totalMs) {
        onProgress({ phase: 'finalizing', percent: 99, label: 'Saving video...' });
        recorder.stop();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}
