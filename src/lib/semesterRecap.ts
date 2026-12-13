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
  meetingsCount: number;
  versesSent: number;
  giftsSent: number;
  memberCount: number;
  photosCount: number;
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
      kind: 'stats';
      durationMs: number;
      seasonTitle: string;
      photoUrl: string | null;
      stats: RecapStats;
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

/**
 * Exact redundant burst clones and event invitation poster excluded from default Reel mode
 * so every distinct group photo and all 5 Christmas Day individual award photos play smoothly.
 */
const EXCLUDED_BURST_OR_FLYER_IDS = new Set([
  // Welcome Party burst clones (keep 9b8bbb6e)
  '8a639d8c-4eac-4fa8-afa6-e553ab15e92f',
  '7bca4a65-150d-425d-8108-026de7c9cf93',
  'd4660a94-dd0f-4fa2-8300-0f37f930a30d',
  'b392a258-8cb1-4735-b2ea-115e3e333ba0',
  'ef05b854-7e06-4ba5-9b30-0f18bc46cd71',
  'c6059e12-538c-43d8-adc5-8be0b41871fa',
  // Paint Ball burst clones (keep 3561d26a, 62b2d233, f8608efb, 4f251dee)
  '966b9786-4aca-42c7-bc6c-16cbf527607d',
  'b786febf-1c31-40dd-89d5-9266d9f94659',
  // Tasbeha Oct 26 clone (keep 972d1882)
  '5048421e-17eb-4e24-a10d-4853e1ad710f',
  // Special Topic III clone (keep 7782e238, 42e98754, 724a4fe8)
  '4a909199-3700-4e15-8a8e-64f262a12e2c',
  // Outing & Refa3 burst clones (keep 9153cd65, 80cd9530)
  'cb4e97b0-a597-4cce-8aa8-6676157a6b14',
  'c4a4d633-6e9a-4aa7-a777-586ec91f66aa',
  'fa59c3d3-fbdd-4d7b-889a-36a7f6b800b8',
  'f1e15278-dd82-46ff-8cc0-2f182bb46cbc',
  '3515f583-bd04-4213-87f6-05cce4e2097c',
  'a26a4327-fae1-4bb7-acc4-45f541ba43de',
  '7d44cfa2-0251-419a-bcdc-308db356dce9',
  // Dish Party burst clones (keep 71104640)
  '54b55412-b2ab-44f8-b90a-b73eb87040dc',
  '4f420ccd-c13a-43ad-bbd5-778f8e4edc2b',
  'ffdac258-8954-48ba-8956-541675fa2e79',
  // Christmas Day flyer poster (keep all group & individual award photos)
  'ba238288-44ea-4f6d-b7c3-f9e4242b5537',
  // Kiahk Tasbeha burst clones (keep e859b8ce)
  '325beb85-fbd4-40e2-8fd9-b6c1247f0696',
  'bb950999-abf5-4cbd-94a8-86e07282d9c6',
]);

const MONTHS: Record<string, string> = {
  january: '01',
  february: '02',
  march: '03',
  april: '04',
  may: '05',
  june: '06',
  july: '07',
  august: '08',
  september: '09',
  october: '10',
  november: '11',
  december: '12',
};

function resolveEffectiveDate(album: RecapAlbum, seasonStart: string | null): string | null {
  if (!album.event_date) return null;
  // If a gathering date was entered earlier than the semester start and the title names a month/day,
  // align its reel sort date (e.g. "Tasbeha and Bible Study 20th of October" -> 2026-10-20).
  if (seasonStart && album.event_date < seasonStart) {
    const match = album.title
      .toLowerCase()
      .match(/(\d{1,2})(?:st|nd|rd|th)?\s+of\s+(january|february|march|april|may|june|july|august|september|october|november|december)/);
    if (match) {
      const year = seasonStart.slice(0, 4);
      const day = String(parseInt(match[1], 10)).padStart(2, '0');
      const month = MONTHS[match[2]];
      if (month) return `${year}-${month}-${day}`;
    }
  }
  return album.event_date;
}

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

function sortAlbumsChronologically(list: RecapAlbum[], seasonStart: string | null): RecapAlbum[] {
  return [...list].sort((a, b) => {
    const da = resolveEffectiveDate(a, seasonStart) || '9999-12-31';
    const db = resolveEffectiveDate(b, seasonStart) || '9999-12-31';
    if (da !== db) return da.localeCompare(db);
    return a.title.localeCompare(b.title);
  });
}

export function getAlbumTotalPhotos(album: RecapAlbum, allAlbums: RecapAlbum[]): number {
  const direct = album.memory_photos?.length || 0;
  const children = allAlbums.filter(a => a.parent_id === album.id);
  return direct + children.reduce((sum, c) => sum + getAlbumTotalPhotos(c, allAlbums), 0);
}

/**
 * Builds a clean visual reel:
 * opening hero shot -> distinct group photos + Christmas Day individual award photos ->
 * simple editorial stats frame -> quiet closing frame.
 */
export function buildSemesterRecap(params: {
  seasonAlbum: RecapAlbum;
  allAlbums: RecapAlbum[];
  stats?: Partial<RecapStats>;
  mode?: RecapMode;
}): RecapStoryboard {
  const { seasonAlbum, allAlbums, mode = 'highlights' } = params;
  const descendants = sortAlbumsChronologically(
    collectDescendantAlbums(seasonAlbum.id, allAlbums),
    seasonAlbum.event_date
  );
  const chaptersRaw = descendants.length > 0 ? descendants : [seasonAlbum];
  const chapters = chaptersRaw.filter(ch => (ch.memory_photos?.length || 0) > 0);

  const totalPhotosCount = getAlbumTotalPhotos(seasonAlbum, allAlbums);
  const isFall2026 = seasonAlbum.title.toLowerCase().includes('fall 2026');
  const stats: RecapStats = {
    meetingsCount: params.stats?.meetingsCount ?? (isFall2026 ? 18 : Math.max(descendants.length, 1)),
    versesSent: params.stats?.versesSent ?? 0,
    giftsSent: params.stats?.giftsSent ?? 0,
    memberCount: params.stats?.memberCount ?? 0,
    photosCount: totalPhotosCount,
  };

  const allShots: Array<{ url: string; eventLabel: string | null; dateLabel: string | null }> = [];

  for (const chapter of chapters) {
    const photos = chapter.memory_photos || [];
    const curated =
      mode === 'full'
        ? photos
        : photos.filter(p => !EXCLUDED_BURST_OR_FLYER_IDS.has(p.id));
    const chosen = curated.length > 0 ? curated : photos.slice(0, 1);
    const effectiveDate = resolveEffectiveDate(chapter, seasonAlbum.event_date);
    const dateLabel = formatShortReelDate(effectiveDate);

    chosen.forEach((photo, idx) => {
      allShots.push({
        url: photo.url,
        eventLabel: idx === 0 ? chapter.title : null,
        dateLabel: idx === 0 ? dateLabel : null,
      });
    });
  }

  const openingPhoto = allShots[0]?.url || seasonAlbum.cover_url || null;
  const statsPhoto = allShots[Math.floor(allShots.length * 0.55)]?.url || openingPhoto;
  const closingPhoto = allShots[allShots.length - 1]?.url || openingPhoto;

  const slides: RecapSlide[] = [];

  slides.push({
    id: `opening-${seasonAlbum.id}`,
    kind: 'opening',
    durationMs: 2600,
    seasonTitle: seasonAlbum.title,
    photoUrl: openingPhoto,
  });

  // Skip repeating the exact opening photo if there are plenty of shots
  const reelShots = allShots.length > 4 ? allShots.slice(1) : allShots;
  reelShots.forEach((shot, i) => {
    slides.push({
      id: `shot-${i}-${shot.url.slice(-14)}`,
      kind: 'shot',
      durationMs: mode === 'full' ? 1800 : 2050,
      photoUrl: shot.url,
      motionVariant: i % 4,
      eventLabel: shot.eventLabel,
      dateLabel: shot.dateLabel,
    });
  });

  if (stats.versesSent > 0 || stats.giftsSent > 0 || stats.meetingsCount > 0) {
    slides.push({
      id: `stats-${seasonAlbum.id}`,
      kind: 'stats',
      durationMs: 4200,
      seasonTitle: seasonAlbum.title,
      photoUrl: statsPhoto,
      stats,
    });
  }

  slides.push({
    id: `closing-${seasonAlbum.id}`,
    kind: 'closing',
    durationMs: 3600,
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
    if ((s.kind === 'opening' || s.kind === 'stats' || s.kind === 'closing') && s.photoUrl) {
      urlSet.add(s.photoUrl);
    }
    if (s.kind === 'shot') urlSet.add(s.photoUrl);
    if (s.kind === 'closing') urlSet.add(s.logoUrl);
  }

  return {
    seasonAlbum,
    slides,
    totalDurationMs,
    photoUrls: Array.from(urlSet),
    totalPhotosCount,
  };
}
