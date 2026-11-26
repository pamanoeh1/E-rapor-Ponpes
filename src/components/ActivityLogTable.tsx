import React, { useMemo, useState } from 'react';
import { History, RefreshCw, Search } from 'lucide-react';
import type { ActivityLogEntry } from '../types/rapor';
import { HelpTooltipIcon } from './HelpTooltipIcon';

interface ActivityLogTableProps {
  logs: ActivityLogEntry[];
  loading?: boolean;
  onRefresh: () => Promise<void>;
}

const ACTION_LABELS: Record<string, string> = {
  ADMIN_LOGIN: 'Login Admin',
  ADMIN_SETUP: 'Aktivasi Admin',
  CLASS_LOGIN: 'Login Wali Kelas',
  CLASS_PIN_SETUP: 'Setup PIN Kelas',
  CHANGE_CLASS_PIN: 'Ubah PIN Kelas',
  RESET_CLASS_PIN: 'Reset PIN Kelas',
  UPDATE_SETTINGS: 'Ubah Pengaturan',
  UPDATE_ADMIN_PIN_AND_SETTINGS: 'Ubah Pengaturan & PIN',
  CREATE_CLASS: 'Tambah Kelas',
  UPDATE_CLASS: 'Edit Kelas',
  DELETE_CLASS: 'Hapus Kelas',
  CREATE_ACADEMIC_YEAR: 'Tahun Ajaran Baru',
  SET_ACTIVE_YEAR: 'Aktifkan Tahun Ajaran',
  UPDATE_PRINT_PAGES: 'Edit Halaman Cetak',
  UPDATE_CALENDAR: 'Update Kalender',
  ADMIN_IMPORT_ALL_STUDENTS: 'Impor Semua Santri',
  UPDATE_WAJIB_SUBJECTS: 'Atur Mapel Wajib',
  UPDATE_SUBJECTS: 'Ubah Mapel & Bobot',
  ADD_STUDENT: 'Tambah Santri',
  UPDATE_STUDENT: 'Edit Santri',
  IMPORT_STUDENTS: 'Impor Santri',
  DELETE_STUDENT: 'Hapus Santri',
  UPDATE_GRADES: 'Simpan Nilai Rapor',
  SAVE_PERIODIC_ASSESSMENT: 'Simpan Ulangan Berkala',
  DELETE_PERIODIC_ASSESSMENT: 'Hapus Ulangan Berkala',
  SAVE_ATTENDANCE: 'Simpan Absensi Harian',
  DELETE_ATTENDANCE: 'Hapus Absensi Harian',
  UPDATE_EXTRAS: 'Simpan Akhlaq & Kenaikan',
};

function formatDateTimeId(iso: string): string {
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const ActivityLogTable: React.FC<ActivityLogTableProps> = ({
  logs,
  loading = false,
  onRefresh,
}) => {
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'wali_kelas'>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const filtered = useMemo(() => {
    return logs.filter((entry) => {
      if (roleFilter !== 'all' && entry.actorRole !== roleFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        entry.actorLabel.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        (entry.className || '').toLowerCase().includes(q)
      );
    });
  }, [logs, roleFilter, search]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const isBusy = refreshing || loading;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            Log Aktivitas Admin Utama &amp; Wali Kelas
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Riwayat perubahan nilai rapor, absensi, biodata santri, dan pengaturan akses kelas secara real-time.
          </p>
        </div>
        <HelpTooltipIcon
          title="Log Aktivitas"
          description="Mencatat secara otomatis setiap perubahan data penting oleh Admin Utama maupun Wali Kelas beserta waktu kejadiannya."
          iconLegend={[
            { label: 'Refresh (Panah Melingkar)', desc: 'Muat ulang log aktivitas terbaru dari server.' },
          ]}
        />

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isBusy}
          title="Muat Ulang Log"
          aria-label="Muat Ulang Log"
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`h-4 w-4 ${isBusy ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1">
          {[
            { id: 'all' as const, label: `Semua (${logs.length})` },
            { id: 'admin' as const, label: 'Admin Utama' },
            { id: 'wali_kelas' as const, label: 'Wali Kelas' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRoleFilter(opt.id)}
              className={`min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                roleFilter === opt.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari aktivitas, kelas, atau pelaku..."
            aria-label="Cari log aktivitas"
            className="w-full min-h-[44px] rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <History className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-700">
            Belum ada log aktivitas yang sesuai filter.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile / Small Tablet Vertical Cards (< md) */}
          <div className="md:hidden space-y-3">
            {filtered.map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`text-xs font-bold ${
                      entry.actorRole === 'admin' ? 'text-emerald-900' : 'text-sky-800'
                    }`}
                  >
                    {entry.actorLabel}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-slate-500">
                    {formatDateTimeId(entry.timestamp)}
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-800">
                  {ACTION_LABELS[entry.action] || entry.action}
                  {entry.className ? ` · ${entry.className}` : ''}
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{entry.summary}</p>
              </div>
            ))}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 w-44">Waktu</th>
                  <th className="px-4 py-3 w-48">Pelaku</th>
                  <th className="px-4 py-3 w-44">Jenis Aksi</th>
                  <th className="px-4 py-3">Ringkasan Perubahan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono-tabular text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTimeId(entry.timestamp)}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      <span
                        className={
                          entry.actorRole === 'admin' ? 'text-emerald-900' : 'text-sky-800'
                        }
                      >
                        {entry.actorLabel}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-800">
                      {ACTION_LABELS[entry.action] || entry.action}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 leading-relaxed">
                      {entry.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
