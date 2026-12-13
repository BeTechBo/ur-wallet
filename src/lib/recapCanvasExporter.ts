import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { RecapSlide, RecapStoryboard } from './semesterRecap';
import { RecapAudioController } from './recapAudio';

export type RecapAspectRatio = '16:9' | '9:16';

export type ExportProgress = {
  phase: 'loading' | 'recording' | 'finalizing';
  percent: number;
  label: string;
};

type PrebakedPhoto = {
  naturalWidth: number;
  naturalHeight: number;
  sharp: HTMLCanvasElement;
  blurredBg: HTMLCanvasElement | null;
};

type LoadedAssets = Map<string, PrebakedPhoto>;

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

function drawCoverSource(
  ctx: CanvasRenderingContext2D,
  src: HTMLImageElement | HTMLCanvasElement,
  srcW: number,
  srcH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  scale = 1,
  panX = 0,
  panY = 0
) {
  const imgRatio = srcW / Math.max(1, srcH);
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
  ctx.drawImage(src, dx, dy, drawW, drawH);
}

/**
 * Scales an image down once to target frame resolution and pre-renders any blurred
 * backdrop once, preventing expensive per-frame rescaling or blur() filter stalls.
 */
function prebakePhoto(
  img: HTMLImageElement,
  targetW: number,
  targetH: number
): PrebakedPhoto {
  const natW = Math.max(1, img.naturalWidth);
  const natH = Math.max(1, img.naturalHeight);
  const maxDim = Math.max(targetW, targetH) * 1.15;
  const scaleDown = Math.min(1, maxDim / Math.max(natW, natH));
  const sharpW = Math.max(2, Math.round(natW * scaleDown));
  const sharpH = Math.max(2, Math.round(natH * scaleDown));

  const sharp = document.createElement('canvas');
  sharp.width = sharpW;
  sharp.height = sharpH;
  const sCtx = sharp.getContext('2d');
  if (sCtx) {
    sCtx.drawImage(img, 0, 0, sharpW, sharpH);
  }

  const imgRatio = natW / natH;
  const frameRatio = targetW / targetH;
  const mismatch = Math.max(imgRatio / frameRatio, frameRatio / imgRatio);

  let blurredBg: HTMLCanvasElement | null = null;
  if (mismatch > 1.65) {
    // Render blur on a quarter-res buffer first, then draw smoothly onto target canvas (fast & crisp)
    const tiny = document.createElement('canvas');
    tiny.width = Math.round(targetW / 4);
    tiny.height = Math.round(targetH / 4);
    const tCtx = tiny.getContext('2d');
    if (tCtx) {
      tCtx.filter = 'blur(8px) brightness(0.45)';
      drawCoverSource(tCtx, sharp, sharpW, sharpH, -10, -10, tiny.width + 20, tiny.height + 20, 1.12);
    }

    blurredBg = document.createElement('canvas');
    blurredBg.width = targetW;
    blurredBg.height = targetH;
    const bCtx = blurredBg.getContext('2d');
    if (bCtx) {
      bCtx.imageSmoothingEnabled = true;
      bCtx.drawImage(tiny, 0, 0, targetW, targetH);
    }
  }

  return {
    naturalWidth: sharpW,
    naturalHeight: sharpH,
    sharp,
    blurredBg,
  };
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

function drawReelPhoto(
  ctx: CanvasRenderingContext2D,
  asset: PrebakedPhoto,
  w: number,
  h: number,
  zoom: number,
  panX: number,
  panY: number
) {
  ctx.fillStyle = '#090B0A';
  ctx.fillRect(0, 0, w, h);

  if (!asset.blurredBg) {
    drawCoverSource(
      ctx,
      asset.sharp,
      asset.naturalWidth,
      asset.naturalHeight,
      0,
      0,
      w,
      h,
      zoom,
      panX,
      panY
    );
    return;
  }

  // Instant blit of pre-baked blurred backdrop
  ctx.drawImage(asset.blurredBg, 0, 0, w, h);

  const imgRatio = asset.naturalWidth / Math.max(1, asset.naturalHeight);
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
  drawCoverSource(
    ctx,
    asset.sharp,
    asset.naturalWidth,
    asset.naturalHeight,
    fx,
    fy,
    drawW,
    drawH,
    zoom,
    panX,
    panY
  );
  ctx.restore();
}

function renderSlideToCanvas(
  ctx: CanvasRenderingContext2D,
  slide: RecapSlide,
  progress: number,
  w: number,
  h: number,
  assets: LoadedAssets
) {
  const isPortrait = h > w;
  const p = Math.min(1, Math.max(0, progress));
  const k = easeInOutQuad(p);

  if (slide.kind === 'opening') {
    const asset = slide.photoUrl ? assets.get(slide.photoUrl) || null : null;
    if (asset) {
      drawReelPhoto(ctx, asset, w, h, 1.06 - k * 0.05, 0, 0);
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
    const asset = assets.get(slide.photoUrl) || null;
    if (asset) {
      const zoom = 1 + k * 0.055;
      const panMap = [
        [k * 16 - 8, 0],
        [-k * 16 + 8, 0],
        [0, k * 12 - 6],
        [k * 10 - 5, -k * 8 + 4],
      ];
      const [panX, panY] = panMap[slide.motionVariant % 4];
      drawReelPhoto(ctx, asset, w, h, zoom, panX, panY);
    } else {
      ctx.fillStyle = '#090B0A';
      ctx.fillRect(0, 0, w, h);
    }

    if (slide.eventLabel) {
      const grad = ctx.createLinearGradient(0, h * 0.68, 0, h);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0.72)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, h * 0.68, w, h * 0.32);

      const labelAlpha =
        easeOutCubic(Math.min(1, p / 0.25)) * (p > 0.8 ? 1 - (p - 0.8) / 0.2 : 1);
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
    const asset = slide.photoUrl ? assets.get(slide.photoUrl) || null : null;
    if (asset) {
      drawReelPhoto(ctx, asset, w, h, 1 + k * 0.04, 0, 0);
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
  const asset = slide.photoUrl ? assets.get(slide.photoUrl) || null : null;
  if (asset) {
    drawReelPhoto(ctx, asset, w, h, 1 + k * 0.04, 0, 0);
  } else {
    ctx.fillStyle = '#0B0E0C';
    ctx.fillRect(0, 0, w, h);
  }

  ctx.fillStyle = 'rgba(8, 10, 9, 0.72)';
  ctx.fillRect(0, 0, w, h);

  const logoAsset = assets.get(slide.logoUrl) || null;
  ctx.save();
  ctx.globalAlpha = easeOutCubic(Math.min(1, p / 0.35));
  ctx.textAlign = 'center';
  const cy = h * 0.5;

  if (logoAsset) {
    const size = isPortrait ? 104 : 88;
    ctx.save();
    drawRoundedRect(ctx, w / 2 - size / 2, cy - (isPortrait ? 200 : 155), size, size, 22);
    ctx.clip();
    drawCoverSource(
      ctx,
      logoAsset.sharp,
      logoAsset.naturalWidth,
      logoAsset.naturalHeight,
      w / 2 - size / 2,
      cy - (isPortrait ? 200 : 155),
      size,
      size,
      1
    );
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

function renderTimelineFrame(
  ctx: CanvasRenderingContext2D,
  timeline: Array<{ slide: RecapSlide; startMs: number; endMs: number }>,
  clampedMs: number,
  fadeMs: number,
  w: number,
  h: number,
  assets: LoadedAssets
) {
  const idx = timeline.findIndex(t => clampedMs < t.endMs);
  const currentIdx = idx === -1 ? timeline.length - 1 : idx;
  const current = timeline[currentIdx];
  const slideProgress = (clampedMs - current.startMs) / Math.max(1, current.slide.durationMs);

  renderSlideToCanvas(ctx, current.slide, slideProgress, w, h, assets);

  const timeLeft = current.endMs - clampedMs;
  if (currentIdx < timeline.length - 1 && timeLeft < fadeMs) {
    const next = timeline[currentIdx + 1];
    const alpha = 1 - timeLeft / fadeMs;
    ctx.save();
    ctx.globalAlpha = alpha;
    renderSlideToCanvas(ctx, next.slide, 0, w, h, assets);
    ctx.restore();
  }
}

async function pickWebCodecsVideoConfig(width: number, height: number): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  const codecs = ['avc1.420028', 'avc1.4d0028', 'avc1.640028', 'avc1.42E01E'];
  for (const codec of codecs) {
    for (const hardwareAcceleration of ['prefer-hardware', 'no-preference'] as const) {
      try {
        const cfg: VideoEncoderConfig = {
          codec,
          width,
          height,
          bitrate: 5_000_000,
          framerate: 30,
          hardwareAcceleration,
        };
        const res = await VideoEncoder.isConfigSupported(cfg);
        if (res.supported) return cfg;
      } catch {
        // Try next codec candidate
      }
    }
  }
  return null;
}

async function decodeAndRenderAudio(
  file: File,
  totalMs: number
): Promise<AudioBuffer | null> {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const tempCtx = new AudioCtx();
    const arrayBuf = await file.arrayBuffer();
    const decoded = await tempCtx.decodeAudioData(arrayBuf);
    await tempCtx.close().catch(() => {});

    const sampleRate = 48000;
    const totalSamples = Math.ceil((totalMs / 1000) * sampleRate);
    const offline = new OfflineAudioContext(2, totalSamples, sampleRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.loop = true;

    const gain = offline.createGain();
    const totalSec = totalMs / 1000;
    gain.gain.setValueAtTime(0.001, 0);
    gain.gain.linearRampToValueAtTime(0.9, Math.min(1.5, totalSec * 0.2));
    if (totalSec > 3) {
      gain.gain.setValueAtTime(0.9, totalSec - 2.2);
      gain.gain.linearRampToValueAtTime(0.001, totalSec);
    }

    src.connect(gain);
    gain.connect(offline.destination);
    src.start(0);
    return await offline.startRendering();
  } catch {
    return null;
  }
}

async function exportWithWebCodecs(params: {
  videoConfig: VideoEncoderConfig;
  storyboard: RecapStoryboard;
  aspectRatio: RecapAspectRatio;
  timeline: Array<{ slide: RecapSlide; startMs: number; endMs: number }>;
  totalMs: number;
  width: number;
  height: number;
  assets: LoadedAssets;
  customAudioFile: File | null;
  onProgress: (p: ExportProgress) => void;
  signal: AbortSignal;
}): Promise<{ blob: Blob; filename: string }> {
  const {
    videoConfig,
    storyboard,
    aspectRatio,
    timeline,
    totalMs,
    width,
    height,
    assets,
    customAudioFile,
    onProgress,
    signal,
  } = params;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Could not initialize video canvas.');

  let renderedAudio: AudioBuffer | null = null;
  let audioConfig: AudioEncoderConfig | null = null;

  if (customAudioFile && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
    renderedAudio = await decodeAndRenderAudio(customAudioFile, totalMs);
    if (renderedAudio) {
      try {
        const candidate: AudioEncoderConfig = {
          codec: 'mp4a.40.2',
          numberOfChannels: renderedAudio.numberOfChannels,
          sampleRate: renderedAudio.sampleRate,
          bitrate: 128_000,
        };
        const sup = await AudioEncoder.isConfigSupported(candidate);
        if (sup.supported) audioConfig = candidate;
      } catch {
        audioConfig = null;
      }
    }
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
      frameRate: 30,
    },
    ...(audioConfig && renderedAudio
      ? {
          audio: {
            codec: 'aac',
            numberOfChannels: renderedAudio.numberOfChannels,
            sampleRate: renderedAudio.sampleRate,
          },
        }
      : {}),
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: err => {
      encodeError = err instanceof Error ? err : new Error('Video encoder failed.');
    },
  });
  videoEncoder.configure(videoConfig);

  let audioEncoder: AudioEncoder | null = null;
  if (audioConfig && renderedAudio) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: err => {
        encodeError = err instanceof Error ? err : new Error('Audio encoder failed.');
      },
    });
    audioEncoder.configure(audioConfig);
  }

  const fps = 30;
  const totalFrames = Math.ceil((totalMs / 1000) * fps);
  const frameDurationUs = Math.round(1_000_000 / fps);
  const fadeMs = 350;

  try {
    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
      if (encodeError) throw encodeError;

      const clampedMs = Math.min((frameIdx / fps) * 1000, totalMs);
      renderTimelineFrame(ctx, timeline, clampedMs, fadeMs, width, height, assets);

      const frame = new VideoFrame(canvas, {
        timestamp: frameIdx * frameDurationUs,
        duration: frameDurationUs,
      });

      try {
        videoEncoder.encode(frame, { keyFrame: frameIdx % (fps * 2) === 0 });
      } finally {
        frame.close();
      }

      // Apply encoder backpressure so memory stays low and frames never drop
      while (videoEncoder.encodeQueueSize > 6) {
        if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
        await new Promise(r => setTimeout(r, 4));
      }

      if (frameIdx % 4 === 0) {
        const pct = 18 + Math.round((frameIdx / Math.max(1, totalFrames)) * 74);
        onProgress({
          phase: 'recording',
          percent: Math.min(92, pct),
          label: `Encoding MP4 (${Math.round((frameIdx / totalFrames) * 100)}%)...`,
        });
        await new Promise(r => setTimeout(r, 0));
      }
    }

    if (audioEncoder && renderedAudio) {
      onProgress({ phase: 'finalizing', percent: 94, label: 'Adding soundtrack...' });
      const channels = renderedAudio.numberOfChannels;
      const sampleRate = renderedAudio.sampleRate;
      const chunkSamples = 1024;
      const totalSamples = renderedAudio.length;
      const chData = Array.from({ length: channels }, (_, c) => renderedAudio!.getChannelData(c));

      for (let offset = 0; offset < totalSamples; offset += chunkSamples) {
        if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
        if (encodeError) throw encodeError;

        const frames = Math.min(chunkSamples, totalSamples - offset);
        const planar = new Float32Array(frames * channels);
        for (let c = 0; c < channels; c++) {
          planar.set(chData[c].subarray(offset, offset + frames), c * frames);
        }

        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: frames,
          numberOfChannels: channels,
          timestamp: Math.round((offset / sampleRate) * 1_000_000),
          data: planar,
        });

        try {
          audioEncoder.encode(audioData);
        } finally {
          audioData.close();
        }
      }
    }

    onProgress({ phase: 'finalizing', percent: 98, label: 'Finalizing MP4 file...' });
    await videoEncoder.flush();
    if (audioEncoder) await audioEncoder.flush();
    if (encodeError) throw encodeError;

    muxer.finalize();
    const blob = new Blob([target.buffer], { type: 'video/mp4' });
    const slug = storyboard.seasonAlbum.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const ratioTag = aspectRatio === '9:16' ? 'vertical' : 'widescreen';
    return { blob, filename: `${slug}-reel-${ratioTag}.mp4` };
  } finally {
    if (videoEncoder.state !== 'closed') videoEncoder.close();
    if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
  }
}

function pickMediaRecorderMimeType(): { mimeType: string; ext: 'mp4' | 'webm' } {
  // Prefer stable WebM over experimental MediaRecorder MP4 to avoid mid-stream VFR stalls
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
    { mimeType: 'video/mp4', ext: 'mp4' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: '', ext: 'webm' };
}

function exportWithMediaRecorder(params: {
  storyboard: RecapStoryboard;
  aspectRatio: RecapAspectRatio;
  timeline: Array<{ slide: RecapSlide; startMs: number; endMs: number }>;
  totalMs: number;
  width: number;
  height: number;
  assets: LoadedAssets;
  customAudioFile: File | null;
  onProgress: (p: ExportProgress) => void;
  signal: AbortSignal;
}): Promise<{ blob: Blob; filename: string }> {
  const {
    storyboard,
    aspectRatio,
    timeline,
    totalMs,
    width,
    height,
    assets,
    customAudioFile,
    onProgress,
    signal,
  } = params;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Could not initialize video canvas.');

  const audioCtrl = new RecapAudioController();
  if (customAudioFile) {
    audioCtrl.setCustomAudioFile(customAudioFile);
  }

  const videoStream = canvas.captureStream(30);
  const audioStream = audioCtrl.getAudioStream();
  const combinedStream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...(audioStream ? audioStream.getAudioTracks() : []),
  ]);

  const { mimeType, ext } = pickMediaRecorderMimeType();
  const recorder = new MediaRecorder(
    combinedStream,
    mimeType ? { mimeType, videoBitsPerSecond: 4_500_000 } : { videoBitsPerSecond: 4_500_000 }
  );

  const chunks: Blob[] = [];
  recorder.ondataavailable = e => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const fadeMs = 350;

  return new Promise<{ blob: Blob; filename: string }>((resolve, reject) => {
    let timerId = 0;

    const cleanup = () => {
      if (timerId) window.clearInterval(timerId);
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

    renderTimelineFrame(ctx, timeline, 0, fadeMs, width, height, assets);
    recorder.start(250);
    audioCtrl.start(true).catch(() => {});
    const startedAt = performance.now();

    // Use setInterval instead of requestAnimationFrame so background tabs do not freeze frames
    timerId = window.setInterval(() => {
      if (signal.aborted) return;
      const elapsed = performance.now() - startedAt;
      const clamped = Math.min(elapsed, totalMs);

      renderTimelineFrame(ctx, timeline, clamped, fadeMs, width, height, assets);

      const recPct = 18 + Math.round((clamped / totalMs) * 80);
      onProgress({
        phase: 'recording',
        percent: Math.min(98, recPct),
        label: `Recording reel (${Math.round(clamped / 1000)}s / ${Math.round(totalMs / 1000)}s)...`,
      });

      if (elapsed >= totalMs) {
        window.clearInterval(timerId);
        timerId = 0;
        onProgress({ phase: 'finalizing', percent: 99, label: 'Saving video...' });
        recorder.stop();
      }
    }, Math.round(1000 / 30));
  });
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

  const assets: LoadedAssets = new Map();
  const urls = storyboard.photoUrls;
  for (let i = 0; i < urls.length; i++) {
    if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
    onProgress({
      phase: 'loading',
      percent: Math.round(((i + 1) / Math.max(1, urls.length)) * 18),
      label: `Preparing photos (${i + 1}/${urls.length})...`,
    });
    const img = await loadImageCors(urls[i]);
    if (img) {
      assets.set(urls[i], prebakePhoto(img, width, height));
    }
  }

  const timeline: Array<{ slide: RecapSlide; startMs: number; endMs: number }> = [];
  let cursor = 0;
  for (const slide of storyboard.slides) {
    timeline.push({ slide, startMs: cursor, endMs: cursor + slide.durationMs });
    cursor += slide.durationMs;
  }
  const totalMs = Math.max(1000, cursor);

  const webCodecsConfig = await pickWebCodecsVideoConfig(width, height);
  if (webCodecsConfig) {
    return exportWithWebCodecs({
      videoConfig: webCodecsConfig,
      storyboard,
      aspectRatio,
      timeline,
      totalMs,
      width,
      height,
      assets,
      customAudioFile,
      onProgress,
      signal,
    });
  }

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video export is not supported in this browser. Try Chrome, Edge, or Safari.');
  }

  return exportWithMediaRecorder({
    storyboard,
    aspectRatio,
    timeline,
    totalMs,
    width,
    height,
    assets,
    customAudioFile,
    onProgress,
    signal,
  });
}
