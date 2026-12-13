'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X, Play, Pause, Volume2, VolumeX, ChevronLeft, ChevronRight,
  Music, Download, Film, Loader2, RotateCcw
} from 'lucide-react';
import {
  buildSemesterRecap,
  type RecapAlbum,
  type RecapMode,
  type RecapSlide,
  type RecapStats,
} from '@/lib/semesterRecap';
import { RecapAudioController } from '@/lib/recapAudio';
import {
  exportRecapVideo,
  type ExportProgress,
  type RecapAspectRatio,
} from '@/lib/recapCanvasExporter';

interface RecapPlayerModalProps {
  seasonAlbum: RecapAlbum;
  allAlbums: RecapAlbum[];
  stats?: Partial<RecapStats>;
  allowVideoExport?: boolean;
  onClose: () => void;
}

const MOTION_CLASSES = [
  'animate-[reelZoomIn_3s_ease-out_forwards]',
  'animate-[reelPanRight_3s_ease-out_forwards]',
  'animate-[reelPanLeft_3s_ease-out_forwards]',
  'animate-[reelZoomOut_3s_ease-out_forwards]',
];

export default function RecapPlayerModal({
  seasonAlbum,
  allAlbums,
  stats,
  allowVideoExport = true,
  onClose,
}: RecapPlayerModalProps) {
  const [mode, setMode] = useState<RecapMode>('highlights');
  const storyboard = useMemo(
    () => buildSemesterRecap({ seasonAlbum, allAlbums, stats, mode }),
    [seasonAlbum, allAlbums, stats, mode]
  );

  const [slideIdx, setSlideIdx] = useState(0);
  const [slideElapsed, setSlideElapsed] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [customAudioFile, setCustomAudioFile] = useState<File | null>(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const audioRef = useRef<RecapAudioController | null>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const currentSlide: RecapSlide = storyboard.slides[slideIdx] || storyboard.slides[0];
  const isFinished =
    slideIdx === storyboard.slides.length - 1 && slideElapsed >= currentSlide.durationMs;

  useEffect(() => {
    const ctrl = new RecapAudioController();
    audioRef.current = ctrl;
    return () => {
      abortRef.current?.abort();
      ctrl.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioRef.current?.setMuted(isMuted);
  }, [isMuted]);

  useEffect(() => {
    const ctrl = audioRef.current;
    if (!ctrl) return;
    ctrl.setCustomAudioFile(customAudioFile);
    if (customAudioFile && isPlaying) {
      ctrl.start(true).catch(() => {});
    }
  }, [customAudioFile]);

  useEffect(() => {
    setSlideIdx(0);
    setSlideElapsed(0);
  }, [mode]);

  useEffect(() => {
    if (!isPlaying || exportProgress) return;
    let lastTick = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = now - lastTick;
      lastTick = now;

      setSlideElapsed(prev => {
        const next = prev + dt;
        if (next >= currentSlide.durationMs) {
          if (slideIdx < storyboard.slides.length - 1) {
            setSlideIdx(i => i + 1);
            return 0;
          }
          setIsPlaying(false);
          audioRef.current?.pause();
          return currentSlide.durationMs;
        }
        return next;
      });
    }, 40);

    return () => window.clearInterval(timer);
  }, [isPlaying, exportProgress, slideIdx, currentSlide.durationMs, storyboard.slides.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (exportProgress) abortRef.current?.abort();
        else onClose();
      } else if (e.key === ' ' && !exportProgress) {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight' && !exportProgress) {
        goNext();
      } else if (e.key === 'ArrowLeft' && !exportProgress) {
        goPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function togglePlay() {
    if (isFinished) {
      setSlideIdx(0);
      setSlideElapsed(0);
      setIsPlaying(true);
      audioRef.current?.start(true).catch(() => {});
      return;
    }
    if (isPlaying) {
      setIsPlaying(false);
      audioRef.current?.pause();
    } else {
      setIsPlaying(true);
      audioRef.current?.start(false).catch(() => {});
    }
  }

  function jumpToSlide(idx: number) {
    const clamped = Math.max(0, Math.min(storyboard.slides.length - 1, idx));
    setSlideIdx(clamped);
    setSlideElapsed(0);
    if (!isPlaying) {
      setIsPlaying(true);
      audioRef.current?.start(false).catch(() => {});
    }
  }

  function goNext() {
    if (slideIdx < storyboard.slides.length - 1) jumpToSlide(slideIdx + 1);
  }

  function goPrev() {
    if (slideElapsed > 900) setSlideElapsed(0);
    else if (slideIdx > 0) jumpToSlide(slideIdx - 1);
  }

  async function handleExport(aspectRatio: RecapAspectRatio) {
    setShowExportMenu(false);
    setExportError(null);
    setIsPlaying(false);
    audioRef.current?.pause();

    const ac = new AbortController();
    abortRef.current = ac;
    setExportProgress({ phase: 'loading', percent: 2, label: 'Preparing photos...' });

    try {
      const { blob, filename } = await exportRecapVideo({
        storyboard,
        aspectRatio,
        customAudioFile,
        onProgress: setExportProgress,
        signal: ac.signal,
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setExportError((err as Error)?.message || 'Failed to export video.');
      }
    } finally {
      abortRef.current = null;
      setExportProgress(null);
    }
  }

  const totalSec = Math.round(storyboard.totalDurationMs / 1000);

  return (
    <div className="fixed inset-0 z-50 bg-[#080908] text-white flex flex-col select-none overflow-hidden">
      <style>{`
        @keyframes reelZoomIn {
          0% { transform: scale(1) translate3d(0, 0, 0); }
          100% { transform: scale(1.06) translate3d(0, -4px, 0); }
        }
        @keyframes reelPanRight {
          0% { transform: scale(1.04) translate3d(-1.2%, 0, 0); }
          100% { transform: scale(1.06) translate3d(1.2%, 0, 0); }
        }
        @keyframes reelPanLeft {
          0% { transform: scale(1.04) translate3d(1.2%, 0, 0); }
          100% { transform: scale(1.06) translate3d(-1.2%, 0, 0); }
        }
        @keyframes reelZoomOut {
          0% { transform: scale(1.06) translate3d(0, 0, 0); }
          100% { transform: scale(1) translate3d(0, 3px, 0); }
        }
      `}</style>

      {/* Edge-to-edge full-screen visual stage */}
      <div className="relative flex-1 w-full h-full overflow-hidden">
        <div key={currentSlide.id} className="absolute inset-0 animate-fade-in">
          <ReelSlideView slide={currentSlide} />
        </div>

        {/* Invisible tap zones for prev/next on mobile */}
        <button
          onClick={goPrev}
          aria-label="Previous"
          className="sm:hidden absolute inset-y-16 left-0 w-1/4 z-20 cursor-pointer"
        />
        <button
          onClick={goNext}
          aria-label="Next"
          className="sm:hidden absolute inset-y-16 right-0 w-1/4 z-20 cursor-pointer"
        />

        {/* Desktop side chevrons (subtle) */}
        <button
          onClick={goPrev}
          aria-label="Previous slide"
          className="hidden sm:flex absolute left-5 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-black/35 hover:bg-black/65 text-white/65 hover:text-white transition-all cursor-pointer backdrop-blur-sm"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <button
          onClick={goNext}
          aria-label="Next slide"
          className="hidden sm:flex absolute right-5 top-1/2 -translate-y-1/2 z-20 p-2.5 rounded-full bg-black/35 hover:bg-black/65 text-white/65 hover:text-white transition-all cursor-pointer backdrop-blur-sm"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>

      {/* Whisper-quiet top chrome overlay */}
      <div className="absolute top-0 inset-x-0 z-30 px-4 sm:px-6 pt-3 pb-8 bg-gradient-to-b from-black/70 via-black/30 to-transparent pointer-events-none">
        <div className="pointer-events-auto">
          {/* Hairline story progress bars */}
          <div className="flex gap-1 mb-3">
            {storyboard.slides.map((s, idx) => {
              const pct =
                idx < slideIdx
                  ? 100
                  : idx > slideIdx
                  ? 0
                  : Math.min(100, (slideElapsed / Math.max(1, s.durationMs)) * 100);
              return (
                <button
                  key={s.id}
                  onClick={() => jumpToSlide(idx)}
                  aria-label={`Jump to ${idx + 1}`}
                  className="flex-1 h-0.5 rounded-full bg-white/25 overflow-hidden cursor-pointer hover:h-1 transition-all"
                >
                  <div
                    className="h-full bg-white rounded-full transition-[width] duration-75"
                    style={{ width: `${pct}%` }}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-white/80 font-medium">
              <span className="font-semibold text-white">{seasonAlbum.title}</span>
              <span className="text-white/40">•</span>
              <span className="text-white/60 tabular-nums">~{totalSec}s</span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              {/* Highlights vs Full */}
              <div className="flex rounded-full bg-black/45 backdrop-blur-md p-0.5 border border-white/15 text-[11px] font-semibold">
                <button
                  onClick={() => setMode('highlights')}
                  className={`px-2.5 py-1 rounded-full transition-colors cursor-pointer ${
                    mode === 'highlights' ? 'bg-white text-black' : 'text-white/75 hover:text-white'
                  }`}
                >
                  Reel
                </button>
                <button
                  onClick={() => setMode('full')}
                  className={`px-2.5 py-1 rounded-full transition-colors cursor-pointer ${
                    mode === 'full' ? 'bg-white text-black' : 'text-white/75 hover:text-white'
                  }`}
                >
                  All ({storyboard.totalPhotosCount})
                </button>
              </div>

              {/* Pick your own MP3 */}
              <input
                ref={audioInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={e => {
                  const f = e.target.files?.[0] || null;
                  if (f) setCustomAudioFile(f);
                }}
              />
              <button
                onClick={() => audioInputRef.current?.click()}
                title={customAudioFile ? customAudioFile.name : 'Add your own song (.mp3)'}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-md border border-white/15 text-xs font-medium transition-colors cursor-pointer"
              >
                <Music className="w-3.5 h-3.5" />
                <span className="hidden md:inline max-w-[130px] truncate">
                  {customAudioFile ? customAudioFile.name : 'Add Song'}
                </span>
              </button>

              {customAudioFile && (
                <button
                  onClick={() => setIsMuted(m => !m)}
                  title={isMuted ? 'Unmute' : 'Mute'}
                  className="p-1.5 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-md border border-white/15 transition-colors cursor-pointer"
                >
                  {isMuted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4" />}
                </button>
              )}

              {/* Export Video */}
              {allowVideoExport && (
                <div className="relative">
                  <button
                    onClick={() => setShowExportMenu(s => !s)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white text-black hover:bg-white/90 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Save Video</span>
                  </button>
                  {showExportMenu && (
                    <div className="absolute right-0 top-full mt-2 w-56 rounded-xl bg-neutral-900/95 backdrop-blur-md border border-white/15 shadow-2xl p-1.5 z-50 text-left">
                      <button
                        onClick={() => handleExport('16:9')}
                        className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-white/10 text-xs font-semibold cursor-pointer"
                      >
                        <span>Widescreen (16:9)</span>
                        <span className="text-[10px] text-white/50">TV / Projector</span>
                      </button>
                      <button
                        onClick={() => handleExport('9:16')}
                        className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-white/10 text-xs font-semibold cursor-pointer"
                      >
                        <span>Vertical (9:16)</span>
                        <span className="text-[10px] text-white/50">Reels / Status</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button
                onClick={togglePlay}
                title={isFinished ? 'Replay' : isPlaying ? 'Pause' : 'Play'}
                className="p-1.5 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-md border border-white/15 transition-colors cursor-pointer"
              >
                {isFinished ? (
                  <RotateCcw className="w-4 h-4" />
                ) : isPlaying ? (
                  <Pause className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
              </button>

              <button
                onClick={onClose}
                aria-label="Close reel"
                className="p-1.5 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-md border border-white/15 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Export Progress Overlay */}
      {exportProgress && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-6">
          <div className="w-full max-w-sm rounded-2xl bg-neutral-900 border border-white/15 p-6 text-center space-y-4">
            <div className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center mx-auto">
              {exportProgress.phase === 'finalizing' ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Film className="w-5 h-5" />
              )}
            </div>
            <div>
              <p className="text-sm font-bold">Saving Visual Reel</p>
              <p className="text-xs text-white/60 mt-1">{exportProgress.label}</p>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-150"
                style={{ width: `${exportProgress.percent}%` }}
              />
            </div>
            <button
              onClick={() => abortRef.current?.abort()}
              className="px-4 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {exportError && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-rose-950/95 border border-rose-400/40 text-rose-100 px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-3 text-xs font-medium">
          <span>{exportError}</span>
          <button onClick={() => setExportError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

function ReelSlideView({ slide }: { slide: RecapSlide }) {
  if (slide.kind === 'opening') {
    return (
      <div className="relative w-full h-full flex items-center justify-center">
        {slide.photoUrl && (
          <img
            src={slide.photoUrl}
            alt={slide.seasonTitle}
            className="absolute inset-0 w-full h-full object-cover animate-[reelZoomOut_3.2s_ease-out_forwards]"
          />
        )}
        <div className="absolute inset-0 bg-black/55" />
        <div className="relative z-10 text-center px-6 space-y-2">
          <p className="text-xs uppercase tracking-[0.32em] text-white/75 font-semibold">
            The Upper Room
          </p>
          <h2 className="text-4xl sm:text-6xl font-serif font-bold tracking-tight text-white">
            {slide.seasonTitle}
          </h2>
        </div>
      </div>
    );
  }

  if (slide.kind === 'shot') {
    const motion = MOTION_CLASSES[slide.motionVariant % MOTION_CLASSES.length];
    return (
      <div className="relative w-full h-full flex items-center justify-center bg-black">
        {/* Soft blurred ambient backdrop for any portrait/landscape mismatch */}
        <img
          src={slide.photoUrl}
          alt=""
          className="absolute inset-0 w-full h-full object-cover blur-3xl opacity-45 scale-110"
        />
        {/* Sharp foreground photo without artificial card borders */}
        <img
          src={slide.photoUrl}
          alt={slide.eventLabel || 'Memory'}
          className={`relative z-10 max-w-full max-h-full w-auto h-auto object-contain ${motion}`}
        />

        {slide.eventLabel && (
          <>
            <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/75 via-black/30 to-transparent z-20 pointer-events-none" />
            <div className="absolute left-6 sm:left-10 bottom-7 sm:bottom-10 z-20 pointer-events-none">
              {slide.dateLabel && (
                <p className="text-[11px] uppercase tracking-[0.22em] text-white/75 font-semibold mb-1">
                  {slide.dateLabel}
                </p>
              )}
              <h3 className="text-2xl sm:text-3xl font-serif font-bold text-white drop-shadow">
                {slide.eventLabel}
              </h3>
            </div>
          </>
        )}
      </div>
    );
  }

  if (slide.kind === 'stats') {
    const rows = [
      { value: slide.stats.meetingsCount, label: 'Meetings together' },
      { value: slide.stats.versesSent, label: 'Bible verses sent' },
      { value: slide.stats.giftsSent, label: 'Gifts sent' },
      { value: slide.stats.memberCount, label: 'Members' },
    ].filter(r => r.value > 0);

    return (
      <div className="relative w-full h-full flex items-center justify-center">
        {slide.photoUrl && (
          <img
            src={slide.photoUrl}
            alt=""
            className="absolute inset-0 w-full h-full object-cover animate-[reelZoomIn_4.5s_ease-out_forwards]"
          />
        )}
        <div className="absolute inset-0 bg-black/78" />
        <div className="relative z-10 w-full max-w-md px-8">
          <p className="text-[11px] uppercase tracking-[0.28em] text-white/55 font-semibold mb-6">
            {slide.seasonTitle}
          </p>
          <div className="divide-y divide-white/15 border-y border-white/15">
            {rows.map(row => (
              <div key={row.label} className="flex items-baseline justify-between py-4 gap-6">
                <span className="text-3xl sm:text-4xl font-serif font-bold text-white tabular-nums">
                  {row.value.toLocaleString()}
                </span>
                <span className="text-sm sm:text-base text-white/75 font-normal text-right">
                  {row.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Closing
  return (
    <div className="relative w-full h-full flex items-center justify-center">
      {slide.photoUrl && (
        <img
          src={slide.photoUrl}
          alt={slide.seasonTitle}
          className="absolute inset-0 w-full h-full object-cover animate-[reelZoomIn_4s_ease-out_forwards]"
        />
      )}
      <div className="absolute inset-0 bg-black/70" />
      <div className="relative z-10 text-center px-6 max-w-2xl space-y-5">
        <div className="w-16 h-16 rounded-2xl overflow-hidden mx-auto border border-white/25 shadow-lg">
          <img src={slide.logoUrl} alt="The Upper Room" className="w-full h-full object-cover" />
        </div>
        <p className="text-lg sm:text-2xl font-serif italic text-white leading-relaxed">
          &ldquo;{slide.verseEn}&rdquo;
        </p>
        <p className="text-lg sm:text-xl font-semibold text-white/90 leading-relaxed" dir="rtl">
          &laquo;{slide.verseAr}&raquo;
        </p>
        <p className="text-xs uppercase tracking-[0.22em] text-white/60 font-semibold">
          {slide.refEn} • The Upper Room · {slide.seasonTitle}
        </p>
      </div>
    </div>
  );
}
