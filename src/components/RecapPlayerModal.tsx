'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X, Play, Pause, Volume2, VolumeX, ChevronLeft, ChevronRight,
  Music, Download, Sparkles, Film, Loader2, RotateCcw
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
  'animate-[recapZoomIn_6s_ease-out_forwards]',
  'animate-[recapPanRight_6s_ease-out_forwards]',
  'animate-[recapPanLeft_6s_ease-out_forwards]',
  'animate-[recapZoomOut_6s_ease-out_forwards]',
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
  const isFinished = slideIdx === storyboard.slides.length - 1 && slideElapsed >= currentSlide.durationMs;

  // Initialize audio controller once
  useEffect(() => {
    const ctrl = new RecapAudioController();
    audioRef.current = ctrl;
    ctrl.start(true).catch(() => {});

    return () => {
      abortRef.current?.abort();
      ctrl.dispose();
      audioRef.current = null;
    };
  }, []);

  // Sync mute state
  useEffect(() => {
    audioRef.current?.setMuted(isMuted);
  }, [isMuted]);

  // Sync custom MP3 file
  useEffect(() => {
    const ctrl = audioRef.current;
    if (!ctrl) return;
    ctrl.setCustomAudioFile(customAudioFile);
    if (isPlaying) {
      ctrl.start(true).catch(() => {});
    }
  }, [customAudioFile]);

  // Reset slide index when switching Highlights <-> Full
  useEffect(() => {
    setSlideIdx(0);
    setSlideElapsed(0);
  }, [mode]);

  // Playback timer loop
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
          // Reached the end of the outro
          setIsPlaying(false);
          audioRef.current?.pause();
          return currentSlide.durationMs;
        }
        return next;
      });
    }, 50);

    return () => window.clearInterval(timer);
  }, [isPlaying, exportProgress, slideIdx, currentSlide.durationMs, storyboard.slides.length]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (exportProgress) {
          abortRef.current?.abort();
        } else {
          onClose();
        }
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
    if (slideElapsed > 1200) {
      setSlideElapsed(0);
    } else if (slideIdx > 0) {
      jumpToSlide(slideIdx - 1);
    }
  }

  async function handleExport(aspectRatio: RecapAspectRatio) {
    setShowExportMenu(false);
    setExportError(null);
    setIsPlaying(false);
    audioRef.current?.pause();

    const ac = new AbortController();
    abortRef.current = ac;
    setExportProgress({ phase: 'loading', percent: 2, label: 'Preparing semester memories...' });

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
    <div className="fixed inset-0 z-50 bg-[#121B15] text-[#FCF8F2] flex flex-col select-none overflow-hidden">
      <style>{`
        @keyframes recapZoomIn {
          0% { transform: scale(1) translate3d(0, 0, 0); }
          100% { transform: scale(1.07) translate3d(0, -6px, 0); }
        }
        @keyframes recapPanRight {
          0% { transform: scale(1.05) translate3d(-1.5%, 0, 0); }
          100% { transform: scale(1.07) translate3d(1.5%, 0, 0); }
        }
        @keyframes recapPanLeft {
          0% { transform: scale(1.05) translate3d(1.5%, 0, 0); }
          100% { transform: scale(1.07) translate3d(-1.5%, 0, 0); }
        }
        @keyframes recapZoomOut {
          0% { transform: scale(1.08) translate3d(0, 0, 0); }
          100% { transform: scale(1) translate3d(0, 4px, 0); }
        }
      `}</style>

      {/* Top Story Progress Bars & Toolbar */}
      <div className="relative z-30 px-4 sm:px-6 pt-3 pb-2 bg-gradient-to-b from-black/75 via-black/35 to-transparent">
        {/* Progress segments */}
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
                title={`Jump to slide ${idx + 1}`}
                className="flex-1 h-1.5 rounded-full bg-white/20 overflow-hidden cursor-pointer hover:h-2 transition-all"
              >
                <div
                  className="h-full bg-[#D97746] rounded-full transition-[width] duration-75"
                  style={{ width: `${pct}%` }}
                />
              </button>
            );
          })}
        </div>

        {/* Header Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#D97746]/20 border border-[#D97746]/40 text-[11px] font-black uppercase tracking-wider text-[#F3C7A4]">
              <Sparkles className="w-3.5 h-3.5" />
              {seasonAlbum.title}
            </span>
            <span className="hidden sm:inline text-xs text-white/60 font-medium">
              {storyboard.slides.length} scenes • ~{totalSec}s
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Highlights vs Full toggle */}
            <div className="flex rounded-full bg-white/10 p-0.5 border border-white/10 text-[11px] font-bold">
              <button
                onClick={() => setMode('highlights')}
                className={`px-2.5 py-1 rounded-full transition-colors cursor-pointer ${
                  mode === 'highlights' ? 'bg-[#D97746] text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                Highlights
              </button>
              <button
                onClick={() => setMode('full')}
                className={`px-2.5 py-1 rounded-full transition-colors cursor-pointer ${
                  mode === 'full' ? 'bg-[#D97746] text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                All ({storyboard.stats.photosCount})
              </button>
            </div>

            {/* Custom Audio Picker */}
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
              title={customAudioFile ? `Song: ${customAudioFile.name}` : 'Choose a background song (.mp3)'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Music className="w-3.5 h-3.5 text-[#F3C7A4]" />
              <span className="hidden md:inline max-w-[120px] truncate">
                {customAudioFile ? customAudioFile.name : 'Add Song'}
              </span>
            </button>

            {/* Mute toggle */}
            <button
              onClick={() => setIsMuted(m => !m)}
              title={isMuted ? 'Unmute music' : 'Mute music'}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4" />}
            </button>

            {/* Export Video Menu */}
            {allowVideoExport && (
              <div className="relative">
                <button
                  onClick={() => setShowExportMenu(s => !s)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#416047] hover:bg-[#4e7355] border border-white/15 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Download Video</span>
                </button>
                {showExportMenu && (
                  <div className="absolute right-0 top-full mt-2 w-60 rounded-2xl bg-[#1D2B22] border border-white/15 shadow-2xl p-2 z-50 text-left">
                    <p className="px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-white/50">
                      Choose Format
                    </p>
                    <button
                      onClick={() => handleExport('16:9')}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-white/10 text-xs font-bold cursor-pointer"
                    >
                      <span>Widescreen (16:9)</span>
                      <span className="text-[10px] text-[#F3C7A4]">Projector / TV</span>
                    </button>
                    <button
                      onClick={() => handleExport('9:16')}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-white/10 text-xs font-bold cursor-pointer"
                    >
                      <span>Vertical (9:16)</span>
                      <span className="text-[10px] text-[#F3C7A4]">Reels / Status</span>
                    </button>
                    <p className="px-3 pt-1.5 pb-1 text-[10px] text-white/50 leading-snug">
                      Records in real-time (~{totalSec}s) with your chosen music directly in browser.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Close */}
            <button
              onClick={onClose}
              aria-label="Close recap"
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Cinematic Stage */}
      <div className="relative flex-1 flex items-center justify-center px-4 sm:px-10 py-4 overflow-hidden">
        {/* Background ambient layer */}
        <StageBackground slide={currentSlide} />

        {/* Slide Content */}
        <div key={currentSlide.id} className="relative z-10 w-full max-w-5xl h-full flex items-center justify-center animate-fade-in">
          <SlideStage slide={currentSlide} />
        </div>

        {/* Side tap / click navigation */}
        <button
          onClick={goPrev}
          aria-label="Previous slide"
          className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-black/30 hover:bg-black/60 text-white/75 hover:text-white transition-all cursor-pointer"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <button
          onClick={goNext}
          aria-label="Next slide"
          className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 p-3 rounded-full bg-black/30 hover:bg-black/60 text-white/75 hover:text-white transition-all cursor-pointer"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>

      {/* Bottom Controls Bar */}
      <div className="relative z-30 px-6 pb-5 pt-2 flex items-center justify-center gap-4 bg-gradient-to-t from-black/75 via-black/30 to-transparent">
        <button
          onClick={goPrev}
          className="sm:hidden p-2.5 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
          aria-label="Previous"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <button
          onClick={togglePlay}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#FCF8F2] text-[#2E4034] font-black text-xs uppercase tracking-wider shadow-lg hover:scale-105 transition-transform cursor-pointer"
        >
          {isFinished ? (
            <>
              <RotateCcw className="w-4 h-4" /> Replay
            </>
          ) : isPlaying ? (
            <>
              <Pause className="w-4 h-4" /> Pause
            </>
          ) : (
            <>
              <Play className="w-4 h-4" /> Play
            </>
          )}
        </button>

        <span className="text-xs font-bold text-white/60 tabular-nums">
          {slideIdx + 1} / {storyboard.slides.length}
        </span>

        <button
          onClick={goNext}
          className="sm:hidden p-2.5 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
          aria-label="Next"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Export Progress Overlay */}
      {exportProgress && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-3xl bg-[#1D2B22] border border-white/15 p-7 text-center shadow-2xl space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-[#D97746]/20 border border-[#D97746]/40 flex items-center justify-center mx-auto">
              {exportProgress.phase === 'finalizing' ? (
                <Loader2 className="w-7 h-7 text-[#F3C7A4] animate-spin" />
              ) : (
                <Film className="w-7 h-7 text-[#F3C7A4] animate-pulse" />
              )}
            </div>
            <div>
              <h3 className="text-lg font-black text-[#FCF8F2]">Creating Your Recap Video</h3>
              <p className="text-xs text-white/65 mt-1">{exportProgress.label}</p>
            </div>
            <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#D97746] to-[#F3C7A4] transition-all duration-150"
                style={{ width: `${exportProgress.percent}%` }}
              />
            </div>
            <p className="text-xs font-bold text-[#F3C7A4]">{exportProgress.percent}%</p>
            <button
              onClick={() => abortRef.current?.abort()}
              className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white/80 cursor-pointer"
            >
              Cancel Export
            </button>
          </div>
        </div>
      )}

      {/* Export Error Toast */}
      {exportError && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-rose-950/95 border border-rose-400/40 text-rose-100 px-4 py-3 rounded-2xl shadow-xl flex items-center gap-3 text-xs font-semibold max-w-md">
          <span>{exportError}</span>
          <button onClick={() => setExportError(null)} className="text-white/70 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

function StageBackground({ slide }: { slide: RecapSlide }) {
  const bgUrl =
    slide.kind === 'intro'
      ? slide.heroUrl
      : slide.kind === 'chapter'
      ? slide.coverUrl
      : slide.kind === 'photo'
      ? slide.photoUrl
      : slide.kind === 'diptych'
      ? slide.photoUrls[0]
      : null;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {bgUrl && (
        <img
          src={bgUrl}
          alt=""
          className="absolute inset-0 w-full h-full object-cover opacity-30 blur-2xl scale-110 transition-opacity duration-700"
        />
      )}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 35%, rgba(217,119,70,0.16), rgba(22,34,26,0.72) 60%, rgba(12,18,14,0.92) 100%)',
        }}
      />
    </div>
  );
}

function SlideStage({ slide }: { slide: RecapSlide }) {
  if (slide.kind === 'intro') {
    return (
      <div className="text-center max-w-2xl px-4 space-y-6">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#D97746]/20 border border-[#D97746]/40 text-[#F3C7A4] text-2xl mx-auto">
          ✝
        </div>
        <div className="space-y-2">
          <p className="text-xs font-black uppercase tracking-[0.28em] text-[#D97746]">
            The Upper Room Family
          </p>
          <h2 className="text-4xl sm:text-6xl font-black tracking-tight text-[#FCF8F2]">
            {slide.seasonTitle}
          </h2>
          <p className="text-sm sm:text-lg text-white/75 font-medium">{slide.subtitle}</p>
          <p className="text-sm sm:text-base text-[#F3C7A4]/90 font-semibold" dir="rtl">
            {slide.subtitleAr}
          </p>
        </div>

        <div className="pt-4 border-t border-white/10 space-y-3">
          <p className="text-base sm:text-lg italic text-white/90 leading-relaxed font-serif">
            &ldquo;{slide.verseEn}&rdquo;
          </p>
          <p className="text-base sm:text-lg font-bold text-[#F3C7A4] leading-relaxed" dir="rtl">
            &laquo;{slide.verseAr}&raquo;
          </p>
          <p className="text-xs font-bold uppercase tracking-widest text-[#D97746]">
            {slide.refEn} • {slide.refAr}
          </p>
        </div>
      </div>
    );
  }

  if (slide.kind === 'chapter') {
    return (
      <div className="text-center max-w-2xl px-4 space-y-5">
        <span className="inline-block px-4 py-1.5 rounded-full bg-[#D97746]/20 border border-[#D97746]/50 text-[11px] font-black uppercase tracking-[0.22em] text-[#F3C7A4]">
          Chapter {String(slide.chapterNumber).padStart(2, '0')} of {String(slide.totalChapters).padStart(2, '0')}
        </span>
        <h3 className="text-3xl sm:text-5xl font-black tracking-tight text-[#FCF8F2] leading-tight">
          {slide.title}
        </h3>
        <p className="text-sm sm:text-base font-semibold text-white/75">{slide.dateLabel}</p>
        {slide.description && (
          <p className="text-sm sm:text-base text-white/65 max-w-lg mx-auto leading-relaxed">
            {slide.description}
          </p>
        )}
      </div>
    );
  }

  if (slide.kind === 'photo') {
    const motionClass = MOTION_CLASSES[slide.motionVariant % MOTION_CLASSES.length];
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-4">
        <div className="relative flex-1 w-full max-h-[68vh] flex items-center justify-center">
          <div className="overflow-hidden rounded-3xl border border-white/20 shadow-2xl max-h-[68vh] max-w-full flex items-center justify-center">
            <img
              src={slide.photoUrl}
              alt={slide.albumTitle}
              className={`max-h-[68vh] max-w-full w-auto h-auto object-contain ${motionClass}`}
            />
          </div>
        </div>
        <div className="w-full flex items-end justify-between gap-4 px-1">
          <div>
            <p className="text-[11px] font-black uppercase tracking-[0.2em] text-[#D97746]">
              Chapter {String(slide.chapterNumber).padStart(2, '0')} • {slide.dateLabel}
            </p>
            <h4 className="text-lg sm:text-2xl font-black text-[#FCF8F2] leading-snug">
              {slide.albumTitle}
            </h4>
            {slide.caption && (
              <p className="text-xs sm:text-sm text-white/70 mt-0.5">{slide.caption}</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (slide.kind === 'diptych') {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-h-[68vh] flex-1 items-center justify-items-center">
          {slide.photoUrls.map((url, idx) => (
            <div
              key={url + idx}
              className="relative max-h-[32vh] sm:max-h-[64vh] max-w-full rounded-3xl overflow-hidden border border-white/20 shadow-2xl flex items-center justify-center"
            >
              <img
                src={url}
                alt={`${slide.albumTitle} ${idx + 1}`}
                className={`max-h-[32vh] sm:max-h-[64vh] max-w-full w-auto h-auto object-contain ${MOTION_CLASSES[(idx + 1) % MOTION_CLASSES.length]}`}
              />
            </div>
          ))}
        </div>
        <div className="w-full px-1">
          <p className="text-[11px] font-black uppercase tracking-[0.2em] text-[#D97746]">
            Chapter {String(slide.chapterNumber).padStart(2, '0')} • {slide.dateLabel}
          </p>
          <h4 className="text-lg sm:text-2xl font-black text-[#FCF8F2] leading-snug">
            {slide.albumTitle}
          </h4>
        </div>
      </div>
    );
  }

  if (slide.kind === 'stats') {
    const statItems = [
      { value: slide.stats.gatheringsCount, label: 'Gatherings' },
      { value: slide.stats.photosCount, label: 'Memories Captured' },
      { value: slide.stats.memberCount, label: 'Family Members' },
      { value: slide.stats.versesCount, label: 'Verses Shared' },
      { value: slide.stats.giftsCount, label: 'Gifts of Love' },
      { value: slide.stats.challengeSolvesCount, label: 'Quests Solved' },
    ].filter(s => s.value > 0);

    return (
      <div className="w-full max-w-3xl text-center space-y-6 px-2">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.25em] text-[#D97746]">
            {slide.seasonTitle} In Numbers
          </p>
          <h3 className="text-3xl sm:text-4xl font-black text-[#FCF8F2] mt-1">
            Together as One Family
          </h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {statItems.map(item => (
            <div
              key={item.label}
              className="rounded-2xl bg-white/8 border border-white/12 px-4 py-5 backdrop-blur-sm"
            >
              <p className="text-3xl sm:text-4xl font-black text-[#F3C7A4] tabular-nums">
                {item.value.toLocaleString()}
              </p>
              <p className="text-xs sm:text-sm font-bold text-white/75 mt-1">{item.label}</p>
            </div>
          ))}
        </div>

        <div className="pt-2 space-y-2">
          <p className="text-sm sm:text-base italic text-white/85 font-serif">
            &ldquo;{slide.verseEn}&rdquo;
          </p>
          <p className="text-base sm:text-lg font-bold text-[#F3C7A4]" dir="rtl">
            &laquo;{slide.verseAr}&raquo;
          </p>
          <p className="text-xs font-bold uppercase tracking-widest text-[#D97746]">
            {slide.refEn} • {slide.refAr}
          </p>
        </div>
      </div>
    );
  }

  // Outro
  return (
    <div className="text-center max-w-2xl px-4 space-y-6">
      <div className="w-24 h-24 rounded-3xl overflow-hidden mx-auto border-2 border-[#D97746]/50 shadow-2xl">
        <img src={slide.logoUrl} alt="The Upper Room" className="w-full h-full object-cover" />
      </div>
      <div className="space-y-2">
        <h3 className="text-3xl sm:text-4xl font-black text-[#FCF8F2]">{slide.messageEn}</h3>
        <p className="text-2xl font-bold text-[#F3C7A4]" dir="rtl">
          {slide.messageAr}
        </p>
      </div>
      <div className="space-y-2 pt-2 border-t border-white/10">
        <p className="text-sm sm:text-base text-white/75">{slide.blessingEn}</p>
        <p className="text-base text-[#F3C7A4]/90 font-semibold" dir="rtl">
          {slide.blessingAr}
        </p>
      </div>
    </div>
  );
}
