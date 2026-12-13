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

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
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

/**
 * Draws full-bleed edge-to-edge photography when orientations are compatible,
 * or crisp full-height photo over a blurred ambient version when mismatched
 * (zero ugly black boxes or decorative template borders).
 */
function drawReelPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  zoom: number,
  panX: number,
  panY: number
) {
  ctx.fillStyle = '#090B0A';
  ctx.fillRect(0, 0, w, h);

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const frameRatio = w / Math.max(1, h);
  const mismatch = Math.max(imgRatio / frameRatio, frameRatio / imgRatio);

  if (mismatch <= 1.65) {
    drawImageCover(ctx, img, 0, 0, w, h, zoom, panX, panY);
    return;
  }

  // Blurred full-bleed backdrop
  ctx.save();
  ctx.filter = 'blur(36px) brightness(0.45)';
  drawImageCover(ctx, img, -40, -40, w + 80, h + 80, 1.12);
  ctx.restore();

  // Sharp foreground centered cleanly without cropping subjects
  let drawW = w;
  let drawH = w / imgRatio;
  if (drawH > h) {
    drawH = h;
    drawW = h * imgRatio;
  }
  const fx = (w - drawW) / 2;
  const fy = (h - drawH) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(fx, fy, drawW, drawH);
  ctx.clip();
  drawImageCover(ctx, img, fx, fy, drawW, drawH, zoom, panX, panY);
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
  const k = easeInOutQuad(p);

  if (slide.kind === 'opening') {
    const img = slide.photoUrl ? images.get(slide.photoUrl) || null : null;
    if (img) {
      drawReelPhoto(ctx, img, w, h, 1.06 - k * 0.05, 0, 0);
    } else {
      ctx.fillStyle = '#0B0E0C';
      ctx.fillRect(0, 0, w, h);
    }

    ctx.fillStyle = 'rgba(10, 12, 11, 0.56)';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalAlpha = easeOutCubic(Math.min(1, p / 0.35));
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = `600 ${isPortrait ? 18 : 15}px system-ui, sans-serif`;
    ctx.fillText('THE UPPER ROOM', w / 2, h / 2 - (isPortrait ? 44 : 38));

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${isPortrait ? 66 : 64}px Georgia, serif`;
    ctx.fillText(slide.seasonTitle, w / 2, h / 2 + (isPortrait ? 26 : 24));
    ctx.restore();
    return;
  }

  if (slide.kind === 'shot') {
    const img = images.get(slide.photoUrl) || null;
    if (img) {
      const zoom = 1 + k * 0.055;
      const panMap = [
        [k * 16 - 8, 0],
        [-k * 16 + 8, 0],
        [0, k * 12 - 6],
        [k * 10 - 5, -k * 8 + 4],
      ];
      const [panX, panY] = panMap[slide.motionVariant % 4];
      drawReelPhoto(ctx, img, w, h, zoom, panX, panY);
    } else {
      ctx.fillStyle = '#090B0A';
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle film vignette at bottom edge when labeling a new gathering
    if (slide.eventLabel) {
      const grad = ctx.createLinearGradient(0, h * 0.68, 0, h);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.72)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, h * 0.68, w, h * 0.32);

      const labelAlpha = easeOutCubic(Math.min(1, p / 0.25)) * (p > 0.8 ? 1 - (p - 0.8) / 0.2 : 1);
      ctx.save();
      ctx.globalAlpha = Math.max(0, labelAlpha);
      ctx.textAlign = 'left';
      const padX = isPortrait ? 44 : 60;
      const baseY = h - (isPortrait ? 78 : 54);

      if (slide.dateLabel) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.font = `600 ${isPortrait ? 18 : 14}px system-ui, sans-serif`;
        ctx.fillText(slide.dateLabel.toUpperCase(), padX, baseY - (isPortrait ? 38 : 32));
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${isPortrait ? 34 : 30}px Georgia, serif`;
      ctx.fillText(slide.eventLabel, padX, baseY);
      ctx.restore();
    }
    return;
  }

  if (slide.kind === 'stats') {
    const img = slide.photoUrl ? images.get(slide.photoUrl) || null : null;
    if (img) {
      drawReelPhoto(ctx, img, w, h, 1 + k * 0.04, 0, 0);
    } else {
      ctx.fillStyle = '#0B0E0C';
      ctx.fillRect(0, 0, w, h);
    }

    ctx.fillStyle = 'rgba(8, 10, 9, 0.78)';
    ctx.fillRect(0, 0, w, h);

    const rows = [
      { value: slide.stats.meetingsCount, label: 'Meetings together' },
      { value: slide.stats.versesSent, label: 'Bible verses sent' },
      { value: slide.stats.giftsSent, label: 'Gifts sent' },
      { value: slide.stats.memberCount, label: 'Members' },
    ].filter(r => r.value > 0);

    ctx.save();
    ctx.globalAlpha = easeOutCubic(Math.min(1, p / 0.3));
    const colW = isPortrait ? w * 0.78 : 540;
    const leftX = (w - colW) / 2;
    const rightX = leftX + colW;
    const rowH = isPortrait ? 84 : 74;
    const totalH = rows.length * rowH;
    let y = (h - totalH) / 2;

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.font = `600 ${isPortrait ? 16 : 13}px system-ui, sans-serif`;
    ctx.fillText(slide.seasonTitle.toUpperCase(), leftX, y - 24);

    // Top hairline
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftX, y);
    ctx.lineTo(rightX, y);
    ctx.stroke();

    for (const row of rows) {
      const textY = y + rowH * 0.62;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${isPortrait ? 44 : 40}px Georgia, serif`;
      ctx.fillText(row.value.toLocaleString(), leftX, textY);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
      ctx.font = `400 ${isPortrait ? 22 : 19}px system-ui, sans-serif`;
      ctx.fillText(row.label, rightX, textY - 4);

      y += rowH;
      ctx.beginPath();
      ctx.moveTo(leftX, y);
      ctx.lineTo(rightX, y);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Closing
  const img = slide.photoUrl ? images.get(slide.photoUrl) || null : null;
  if (img) {
    drawReelPhoto(ctx, img, w, h, 1 + k * 0.04, 0, 0);
  } else {
    ctx.fillStyle = '#0B0E0C';
    ctx.fillRect(0, 0, w, h);
  }

  ctx.fillStyle = 'rgba(8, 10, 9, 0.72)';
  ctx.fillRect(0, 0, w, h);

  const logoImg = images.get(slide.logoUrl) || null;
  ctx.save();
  ctx.globalAlpha = easeOutCubic(Math.min(1, p / 0.35));
  ctx.textAlign = 'center';
  const cy = h * 0.5;

  if (logoImg) {
    const size = isPortrait ? 104 : 88;
    ctx.save();
    drawRoundedRect(ctx, w / 2 - size / 2, cy - (isPortrait ? 200 : 155), size, size, 22);
    ctx.clip();
    drawImageCover(ctx, logoImg, w / 2 - size / 2, cy - (isPortrait ? 200 : 155), size, size, 1);
    ctx.restore();
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `italic 600 ${isPortrait ? 26 : 22}px Georgia, serif`;
  const enLines = wrapText(ctx, `"${slide.verseEn}"`, w * (isPortrait ? 0.8 : 0.66));
  let vy = cy - (isPortrait ? 38 : 22);
  for (const line of enLines) {
    ctx.fillText(line, w / 2, vy);
    vy += isPortrait ? 36 : 30;
  }

  ctx.save();
  ctx.direction = 'rtl';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.font = `600 ${isPortrait ? 26 : 22}px system-ui, sans-serif`;
  ctx.fillText(`«${slide.verseAr}»`, w / 2, vy + 18);
  ctx.restore();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.font = `600 ${isPortrait ? 17 : 14}px system-ui, sans-serif`;
  ctx.fillText(`${slide.refEn}  •  The Upper Room · ${slide.seasonTitle}`, w / 2, vy + 68);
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

  const images: LoadedImages = new Map();
  const urls = storyboard.photoUrls;
  for (let i = 0; i < urls.length; i++) {
    if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
    onProgress({
      phase: 'loading',
      percent: Math.round(((i + 1) / Math.max(1, urls.length)) * 18),
      label: `Loading photos (${i + 1}/${urls.length})...`,
    });
    const img = await loadImageCors(urls[i]);
    if (img) images.set(urls[i], img);
  }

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
    mimeType ? { mimeType, videoBitsPerSecond: 5_000_000 } : { videoBitsPerSecond: 5_000_000 }
  );

  const chunks: Blob[] = [];
  recorder.ondataavailable = e => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const timeline: Array<{ slide: RecapSlide; startMs: number; endMs: number }> = [];
  let cursor = 0;
  for (const slide of storyboard.slides) {
    timeline.push({ slide, startMs: cursor, endMs: cursor + slide.durationMs });
    cursor += slide.durationMs;
  }
  const totalMs = Math.max(1000, cursor);
  const fadeMs = 350;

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
      resolve({ blob, filename: `${slug}-reel-${ratioTag}.${ext}` });
    };

    recorder.onerror = () => {
      signal.removeEventListener('abort', handleAbort);
      cleanup();
      reject(new Error('MediaRecorder encountered an error while encoding video.'));
    };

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
        label: `Recording reel (${Math.round(clamped / 1000)}s / ${Math.round(totalMs / 1000)}s)...`,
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
