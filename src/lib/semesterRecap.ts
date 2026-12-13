export type RecapPhoto = {
  id: string;
  url: string;
};

export type RecapAlbum = {
  id: string;
  parent_id?: string | null;
  title: string;
  description: string | null;
  event_date: string | null;
  cover_url: string | null;
  memory_photos: RecapPhoto[];
};

export type RecapStats = {
  gatheringsCount: number;
  photosCount: number;
  memberCount: number;
  versesCount: number;
  giftsCount: number;
  challengeSolvesCount: number;
};

export type RecapMode = 'highlights' | 'full';

export type RecapSlide =
  | {
      id: string;
      kind: 'intro';
      durationMs: number;
      seasonTitle: string;
      subtitle: string;
      subtitleAr: string;
      verseEn: string;
      verseAr: string;
      refEn: string;
      refAr: string;
      heroUrl: string | null;
    }
  | {
      id: string;
      kind: 'chapter';
      durationMs: number;
      chapterNumber: number;
      totalChapters: number;
      title: string;
      dateLabel: string;
      description: string | null;
      photoCount: number;
      coverUrl: string | null;
    }
  | {
      id: string;
      kind: 'photo';
      durationMs: number;
      chapterNumber: number;
      albumTitle: string;
      dateLabel: string;
      photoUrl: string;
      motionVariant: number;
      caption: string | null;
      isSoloFeature: boolean;
    }
  | {
      id: string;
      kind: 'diptych';
      durationMs: number;
      chapterNumber: number;
      albumTitle: string;
      dateLabel: string;
      photoUrls: [string, string];
    }
  | {
      id: string;
      kind: 'stats';
      durationMs: number;
      seasonTitle: string;
      stats: RecapStats;
      verseEn: string;
      verseAr: string;
      refEn: string;
      refAr: string;
    }
  | {
      id: string;
      kind: 'outro';
      durationMs: number;
      seasonTitle: string;
      messageEn: string;
      messageAr: string;
      blessingEn: string;
      blessingAr: string;
      logoUrl: string;
    };

export type RecapStoryboard = {
  seasonAlbum: RecapAlbum;
  slides: RecapSlide[];
  totalDurationMs: number;
  photoUrls: string[];
  stats: RecapStats;
};

const INTRO_VERSE = {
  verseEn: 'For where two or three are gathered together in My name, I am there in the midst of them.',
  verseAr: 'لأَنَّهُ حَيْثُمَا اجْتَمَعَ اثْنَانِ أَوْ ثَلاَثَةٌ بِاسْمِي فَهُنَاكَ أَكُونُ فِي وَسْطِهِمْ.',
  refEn: 'Matthew 18:20',
  refAr: 'متى ١٨: ٢٠',
};

const STATS_VERSE = {
  verseEn: 'Behold, how good and how pleasant it is for brethren to dwell together in unity!',
  verseAr: 'هُوَذَا مَا أَحْسَنَ وَمَا أَجْمَلَ أَنْ يَسْكُنَ الإِخْوَةُ مَعًا!',
  refEn: 'Psalm 133:1',
  refAr: 'مزمور ١٣٣: ١',
};

export function formatRecapDate(dateStr: string | null): string {
  if (!dateStr) return 'A Night to Remember';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function collectDescendantAlbums(rootId: string, albums: RecapAlbum[]): RecapAlbum[] {
  const directChildren = albums.filter(a => a.parent_id === rootId);
  const nested: RecapAlbum[] = [];
  for (const child of directChildren) {
    nested.push(child);
    nested.push(...collectDescendantAlbums(child.id, albums));
  }
  return nested;
}

function sortAlbumsChronologically(list: RecapAlbum[]): RecapAlbum[] {
  return [...list].sort((a, b) => {
    const da = a.event_date || '9999-12-31';
    const db = b.event_date || '9999-12-31';
    if (da !== db) return da.localeCompare(db);
    return a.title.localeCompare(b.title);
  });
}

function pickEvenlySpaced<T>(items: T[], maxCount: number): T[] {
  if (items.length <= maxCount) return items;
  if (maxCount <= 0) return [];
  if (maxCount === 1) return [items[0]];

  const result: T[] = [];
  const step = (items.length - 1) / (maxCount - 1);
  for (let i = 0; i < maxCount; i++) {
    result.push(items[Math.round(i * step)]);
  }
  return result;
}

export function getAlbumTotalPhotos(album: RecapAlbum, allAlbums: RecapAlbum[]): number {
  const direct = album.memory_photos?.length || 0;
  const children = allAlbums.filter(a => a.parent_id === album.id);
  return direct + children.reduce((sum, c) => sum + getAlbumTotalPhotos(c, allAlbums), 0);
}

export function getAlbumCoverUrl(album: RecapAlbum, allAlbums: RecapAlbum[]): string | null {
  if (album.cover_url) return album.cover_url;
  if (album.memory_photos?.length > 0) return album.memory_photos[0].url;
  const children = sortAlbumsChronologically(allAlbums.filter(a => a.parent_id === album.id));
  for (const child of children) {
    const cover = getAlbumCoverUrl(child, allAlbums);
    if (cover) return cover;
  }
  return null;
}

/**
 * Builds a chronological, bilingual story sequence for a season album
 * (or a single gathering album if launched from inside a leaf album).
 */
export function buildSemesterRecap(params: {
  seasonAlbum: RecapAlbum;
  allAlbums: RecapAlbum[];
  stats?: Partial<RecapStats>;
  mode?: RecapMode;
}): RecapStoryboard {
  const { seasonAlbum, allAlbums, mode = 'highlights' } = params;
  const descendants = sortAlbumsChronologically(collectDescendantAlbums(seasonAlbum.id, allAlbums));

  // Treat chapters as child albums that have photos; fallback to the selected album itself if leaf.
  const chaptersRaw = descendants.length > 0 ? descendants : [seasonAlbum];
  const chapters = chaptersRaw.filter(ch => (ch.memory_photos?.length || 0) > 0);
  const effectiveChapters = chapters.length > 0 ? chapters : [seasonAlbum];

  const totalPhotosInSeason = getAlbumTotalPhotos(seasonAlbum, allAlbums);
  const stats: RecapStats = {
    gatheringsCount: descendants.length > 0 ? descendants.length : 1,
    photosCount: totalPhotosInSeason,
    memberCount: params.stats?.memberCount ?? 0,
    versesCount: params.stats?.versesCount ?? 0,
    giftsCount: params.stats?.giftsCount ?? 0,
    challengeSolvesCount: params.stats?.challengeSolvesCount ?? 0,
  };

  const slides: RecapSlide[] = [];
  const heroUrl = getAlbumCoverUrl(seasonAlbum, allAlbums);

  slides.push({
    id: `intro-${seasonAlbum.id}`,
    kind: 'intro',
    durationMs: 5200,
    seasonTitle: seasonAlbum.title,
    subtitle: 'Every gathering. Every prayer. Every laugh.',
    subtitleAr: 'كل اجتماع، كل صلاة، كل ضحكة معاً',
    verseEn: INTRO_VERSE.verseEn,
    verseAr: INTRO_VERSE.verseAr,
    refEn: INTRO_VERSE.refEn,
    refAr: INTRO_VERSE.refAr,
    heroUrl,
  });

  let motionCounter = 0;

  effectiveChapters.forEach((chapter, chapterIdx) => {
    const photos = chapter.memory_photos || [];
    const chapterNumber = chapterIdx + 1;
    const dateLabel = formatRecapDate(chapter.event_date);

    // Choose photos for this chapter
    const selectedPhotos =
      mode === 'full' ? photos : pickEvenlySpaced(photos, photos.length >= 6 ? 3 : 2);

    if (selectedPhotos.length === 1) {
      // Single-photo chapters combine chapter metadata right onto the photo slide to keep pacing tight
      slides.push({
        id: `photo-${chapter.id}-${selectedPhotos[0].id}`,
        kind: 'photo',
        durationMs: 3600,
        chapterNumber,
        albumTitle: chapter.title,
        dateLabel,
        photoUrl: selectedPhotos[0].url,
        motionVariant: motionCounter++ % 4,
        caption: chapter.description,
        isSoloFeature: true,
      });
      return;
    }

    if (selectedPhotos.length > 1) {
      slides.push({
        id: `chapter-${chapter.id}`,
        kind: 'chapter',
        durationMs: 2400,
        chapterNumber,
        totalChapters: effectiveChapters.length,
        title: chapter.title,
        dateLabel,
        description: chapter.description,
        photoCount: photos.length,
        coverUrl: chapter.cover_url || selectedPhotos[0]?.url || null,
      });
    }

    // Alternate solo hero frames and warm 2-photo diptychs when a chapter has 3+ selected photos
    let i = 0;
    while (i < selectedPhotos.length) {
      const remaining = selectedPhotos.length - i;
      if (remaining >= 3 || (remaining === 2 && i > 0)) {
        slides.push({
          id: `diptych-${chapter.id}-${selectedPhotos[i].id}`,
          kind: 'diptych',
          durationMs: 3500,
          chapterNumber,
          albumTitle: chapter.title,
          dateLabel,
          photoUrls: [selectedPhotos[i].url, selectedPhotos[i + 1].url],
        });
        i += 2;
      } else {
        slides.push({
          id: `photo-${chapter.id}-${selectedPhotos[i].id}`,
          kind: 'photo',
          durationMs: 3200,
          chapterNumber,
          albumTitle: chapter.title,
          dateLabel,
          photoUrl: selectedPhotos[i].url,
          motionVariant: motionCounter++ % 4,
          caption: i === 0 ? chapter.description : null,
          isSoloFeature: false,
        });
        i += 1;
      }
    }
  });

  slides.push({
    id: `stats-${seasonAlbum.id}`,
    kind: 'stats',
    durationMs: 5600,
    seasonTitle: seasonAlbum.title,
    stats,
    verseEn: STATS_VERSE.verseEn,
    verseAr: STATS_VERSE.verseAr,
    refEn: STATS_VERSE.refEn,
    refAr: STATS_VERSE.refAr,
  });

  slides.push({
    id: `outro-${seasonAlbum.id}`,
    kind: 'outro',
    durationMs: 5200,
    seasonTitle: seasonAlbum.title,
    messageEn: 'Thank you for being part of The Upper Room',
    messageAr: 'شكراً لكونكم جزءاً من عائلة العلية',
    blessingEn: 'The Lord bless you and keep you through every season ahead.',
    blessingAr: 'الرب يبارككم ويحفظكم في كل الأيام القادمة.',
    logoUrl: '/logo.jpg',
  });

  const totalDurationMs = slides.reduce((sum, s) => sum + s.durationMs, 0);
  const urlSet = new Set<string>();
  for (const s of slides) {
    if (s.kind === 'intro' && s.heroUrl) urlSet.add(s.heroUrl);
    if (s.kind === 'chapter' && s.coverUrl) urlSet.add(s.coverUrl);
    if (s.kind === 'photo') urlSet.add(s.photoUrl);
    if (s.kind === 'diptych') {
      urlSet.add(s.photoUrls[0]);
      urlSet.add(s.photoUrls[1]);
    }
    if (s.kind === 'outro') urlSet.add(s.logoUrl);
  }

  return {
    seasonAlbum,
    slides,
    totalDurationMs,
    photoUrls: Array.from(urlSet),
    stats,
  };
}
