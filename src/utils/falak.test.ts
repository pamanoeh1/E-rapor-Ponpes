import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeNextPrayerCountdown,
  computeWaktuIstiwak,
  type FalakPrayerTimesData,
} from './falak';

const samplePrayer: FalakPrayerTimesData = {
  tanggal: '26-11-2026',
  imsak: '04:40',
  shubuh: '04:50',
  terbit: '06:08',
  dhuha: '06:34',
  dzuhur: '12:14',
  ashar: '15:35',
  maghrib: '18:18',
  isya: '19:30',
  source: 'offline-fallback',
};

test('computeNextPrayerCountdown returns nearest upcoming prayer and exact HH:MM:SS countdown', () => {
  // 11:00:00 WITA (UTC+8) = 03:00:00 UTC -> 01:14:00 until Dzuhur 12:14
  const now = new Date('2026-11-26T03:00:00Z');
  const res = computeNextPrayerCountdown(samplePrayer, now, 8);
  assert.ok(res);
  assert.equal(res.label, 'Dzuhur');
  assert.equal(res.targetTime, '12:14');
  assert.equal(res.remainingSeconds, 4440);
  assert.equal(res.countdownText, '01:14:00');
  assert.equal(res.isTomorrow, false);
});

test('computeNextPrayerCountdown rolls over to next-day Imsak after Isya', () => {
  // 23:30:00 WITA (UTC+8) = 15:30:00 UTC -> 05:10:00 until Imsak 04:40 tomorrow
  const now = new Date('2026-11-26T15:30:00Z');
  const res = computeNextPrayerCountdown(samplePrayer, now, 8);
  assert.ok(res);
  assert.equal(res.label, 'Imsak');
  assert.equal(res.targetTime, '04:40');
  assert.equal(res.remainingSeconds, 5 * 3600 + 10 * 60);
  assert.equal(res.countdownText, '05:10:00');
  assert.equal(res.isTomorrow, true);
});

test('computeWaktuIstiwak computes solar time and offset for Barabai WITA', () => {
  // Barabai lon=115.3833, tz=8 -> KWD = (115.3833 - 120) * 4 = -18.4668 min
  // At 12:00:00 WITA (04:00:00 UTC) on Nov 26, EoT is positive (~+12.5m), so offset is negative (~ -6 min)
  const now = new Date('2026-11-26T04:00:00Z');
  const istiwak = computeWaktuIstiwak(now, 115.3833, 8);
  assert.match(istiwak.formattedTime, /^\d{2}:\d{2}:\d{2}$/);
  assert.ok(istiwak.offsetMinutes < 0 && istiwak.offsetMinutes > -20);
  assert.match(istiwak.formattedSelisih, /^-\d+ mnt$/);
});
