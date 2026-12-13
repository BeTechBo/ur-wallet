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

export type RecapMode = 'highlights' | 'full';

export type RecapSlide =
  | {
      id: string;
      kind: 'opening';
      durationMs: number;
      seasonTitle: string;
      photoUrl: string | null;
    }
  | {
      id: string;
      kind: 'shot';
      durationMs: number;
      photoUrl: string;
      motionVariant: number;
      /** Shown subtly as a lower-third on the first shot of each gathering */
      eventLabel: string | null;
      dateLabel: string | null;
    }
  | {
      id: string;
      kind: 'closing';
      durationMs: number;
      seasonTitle: string;
      photoUrl: string | null;
      verseEn: string;
      verseAr: string;
      refEn: string;
      logoUrl: string;
    };

export type RecapStoryboard = {
  seasonAlbum: RecapAlbum;
  slides: RecapSlide[];
  totalDurationMs: number;
  photoUrls: string[];
  totalPhotosCount: number;
};

export function formatShortReelDate(dateStr: string | null): string | null {
  if (!dateStr) return null;
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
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

/**
 * Builds a clean, photo-first visual reel with no empty title cards or stat boxes:
 * opening hero shot -> chronological photo flow with subtle lower-third labels -> quiet closing frame.
 */
export function buildSemesterRecap(params: {
  seasonAlbum: RecapAlbum;
  allAlbums: RecapAlbum[];
  mode?: RecapMode;
}): RecapStoryboard {
  const { seasonAlbum, allAlbums, mode = 'highlights' } = params;
  const descendants = sortAlbumsChronologically(collectDescendantAlbums(seasonAlbum.id, allAlbums));
  const chaptersRaw = descendants.length > 0 ? descendants : [seasonAlbum];
  const chapters = chaptersRaw.filter(ch => (ch.memory_photos?.length || 0) > 0);

  const totalPhotosCount = getAlbumTotalPhotos(seasonAlbum, allAlbums);
  const allShots: Array<{ url: string; eventLabel: string | null; dateLabel: string | null }> = [];

  for (const chapter of chapters) {
    const photos = chapter.memory_photos || [];
    const chosen = mode === 'full' ? photos : pickEvenlySpaced(photos, photos.length >= 6 ? 3 : 2);
    const dateLabel = formatShortReelDate(chapter.event_date);

    chosen.forEach((photo, idx) => {
      allShots.push({
        url: photo.url,
        eventLabel: idx === 0 ? chapter.title : null,
        dateLabel: idx === 0 ? dateLabel : null,
      });
    });
  }

  const openingPhoto = allShots[0]?.url || seasonAlbum.cover_url || null;
  const closingPhoto = allShots[allShots.length - 1]?.url || openingPhoto;

  const slides: RecapSlide[] = [];

  slides.push({
    id: `opening-${seasonAlbum.id}`,
    kind: 'opening',
    durationMs: 2800,
    seasonTitle: seasonAlbum.title,
    photoUrl: openingPhoto,
  });

  // Skip duplicating the exact opening shot if we have plenty of photos
  const reelShots = allShots.length > 3 ? allShots.slice(1) : allShots;
  reelShots.forEach((shot, i) => {
    slides.push({
      id: `shot-${i}-${shot.url.slice(-14)}`,
      kind: 'shot',
      durationMs: mode === 'full' ? 1900 : 2150,
      photoUrl: shot.url,
      motionVariant: i % 4,
      eventLabel: shot.eventLabel,
      dateLabel: shot.dateLabel,
    });
  });

  slides.push({
    id: `closing-${seasonAlbum.id}`,
    kind: 'closing',
    durationMs: 3800,
    seasonTitle: seasonAlbum.title,
    photoUrl: closingPhoto,
    verseEn: 'Behold, how good and how pleasant it is for brethren to dwell together in unity.',
    verseAr: 'هُوَذَا مَا أَحْسَنَ وَمَا أَجْمَلَ أَنْ يَسْكُنَ الإِخْوَةُ مَعًا.',
    refEn: 'Psalm 133:1',
    logoUrl: '/logo.jpg',
  });

  const totalDurationMs = slides.reduce((sum, s) => sum + s.durationMs, 0);
  const urlSet = new Set<string>();
  for (const s of slides) {
    if (s.kind === 'opening' && s.photoUrl) urlSet.add(s.photoUrl);
    if (s.kind === 'shot') urlSet.add(s.photoUrl);
    if (s.kind === 'closing') {
      if (s.photoUrl) urlSet.add(s.photoUrl);
      urlSet.add(s.logoUrl);
    }
  }

  return {
    seasonAlbum,
    slides,
    totalDurationMs,
    photoUrls: Array.from(urlSet),
    totalPhotosCount,
  };
}
