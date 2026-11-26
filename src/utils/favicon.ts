export const DEFAULT_FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none"><rect x="16" y="16" width="48" height="48" rx="4" stroke="#065F46" stroke-width="3" fill="#ECFDF5"/><rect x="16" y="16" width="48" height="48" rx="4" transform="rotate(45 40 40)" stroke="#065F46" stroke-width="3" fill="#ECFDF5" fill-opacity="0.85"/><circle cx="40" cy="40" r="20" fill="#064E3B"/><path d="M27 34C27 32.9 27.9 32 29 32H39V49C36.2 47.5 32.8 47.2 28.6 47.8C27.6 47.9 27 47.1 27 46.1V34Z" fill="#FFFFFF"/><path d="M53 34C53 32.9 52.1 32 51 32H41V49C43.8 47.5 47.2 47.2 51.4 47.8C52.4 47.9 53 47.1 53 46.1V34Z" fill="#F8FAFC"/><line x1="40" y1="31" x2="40" y2="50" stroke="#D97706" stroke-width="1.5"/><path d="M40 24C38.4 24 37.1 25.2 37.1 26.8C37.1 28.4 38.4 29.6 40 29.6C40.9 29.6 41.7 29.2 42.2 28.5C41.2 28.7 40.1 28 40.1 26.8C40.1 25.6 41.2 24.9 42.2 25.1C41.7 24.4 40.9 24 40 24Z" fill="#FBBF24"/></svg>`;

export const DEFAULT_FAVICON_DATA_URI = `data:image/svg+xml;utf8,${encodeURIComponent(DEFAULT_FAVICON_SVG)}`;

export function applyDocumentFavicon(faviconUrl?: string | null): void {
  if (typeof document === 'undefined') return;
  const href = faviconUrl && faviconUrl.trim() ? faviconUrl.trim() : DEFAULT_FAVICON_DATA_URI;

  let link = document.getElementById('app-favicon') as HTMLLinkElement | null;
  if (!link) {
    link = document.querySelector("link[rel='icon']") as HTMLLinkElement | null;
  }
  if (!link) {
    link = document.createElement('link');
    link.id = 'app-favicon';
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.href = href;

  let shortcut = document.getElementById('app-shortcut-icon') as HTMLLinkElement | null;
  if (!shortcut) {
    shortcut = document.createElement('link');
    shortcut.id = 'app-shortcut-icon';
    shortcut.rel = 'shortcut icon';
    document.head.appendChild(shortcut);
  }
  shortcut.href = href;
}

export async function readImageFileAsDataUrl(
  file: File,
  maxDimension = 512
): Promise<string> {
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Ukuran file gambar maksimal 2 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const isSvgOrIco =
    file.type === 'image/svg+xml' ||
    file.type === 'image/x-icon' ||
    file.type === 'image/vnd.microsoft.icon' ||
    /\.svg$/i.test(file.name) ||
    /\.ico$/i.test(file.name);

  if (isSvgOrIco || !file.type.startsWith('image/')) {
    return rawDataUrl;
  }

  // Downscale oversized raster images cleanly via Canvas to keep JSON DB fast
  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h || (w <= maxDimension && h <= maxDimension)) {
        resolve(rawDataUrl);
        return;
      }
      const ratio = Math.min(maxDimension / w, maxDimension / h);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w * ratio));
      canvas.height = Math.max(1, Math.round(h * ratio));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}
