import React from 'react';
import { Composition } from 'remotion';
import generated from './generated-recap.json';
import type { RecapStoryboard } from '../../src/lib/semesterRecap';
import {
  RECAP_FPS,
  SemesterRecapVideo,
  buildSequenceTimeline,
  type SemesterRecapVideoProps,
} from './SemesterRecapVideo';

const data = generated as {
  hasMusic: boolean;
  storyboard: RecapStoryboard;
};

const { totalFrames } = buildSequenceTimeline(data.storyboard.slides, RECAP_FPS);

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="UpperRoomRecapLandscape"
        component={SemesterRecapVideo}
        durationInFrames={totalFrames}
        fps={RECAP_FPS}
        width={1920}
        height={1080}
        defaultProps={
          {
            storyboard: data.storyboard,
            hasMusic: data.hasMusic,
            orientation: 'landscape',
          } satisfies SemesterRecapVideoProps
        }
      />
      <Composition
        id="UpperRoomRecapPortrait"
        component={SemesterRecapVideo}
        durationInFrames={totalFrames}
        fps={RECAP_FPS}
        width={1080}
        height={1920}
        defaultProps={
          {
            storyboard: data.storyboard,
            hasMusic: data.hasMusic,
            orientation: 'portrait',
          } satisfies SemesterRecapVideoProps
        }
      />
    </>
  );
};
