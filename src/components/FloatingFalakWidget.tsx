import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Clock, Compass, LocateFixed, MapPin, RefreshCw, X } from 'lucide-react';
import { api } from '../utils/api';
import {
  computeNextPrayerCountdown,
  computeWaktuIstiwak,
  FALAK_LOCATION_PRESETS,
  toHijriParts,
  type FalakHijriCalendarData,
  type FalakLocationPreset,
  type FalakPrayerTimesData,
  type FalakQiblaData,
} from '../utils/falak';

type FalakTab = 'prayer' | 'qibla' | 'calendar';

export const FloatingFalakWidget: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<FalakTab>('prayer');
  const [preset, setPreset] = useState<FalakLocationPreset>(FALAK_LOCATION_PRESETS[0]);
  const [customCoords, setCustomCoords] = useState<{ lat: number; lon: number; label: string } | null>(
    null
  );

  const [prayer, setPrayer] = useState<FalakPrayerTimesData | null>(null);
  const [qibla, setQibla] = useState<FalakQiblaData | null>(null);
  const [calendar, setCalendar] = useState<FalakHijriCalendarData | null>(null);
  const [selectedIsoDate, setSelectedIsoDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [loading, setLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNowTick(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const activeLat = customCoords?.lat ?? preset.lat;
  const activeLon = customCoords?.lon ?? preset.lon;
  const activeTz = preset.tz;
  const activeLabel = customCoords?.label ?? preset.label;

  const loadFalakData = useCallback(
    async (isoDate: string) => {
      setLoading(true);
      try {
        const [yStr, mStr, dStr] = isoDate.split('-');
        const tgl = parseInt(dStr, 10) || new Date().getDate();
        const bln = parseInt(mStr, 10) || new Date().getMonth() + 1;
        const thn = parseInt(yStr, 10) || new Date().getFullYear();

        const [pRes, qRes, cRes] = await Promise.all([
          api.getFalakPrayer({ tgl, bln, lat: activeLat, lon: activeLon, tz: activeTz }),
          api.getFalakQibla({ lat: activeLat, lon: activeLon }),
          api.getFalakCalendar({ tgl, bln, thn, lat: activeLat, lon: activeLon, tz: activeTz }),
        ]);
        setPrayer(pRes);
        setQibla(qRes);
        setCalendar(cRes);
      } catch {
        // Fallback already handled on server, keep previous state if transient network failure
      } finally {
        setLoading(false);
      }
    },
    [activeLat, activeLon, activeTz]
  );

  useEffect(() => {
    loadFalakData(selectedIsoDate);
  }, [loadFalakData, selectedIsoDate]);

  const handleUseGps = () => {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError('Browser tidak mendukung geolokasi.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCustomCoords({
          lat: Math.round(pos.coords.latitude * 10000) / 10000,
          lon: Math.round(pos.coords.longitude * 10000) / 10000,
          label: `GPS (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`,
        });
      },
      () => {
        setGeoError('Izin lokasi ditolak. Menggunakan lokasi Pondok Pesantren Barabai.');
      },
      { timeout: 6000 }
    );
  };

  const todayHijri = calendar
    ? `${calendar.hijriah.tanggal} ${calendar.hijriah.nama_bulan} ${calendar.hijriah.tahun} H`
    : toHijriParts(selectedIsoDate).formatted;

  const nextPrayerInfo = prayer ? computeNextPrayerCountdown(prayer, nowTick, activeTz) : null;
  const istiwak = computeWaktuIstiwak(nowTick, activeLon, activeTz);

  return (
    <div className={`no-print fixed bottom-4 right-4 ${open ? 'z-50' : 'z-30'}`}>
      {/* Expanded Panel */}
      {open && (
        <div
          role="dialog"
          aria-label="Jadwal Shalat, Arah Kiblat & Kalender Hijriah"
          className="mb-3 w-[calc(100vw-2rem)] sm:w-[390px] max-h-[82vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden"
        >
          {/* Header */}
          <div className="bg-emerald-950 text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-emerald-200 truncate">{activeLabel}</div>
              <div className="text-sm font-bold truncate mt-0.5">{todayHijri}</div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => loadFalakData(selectedIsoDate)}
                disabled={loading}
                aria-label="Muat ulang data falak"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-emerald-100 hover:bg-emerald-900"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup widget falak"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-emerald-100 hover:bg-emerald-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Location Selector Bar */}
          <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 text-emerald-800 shrink-0" aria-hidden="true" />
            <select
              aria-label="Pilih lokasi jadwal shalat"
              value={customCoords ? 'custom' : preset.id}
              onChange={(e) => {
                setCustomCoords(null);
                const found = FALAK_LOCATION_PRESETS.find((p) => p.id === e.target.value);
                if (found) setPreset(found);
              }}
              className="flex-1 min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800"
            >
              {FALAK_LOCATION_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
              {customCoords && <option value="custom">{customCoords.label}</option>}
            </select>
            <button
              type="button"
              onClick={handleUseGps}
              title="Gunakan Lokasi GPS"
              aria-label="Gunakan lokasi GPS"
              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            >
              <LocateFixed className="h-4 w-4" />
            </button>
          </div>

          {/* Waktu Istiwak Bar (di bawah lokasi) */}
          <div className="border-b border-slate-200 bg-emerald-50/75 px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-emerald-950 inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-emerald-800 shrink-0" aria-hidden="true" />
              <span>Waktu Istiwak</span>
            </span>
            <div className="flex items-center gap-1.5 font-mono-tabular">
              <span className="font-bold text-emerald-950">{istiwak.formattedTime}</span>
              <span className="text-[11px] text-emerald-800">({istiwak.formattedSelisih})</span>
            </div>
          </div>

          {geoError && (
            <div className="bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800 border-b border-amber-200">
              {geoError}
            </div>
          )}

          {/* 3-Tab Switcher */}
          <div className="grid grid-cols-3 border-b border-slate-200 bg-white">
            {[
              { id: 'prayer' as const, label: 'Jadwal Shalat', icon: Clock },
              { id: 'qibla' as const, label: 'Arah Kiblat', icon: Compass },
              { id: 'calendar' as const, label: 'Hijriah', icon: CalendarDays },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[44px] flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition-colors ${
                    tab === item.id
                      ? 'border-emerald-800 text-emerald-900 bg-emerald-50/40'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Content */}
          <div className="p-4 overflow-y-auto space-y-3">
            {tab === 'prayer' && (
              <>
                {prayer ? (
                  <>
                    {nextPrayerInfo && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-950 px-3.5 py-2.5 text-white flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] text-emerald-200">
                            Menuju Waktu {nextPrayerInfo.label} ({nextPrayerInfo.targetTime})
                          </div>
                        </div>
                        <div className="font-mono-tabular text-sm font-bold text-amber-300 shrink-0">
                          -{nextPrayerInfo.countdownText}
                        </div>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          ['Imsak', prayer.imsak],
                          ['Shubuh', prayer.shubuh],
                          ['Terbit', prayer.terbit],
                          ['Dhuha', prayer.dhuha],
                          ['Dzuhur', prayer.dzuhur],
                          ['Ashar', prayer.ashar],
                          ['Maghrib', prayer.maghrib],
                          ['Isya', prayer.isya],
                        ] as const
                      ).map(([name, time]) => {
                        const isNext = nextPrayerInfo?.label === name;
                        return (
                          <div
                            key={name}
                            className={`rounded-xl border px-3 py-2 flex items-center justify-between ${
                              isNext
                                ? 'border-emerald-800 bg-emerald-50 text-emerald-950'
                                : 'border-slate-200 bg-white text-slate-800'
                            }`}
                          >
                            <span className="text-xs font-semibold">{name}</span>
                            <span className="font-mono-tabular text-sm font-bold">{time}</span>
                          </div>
                        );
                      })}
                    </div>
                    {prayer.bayangan_qiblat && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 flex items-center justify-between">
                        <span>Bayangan Kiblat (Rashdul Qiblat)</span>
                        <strong className="font-mono-tabular text-slate-900">
                          {prayer.bayangan_qiblat}
                        </strong>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-slate-500 text-center py-6">
                    Memuat jadwal shalat...
                  </p>
                )}
              </>
            )}

            {tab === 'qibla' && (
              <div className="flex flex-col items-center text-center space-y-3 py-1">
                <div className="relative w-40 h-40">
                  <svg viewBox="0 0 160 160" className="w-full h-full">
                    <circle
                      cx="80"
                      cy="80"
                      r="72"
                      fill="#f8fafc"
                      stroke="#cbd5e1"
                      strokeWidth="2"
                    />
                    <circle
                      cx="80"
                      cy="80"
                      r="56"
                      fill="none"
                      stroke="#e2e8f0"
                      strokeDasharray="3 3"
                    />
                    <text x="80" y="20" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
                      U
                    </text>
                    <text x="144" y="84" textAnchor="middle" fontSize="10" fontWeight="600" fill="#64748b">
                      T
                    </text>
                    <text x="80" y="148" textAnchor="middle" fontSize="10" fontWeight="600" fill="#64748b">
                      S
                    </text>
                    <text x="16" y="84" textAnchor="middle" fontSize="10" fontWeight="600" fill="#64748b">
                      B
                    </text>

                    {/* Rotated Qibla Needle */}
                    <g transform={`rotate(${qibla?.degree ?? 292} 80 80)`}>
                      <line
                        x1="80"
                        y1="80"
                        x2="80"
                        y2="28"
                        stroke="#064e3b"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                      <polygon points="80,18 73,34 87,34" fill="#064e3b" />
                      <line
                        x1="80"
                        y1="80"
                        x2="80"
                        y2="118"
                        stroke="#94a3b8"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      <circle cx="80" cy="80" r="6" fill="#064e3b" />
                    </g>
                  </svg>
                </div>

                <div>
                  <div className="text-xs text-slate-500">Azimuth Arah Kiblat</div>
                  <div className="text-base font-bold text-emerald-950 font-mono-tabular mt-0.5">
                    {qibla?.arah_kiblat || '292° 45\' (Barat Laut)'}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {qibla?.catatan || 'Diukur searah jarum jam dari Utara Sejati menuju Ka\'bah.'}
                  </p>
                </div>
              </div>
            )}

            {tab === 'calendar' && (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="falak-date-picker"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Cek Konversi Tanggal Masehi → Hijriah
                  </label>
                  <input
                    id="falak-date-picker"
                    type="date"
                    value={selectedIsoDate}
                    onChange={(e) => {
                      if (e.target.value) setSelectedIsoDate(e.target.value);
                    }}
                    className="mt-1.5 w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums"
                  />
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-center space-y-1">
                  <div className="text-xs font-medium text-emerald-900">
                    Masehi: {calendar?.masehi || selectedIsoDate}
                  </div>
                  <div className="text-lg font-bold text-emerald-950">{todayHijri}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Toggle Pill showing nearest prayer & live countdown */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-label="Buka Jadwal Shalat, Arah Kiblat & Kalender Hijriah"
          className="min-h-[44px] inline-flex items-center gap-2 rounded-full border border-emerald-800 bg-emerald-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg hover:bg-emerald-800 transition-colors"
        >
          <Compass className="h-4 w-4 text-emerald-200 shrink-0" aria-hidden="true" />
          {nextPrayerInfo ? (
            <span className="inline-flex items-center gap-1.5 font-mono-tabular">
              <span className="font-sans text-white">
                {nextPrayerInfo.label} {nextPrayerInfo.targetTime}
              </span>
              <span className="border-l border-emerald-700 pl-1.5 text-amber-300 font-bold">
                -{nextPrayerInfo.countdownText}
              </span>
            </span>
          ) : (
            <span className="font-mono-tabular text-emerald-100">Memuat jadwal...</span>
          )}
        </button>
      </div>
    </div>
  );
};
