import React, { useEffect, useMemo, useState } from 'react';
import { Award, BarChart3, CheckCircle2, Trophy, Users } from 'lucide-react';
import type { ClassRecord, SchoolSettings } from '../types/rapor';
import {
  buildClassFilterOptions,
  calculateAcademicYearMetrics,
  calculateGeneralChampions,
  formatScore,
} from '../utils/calculations';
import { HelpTooltipIcon } from './HelpTooltipIcon';

interface DashboardWidgetProps {
  classes: ClassRecord[];
  settings: SchoolSettings;
  academicYear: string;
}

export const DashboardWidget: React.FC<DashboardWidgetProps> = ({
  classes,
  settings,
  academicYear,
}) => {
  const filterOptions = useMemo(
    () => buildClassFilterOptions(classes.filter((c) => c.academicYear === academicYear)),
    [classes, academicYear]
  );

  const defaultChampionFilter = useMemo(() => {
    const firstLevel = filterOptions.find((opt) => opt.value.startsWith('level:'));
    return firstLevel?.value || 'all';
  }, [filterOptions]);

  const [completionFilter, setCompletionFilter] = useState<string>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [championFilter, setChampionFilter] = useState<string>(defaultChampionFilter);

  useEffect(() => {
    if (!filterOptions.some((o) => o.value === completionFilter)) {
      setCompletionFilter('all');
    }
    if (!filterOptions.some((o) => o.value === subjectFilter)) {
      setSubjectFilter('all');
    }
    if (!filterOptions.some((o) => o.value === championFilter)) {
      setChampionFilter(defaultChampionFilter);
    }
  }, [filterOptions, completionFilter, subjectFilter, championFilter, defaultChampionFilter]);

  const resolveClassIds = (filterVal: string): string[] | undefined => {
    if (filterVal === 'all') return undefined;
    const found = filterOptions.find((o) => o.value === filterVal);
    return found ? found.classIds : undefined;
  };

  const overallMetrics = useMemo(
    () => calculateAcademicYearMetrics(classes, settings, academicYear),
    [classes, settings, academicYear]
  );

  const completionMetrics = useMemo(
    () =>
      completionFilter === 'all'
        ? overallMetrics
        : calculateAcademicYearMetrics(
            classes,
            settings,
            academicYear,
            resolveClassIds(completionFilter)
          ),
    [classes, settings, academicYear, completionFilter, overallMetrics, filterOptions]
  );

  const subjectMetrics = useMemo(
    () =>
      subjectFilter === 'all'
        ? overallMetrics
        : calculateAcademicYearMetrics(
            classes,
            settings,
            academicYear,
            resolveClassIds(subjectFilter)
          ),
    [classes, settings, academicYear, subjectFilter, overallMetrics, filterOptions]
  );

  const generalChampions = useMemo(
    () =>
      calculateGeneralChampions(
        classes,
        settings,
        academicYear,
        resolveClassIds(championFilter)
      ),
    [classes, settings, academicYear, championFilter, filterOptions]
  );

  const nilaiMinimal = Number(settings.nilaiMinimal ?? 6);
  const maxScale = nilaiMinimal <= 10 ? 10 : 100;
  const championFilterLabel =
    filterOptions.find((o) => o.value === championFilter)?.label || 'Semua Kelas';

  return (
    <section
      aria-label="Ringkasan Statistik Tahun Ajaran"
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-5 overflow-hidden"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-slate-900">
            Statistik Akademik — Tahun Ajaran {overallMetrics.academicYear}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Rekapitulasi Total Santri, Rata-Rata Nilai per Mata Pelajaran, Juara Umum per Tingkat/Kelas, dan Tingkat Kelengkapan Nilai.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start shrink-0">
          <span className="text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1 whitespace-nowrap shrink-0">
            {overallMetrics.totalClasses} Kelas Terdaftar · KKM {nilaiMinimal}
          </span>
          <HelpTooltipIcon
            title="Statistik Akademik"
            description="Menampilkan jumlah santri aktif/non-aktif, rata-rata nilai per mata pelajaran, persentase pengisian nilai (Completion Rate), ketuntasan KKM, serta Juara Umum per tingkat atau kelas."
            iconLegend={[
              { label: 'Filter Kelas/Tingkat', desc: 'Menyaring rata-rata mapel, kelengkapan nilai, atau peringkat Juara Umum gabungan sub-kelas.' },
            ]}
          />
        </div>
      </div>

      {/* 4 Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* Card 1: Total Santri */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5 min-w-0">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Santri</span>
            <Users className="h-4 w-4 text-emerald-800 shrink-0" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {overallMetrics.totalSantri}
          </div>
          <div className="text-xs text-slate-600 tabular-nums">
            {overallMetrics.activeSantri} Aktif
            {overallMetrics.inactiveSantri > 0
              ? ` · ${overallMetrics.inactiveSantri} Tidak Aktif`
              : ''}
          </div>
        </div>

        {/* Card 2: Avg Score Per Subject */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5 min-w-0">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Avg Score Per Subject</span>
            <BarChart3 className="h-4 w-4 text-emerald-800 shrink-0" aria-hidden="true" />
          </div>
          <div
            className={`text-2xl font-bold tabular-nums ${
              subjectMetrics.avgScoreOverall !== null &&
              subjectMetrics.avgScoreOverall < nilaiMinimal
                ? 'text-red-600'
                : 'text-slate-900'
            }`}
          >
            {subjectMetrics.avgScoreOverall !== null
              ? formatScore(subjectMetrics.avgScoreOverall, 2)
              : '-'}
          </div>
          <div className="text-xs text-slate-600 tabular-nums truncate">
            Dari {subjectMetrics.subjectAverages.length} mapel bernilai
          </div>
        </div>

        {/* Card 3: Completion Rate with Class Filter */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
            <span>Completion Rate</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-800 shrink-0" aria-hidden="true" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-emerald-900 tabular-nums">
              {formatScore(completionMetrics.completionRatePercent, 1)}%
            </span>
          </div>
          <select
            aria-label="Filter kelas Completion Rate"
            value={completionFilter}
            onChange={(e) => setCompletionFilter(e.target.value)}
            className="min-h-[34px] min-w-0 w-full max-w-full truncate rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
          >
            {filterOptions.map((opt) => (
              <option key={`comp-${opt.value}`} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                style={{ width: `${completionMetrics.completionRatePercent}%` }}
                className="h-full rounded-full bg-emerald-800 transition-all"
              />
            </div>
            <div className="text-[11px] text-slate-600 tabular-nums">
              {completionMetrics.filledGradeSlots} / {completionMetrics.expectedGradeSlots} entri nilai terisi
            </div>
          </div>
        </div>

        {/* Card 4: KKM Pass Rate */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5 min-w-0">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Tuntas KKM (&ge; {nilaiMinimal})</span>
            <Award className="h-4 w-4 text-emerald-800 shrink-0" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums">
            {overallMetrics.evaluatedSantriCount > 0
              ? `${formatScore(overallMetrics.passingRatePercent, 1)}%`
              : '-'}
          </div>
          <div className="text-xs text-slate-600 tabular-nums">
            {overallMetrics.passingSantriCount} / {overallMetrics.evaluatedSantriCount} santri aktif tuntas
          </div>
        </div>
      </div>

      {/* Per-Subject Average Breakdown with Class/Level Filter */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Rata-Rata Nilai per Mata Pelajaran (Avg Score Per Subject)
            </h3>
            <span className="text-[11px] text-slate-500 tabular-nums">
              Skala maks. {maxScale} · Batas merah &lt; {nilaiMinimal}
            </span>
          </div>
          <div className="flex items-center gap-2 min-w-0 sm:max-w-xs w-full sm:w-auto">
            <label
              htmlFor="subject-avg-class-filter"
              className="text-[11px] font-semibold text-slate-600 whitespace-nowrap shrink-0"
            >
              Filter Kelas:
            </label>
            <select
              id="subject-avg-class-filter"
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="min-h-[38px] min-w-0 w-full max-w-full truncate rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
            >
              {filterOptions.map((opt) => (
                <option key={`subj-${opt.value}`} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {subjectMetrics.subjectAverages.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500">
            Belum ada nilai mata pelajaran yang terisi untuk filter yang dipilih.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {subjectMetrics.subjectAverages.map((item) => {
              const pct = Math.min(100, Math.max(0, (item.avgScore / maxScale) * 100));
              const below = item.avgScore < nilaiMinimal;
              return (
                <div
                  key={item.subjectName}
                  className="rounded-lg border border-slate-200 px-3 py-2.5 bg-white space-y-1.5 min-w-0"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 truncate">
                      {item.subjectName}
                    </span>
                    <span
                      className={`font-mono-tabular font-bold shrink-0 ${
                        below ? 'text-red-600' : 'text-emerald-900'
                      }`}
                    >
                      {formatScore(item.avgScore, 2)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full ${below ? 'bg-red-500' : 'bg-emerald-700'}`}
                    />
                  </div>
                  <div className="text-[10px] text-slate-500 tabular-nums">
                    {item.gradedCount} nilai · {item.classCount} kelas
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Juara Umum per Kelas / Tingkat */}
      <div className="border-t border-slate-100 pt-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-800 shrink-0">
              <Trophy className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Juara Umum per Kelas / Tingkat ({championFilterLabel})
              </h3>
              <p className="text-[11px] text-slate-500">
                Menggabungkan seluruh sub-kelas dalam tingkat yang sama untuk menentukan peringkat juara umum.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 min-w-0 sm:max-w-xs w-full sm:w-auto">
            <label
              htmlFor="juara-umum-filter"
              className="text-[11px] font-semibold text-slate-600 whitespace-nowrap shrink-0"
            >
              Tingkat / Kelas:
            </label>
            <select
              id="juara-umum-filter"
              value={championFilter}
              onChange={(e) => setChampionFilter(e.target.value)}
              className="min-h-[38px] min-w-0 w-full max-w-full truncate rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
            >
              {filterOptions.map((opt) => (
                <option key={`champ-${opt.value}`} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {generalChampions.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500">
            Belum ada santri aktif bernilai untuk peringkat Juara Umum pada pilihan ini.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2 w-14 text-center">Juara</th>
                  <th className="px-3 py-2">Nama Santri</th>
                  <th className="px-3 py-2">Sub-Kelas</th>
                  <th className="px-3 py-2 text-right">Total Nilai</th>
                  <th className="px-3 py-2 text-right">Rata-Rata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {generalChampions.slice(0, 10).map((row) => {
                  const isTop3 = row.rank <= 3;
                  const low = row.averageScore < nilaiMinimal;
                  return (
                    <tr
                      key={`${row.classId}-${row.studentId}`}
                      className={isTop3 ? 'bg-amber-50/40' : 'hover:bg-slate-50'}
                    >
                      <td className="px-3 py-2 text-center font-bold tabular-nums">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[11px] ${
                            row.rank === 1
                              ? 'bg-amber-400 text-slate-950'
                              : row.rank === 2
                                ? 'bg-slate-300 text-slate-900'
                                : row.rank === 3
                                  ? 'bg-amber-700/20 text-amber-900'
                                  : 'text-slate-600'
                          }`}
                        >
                          {row.rank}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-900">
                        <div>{row.studentName}</div>
                        <div className="text-[10px] font-normal text-slate-400 font-mono-tabular">
                          {row.noInduk}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <span className="inline-block rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
                          {row.className}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono-tabular font-semibold text-slate-800">
                        {formatScore(row.totalScore, 1)}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-mono-tabular font-bold ${
                          low ? 'text-red-600' : 'text-emerald-900'
                        }`}
                      >
                        {formatScore(row.averageScore, 2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
