import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
} from 'remotion';
import type { RecapSlide, RecapStoryboard } from '../../src/lib/semesterRecap';

export const RECAP_FPS = 30;
export const OVERLAP_FRAMES = 10;

export function getSlideFrames(durationMs: number, fps = RECAP_FPS): number {
  return Math.max(36, Math.round((durationMs / 1000) * fps));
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
        backgroundColor: '#080908',
        color: '#FFFFFF',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      {hasMusic && (
        <Audio
          src={staticFile('music.mp3')}
          volume={f => {
            const fadeIn = interpolate(f, [0, 45], [0, 0.9], { extrapolateRight: 'clamp' });
            const fadeOut = interpolate(
              f,
              [Math.max(0, totalFrames - 75), totalFrames],
              [0.9, 0],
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
          <ReelScene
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

const ReelScene: React.FC<{
  slide: RecapSlide;
  durationInFrames: number;
  isFirst: boolean;
  isLast: boolean;
  orientation: 'landscape' | 'portrait';
}> = ({ slide, durationInFrames, isFirst, isLast, orientation }) => {
  const frame = useCurrentFrame();
  const isPortrait = orientation === 'portrait';

  const fadeIn = isFirst
    ? interpolate(frame, [0, 12], [0, 1], { extrapolateRight: 'clamp' })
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

  if (slide.kind === 'opening') {
    const zoom = interpolate(frame, [0, durationInFrames], [1.06, 1], { extrapolateRight: 'clamp' });
    const titleOpacity = interpolate(frame, [6, 24], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

    return (
      <AbsoluteFill style={{ opacity, backgroundColor: '#080908' }}>
        {slide.photoUrl && (
          <Img
            src={slide.photoUrl}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${zoom})`,
            }}
          />
        )}
        <AbsoluteFill style={{ backgroundColor: 'rgba(8, 10, 9, 0.56)' }} />
        <AbsoluteFill
          style={{
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            padding: 64,
            opacity: titleOpacity,
          }}
        >
          <div
            style={{
              fontSize: isPortrait ? 24 : 18,
              letterSpacing: '0.34em',
              textTransform: 'uppercase',
              fontWeight: 600,
              color: 'rgba(255,255,255,0.75)',
              marginBottom: 14,
            }}
          >
            The Upper Room
          </div>
          <div
            style={{
              fontFamily: 'Georgia, serif',
              fontSize: isPortrait ? 92 : 88,
              fontWeight: 700,
              lineHeight: 1.06,
              color: '#FFFFFF',
            }}
          >
            {slide.seasonTitle}
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  if (slide.kind === 'shot') {
    const zoom = interpolate(frame, [0, durationInFrames], [1, 1.055], {
      extrapolateRight: 'clamp',
    });
    const dir = slide.motionVariant % 2 === 0 ? 1 : -1;
    const tx = interpolate(frame, [0, durationInFrames], [-10 * dir, 10 * dir], {
      extrapolateRight: 'clamp',
    });

    const labelOpacity = interpolate(
      frame,
      [4, 16, Math.max(20, durationInFrames - 12), durationInFrames],
      [0, 1, 1, 0],
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
    );

    return (
      <AbsoluteFill style={{ opacity, backgroundColor: '#080908' }}>
        {/* Blurred ambient fill for portrait-in-landscape or landscape-in-portrait */}
        <AbsoluteFill style={{ overflow: 'hidden' }}>
          <Img
            src={slide.photoUrl}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              filter: 'blur(36px) brightness(0.45)',
              transform: 'scale(1.12)',
            }}
          />
        </AbsoluteFill>

        {/* Full sharp image without decorative borders or boxes */}
        <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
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
        </AbsoluteFill>

        {slide.eventLabel && (
          <>
            <AbsoluteFill
              style={{
                background:
                  'linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.25) 22%, rgba(0,0,0,0) 42%)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: isPortrait ? 52 : 76,
                right: isPortrait ? 52 : 76,
                bottom: isPortrait ? 86 : 56,
                opacity: labelOpacity,
              }}
            >
              {slide.dateLabel && (
                <div
                  style={{
                    fontSize: isPortrait ? 20 : 15,
                    fontWeight: 600,
                    letterSpacing: '0.24em',
                    textTransform: 'uppercase',
                    color: 'rgba(255,255,255,0.75)',
                    marginBottom: 8,
                  }}
                >
                  {slide.dateLabel}
                </div>
              )}
              <div
                style={{
                  fontFamily: 'Georgia, serif',
                  fontSize: isPortrait ? 48 : 42,
                  fontWeight: 700,
                  color: '#FFFFFF',
                  textShadow: '0 2px 18px rgba(0,0,0,0.55)',
                }}
              >
                {slide.eventLabel}
              </div>
            </div>
          </>
        )}
      </AbsoluteFill>
    );
  }

  if (slide.kind === 'stats') {
    const zoom = interpolate(frame, [0, durationInFrames], [1, 1.045], { extrapolateRight: 'clamp' });
    const textOpacity = interpolate(frame, [6, 22], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    const rows = [
      { value: slide.stats.meetingsCount, label: 'Meetings together' },
      { value: slide.stats.versesSent, label: 'Bible verses sent' },
      { value: slide.stats.giftsSent, label: 'Gifts sent' },
      { value: slide.stats.memberCount, label: 'Members' },
    ].filter(r => r.value > 0);

    return (
      <AbsoluteFill style={{ opacity, backgroundColor: '#080908' }}>
        {slide.photoUrl && (
          <Img
            src={slide.photoUrl}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${zoom})`,
            }}
          />
        )}
        <AbsoluteFill style={{ backgroundColor: 'rgba(8, 10, 9, 0.78)' }} />
        <AbsoluteFill
          style={{
            justifyContent: 'center',
            alignItems: 'center',
            padding: isPortrait ? '80px 72px' : '70px 140px',
            opacity: textOpacity,
          }}
        >
          <div style={{ width: '100%', maxWidth: isPortrait ? 840 : 680 }}>
            <div
              style={{
                fontSize: isPortrait ? 20 : 15,
                letterSpacing: '0.28em',
                textTransform: 'uppercase',
                fontWeight: 600,
                color: 'rgba(255,255,255,0.55)',
                marginBottom: 28,
              }}
            >
              {slide.seasonTitle}
            </div>
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.16)' }}>
              {rows.map(row => (
                <div
                  key={row.label}
                  style={{
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    padding: isPortrait ? '28px 0' : '22px 0',
                    borderBottom: '1px solid rgba(255,255,255,0.16)',
                    gap: 32,
                  }}
                >
                  <span
                    style={{
                      fontFamily: 'Georgia, serif',
                      fontSize: isPortrait ? 60 : 52,
                      fontWeight: 700,
                      color: '#FFFFFF',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {row.value.toLocaleString()}
                  </span>
                  <span
                    style={{
                      fontSize: isPortrait ? 28 : 22,
                      color: 'rgba(255,255,255,0.78)',
                      fontWeight: 400,
                    }}
                  >
                    {row.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  // Closing
  const zoom = interpolate(frame, [0, durationInFrames], [1, 1.045], { extrapolateRight: 'clamp' });
  const textOpacity = interpolate(frame, [8, 28], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ opacity, backgroundColor: '#080908' }}>
      {slide.photoUrl && (
        <Img
          src={slide.photoUrl}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: `scale(${zoom})`,
          }}
        />
      )}
      <AbsoluteFill style={{ backgroundColor: 'rgba(8, 10, 9, 0.72)' }} />
      <AbsoluteFill
        style={{
          justifyContent: 'center',
          alignItems: 'center',
          textAlign: 'center',
          padding: isPortrait ? '80px 64px' : '70px 140px',
          opacity: textOpacity,
        }}
      >
        <div
          style={{
            width: isPortrait ? 120 : 100,
            height: isPortrait ? 120 : 100,
            borderRadius: 24,
            overflow: 'hidden',
            border: '1.5px solid rgba(255,255,255,0.28)',
            marginBottom: 34,
          }}
        >
          <Img
            src={staticFile('logo.jpg')}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </div>

        <div
          style={{
            fontFamily: 'Georgia, serif',
            fontStyle: 'italic',
            fontSize: isPortrait ? 34 : 30,
            lineHeight: 1.5,
            color: '#FFFFFF',
            maxWidth: 960,
            marginBottom: 18,
          }}
        >
          &ldquo;{slide.verseEn}&rdquo;
        </div>

        <div
          dir="rtl"
          style={{
            fontSize: isPortrait ? 34 : 29,
            fontWeight: 600,
            lineHeight: 1.6,
            color: 'rgba(255,255,255,0.9)',
            marginBottom: 28,
          }}
        >
          &laquo;{slide.verseAr}&raquo;
        </div>

        <div
          style={{
            fontSize: isPortrait ? 20 : 16,
            letterSpacing: '0.22em',
            textTransform: 'uppercase',
            fontWeight: 600,
            color: 'rgba(255,255,255,0.6)',
          }}
        >
          {slide.refEn} • The Upper Room · {slide.seasonTitle}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
