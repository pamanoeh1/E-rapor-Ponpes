import React, { useState } from 'react';
import { Calendar, ChevronRight, KeyRound, Lock, Search, ShieldCheck } from 'lucide-react';
import type { PortalStateResponse, PublicClassSummary } from '../types/rapor';
import { EmblemLogo } from './EmblemLogo';

interface PortalMicrositeProps {
  portal: PortalStateResponse;
  onChangeAcademicYear: (year: string) => void;
  onSelectClass: (cls: PublicClassSummary) => void;
  onSelectAdmin: () => void;
}

export const PortalMicrosite: React.FC<PortalMicrositeProps> = ({
  portal,
  onChangeAcademicYear,
  onSelectClass,
  onSelectAdmin,
}) => {
  const [search, setSearch] = useState('');

  const academicYears = portal.settings.academicYears?.length
    ? portal.settings.academicYears
    : [portal.settings.academicYear];

  const isArchivedView = portal.selectedAcademicYear !== portal.settings.academicYear;

  const filteredClasses = portal.classes.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.waliKelas.toLowerCase().includes(q) ||
      c.tingkat.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <main className="flex-1 mx-auto w-full max-w-xl px-4 pt-10 pb-24 sm:pt-14">
        {/* Institutional Header (Link-in-Bio Identity) */}
        <section className="text-center">
          <div className="mx-auto flex justify-center">
            <EmblemLogo src={portal.settings.appLogoUrl} className="w-16 h-16" />
          </div>
          <h1 className="mt-4 text-xl sm:text-2xl font-bold tracking-normal leading-snug text-slate-900 text-balance">
            {portal.settings.schoolName}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Sistem Pengisian Nilai Rapor &amp; Pencetakan Massal F4
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
            <span>Tahun Ajaran {portal.selectedAcademicYear}</span>
            <span aria-hidden="true">·</span>
            <span>{portal.settings.location}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{portal.classes.length} Kelas</span>
          </div>

          {/* Academic Year Switcher (Active & Archive inspection) */}
          {academicYears.length > 1 && (
            <div className="mt-4 inline-flex max-w-full min-w-0 min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5">
              <Calendar className="h-3.5 w-3.5 text-emerald-800 shrink-0" aria-hidden="true" />
              <label
                htmlFor="portal-year-select"
                className="text-xs font-medium text-slate-600 shrink-0"
              >
                Tahun Ajaran:
              </label>
              <select
                id="portal-year-select"
                value={portal.selectedAcademicYear}
                onChange={(e) => onChangeAcademicYear(e.target.value)}
                className="min-h-[36px] min-w-0 max-w-full truncate bg-transparent text-xs font-semibold text-slate-900 focus:outline-none"
              >
                {academicYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr} {yr === portal.settings.academicYear ? '(Aktif)' : '(Arsip)'}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isArchivedView && (
            <p className="mt-2 text-xs text-amber-700 font-medium">
              Menampilkan arsip data tahun ajaran sebelumnya ({portal.selectedAcademicYear}).
            </p>
          )}
        </section>

        {/* Search Classes if many */}
        {portal.classes.length > 4 && (
          <div className="mt-6 relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kelas atau nama wali kelas..."
              aria-label="Cari kelas atau nama wali kelas"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
            />
          </div>
        )}

        {/* Link-in-Bio Class Directory */}
        <section aria-label="Daftar Kelas" className="mt-8 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold text-slate-800">Pilih Kelas Wali Kelas</h2>
            <span className="text-xs text-slate-500">Masukkan kode akses kelas</span>
          </div>

          {filteredClasses.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
              <p className="text-sm font-medium text-slate-700">
                {portal.classes.length === 0
                  ? `Belum ada kelas pada tahun ajaran ${portal.selectedAcademicYear}.`
                  : 'Tidak ada kelas yang cocok dengan pencarian.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Masuk sebagai Admin Utama untuk menambahkan kelas atau mengelola tahun ajaran.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredClasses.map((cls) => (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => onSelectClass(cls)}
                  className="min-h-[56px] group w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-left transition-all hover:border-emerald-800 hover:bg-emerald-50/30 focus-visible:outline-2 focus-visible:outline-emerald-800 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-semibold text-slate-900 group-hover:text-emerald-900">
                        {cls.name}
                      </span>
                      <span className="text-xs text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-slate-500 truncate">{cls.tingkat}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                      <span className="truncate">{cls.waliKelas}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums font-medium text-slate-700">
                        {cls.studentCount} Santri
                      </span>
                      {!cls.pinConfigured && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 font-medium">PIN Belum Diatur</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-slate-400 group-hover:text-emerald-800">
                    {cls.pinConfigured ? (
                      <Lock className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <KeyRound className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    )}
                    <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Admin Utama Entry */}
        <section className="mt-8 pt-6 border-t border-slate-200">
          <button
            type="button"
            onClick={onSelectAdmin}
            className="min-h-[48px] w-full rounded-xl bg-emerald-900 px-5 py-3.5 text-sm font-semibold text-white hover:bg-emerald-800 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-900 flex items-center justify-center gap-2.5"
          >
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {portal.adminNeedsSetup ? 'Aktivasi & Login Admin Utama' : 'Login Admin Utama'}
            </span>
          </button>
          <p className="mt-2.5 text-center text-xs text-slate-500">
            Admin Utama mengelola tahun ajaran, daftar kelas, desain halaman rapor &amp; kop surat, serta ekspor database.
          </p>
        </section>
      </main>

      <footer className="py-5 text-center text-xs text-slate-500 border-t border-slate-200 bg-white">
        {portal.settings.schoolName} · Pengasuh: {portal.settings.headmasterName}
      </footer>
    </div>
  );
};
