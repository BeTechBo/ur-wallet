# The Upper Room — Remotion Recap Studio

Generates crisp **1080p (16:9)** and **Vertical Reels/WhatsApp (9:16)** MP4 semester recap videos directly from your live Supabase `memory_albums`, `memory_photos`, and community stats.

## 1. Install once
```bash
cd recap-studio
npm install
```

## 2. Optional: Add your background music
Drop any worship / tasbeha / instrumental `.mp3` file at:
```text
recap-studio/public/music.mp3
```
If present, Remotion automatically mixes it in with smooth fade-in and fade-out.

## 3. Preview live in the Remotion Studio UI
```bash
npm run studio
```
(`npm run sync` automatically pulls the latest albums, photos, and stats from `../.env.local`. Use `npm run sync:full` to include every single photo instead of the curated highlight pacing.)

## 4. Render crisp MP4 files
- **1920x1080 Widescreen (for projector / YouTube / Memories):**
  ```bash
  npm run render:landscape
  ```
- **1080x1920 Vertical (for Instagram Reels / WhatsApp Status):**
  ```bash
  npm run render:portrait
  ```
- **Both:**
  ```bash
  npm run render:all
  ```

Outputs are saved in `recap-studio/out/`.
