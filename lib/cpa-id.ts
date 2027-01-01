export const CPA_ID_BUCKET = 'cpa';
export const CPA_ID_MAX_BYTES = 20 * 1024 * 1024;
export const CPA_ID_ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png'] as const;
export const CPA_ID_ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png'] as const;

export function getCpaIdFileExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function isAllowedCpaIdFile(file: { name: string; type: string; size: number }): { ok: true } | { ok: false; error: string } {
  const extension = getCpaIdFileExtension(file.name);
  const mime = (file.type || '').toLowerCase();
  const mimeOk = !mime || CPA_ID_ALLOWED_MIME_TYPES.includes(mime as typeof CPA_ID_ALLOWED_MIME_TYPES[number]);
  const extensionOk = CPA_ID_ALLOWED_EXTENSIONS.includes(extension as typeof CPA_ID_ALLOWED_EXTENSIONS[number]);

  if (!mimeOk || !extensionOk) {
    return { ok: false, error: 'PRC ID image must be a JPEG, JPG, or PNG file.' };
  }
  if (file.size > CPA_ID_MAX_BYTES) {
    return { ok: false, error: 'PRC ID image must be 20MB or smaller.' };
  }
  return { ok: true };
}

export function extractCpaIdStoragePath(urlOrPath: string): string | null {
  const value = (urlOrPath || '').trim();
  if (!value) return null;

  const marker = `/${CPA_ID_BUCKET}/`;
  const publicMarker = `/object/public/${CPA_ID_BUCKET}/`;
  let path = value;

  if (value.includes(publicMarker)) {
    path = value.substring(value.indexOf(publicMarker) + publicMarker.length);
  } else if (value.includes(marker) && value.includes('storage/v1/object')) {
    path = value.substring(value.indexOf(marker) + marker.length);
  } else if (value.includes('://')) {
    return null;
  }

  path = path.split('?')[0].replace(/^\/+/, '');
  if (!path || path.includes('..') || path.includes('\\')) return null;
  return path;
}

export function isCpaIdPublicUrl(url: string): boolean {
  const value = (url || '').trim();
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.pathname.includes(`/storage/v1/object/public/${CPA_ID_BUCKET}/`) && !!extractCpaIdStoragePath(value);
  } catch {
    return false;
  }
}

export function looksLikeJpegOrPng(buffer: Buffer): boolean {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return true;
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return true;
  }
  return false;
}
