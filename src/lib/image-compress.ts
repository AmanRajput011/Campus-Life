import sharp from 'sharp';

/**
 * Resizes and converts uploaded avatar images to compact WebP (max 512x512).
 * Falls back safely to the original buffer if sharp cannot decode the input.
 */
export async function optimizeAvatarImage(
  buffer: Buffer,
  originalMime: string,
): Promise<{ buffer: Buffer; mimeType: string; ext: string }> {
  try {
    const webp = await sharp(buffer)
      .rotate()
      .resize(512, 512, { fit: 'cover', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    if (webp.length > 0 && webp.length < buffer.length) {
      return { buffer: webp, mimeType: 'image/webp', ext: '.webp' };
    }
  } catch {
    // Fall back safely to original validated buffer
  }
  const ext =
    originalMime === 'image/png' ? '.png' : originalMime === 'image/webp' ? '.webp' : '.jpg';
  return { buffer, mimeType: originalMime, ext };
}
