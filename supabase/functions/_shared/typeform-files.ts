// Copies Typeform-hosted response files into our own public storage bucket,
// because Typeform's file URLs require the OAuth token and cannot be shown in a browser.
import { serviceClient } from './typeform.ts';

const BUCKET = 'bike-photos';

function safeName(url: string, index: number) {
  try {
    const last = decodeURIComponent(new URL(url).pathname.split('/').pop() || '');
    const cleaned = last.replace(/[^A-Za-z0-9._-]/g, '_');
    return cleaned || `photo-${index}.jpg`;
  } catch {
    return `photo-${index}.jpg`;
  }
}

/**
 * Downloads each Typeform file with the access token and re-uploads it to the
 * public bike-photos bucket. Returns public URLs; falls back to the original
 * URL for any file that could not be copied.
 */
// Only photos (and PDFs) up to 15MB are copied into storage; anything else keeps its Typeform link.
const MAX_BYTES = 15 * 1024 * 1024;
const EXTENSION_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  avif: 'image/avif', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf',
};
const ALLOWED_TYPES = new Set(Object.values(EXTENSION_TYPES));
const BROWSER_CANNOT_SHOW = new Set(['image/heic', 'image/heif']);

/** The file's type from the server, or from its name when the server only says "a file". Null when not allowed. */
export function allowedFileType(contentType: string | null, url: string): string | null {
  const declared = (contentType || '').split(';')[0].trim().toLowerCase().replace('image/jpg', 'image/jpeg');
  if (ALLOWED_TYPES.has(declared)) return declared;
  if (declared && declared !== 'application/octet-stream' && declared !== 'binary/octet-stream') return null;
  const ext = (url.split('?')[0].split('.').pop() || '').toLowerCase();
  return EXTENSION_TYPES[ext] ?? null;
}

export async function rehostTypeformFiles(
  supabase: ReturnType<typeof serviceClient>,
  accessToken: string,
  responseId: string,
  urls: string[],
): Promise<string[]> {
  const out: string[] = [];

  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    if (!url) continue;
    if (!url.includes('api.typeform.com')) {
      out.push(url);
      continue;
    }

    try {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
      if (!res.ok) throw new Error(`download failed [${res.status}]`);
      const contentType = allowedFileType(res.headers.get('content-type'), url);
      if (!contentType) throw new Error(`file type not allowed (${res.headers.get('content-type') || 'unknown'})`);
      const declared = Number(res.headers.get('content-length') || 0);
      if (declared > MAX_BYTES) throw new Error('file too large');
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.byteLength > MAX_BYTES) throw new Error('file too large');
      const path = `typeform/${responseId}/${i}-${safeName(url, i)}`;

      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, bytes, { contentType, upsert: true });
      if (error) throw new Error(error.message);

      let publicUrl = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      if (BROWSER_CANNOT_SHOW.has(contentType)) publicUrl = await storeAsJpeg(supabase, path, publicUrl);
      out.push(publicUrl);
      console.log(`typeform-files: copied ${path} (${contentType})`);
    } catch (err) {
      console.error(`typeform-files: could not copy file ${i} of response ${responseId}: ${(err as Error).message}`);
      out.push(url);
    }
  }

  return out;
}

/**
 * iPhone HEIC photos do not display in most browsers, so storage converts the stored
 * copy to JPEG and that is the link we keep. If conversion is unavailable the HEIC
 * link is kept and the app shows "Photo could not be loaded" in its place.
 */
async function storeAsJpeg(supabase: ReturnType<typeof serviceClient>, path: string, original: string): Promise<string> {
  try {
    const render = original.replace('/object/public/', '/render/image/public/') + '?width=2000&height=2000&resize=contain&quality=85';
    const res = await fetch(render, { headers: { Accept: 'image/jpeg' } });
    const type = (res.headers.get('content-type') || '').split(';')[0];
    if (!res.ok || type !== 'image/jpeg') throw new Error(`conversion returned ${res.status} ${type}`);
    const jpegPath = `${path}.jpg`;
    const { error } = await supabase.storage.from(BUCKET).upload(jpegPath, new Uint8Array(await res.arrayBuffer()), { contentType: 'image/jpeg', upsert: true });
    if (error) throw new Error(error.message);
    await supabase.storage.from(BUCKET).remove([path]); // keep one copy of the customer's photo, not two
    return supabase.storage.from(BUCKET).getPublicUrl(jpegPath).data.publicUrl;
  } catch (err) {
    console.error(`typeform-files: could not convert ${path} to JPEG: ${(err as Error).message}`);
    return original;
  }
}
