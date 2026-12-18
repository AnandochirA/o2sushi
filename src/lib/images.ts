import type { ImageMetadata } from 'astro';

// The owner's dish photos (DoorDash listing shots), colour-graded with
// scripts/grade-photo.py. Astro makes the AVIF/WebP sizes at build time.
const photos = import.meta.glob<{ default: ImageMetadata }>('../assets/photos/*.jpg', { eager: true });

/** A photo from src/assets/photos by file name (without extension). */
export function photo(name: string): ImageMetadata {
  const m = photos[`../assets/photos/${name}.jpg`];
  if (!m) throw new Error(`Unknown photo: ${name}`);
  return m.default;
}
