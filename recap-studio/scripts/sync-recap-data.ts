import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { buildSemesterRecap, type RecapAlbum, type RecapMode } from '../../src/lib/semesterRecap.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const studioDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(studioDir, '..');

dotenv.config({ path: path.join(repoRoot, '.env.local') });
dotenv.config({ path: path.join(repoRoot, '.env') });

const args = process.argv.slice(2);
const modeArg: RecapMode = args.includes('--full') ? 'full' : 'highlights';
const seasonArg = args.find(a => a.startsWith('--season='))?.split('=')[1];

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !serviceKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in ../.env.local');
  }

  const supabase = createClient(url, serviceKey);
  const [albumsRes, membersRes, versesRes, giftsRes, challengeRes] = await Promise.all([
    supabase.from('memory_albums').select('id, parent_id, title, description, event_date, cover_url, memory_photos(id, url)').order('event_date', { ascending: true }),
    supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'user'),
    supabase.from('verses').select('id', { count: 'exact', head: true }),
    supabase.from('gifts').select('id', { count: 'exact', head: true }),
    supabase.from('challenge_submissions').select('id', { count: 'exact', head: true }),
  ]);

  if (albumsRes.error) throw new Error(`Failed loading albums: ${albumsRes.error.message}`);

  const albums = (albumsRes.data || []) as RecapAlbum[];
  const rootAlbums = albums.filter(a => !a.parent_id);
  const seasonAlbum =
    (seasonArg
      ? albums.find(a => a.title.toLowerCase().includes(seasonArg.toLowerCase()))
      : rootAlbums[0]) || albums[0];

  if (!seasonAlbum) {
    throw new Error('No memory albums found in Supabase.');
  }

  const storyboard = buildSemesterRecap({
    seasonAlbum,
    allAlbums: albums,
    mode: modeArg,
    stats: {
      memberCount: membersRes.count || 0,
      versesCount: versesRes.count || 0,
      giftsCount: giftsRes.count || 0,
      challengeSolvesCount: challengeRes.count || 0,
    },
  });

  // Ensure public directory exists and copy logo.jpg
  const publicDir = path.join(studioDir, 'public');
  fs.mkdirSync(publicDir, { recursive: true });
  const rootLogo = path.join(repoRoot, 'public', 'logo.jpg');
  if (fs.existsSync(rootLogo)) {
    fs.copyFileSync(rootLogo, path.join(publicDir, 'logo.jpg'));
  }

  const hasMusic = fs.existsSync(path.join(publicDir, 'music.mp3'));

  const payload = {
    generatedAt: new Date().toISOString(),
    mode: modeArg,
    hasMusic,
    storyboard,
  };

  const outFile = path.join(studioDir, 'src', 'generated-recap.json');
  fs.writeFileSync(outFile, JSON.stringify(payload, null, 2), 'utf8');

  console.log(
    `Synced "${seasonAlbum.title}" (${modeArg}): ${storyboard.slides.length} scenes, ~${Math.round(
      storyboard.totalDurationMs / 1000
    )}s, music.mp3=${hasMusic}`
  );
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
