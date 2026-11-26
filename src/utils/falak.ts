export interface FalakLocationPreset {
  id: string;
  label: string;
  lat: number;
  lon: number;
  tz: number;
}

export const FALAK_LOCATION_PRESETS: FalakLocationPreset[] = [
  { id: 'barabai', label: 'Barabai (Kalimantan Selatan)', lat: -2.5833, lon: 115.3833, tz: 8 },
  { id: 'martapura', label: 'Martapura / Banjar', lat: -3.4106, lon: 114.8475, tz: 8 },
  { id: 'banjarmasin', label: 'Banjarmasin', lat: -3.3194, lon: 114.5908, tz: 8 },
  { id: 'jakarta', label: 'Jakarta', lat: -6.2088, lon: 106.8456, tz: 7 },
  { id: 'surabaya', label: 'Surabaya', lat: -7.2575, lon: 112.7521, tz: 7 },
];

export interface FalakPrayerTimesData {
  tanggal: string;
  imsak: string;
  shubuh: string;
  terbit: string;
  dhuha: string;
  dzuhur: string;
  ashar: string;
  maghrib: string;
  isya: string;
  selisih?: string;
  bayangan_qiblat?: string;
  source: 'digitalfalak' | 'offline-fallback';
}

export interface FalakQiblaData {
  arah_kiblat: string;
  degree: number;
  catatan: string;
  source: 'digitalfalak' | 'offline-fallback';
}

export interface FalakHijriCalendarData {
  masehi: string;
  hijriah: {
    tanggal: number;
    bulan: number;
    nama_bulan: string;
    tahun: number;
  };
  source: 'digitalfalak' | 'offline-fallback';
}

const HIJRI_MONTHS_ID = [
  'Muharram',
  'Safar',
  'Rabiul Awal',
  'Rabiul Akhir',
  'Jumadil Awal',
  'Jumadil Akhir',
  'Rajab',
  'Syaban',
  'Ramadhan',
  'Syawal',
  'Dzulqaidah',
  'Dzulhijjah',
];

/**
 * Spherical trigonometry Qibla azimuth clockwise from North (degrees).
 */
export function computeQiblaDegreeFallback(lat: number, lon: number): number {
  const kaabaLat = (21.422487 * Math.PI) / 180;
  const kaabaLon = (39.826206 * Math.PI) / 180;
  const phi = (lat * Math.PI) / 180;
  const lambda = (lon * Math.PI) / 180;
  const dLon = kaabaLon - lambda;

  const y = Math.sin(dLon);
  const x = Math.cos(phi) * Math.tan(kaabaLat) - Math.sin(phi) * Math.cos(dLon);
  let deg = (Math.atan2(y, x) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return Math.round(deg * 100) / 100;
}

/**
 * Formats decimal degrees into DMS string e.g. "292° 45' 12\"".
 */
export function formatDegreeDms(deg: number): string {
  const d = Math.floor(deg);
  const minFloat = (deg - d) * 60;
  const m = Math.floor(minFloat);
  const s = Math.round((minFloat - m) * 60);
  return `${d}° ${String(m).padStart(2, '0')}' ${String(s).padStart(2, '0')}"`;
}

/**
 * Parses degree strings returned by DigitalFalak (e.g. "292° 17' 34\" (Barat Laut)" or "292.29").
 */
export function parseQiblaAzimuthDegree(text: string | undefined, fallbackLat = -2.5833, fallbackLon = 115.3833): number {
  if (!text) return computeQiblaDegreeFallback(fallbackLat, fallbackLon);
  const dms = /(\d+(?:\.\d+)?)\s*°(?:\s*(\d+(?:\.\d+)?)['′]?)?(?:\s*(\d+(?:\.\d+)?)["″]?)?/.exec(text);
  if (dms) {
    const d = parseFloat(dms[1] || '0');
    const m = parseFloat(dms[2] || '0');
    const s = parseFloat(dms[3] || '0');
    return Math.round((d + m / 60 + s / 3600) * 100) / 100;
  }
  const num = parseFloat(text);
  return Number.isFinite(num) ? num : computeQiblaDegreeFallback(fallbackLat, fallbackLon);
}

/**
 * Local Umm al-Qura Hijri conversion using built-in Intl calendar (works 100% offline & in browser).
 */
export function toHijriParts(isoDate: string): {
  day: number;
  month: number;
  monthName: string;
  year: number;
  formatted: string;
} {
  const parts = isoDate.split('-').map((n) => parseInt(n, 10));
  const dateObj =
    parts.length === 3 && parts.every((n) => Number.isFinite(n))
      ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0))
      : new Date();

  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
    const resolved = fmt.formatToParts(dateObj);
    const day = parseInt(resolved.find((p) => p.type === 'day')?.value || '1', 10);
    const month = parseInt(resolved.find((p) => p.type === 'month')?.value || '1', 10);
    const yearStr = resolved.find((p) => p.type === 'year')?.value || '1448';
    const year = parseInt(yearStr.replace(/\D/g, ''), 10) || 1448;
    const monthName = HIJRI_MONTHS_ID[Math.max(0, Math.min(11, month - 1))] || 'Muharram';
    return {
      day,
      month,
      monthName,
      year,
      formatted: `${day} ${monthName} ${year} H`,
    };
  } catch {
    return {
      day: 1,
      month: 1,
      monthName: 'Muharram',
      year: 1448,
      formatted: '1 Muharram 1448 H',
    };
  }
}

export function toShortHijriLabel(isoDate: string): string {
  const h = toHijriParts(isoDate);
  return `${h.day} ${h.monthName.slice(0, 3)}`;
}

export interface NextPrayerCountdownInfo {
  label: string;
  targetTime: string;
  remainingSeconds: number;
  countdownText: string;
  isTomorrow: boolean;
}

const PRAYER_SCHEDULE_ORDER: Array<[keyof FalakPrayerTimesData, string]> = [
  ['imsak', 'Imsak'],
  ['shubuh', 'Shubuh'],
  ['terbit', 'Terbit'],
  ['dhuha', 'Dhuha'],
  ['dzuhur', 'Dzuhur'],
  ['ashar', 'Ashar'],
  ['maghrib', 'Maghrib'],
  ['isya', 'Isya'],
];

function parseTimeToSeconds(raw: string): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec((raw || '').trim());
  if (!m) return null;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  const ss = m[3] ? parseInt(m[3], 10) : 0;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return null;
  return hh * 3600 + mm * 60 + ss;
}

function formatHms(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hh = Math.floor(clamped / 3600);
  const mm = Math.floor((clamped % 3600) / 60);
  const ss = clamped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

/**
 * Finds the nearest upcoming prayer time and live HH:MM:SS countdown relative to tzOffsetHours.
 */
export function computeNextPrayerCountdown(
  data: FalakPrayerTimesData,
  now: Date = new Date(),
  tzOffsetHours?: number
): NextPrayerCountdownInfo | null {
  const effectiveTz =
    typeof tzOffsetHours === 'number' && Number.isFinite(tzOffsetHours)
      ? tzOffsetHours
      : -now.getTimezoneOffset() / 60;

  const zoneDate = new Date(now.getTime() + effectiveTz * 3600 * 1000);
  const nowSec =
    zoneDate.getUTCHours() * 3600 +
    zoneDate.getUTCMinutes() * 60 +
    zoneDate.getUTCSeconds();

  const entries: Array<{ label: string; targetTime: string; sec: number }> = [];
  for (const [key, label] of PRAYER_SCHEDULE_ORDER) {
    const raw = String(data[key] || '').trim();
    const sec = parseTimeToSeconds(raw);
    if (sec !== null) {
      entries.push({ label, targetTime: raw, sec });
    }
  }
  if (entries.length === 0) return null;

  for (const entry of entries) {
    if (entry.sec >= nowSec) {
      const remainingSeconds = entry.sec - nowSec;
      return {
        label: entry.label,
        targetTime: entry.targetTime,
        remainingSeconds,
        countdownText: formatHms(remainingSeconds),
        isTomorrow: false,
      };
    }
  }

  const first = entries[0];
  const remainingSeconds = 86400 - nowSec + first.sec;
  return {
    label: first.label,
    targetTime: first.targetTime,
    remainingSeconds,
    countdownText: formatHms(remainingSeconds),
    isTomorrow: true,
  };
}

export interface WaktuIstiwakInfo {
  formattedTime: string;
  offsetMinutes: number;
  formattedSelisih: string;
}

/**
 * Computes Waktu Istiwak (True Solar Time / Jam Istiwa') using longitude correction (KWD) + Equation of Time.
 */
export function computeWaktuIstiwak(
  now: Date = new Date(),
  lon = 115.3833,
  tzOffsetHours = 8
): WaktuIstiwakInfo {
  const zoneMs = now.getTime() + tzOffsetHours * 3600 * 1000;
  const zoneDate = new Date(zoneMs);
  const yearStart = Date.UTC(zoneDate.getUTCFullYear(), 0, 0);
  const dayStart = Date.UTC(
    zoneDate.getUTCFullYear(),
    zoneDate.getUTCMonth(),
    zoneDate.getUTCDate()
  );
  const dayOfYear = Math.max(1, Math.round((dayStart - yearStart) / 86400000));

  const B = (2 * Math.PI * (dayOfYear - 81)) / 365;
  const eotMinutes = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const kwdMinutes = (lon - tzOffsetHours * 15) * 4;
  const totalOffsetMinutes = kwdMinutes + eotMinutes;

  const istiwakDate = new Date(zoneMs + totalOffsetMinutes * 60 * 1000);
  const hh = String(istiwakDate.getUTCHours()).padStart(2, '0');
  const mm = String(istiwakDate.getUTCMinutes()).padStart(2, '0');
  const ss = String(istiwakDate.getUTCSeconds()).padStart(2, '0');

  const roundedOffset = Math.round(totalOffsetMinutes);
  const sign = roundedOffset > 0 ? '+' : '';
  return {
    formattedTime: `${hh}:${mm}:${ss}`,
    offsetMinutes: Math.round(totalOffsetMinutes * 10) / 10,
    formattedSelisih: `${sign}${roundedOffset} mnt`,
  };
}

