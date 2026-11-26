import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Save, Upload } from 'lucide-react';
import type {
  AttendancePointWeights,
  DailyAttendanceRecord,
  PeriodicScheme,
  SemesterExtras,
  Student,
  Subject,
  SubjectGrade,
} from '../../types/rapor';
import {
  angkaKeHuruf,
  calculateClassRankings,
  calculateStudentAttendanceStats,
  calculateStudentCombinedSummary,
  calculateSubjectFinalScore,
  DEFAULT_ATTENDANCE_WEIGHTS,
  formatScore,
  isBelowMinimum,
  sortStudentsAktifFirst,
} from '../../utils/calculations';
import {
  downloadGradesTemplate,
  parseGradesExcel,
  type GradePreviewSummaryRow,
} from '../../utils/excel';
import { ExcelPreviewModal } from '../ExcelPreviewModal';
import { HelpTooltipIcon } from '../HelpTooltipIcon';
import { NumericInput } from '../NumericInput';

interface StepGradesProps {
  className: string;
  students: Student[];
  subjects: Subject[];
  initialGrades: SubjectGrade[];
  dailyAttendance: DailyAttendanceRecord[];
  extras?: SemesterExtras[];
  nilaiMinimal: number;
  periodicScheme?: PeriodicScheme;
  isAdmin?: boolean;
  attendanceWeights?: AttendancePointWeights;
  onSaveGrades: (grades: SubjectGrade[]) => Promise<void>;
}

export const StepGrades: React.FC<StepGradesProps> = ({
  className,
  students,
  subjects,
  initialGrades,
  dailyAttendance,
  extras = [],
  nilaiMinimal,
  periodicScheme = 'bebas',
  isAdmin = false,
  attendanceWeights = DEFAULT_ATTENDANCE_WEIGHTS,
  onSaveGrades,
}) => {
  const sortedStudents = useMemo(() => sortStudentsAktifFirst(students), [students]);
  const [semester, setSemester] = useState<1 | 2>(1);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(sortedStudents[0]?.id || '');
  const [grades, setGrades] = useState<SubjectGrade[]>(initialGrades);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setGrades(initialGrades);
  }, [initialGrades]);

  // Excel Preview state
  const [pendingGradeImport, setPendingGradeImport] = useState<{
    importedGrades: SubjectGrade[];
    matchedStudents: number;
    previewRows: GradePreviewSummaryRow[];
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeStudent = sortedStudents.find((s) => s.id === selectedStudentId) || sortedStudents[0];

  const inactiveSet = useMemo(
    () => new Set(sortedStudents.filter((s) => s.statusAktif === 'tidak_aktif').map((s) => s.id)),
    [sortedStudents]
  );
  const studentIds = useMemo(() => sortedStudents.map((s) => s.id), [sortedStudents]);

  const rankings = useMemo(
    () =>
      calculateClassRankings(
        studentIds,
        subjects,
        grades,
        semester,
        dailyAttendance,
        nilaiMinimal,
        inactiveSet,
        attendanceWeights,
        extras
      ),
    [
      studentIds,
      subjects,
      grades,
      semester,
      dailyAttendance,
      nilaiMinimal,
      inactiveSet,
      attendanceWeights,
      extras,
    ]
  );

  const activeSummary = useMemo(
    () =>
      activeStudent
        ? calculateStudentCombinedSummary(
            activeStudent.id,
            subjects,
            grades,
            dailyAttendance,
            nilaiMinimal,
            attendanceWeights,
            extras
          )
        : null,
    [activeStudent, subjects, grades, dailyAttendance, nilaiMinimal, attendanceWeights, extras]
  );

  const activeAttendance = useMemo(
    () =>
      activeStudent
        ? calculateStudentAttendanceStats(
            activeStudent.id,
            semester,
            dailyAttendance,
            nilaiMinimal,
            attendanceWeights
          )
        : null,
    [activeStudent, semester, dailyAttendance, nilaiMinimal, attendanceWeights]
  );

  const getGradeRecord = (studentId: string, subjectId: string): SubjectGrade => {
    const found = grades.find(
      (g) => g.studentId === studentId && g.subjectId === subjectId && g.semester === semester
    );
    return (
      found || {
        studentId,
        subjectId,
        semester,
        bacaAngka: null,
        bacaHuruf: '',
        tulisAngka: null,
        tulisHuruf: '',
        tugas: null,
        ulangan: null,
        ujian: null,
      }
    );
  };

  const upsertLocalGrade = (
    studentId: string,
    subjectId: string,
    patch: Partial<SubjectGrade>
  ) => {
    setGrades((prev) => {
      const idx = prev.findIndex(
        (g) => g.studentId === studentId && g.subjectId === subjectId && g.semester === semester
      );
      const base =
        idx !== -1
          ? prev[idx]
          : {
              studentId,
              subjectId,
              semester,
              bacaAngka: null,
              bacaHuruf: '',
              tulisAngka: null,
              tulisHuruf: '',
              tugas: null,
              ulangan: null,
              ujian: null,
            };
      const updated = { ...base, ...patch };
      if (idx !== -1) {
        return prev.map((g, i) => (i === idx ? updated : g));
      }
      return [...prev, updated];
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await onSaveGrades(grades);
      setMessage({
        type: 'success',
        text: `Nilai Semester ${semester} berhasil disimpan ke server.`,
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan nilai.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExcelSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMessage(null);
    try {
      const parsed = await parseGradesExcel(file, semester, sortedStudents, subjects);
      if (parsed.previewRows.length === 0) {
        setMessage({
          type: 'error',
          text: 'File Excel kosong atau header tidak sesuai Template Excel Nilai.',
        });
        return;
      }
      setPendingGradeImport(parsed);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file Excel nilai.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const confirmGradeExcelImport = async () => {
    if (!pendingGradeImport) return;
    setImporting(true);
    try {
      const isBulananWajib = periodicScheme === 'bulanan_wajib';
      const subjectMap = new Map(subjects.map((s) => [s.id, s]));
      const nextMap = new Map<string, SubjectGrade>();
      for (const g of grades) {
        nextMap.set(`${g.studentId}__${g.subjectId}__${g.semester}`, g);
      }
      for (const ig of pendingGradeImport.importedGrades) {
        const key = `${ig.studentId}__${ig.subjectId}__${ig.semester}`;
        const existing = nextMap.get(key);
        const sub = subjectMap.get(ig.subjectId);
        if (isBulananWajib && sub?.isWajib && !isAdmin && existing) {
          nextMap.set(key, {
            ...ig,
            tulisAngka: existing.tulisAngka,
            tulisHuruf: existing.tulisHuruf,
          });
        } else {
          nextMap.set(key, ig);
        }
      }
      const merged = Array.from(nextMap.values());
      setGrades(merged);
      await onSaveGrades(merged);
      setMessage({
        type: 'success',
        text: `Impor Excel Nilai Semester ${semester} berhasil untuk ${pendingGradeImport.matchedStudents} santri (${pendingGradeImport.importedGrades.length} entri nilai).`,
      });
      setPendingGradeImport(null);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan hasil impor Excel.',
      });
    } finally {
      setImporting(false);
    }
  };

  if (sortedStudents.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-sm font-semibold text-slate-800">
          Belum ada santri di kelas {className}.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Silakan isi data santri di Langkah 3 sebelum mengisi nilai rapor.
        </p>
      </div>
    );
  }

  const currentRank = activeStudent ? rankings.get(activeStudent.id) : null;
  const semStats = activeSummary ? (semester === 1 ? activeSummary.sem1 : activeSummary.sem2) : null;
  const activeCount = sortedStudents.filter((s) => s.statusAktif !== 'tidak_aktif').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Langkah 4: Pengisian Nilai Baca &amp; Tulis + Impor Excel
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Huruf tanpa kata &ldquo;puluh&rdquo; (contoh: 89,5 = Delapan Sembilan Koma Lima). Nilai &lt; {nilaiMinimal} ditandai merah otomatis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              downloadGradesTemplate(className, semester, sortedStudents, subjects, grades)
            }
            title={`Template Excel Nilai (Semester ${semester})`}
            aria-label={`Template Excel Nilai (Semester ${semester})`}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 shrink-0"
          >
            <Download className="h-4 w-4" />
          </button>

          <label
            title="Impor Excel Nilai"
            aria-label="Impor Excel Nilai"
            className="min-h-[44px] min-w-[44px] inline-flex cursor-pointer items-center justify-center rounded-lg border border-emerald-800 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 shrink-0"
          >
            <Upload className="h-4 w-4" />
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleExcelSelect}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            title={saving ? 'Menyimpan...' : 'Simpan Nilai'}
            aria-label={saving ? 'Menyimpan nilai' : 'Simpan Nilai'}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 disabled:opacity-50 shrink-0"
          >
            <Save className="h-4 w-4" />
          </button>
          <HelpTooltipIcon
            title="Input Nilai Rapor"
            description="Isi nilai Baca dan Tulis tiap mata pelajaran. Poin Akhlaq (Baik +10, Sedang +5) ditambahkan otomatis ke jumlah nilai sebelum dibagi. Jika Skema Ulangan Bulanan Wajib aktif, Nilai Tulis mapel wajib terisi otomatis dari Ulangan Bulanan."
            iconLegend={[
              { label: 'Unduh (Panah Bawah)', desc: 'Unduh template Excel nilai semester terpilih.' },
              { label: 'Unggah (Panah Atas)', desc: 'Impor nilai dari file Excel dengan pratinjau.' },
              { label: 'Simpan (Disket)', desc: 'Simpan seluruh perubahan nilai rapor.' },
            ]}
          />
        </div>
      </div>

      {/* Semester & Student Selector Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0 flex-1">
          <div className="flex items-center rounded-lg bg-slate-100 p-1 shrink-0">
            <button
              type="button"
              onClick={() => setSemester(1)}
              className={`min-h-[44px] flex-1 sm:flex-none px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                semester === 1 ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Semester 1 (Ganjil)
            </button>
            <button
              type="button"
              onClick={() => setSemester(2)}
              className={`min-h-[44px] flex-1 sm:flex-none px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                semester === 2 ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Semester 2 (Genap)
            </button>
          </div>

          <div className="flex items-center gap-2 min-w-0 flex-1 max-w-full">
            <label
              htmlFor="grade-student-select"
              className="text-xs font-semibold text-slate-600 shrink-0"
            >
              Santri:
            </label>
            <select
              id="grade-student-select"
              value={activeStudent?.id || ''}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="min-h-[44px] min-w-0 w-full flex-1 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900"
            >
              {sortedStudents.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.noInduk} — {st.namaLengkap}
                  {st.statusAktif === 'tidak_aktif' ? ' (Tidak Aktif)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Live Summary Strip */}
        {semStats && activeSummary && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 tabular-nums shrink-0">
            <span>
              Jumlah Nilai:{' '}
              <strong className="text-slate-900">
                {formatScore(semStats.totalBaca + semStats.totalTulis + semStats.akhlaqBonus)}
              </strong>
              {semStats.akhlaqBonus > 0 && (
                <span className="ml-1 text-[11px] font-semibold text-emerald-800">
                  (+{semStats.akhlaqBonus} Akhlaq)
                </span>
              )}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Rata-rata:{' '}
              <strong
                className={
                  semStats.gradedCountFinal > 0 && isBelowMinimum(semStats.avgFinal, nilaiMinimal)
                    ? 'text-red-600'
                    : 'text-slate-900'
                }
              >
                {formatScore(semStats.avgFinal)}
              </strong>
            </span>
            {activeAttendance && activeAttendance.totalDays > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Skor Absensi:{' '}
                  <strong className="text-emerald-900">
                    {formatScore(activeAttendance.attendanceScore)}
                  </strong>
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              Ranking:{' '}
              <strong className="text-emerald-900">
                {currentRank ? `#${currentRank} / ${activeCount}` : '-'}
              </strong>
            </span>
          </div>
        )}
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            message.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Mobile Cards (< md) */}
      {activeStudent && (
        <div className="md:hidden space-y-3">
          {subjects.map((sub, idx) => {
            const g = getGradeRecord(activeStudent.id, sub.id);
            const finalScore = calculateSubjectFinalScore(
              g,
              sub,
              activeAttendance?.attendanceScore ?? null
            );
            const bacaLow = isBelowMinimum(g.bacaAngka, nilaiMinimal);
            const tulisLow = isBelowMinimum(g.tulisAngka, nilaiMinimal);
            const finalLow = isBelowMinimum(finalScore, nilaiMinimal);
            const tulisLocked = periodicScheme === 'bulanan_wajib' && Boolean(sub.isWajib) && !isAdmin;

            return (
              <div
                key={sub.id}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-900">
                      <span>{idx + 1}. {sub.name}</span>
                      {sub.isWajib && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                          Wajib
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {sub.bacaPercent}% Baca · {sub.tulisPercent}% Tulis
                      {sub.absensiPercent > 0 ? ` · ${sub.absensiPercent}% Absensi` : ''}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">Akhir</div>
                    <div
                      className={`text-sm font-mono-tabular font-bold ${
                        finalLow ? 'text-red-600' : 'text-emerald-900'
                      }`}
                    >
                      {finalScore !== null ? formatScore(finalScore) : '-'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600">Baca (Angka)</label>
                    <NumericInput
                      allowDecimal={true}
                      allowEmpty={true}
                      min={0}
                      max={100}
                      value={g.bacaAngka}
                      onChangeValue={(num) => {
                        upsertLocalGrade(activeStudent.id, sub.id, {
                          bacaAngka: num,
                          bacaHuruf: num !== null ? angkaKeHuruf(num) : '',
                        });
                      }}
                      ariaLabel={`Mobile Nilai Baca Angka ${sub.name}`}
                      className={`mt-1 min-h-[44px] w-full rounded-lg border px-2 py-1.5 text-sm text-center tabular-nums ${
                        bacaLow
                          ? 'border-red-300 bg-red-50 text-red-700 font-bold'
                          : 'border-slate-200 text-slate-900'
                      }`}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] text-slate-600">Baca (Huruf)</label>
                    <input
                      type="text"
                      value={g.bacaHuruf}
                      onChange={(e) =>
                        upsertLocalGrade(activeStudent.id, sub.id, { bacaHuruf: e.target.value })
                      }
                      placeholder="Otomatis dari angka..."
                      className={`mt-1 min-h-[44px] w-full rounded-lg border px-2.5 py-1.5 text-xs ${
                        bacaLow
                          ? 'border-red-300 bg-red-50 text-red-700 font-semibold'
                          : 'border-slate-200 text-slate-700'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-600">
                      Tulis (Angka){tulisLocked ? ' · Bulanan' : ''}
                    </label>
                    <NumericInput
                      allowDecimal={true}
                      allowEmpty={true}
                      disabled={tulisLocked}
                      min={0}
                      max={100}
                      value={g.tulisAngka}
                      onChangeValue={(num) => {
                        upsertLocalGrade(activeStudent.id, sub.id, {
                          tulisAngka: num,
                          tulisHuruf: num !== null ? angkaKeHuruf(num) : '',
                        });
                      }}
                      ariaLabel={`Mobile Nilai Tulis Angka ${sub.name}`}
                      className={`mt-1 min-h-[44px] w-full rounded-lg border px-2 py-1.5 text-sm text-center tabular-nums ${
                        tulisLocked
                          ? 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'
                          : tulisLow
                            ? 'border-red-300 bg-red-50 text-red-700 font-bold'
                            : 'border-slate-200 text-slate-900'
                      }`}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[11px] text-slate-600">Tulis (Huruf)</label>
                    <input
                      type="text"
                      disabled={tulisLocked}
                      value={g.tulisHuruf}
                      onChange={(e) =>
                        upsertLocalGrade(activeStudent.id, sub.id, { tulisHuruf: e.target.value })
                      }
                      placeholder={tulisLocked ? 'Otomatis dari Ulangan Bulanan' : 'Otomatis dari angka...'}
                      className={`mt-1 min-h-[44px] w-full rounded-lg border px-2.5 py-1.5 text-xs ${
                        tulisLocked
                          ? 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'
                          : tulisLow
                            ? 'border-red-300 bg-red-50 text-red-700 font-semibold'
                            : 'border-slate-200 text-slate-700'
                      }`}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Desktop Grades Table (>= md) */}
      {activeStudent && (
        <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-3 w-12 text-center">No</th>
                <th className="px-3 py-3">Bidang Study</th>
                <th className="px-3 py-3 w-24">Baca (Angka)</th>
                <th className="px-3 py-3">Baca (Huruf)</th>
                <th className="px-3 py-3 w-24">Tulis (Angka)</th>
                <th className="px-3 py-3">Tulis (Huruf)</th>
                <th className="px-3 py-3 w-28 text-center">Nilai Akhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subjects.map((sub, idx) => {
                const g = getGradeRecord(activeStudent.id, sub.id);
                const finalScore = calculateSubjectFinalScore(
                  g,
                  sub,
                  activeAttendance?.attendanceScore ?? null
                );
                const bacaLow = isBelowMinimum(g.bacaAngka, nilaiMinimal);
                const tulisLow = isBelowMinimum(g.tulisAngka, nilaiMinimal);
                const finalLow = isBelowMinimum(finalScore, nilaiMinimal);
                const tulisLocked =
                  periodicScheme === 'bulanan_wajib' && Boolean(sub.isWajib) && !isAdmin;

                return (
                  <tr key={sub.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 text-center text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1.5 font-medium text-slate-900">
                        <span>{sub.name}</span>
                        {sub.isWajib && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                            Wajib
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {sub.bacaPercent}% Baca · {sub.tulisPercent}% Tulis
                        {sub.absensiPercent > 0 ? ` · ${sub.absensiPercent}% Absensi` : ''}
                        {tulisLocked ? ' · Tulis dari Ulangan Bulanan' : ''}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <NumericInput
                        allowDecimal={true}
                        allowEmpty={true}
                        min={0}
                        max={100}
                        value={g.bacaAngka}
                        onChangeValue={(num) => {
                          upsertLocalGrade(activeStudent.id, sub.id, {
                            bacaAngka: num,
                            bacaHuruf: num !== null ? angkaKeHuruf(num) : '',
                          });
                        }}
                        ariaLabel={`Nilai Baca Angka ${sub.name}`}
                        className={`min-h-[44px] w-20 rounded-lg border px-2.5 py-1.5 text-sm text-center tabular-nums focus:outline-none ${
                          bacaLow
                            ? 'border-red-300 bg-red-50 text-red-700 font-bold'
                            : 'border-slate-200 text-slate-900 focus:border-emerald-700'
                        }`}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={g.bacaHuruf}
                        onChange={(e) =>
                          upsertLocalGrade(activeStudent.id, sub.id, { bacaHuruf: e.target.value })
                        }
                        placeholder="Otomatis dari angka..."
                        aria-label={`Nilai Baca Huruf ${sub.name}`}
                        className={`min-h-[44px] w-full min-w-[150px] rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none ${
                          bacaLow
                            ? 'border-red-300 bg-red-50 text-red-700 font-semibold'
                            : 'border-slate-200 text-slate-700 focus:border-emerald-700'
                        }`}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <NumericInput
                        allowDecimal={true}
                        allowEmpty={true}
                        disabled={tulisLocked}
                        min={0}
                        max={100}
                        value={g.tulisAngka}
                        onChangeValue={(num) => {
                          upsertLocalGrade(activeStudent.id, sub.id, {
                            tulisAngka: num,
                            tulisHuruf: num !== null ? angkaKeHuruf(num) : '',
                          });
                        }}
                        ariaLabel={`Nilai Tulis Angka ${sub.name}`}
                        className={`min-h-[44px] w-20 rounded-lg border px-2.5 py-1.5 text-sm text-center tabular-nums focus:outline-none ${
                          tulisLocked
                            ? 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'
                            : tulisLow
                              ? 'border-red-300 bg-red-50 text-red-700 font-bold'
                              : 'border-slate-200 text-slate-900 focus:border-emerald-700'
                        }`}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        disabled={tulisLocked}
                        value={g.tulisHuruf}
                        onChange={(e) =>
                          upsertLocalGrade(activeStudent.id, sub.id, { tulisHuruf: e.target.value })
                        }
                        placeholder={
                          tulisLocked ? 'Otomatis dari Ulangan Bulanan' : 'Otomatis dari angka...'
                        }
                        aria-label={`Nilai Tulis Huruf ${sub.name}`}
                        className={`min-h-[44px] w-full min-w-[150px] rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none ${
                          tulisLocked
                            ? 'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'
                            : tulisLow
                              ? 'border-red-300 bg-red-50 text-red-700 font-semibold'
                              : 'border-slate-200 text-slate-700 focus:border-emerald-700'
                        }`}
                      />
                    </td>
                    <td
                      className={`px-3 py-2 text-center font-mono-tabular font-semibold ${
                        finalLow ? 'text-red-600' : 'text-emerald-900'
                      }`}
                    >
                      {finalScore !== null ? formatScore(finalScore) : '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Excel Preview Modal for Grades */}
      <ExcelPreviewModal
        open={Boolean(pendingGradeImport)}
        title={`Pratinjau Impor Nilai Semester ${semester} — ${className}`}
        subtitle={`Terbaca ${pendingGradeImport?.matchedStudents ?? 0} santri cocok (${pendingGradeImport?.importedGrades.length ?? 0} nilai mata pelajaran).`}
        warningText={
          pendingGradeImport?.previewRows.some((r) => !r.matched)
            ? 'Baris berwarna merah menandakan santri tidak ditemukan di kelas ini dan tidak akan diimpor.'
            : undefined
        }
        columns={[
          { key: 'noInduk', label: 'No. Induk' },
          { key: 'namaLengkap', label: 'Nama Santri' },
          { key: 'status', label: 'Kecocokan' },
          { key: 'subjectCount', label: 'Mapel Terisi' },
          { key: 'sampleScores', label: 'Contoh Nilai (Baca / Tulis)' },
        ]}
        rows={(pendingGradeImport?.previewRows || []).map((r) => ({
          noInduk: r.noInduk,
          namaLengkap: r.namaLengkap,
          status: r.matched ? 'Cocok' : 'Tidak Ditemukan',
          subjectCount: r.subjectCount,
          sampleScores: r.sampleScores,
          _invalid: !r.matched,
        }))}
        loading={importing}
        onConfirm={confirmGradeExcelImport}
        onCancel={() => setPendingGradeImport(null)}
      />
    </div>
  );
};
