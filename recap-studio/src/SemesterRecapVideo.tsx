import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type { RecapSlide, RecapStoryboard } from '../../src/lib/semesterRecap';

export const RECAP_FPS = 30;
export const OVERLAP_FRAMES = 15;

export function getSlideFrames(durationMs: number, fps = RECAP_FPS): number {
  return Math.max(45, Math.round((durationMs / 1000) * fps));
}

export function buildSequenceTimeline(slides: RecapSlide[], fps = RECAP_FPS) {
  let cursor = 0;
  const items = slides.map((slide, idx) => {
    const durationInFrames = getSlideFrames(slide.durationMs, fps);
    const from = Math.max(0, cursor);
    cursor = from + durationInFrames - (idx < slides.length - 1 ? OVERLAP_FRAMES : 0);
    return { slide, from, durationInFrames };
  });
  const totalFrames = items.reduce(
    (max, it) => Math.max(max, it.from + it.durationInFrames),
    1
  );
  return { items, totalFrames };
}

export type SemesterRecapVideoProps = {
  storyboard: RecapStoryboard;
  hasMusic: boolean;
  orientation: 'landscape' | 'portrait';
};

export const SemesterRecapVideo: React.FC<SemesterRecapVideoProps> = ({
  storyboard,
  hasMusic,
  orientation,
}) => {
  const { items, totalFrames } = React.useMemo(
    () => buildSequenceTimeline(storyboard.slides, RECAP_FPS),
    [storyboard.slides]
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#141E17',
        color: '#FCF8F2',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      {hasMusic && (
        <Audio
          src={staticFile('music.mp3')}
          volume={f => {
            const fadeIn = interpolate(f, [0, 45], [0, 0.85], { extrapolateRight: 'clamp' });
            const fadeOut = interpolate(
              f,
              [Math.max(0, totalFrames - 75), totalFrames],
              [0.85, 0],
              { extrapolateLeft: 'clamp' }
            );
            return Math.min(fadeIn, fadeOut);
          }}
        />
      )}

      {items.map((item, idx) => (
        <Sequence
          key={item.slide.id}
          from={item.from}
          durationInFrames={item.durationInFrames}
        >
          <SlideScene
            slide={item.slide}
            durationInFrames={item.durationInFrames}
            isFirst={idx === 0}
            isLast={idx === items.length - 1}
            orientation={orientation}
          />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

const SlideScene: React.FC<{
  slide: RecapSlide;
  durationInFrames: number;
  isFirst: boolean;
  isLast: boolean;
  orientation: 'landscape' | 'portrait';
}> = ({ slide, durationInFrames, isFirst, isLast, orientation }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const fadeIn = isFirst
    ? interpolate(frame, [0, 18], [0, 1], { extrapolateRight: 'clamp' })
    : interpolate(frame, [0, OVERLAP_FRAMES], [0, 1], { extrapolateRight: 'clamp' });
  const fadeOut = isLast
    ? 1
    : interpolate(
        frame,
        [Math.max(0, durationInFrames - OVERLAP_FRAMES), durationInFrames],
        [1, 0],
        { extrapolateLeft: 'clamp' }
      );
  const opacity = Math.min(fadeIn, fadeOut);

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

  const isPortrait = orientation === 'portrait';
  const enterSpring = spring({ frame, fps, config: { damping: 16, stiffness: 90 } });

  return (
    <AbsoluteFill style={{ opacity, backgroundColor: '#141E17' }}>
      {/* Blurred ambient background */}
      {bgUrl && (
        <AbsoluteFill style={{ overflow: 'hidden' }}>
          <Img
            src={bgUrl}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              opacity: 0.34,
              filter: 'blur(32px)',
              transform: 'scale(1.12)',
            }}
          />
        </AbsoluteFill>
      )}

      {/* Warm terracotta + forest vignette */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 50% 35%, rgba(217,119,70,0.18), rgba(22,34,26,0.72) 60%, rgba(12,18,14,0.92) 100%)',
        }}
      />

      {slide.kind === 'intro' && (
        <AbsoluteFill
          style={{
            justifyContent: 'center',
            alignItems: 'center',
            padding: isPortrait ? '90px 64px' : '70px 140px',
            textAlign: 'center',
            transform: `translateY(${interpolate(enterSpring, [0, 1], [28, 0])}px)`,
          }}
        >
          <div
            style={{
              width: isPortrait ? 84 : 72,
              height: isPortrait ? 84 : 72,
              borderRadius: 22,
              backgroundColor: 'rgba(217, 119, 70, 0.2)',
              border: '2px solid rgba(217, 119, 70, 0.48)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: isPortrait ? 38 : 32,
              color: '#F3C7A4',
              marginBottom: 28,
            }}
          >
            ✝
          </div>

          <div
            style={{
              fontSize: isPortrait ? 24 : 20,
              fontWeight: 900,
              letterSpacing: '0.28em',
              textTransform: 'uppercase',
              color: '#D97746',
              marginBottom: 14,
            }}
          >
            The Upper Room Family
          </div>

          <div
            style={{
              fontSize: isPortrait ? 92 : 88,
              fontWeight: 900,
              lineHeight: 1.05,
              color: '#FCF8F2',
              marginBottom: 18,
            }}
          >
            {slide.seasonTitle}
          </div>

          <div
            style={{
              fontSize: isPortrait ? 34 : 28,
              fontWeight: 600,
              color: 'rgba(252,248,242,0.82)',
              marginBottom: 10,
            }}
          >
            {slide.subtitle}
          </div>

          <div
            dir="rtl"
            style={{
              fontSize: isPortrait ? 32 : 26,
              fontWeight: 700,
              color: '#F3C7A4',
              marginBottom: 42,
            }}
          >
            {slide.subtitleAr}
          </div>

          <div
            style={{
              borderTop: '1px solid rgba(252,248,242,0.16)',
              paddingTop: 34,
              maxWidth: isPortrait ? 880 : 1080,
            }}
          >
            <div
              style={{
                fontFamily: 'Georgia, serif',
                fontStyle: 'italic',
                fontSize: isPortrait ? 31 : 27,
                lineHeight: 1.5,
                color: 'rgba(252,248,242,0.92)',
                marginBottom: 18,
              }}
            >
              &ldquo;{slide.verseEn}&rdquo;
            </div>
            <div
              dir="rtl"
              style={{
                fontSize: isPortrait ? 32 : 28,
                fontWeight: 700,
                lineHeight: 1.6,
                color: '#F3C7A4',
                marginBottom: 18,
              }}
            >
              &laquo;{slide.verseAr}&raquo;
            </div>
            <div
              style={{
                fontSize: isPortrait ? 22 : 18,
                fontWeight: 800,
                letterSpacing: '0.16em',
                color: '#D97746',
                textTransform: 'uppercase',
              }}
            >
              {slide.refEn} • {slide.refAr}
            </div>
          </div>
        </AbsoluteFill>
      )}

      {slide.kind === 'chapter' && (
        <AbsoluteFill
          style={{
            justifyContent: 'center',
            alignItems: 'center',
            padding: isPortrait ? '80px 72px' : '80px 160px',
            textAlign: 'center',
            transform: `translateY(${interpolate(enterSpring, [0, 1], [24, 0])}px)`,
          }}
        >
          <div
            style={{
              padding: '12px 28px',
              borderRadius: 999,
              backgroundColor: 'rgba(217, 119, 70, 0.22)',
              border: '1.5px solid rgba(217, 119, 70, 0.65)',
              fontSize: isPortrait ? 22 : 18,
              fontWeight: 900,
              letterSpacing: '0.22em',
              color: '#F3C7A4',
              textTransform: 'uppercase',
              marginBottom: 28,
            }}
          >
            Chapter {String(slide.chapterNumber).padStart(2, '0')} of{' '}
            {String(slide.totalChapters).padStart(2, '0')}
          </div>

          <div
            style={{
              fontSize: isPortrait ? 72 : 68,
              fontWeight: 900,
              lineHeight: 1.12,
              color: '#FCF8F2',
              marginBottom: 18,
            }}
          >
            {slide.title}
          </div>

          <div
            style={{
              fontSize: isPortrait ? 32 : 26,
              fontWeight: 600,
              color: 'rgba(252,248,242,0.78)',
              marginBottom: 20,
            }}
          >
            {slide.dateLabel}
          </div>

          {slide.description && (
            <div
              style={{
                fontSize: isPortrait ? 28 : 24,
                color: 'rgba(252,248,242,0.68)',
                maxWidth: 860,
                lineHeight: 1.5,
              }}
            >
              {slide.description}
            </div>
          )}
        </AbsoluteFill>
      )}

      {slide.kind === 'photo' && (
        <PhotoSlideScene
          slide={slide}
          durationInFrames={durationInFrames}
          isPortrait={isPortrait}
        />
      )}

      {slide.kind === 'diptych' && (
        <DiptychSlideScene
          slide={slide}
          durationInFrames={durationInFrames}
          isPortrait={isPortrait}
        />
      )}

      {slide.kind === 'stats' && (
        <StatsSlideScene
          slide={slide}
          durationInFrames={durationInFrames}
          isPortrait={isPortrait}
        />
      )}

      {slide.kind === 'outro' && (
        <AbsoluteFill
          style={{
            justifyContent: 'center',
            alignItems: 'center',
            padding: isPortrait ? '90px 64px' : '70px 140px',
            textAlign: 'center',
            transform: `translateY(${interpolate(enterSpring, [0, 1], [24, 0])}px)`,
          }}
        >
          <div
            style={{
              width: isPortrait ? 180 : 150,
              height: isPortrait ? 180 : 150,
              borderRadius: 36,
              overflow: 'hidden',
              border: '3px solid rgba(217, 119, 70, 0.55)',
              boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
              marginBottom: 36,
            }}
          >
            <Img
              src={staticFile('logo.jpg')}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>

          <div
            style={{
              fontSize: isPortrait ? 56 : 54,
              fontWeight: 900,
              lineHeight: 1.15,
              color: '#FCF8F2',
              marginBottom: 18,
              maxWidth: 960,
            }}
          >
            {slide.messageEn}
          </div>

          <div
            dir="rtl"
            style={{
              fontSize: isPortrait ? 44 : 38,
              fontWeight: 800,
              color: '#F3C7A4',
              marginBottom: 36,
            }}
          >
            {slide.messageAr}
          </div>

          <div
            style={{
              borderTop: '1px solid rgba(252,248,242,0.16)',
              paddingTop: 28,
              maxWidth: 880,
            }}
          >
            <div
              style={{
                fontSize: isPortrait ? 28 : 24,
                color: 'rgba(252,248,242,0.78)',
                marginBottom: 12,
              }}
            >
              {slide.blessingEn}
            </div>
            <div
              dir="rtl"
              style={{
                fontSize: isPortrait ? 28 : 24,
                fontWeight: 600,
                color: '#F3C7A4',
              }}
            >
              {slide.blessingAr}
            </div>
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};

const PhotoSlideScene: React.FC<{
  slide: Extract<RecapSlide, { kind: 'photo' }>;
  durationInFrames: number;
  isPortrait: boolean;
}> = ({ slide, durationInFrames, isPortrait }) => {
  const frame = useCurrentFrame();
  const zoom = interpolate(frame, [0, durationInFrames], [1, 1.065], {
    extrapolateRight: 'clamp',
  });
  const panDirection = slide.motionVariant % 2 === 0 ? 1 : -1;
  const tx = interpolate(frame, [0, durationInFrames], [-14 * panDirection, 14 * panDirection], {
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        padding: isPortrait ? '110px 56px 190px' : '64px 120px 140px',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <div
        style={{
          maxWidth: '100%',
          maxHeight: '100%',
          borderRadius: 28,
          overflow: 'hidden',
          border: '2px solid rgba(252, 248, 242, 0.24)',
          boxShadow: '0 28px 70px rgba(0,0,0,0.52)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Img
          src={slide.photoUrl}
          style={{
            maxWidth: '100%',
            maxHeight: '100%',
            width: 'auto',
            height: 'auto',
            objectFit: 'contain',
            transform: `scale(${zoom}) translate3d(${tx}px, 0, 0)`,
          }}
        />
      </div>

      <div
        style={{
          position: 'absolute',
          left: isPortrait ? 56 : 120,
          right: isPortrait ? 56 : 120,
          bottom: isPortrait ? 64 : 42,
        }}
      >
        <div
          style={{
            fontSize: isPortrait ? 22 : 18,
            fontWeight: 900,
            letterSpacing: '0.2em',
            color: '#D97746',
            textTransform: 'uppercase',
            marginBottom: 6,
          }}
        >
          Chapter {String(slide.chapterNumber).padStart(2, '0')} • {slide.dateLabel}
        </div>
        <div
          style={{
            fontSize: isPortrait ? 42 : 34,
            fontWeight: 900,
            color: '#FCF8F2',
          }}
        >
          {slide.albumTitle}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const DiptychSlideScene: React.FC<{
  slide: Extract<RecapSlide, { kind: 'diptych' }>;
  durationInFrames: number;
  isPortrait: boolean;
}> = ({ slide, durationInFrames, isPortrait }) => {
  const frame = useCurrentFrame();
  const zoomA = interpolate(frame, [0, durationInFrames], [1, 1.05], { extrapolateRight: 'clamp' });
  const zoomB = interpolate(frame, [0, durationInFrames], [1.05, 1], { extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill
      style={{
        padding: isPortrait ? '100px 52px 185px' : '64px 100px 140px',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: isPortrait ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: isPortrait ? 28 : 34,
        }}
      >
        {[
          { url: slide.photoUrls[0], scale: zoomA },
          { url: slide.photoUrls[1], scale: zoomB },
        ].map((item, idx) => (
          <div
            key={item.url + idx}
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 0,
              maxHeight: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div
              style={{
                maxWidth: '100%',
                maxHeight: '100%',
                borderRadius: 24,
                overflow: 'hidden',
                border: '2px solid rgba(252,248,242,0.24)',
                boxShadow: '0 24px 60px rgba(0,0,0,0.48)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Img
                src={item.url}
                style={{
                  maxWidth: '100%',
                  maxHeight: '100%',
                  width: 'auto',
                  height: 'auto',
                  objectFit: 'contain',
                  transform: `scale(${item.scale})`,
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          position: 'absolute',
          left: isPortrait ? 52 : 100,
          right: isPortrait ? 52 : 100,
          bottom: isPortrait ? 60 : 42,
        }}
      >
        <div
          style={{
            fontSize: isPortrait ? 22 : 18,
            fontWeight: 900,
            letterSpacing: '0.2em',
            color: '#D97746',
            textTransform: 'uppercase',
            marginBottom: 6,
          }}
        >
          Chapter {String(slide.chapterNumber).padStart(2, '0')} • {slide.dateLabel}
        </div>
        <div
          style={{
            fontSize: isPortrait ? 42 : 34,
            fontWeight: 900,
            color: '#FCF8F2',
          }}
        >
          {slide.albumTitle}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const StatsSlideScene: React.FC<{
  slide: Extract<RecapSlide, { kind: 'stats' }>;
  durationInFrames: number;
  isPortrait: boolean;
}> = ({ slide, durationInFrames, isPortrait }) => {
  const frame = useCurrentFrame();
  const countPct = interpolate(frame, [6, Math.min(85, durationInFrames * 0.6)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const cards = [
    { value: slide.stats.gatheringsCount, label: 'Gatherings' },
    { value: slide.stats.photosCount, label: 'Memories Captured' },
    { value: slide.stats.memberCount, label: 'Family Members' },
    { value: slide.stats.versesCount, label: 'Verses Shared' },
    { value: slide.stats.giftsCount, label: 'Gifts of Love' },
    { value: slide.stats.challengeSolvesCount, label: 'Quests Solved' },
  ].filter(c => c.value > 0);

  return (
    <AbsoluteFill
      style={{
        justifyContent: 'center',
        alignItems: 'center',
        padding: isPortrait ? '90px 54px' : '70px 130px',
        textAlign: 'center',
      }}
    >
      <div
        style={{
          fontSize: isPortrait ? 24 : 20,
          fontWeight: 900,
          letterSpacing: '0.24em',
          color: '#D97746',
          textTransform: 'uppercase',
          marginBottom: 10,
        }}
      >
        {slide.seasonTitle} In Numbers
      </div>

      <div
        style={{
          fontSize: isPortrait ? 60 : 56,
          fontWeight: 900,
          color: '#FCF8F2',
          marginBottom: 42,
        }}
      >
        Together as One Family
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isPortrait ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)',
          gap: isPortrait ? 24 : 28,
          width: '100%',
          maxWidth: isPortrait ? 920 : 1260,
          marginBottom: 48,
        }}
      >
        {cards.map(card => (
          <div
            key={card.label}
            style={{
              borderRadius: 28,
              backgroundColor: 'rgba(252, 248, 242, 0.08)',
              border: '1.5px solid rgba(252, 248, 242, 0.16)',
              padding: isPortrait ? '36px 20px' : '32px 24px',
            }}
          >
            <div
              style={{
                fontSize: isPortrait ? 64 : 60,
                fontWeight: 900,
                color: '#F3C7A4',
                lineHeight: 1.05,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {Math.round(card.value * countPct).toLocaleString()}
            </div>
            <div
              style={{
                fontSize: isPortrait ? 24 : 21,
                fontWeight: 700,
                color: 'rgba(252,248,242,0.8)',
                marginTop: 10,
              }}
            >
              {card.label}
            </div>
          </div>
        ))}
      </div>

      <div style={{ maxWidth: 960 }}>
        <div
          style={{
            fontFamily: 'Georgia, serif',
            fontStyle: 'italic',
            fontSize: isPortrait ? 29 : 25,
            color: 'rgba(252,248,242,0.9)',
            marginBottom: 14,
          }}
        >
          &ldquo;{slide.verseEn}&rdquo;
        </div>
        <div
          dir="rtl"
          style={{
            fontSize: isPortrait ? 31 : 27,
            fontWeight: 700,
            color: '#F3C7A4',
            marginBottom: 14,
          }}
        >
          &laquo;{slide.verseAr}&raquo;
        </div>
        <div
          style={{
            fontSize: isPortrait ? 20 : 18,
            fontWeight: 800,
            letterSpacing: '0.16em',
            color: '#D97746',
            textTransform: 'uppercase',
          }}
        >
          {slide.refEn} • {slide.refAr}
        </div>
      </div>
    </AbsoluteFill>
  );
};
