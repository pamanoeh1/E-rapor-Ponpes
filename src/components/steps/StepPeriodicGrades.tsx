import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRightCircle, CheckCircle2, Plus, Save, Trash2 } from 'lucide-react';
import type {
  PeriodicAssessmentSession,
  PeriodicAssessmentType,
  PeriodicScheme,
  Student,
  Subject,
  SubjectGrade,
} from '../../types/rapor';
import {
  angkaKeHuruf,
  calculateStudentPeriodicAverage,
  formatScore,
  getExamScoreFromInputNilai,
  isBelowMinimum,
  mergePeriodicWithExam,
  sortStudentsAktifFirst,
} from '../../utils/calculations';
import { HelpTooltipIcon } from '../HelpTooltipIcon';
import { NumericInput } from '../NumericInput';

interface StepPeriodicGradesProps {
  className: string;
  students: Student[];
  subjects: Subject[];
  grades: SubjectGrade[];
  initialSessions: PeriodicAssessmentSession[];
  nilaiMinimal: number;
  periodicScheme?: PeriodicScheme;
  isAdmin?: boolean;
  onSavePeriodic: (sessions: PeriodicAssessmentSession[]) => Promise<void>;
  onApplyToGrades: (grades: SubjectGrade[]) => Promise<void>;
}

const TYPE_LABELS: Record<PeriodicAssessmentType, string> = {
  harian: 'Ulangan Harian',
  mingguan: 'Ulangan Mingguan',
  bulanan: 'Ulangan Bulanan',
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export const StepPeriodicGrades: React.FC<StepPeriodicGradesProps> = ({
  className,
  students,
  subjects,
  grades,
  initialSessions,
  nilaiMinimal,
  periodicScheme = 'bebas',
  isAdmin = false,
  onSavePeriodic,
  onApplyToGrades,
}) => {
  const sortedStudents = useMemo(() => sortStudentsAktifFirst(students), [students]);

  const isBulananWajib = periodicScheme === 'bulanan_wajib';

  const visibleSubjects = useMemo(() => {
    if (isBulananWajib) {
      return subjects.filter((s) => s.isWajib);
    }
    return subjects;
  }, [subjects, isBulananWajib]);

  const [semester, setSemester] = useState<1 | 2>(1);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(visibleSubjects[0]?.id || '');
  const [assessmentType, setAssessmentType] = useState<PeriodicAssessmentType>(
    isBulananWajib ? 'bulanan' : 'harian'
  );
  const [sessions, setSessions] = useState<PeriodicAssessmentSession[]>(initialSessions);

  // Merge & target settings
  const [targetColumn, setTargetColumn] = useState<'tulis' | 'baca' | 'keduanya'>('tulis');
  const [periodicPercent, setPeriodicPercent] = useState<number>(40);
  const [examPercent, setExamPercent] = useState<number>(60);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setSessions(initialSessions);
  }, [initialSessions]);

  useEffect(() => {
    if (!visibleSubjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(visibleSubjects[0]?.id || '');
    }
  }, [visibleSubjects, selectedSubjectId]);

  useEffect(() => {
    if (isBulananWajib) {
      setAssessmentType('bulanan');
      setTargetColumn('tulis');
    }
  }, [isBulananWajib]);

  const effectiveType: PeriodicAssessmentType = isBulananWajib ? 'bulanan' : assessmentType;
  const effectiveTargetColumn: 'tulis' | 'baca' | 'keduanya' = isBulananWajib
    ? 'tulis'
    : targetColumn;

  const activeSubject =
    visibleSubjects.find((s) => s.id === selectedSubjectId) || visibleSubjects[0];

  const getDerivedExamScore = (studentId: string): number | null => {
    if (!activeSubject) return null;
    const g = grades.find(
      (item) =>
        item.studentId === studentId &&
        item.subjectId === activeSubject.id &&
        item.semester === semester
    );
    return getExamScoreFromInputNilai(g, effectiveTargetColumn);
  };

  const matchingSessions = useMemo(
    () =>
      sessions.filter(
        (s) =>
          s.subjectId === selectedSubjectId &&
          s.semester === semester &&
          s.type === effectiveType
      ),
    [sessions, selectedSubjectId, semester, effectiveType]
  );

  const handleAddSession = () => {
    if (!selectedSubjectId) return;
    const nextNum = matchingSessions.length + 1;
    const newSession: PeriodicAssessmentSession = {
      id: `pa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      subjectId: selectedSubjectId,
      semester,
      type: effectiveType,
      title: `${TYPE_LABELS[effectiveType].replace('Ulangan ', '')} ${nextNum}`,
      date: todayIso(),
      scores: {},
    };
    setSessions((prev) => [...prev, newSession]);
    setMessage(null);
  };

  const handleUpdateSessionMeta = (
    sessionId: string,
    patch: Partial<Pick<PeriodicAssessmentSession, 'title' | 'date'>>
  ) => {
    setSessions((prev) => prev.map((s) => (s.id === sessionId ? { ...s, ...patch } : s)));
  };

  const handleDeleteSession = (sessionId: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
  };

  const handleScoreChange = (sessionId: string, studentId: string, num: number | null) => {
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessionId) return s;
        return {
          ...s,
          scores: {
            ...s.scores,
            [studentId]: num !== null && !Number.isNaN(num) ? num : null,
          },
        };
      })
    );
  };

  const handleSavePeriodic = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await onSavePeriodic(sessions);
      setMessage({
        type: 'success',
        text: isBulananWajib
          ? `Data Ulangan Bulanan untuk ${activeSubject?.name || 'mapel wajib'} (Semester ${semester}) berhasil disimpan & otomatis diperbarui ke Nilai Tulis semester.`
          : `Data ${TYPE_LABELS[effectiveType]} untuk ${activeSubject?.name || 'mapel'} (Semester ${semester}) berhasil disimpan.`,
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan nilai ulangan berkala.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleApplyScoresToGrades = async (mode: 'direct' | 'merge') => {
    if (!activeSubject) return;
    if (mode === 'merge' && periodicPercent + examPercent <= 0) {
      setMessage({
        type: 'error',
        text: 'Total persentase Ulangan dan Ujian Semester harus lebih dari 0%.',
      });
      return;
    }

    setSaving(true);
    setMessage(null);
    try {
      await onSavePeriodic(sessions);

      const nextMap = new Map<string, SubjectGrade>();
      for (const g of grades) {
        nextMap.set(`${g.studentId}__${g.subjectId}__${g.semester}`, g);
      }

      let appliedCount = 0;
      for (const st of sortedStudents) {
        const periodicAvg = calculateStudentPeriodicAverage(st.id, matchingSessions);
        const examVal = getDerivedExamScore(st.id);
        const computedScore =
          mode === 'direct'
            ? periodicAvg
            : mergePeriodicWithExam(periodicAvg, examVal, periodicPercent, examPercent);

        if (computedScore === null && examVal === null) continue;

        const key = `${st.id}__${activeSubject.id}__${semester}`;
        const base: SubjectGrade = nextMap.get(key) || {
          studentId: st.id,
          subjectId: activeSubject.id,
          semester,
          bacaAngka: null,
          bacaHuruf: '',
          tulisAngka: null,
          tulisHuruf: '',
          tugas: null,
          ulangan: null,
          ujian: null,
        };

        const patch: Partial<SubjectGrade> = {
          ulangan: periodicAvg,
          ujian: examVal,
        };

        if (computedScore !== null) {
          appliedCount += 1;
          if (effectiveTargetColumn === 'tulis' || effectiveTargetColumn === 'keduanya') {
            patch.tulisAngka = computedScore;
            patch.tulisHuruf = angkaKeHuruf(computedScore);
          }
          if (effectiveTargetColumn === 'baca' || effectiveTargetColumn === 'keduanya') {
            patch.bacaAngka = computedScore;
            patch.bacaHuruf = angkaKeHuruf(computedScore);
          }
        }

        nextMap.set(key, { ...base, ...patch });
      }

      await onApplyToGrades(Array.from(nextMap.values()));

      const targetLabel =
        effectiveTargetColumn === 'keduanya'
          ? 'Nilai Baca & Tulis'
          : effectiveTargetColumn === 'baca'
            ? 'Nilai Baca'
            : 'Nilai Tulis';

      setMessage({
        type: 'success',
        text:
          mode === 'direct'
            ? `Rata-rata ${TYPE_LABELS[effectiveType]} (${appliedCount} santri) diterapkan langsung ke ${targetLabel} pada mapel ${activeSubject.name} Semester ${semester}.`
            : `Gabungan ${periodicPercent}% ${TYPE_LABELS[effectiveType]} + ${examPercent}% Ujian Semester (${appliedCount} santri) berhasil diterapkan ke ${targetLabel} mapel ${activeSubject.name}.`,
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menerapkan nilai ke rapor.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (sortedStudents.length === 0 || visibleSubjects.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 sm:p-10 text-center space-y-2">
        <p className="text-sm font-semibold text-slate-800">
          {sortedStudents.length === 0
            ? `Belum ada santri di kelas ${className}.`
            : isBulananWajib
              ? `Belum ada Mapel Wajib / Penting yang disetujui Admin Utama untuk kelas ${className}.`
              : 'Belum ada mata pelajaran yang diatur.'}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {isBulananWajib && subjects.length > 0
            ? 'Skema Ulangan Bulanan Wajib aktif. Hubungi Admin Utama untuk menandai Mapel Wajib kelas ini.'
            : 'Pastikan daftar mata pelajaran dan data santri sudah tersedia terlebih dahulu.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {isBulananWajib
              ? 'Ulangan Bulanan (Mapel Wajib Disetujui Admin)'
              : 'Ulangan Harian, Mingguan & Bulanan'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {isBulananWajib
              ? 'Khusus Ulangan Bulanan per bulan pada Mapel Wajib yang dipilih Admin. Nilai rata-rata ulangan bulanan otomatis menjadi Nilai Tulis semester.'
              : 'Input nilai ulangan berkala per mata pelajaran, lalu terapkan langsung ke nilai rapor atau gabungkan dengan nilai ujian semester (otomatis diambil dari Input Nilai).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAddSession}
            title="Tambah Sesi Ulangan"
            aria-label="Tambah Sesi Ulangan"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleSavePeriodic}
            disabled={saving}
            title={saving ? 'Menyimpan...' : 'Simpan Sesi Ulangan'}
            aria-label={saving ? 'Menyimpan sesi ulangan' : 'Simpan Sesi Ulangan'}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
          </button>
          <HelpTooltipIcon
            title="Ulangan Berkala"
            description="Kolom Ujian Semester terisi otomatis dari halaman Input Nilai (tidak perlu diketik ulang). Pada Skema Ulangan Bulanan Wajib, hanya Mapel Wajib dan Ulangan Bulanan yang aktif."
            iconLegend={[
              { label: 'Tambah (+)', desc: 'Tambah sesi ulangan baru beserta tanggal pelaksanaannya.' },
              { label: 'Simpan (Disket)', desc: 'Simpan seluruh nilai sesi ulangan ke server.' },
              { label: 'Centang (Lingkaran)', desc: 'Terapkan rata-rata ulangan langsung ke kolom nilai rapor.' },
              { label: 'Panah Kanan', desc: 'Gabungkan persentase rata-rata ulangan + nilai ujian semester ke rapor.' },
              { label: 'Sampah', desc: 'Hapus sesi ulangan tertentu.' },
            ]}
          />
        </div>
      </div>

      {isBulananWajib && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
          <strong>Mode Skema Ulangan Bulanan Wajib Aktif ({isAdmin ? 'Admin' : 'Wali Kelas'}):</strong>{' '}
          Pilihan mata pelajaran dibatasi hanya pada Mapel Wajib yang disetujui Admin Utama ({visibleSubjects.length} mapel), dan nilai rata-rata Ulangan Bulanan otomatis mengisi <strong>Nilai Tulis</strong> semester.
        </div>
      )}

      {/* Filters: Semester, Subject, Type */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4 overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="min-w-0">
            <label htmlFor="periodic-semester" className="block text-xs font-semibold text-slate-600 mb-1">
              Semester
            </label>
            <div id="periodic-semester" className="grid grid-cols-2 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setSemester(1)}
                className={`min-h-[44px] rounded-md px-3 text-xs font-semibold transition-colors ${
                  semester === 1 ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Semester 1
              </button>
              <button
                type="button"
                onClick={() => setSemester(2)}
                className={`min-h-[44px] rounded-md px-3 text-xs font-semibold transition-colors ${
                  semester === 2 ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Semester 2
              </button>
            </div>
          </div>

          <div className="min-w-0">
            <label htmlFor="periodic-subject" className="block text-xs font-semibold text-slate-600 mb-1">
              Pilih Mata Pelajaran {isBulananWajib ? '(Wajib Admin)' : ''}
            </label>
            <select
              id="periodic-subject"
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="min-h-[44px] min-w-0 w-full max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900"
            >
              {visibleSubjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}{sub.isWajib ? ' (Wajib)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <span className="block text-xs font-semibold text-slate-600 mb-1">
              Jenis Ulangan Berkala
            </span>
            <div className="grid grid-cols-3 rounded-lg bg-slate-100 p-1 gap-1">
              {(['harian', 'mingguan', 'bulanan'] as const).map((tp) => {
                const disabledType = isBulananWajib && tp !== 'bulanan';
                return (
                  <button
                    key={tp}
                    type="button"
                    disabled={disabledType}
                    onClick={() => setAssessmentType(tp)}
                    className={`min-h-[44px] rounded-md px-2 text-xs font-semibold capitalize transition-colors ${
                      effectiveType === tp
                        ? 'bg-white text-emerald-900 shadow-sm'
                        : disabledType
                          ? 'text-slate-400 opacity-45 cursor-not-allowed'
                          : 'text-slate-600'
                    }`}
                  >
                    {tp}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Apply / Merge Settings Strip */}
        <div className="border-t border-slate-100 pt-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(180px,1.5fr)_1fr_1fr] gap-3 flex-1 min-w-0">
            <div className="min-w-0">
              <label htmlFor="periodic-target-col" className="block text-xs font-medium text-slate-600">
                Terapkan ke Kolom Nilai
              </label>
              <select
                id="periodic-target-col"
                disabled={isBulananWajib}
                value={effectiveTargetColumn}
                onChange={(e) =>
                  setTargetColumn(e.target.value as 'tulis' | 'baca' | 'keduanya')
                }
                className="mt-1 min-h-[44px] min-w-0 w-full max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 disabled:bg-slate-100 disabled:text-slate-600"
              >
                <option value="tulis">Nilai Tulis (Angka &amp; Huruf)</option>
                <option value="baca">Nilai Baca (Angka &amp; Huruf)</option>
                <option value="keduanya">Baca &amp; Tulis Sekaligus</option>
              </select>
            </div>
            <div>
              <label htmlFor="periodic-pct" className="block text-xs font-medium text-slate-600">
                Bobot Ulangan (%)
              </label>
              <NumericInput
                id="periodic-pct"
                min={0}
                max={100}
                emptyFallback={0}
                value={periodicPercent}
                onChangeValue={(val) => {
                  const v = Math.max(0, Math.min(100, val ?? 0));
                  setPeriodicPercent(v);
                  setExamPercent(100 - v);
                }}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="exam-pct" className="block text-xs font-medium text-slate-600">
                Bobot Ujian Semester (%)
              </label>
              <NumericInput
                id="exam-pct"
                min={0}
                max={100}
                emptyFallback={0}
                value={examPercent}
                onChangeValue={(val) => {
                  const v = Math.max(0, Math.min(100, val ?? 0));
                  setExamPercent(v);
                  setPeriodicPercent(100 - v);
                }}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={saving || matchingSessions.length === 0}
              onClick={() => handleApplyScoresToGrades('direct')}
              title="Gunakan Langsung ke Nilai Rapor"
              aria-label="Gunakan Langsung ke Nilai Rapor"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-emerald-800 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
            </button>
            {!isBulananWajib && (
              <button
                type="button"
                disabled={saving || matchingSessions.length === 0}
                onClick={() => handleApplyScoresToGrades('merge')}
                title="Gabung Ulangan + Ujian Semester"
                aria-label="Gabung Ulangan dan Ujian Semester"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <ArrowRightCircle className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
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

      {/* Session Metadata Chips */}
      {matchingSessions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-slate-800">
            Belum ada sesi {TYPE_LABELS[effectiveType]} untuk mapel {activeSubject?.name} (Semester {semester}).
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Klik tombol tambah (+) untuk mulai mencatat nilai ulangan santri.
          </p>
          <button
            type="button"
            onClick={handleAddSession}
            title={`Buat Sesi ${TYPE_LABELS[effectiveType]} Pertama`}
            aria-label={`Buat Sesi ${TYPE_LABELS[effectiveType]} Pertama`}
            className="mt-4 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 text-white hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {matchingSessions.map((sess) => (
              <div
                key={sess.id}
                className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-start justify-between gap-2"
              >
                <div className="space-y-2 flex-1 min-w-0">
                  <input
                    type="text"
                    value={sess.title}
                    onChange={(e) => handleUpdateSessionMeta(sess.id, { title: e.target.value })}
                    aria-label={`Judul sesi ${sess.title}`}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-900"
                  />
                  <input
                    type="date"
                    value={sess.date}
                    onChange={(e) => handleUpdateSessionMeta(sess.id, { date: e.target.value })}
                    aria-label={`Tanggal sesi ${sess.title}`}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-600 tabular-nums"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteSession(sess.id)}
                  aria-label={`Hapus sesi ${sess.title}`}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Mobile Card View (< md) */}
          <div className="md:hidden space-y-3">
            {sortedStudents.map((st, idx) => {
              const avg = calculateStudentPeriodicAverage(st.id, matchingSessions);
              const examVal = getDerivedExamScore(st.id);
              const merged = mergePeriodicWithExam(avg, examVal, periodicPercent, examPercent);
              const mergedLow = isBelowMinimum(merged, nilaiMinimal);

              return (
                <div
                  key={st.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {idx + 1}. {st.namaLengkap}
                      </div>
                      <div className="text-xs text-slate-500 font-mono-tabular">{st.noInduk}</div>
                    </div>
                    <div className="text-right text-xs tabular-nums">
                      <div className="text-slate-500">
                        Rata Ulangan:{' '}
                        <strong className="text-slate-900">
                          {avg !== null ? formatScore(avg) : '-'}
                        </strong>
                      </div>
                      <div className={mergedLow ? 'text-red-600 font-bold' : 'text-emerald-900 font-bold'}>
                        Gabungan: {merged !== null ? formatScore(merged) : '-'}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {matchingSessions.map((sess) => (
                      <div key={sess.id}>
                        <label className="block text-[11px] font-medium text-slate-600 truncate">
                          {sess.title}
                        </label>
                        <NumericInput
                          allowDecimal={true}
                          allowEmpty={true}
                          min={0}
                          max={100}
                          value={sess.scores?.[st.id] ?? null}
                          onChangeValue={(val) => handleScoreChange(sess.id, st.id, val)}
                          ariaLabel={`Mobile ${sess.title} ${st.namaLengkap}`}
                          className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                    ))}
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600">
                        Ujian Semester (Otomatis)
                      </label>
                      <input
                        type="text"
                        disabled
                        readOnly
                        value={examVal !== null ? formatScore(examVal) : '-'}
                        title="Otomatis diambil dari nilai di menu Input Nilai"
                        aria-label={`Mobile Ujian Semester ${st.namaLengkap}`}
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-center text-slate-600 tabular-nums cursor-not-allowed"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-3 w-12 text-center">No</th>
                  <th className="px-3 py-3 min-w-[180px]">Nama Santri</th>
                  {matchingSessions.map((sess) => (
                    <th key={sess.id} className="px-3 py-3 w-28 text-center">
                      <div>{sess.title}</div>
                      <div className="text-[10px] font-normal text-slate-400 tabular-nums">
                        {sess.date}
                      </div>
                    </th>
                  ))}
                  <th className="px-3 py-3 w-28 text-center">Rata Ulangan</th>
                  <th className="px-3 py-3 w-36 text-center bg-slate-100">
                    <div>Ujian Semester</div>
                    <div className="text-[10px] font-normal text-slate-500">Dari Input Nilai</div>
                  </th>
                  <th className="px-3 py-3 w-28 text-center">Hasil Gabungan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedStudents.map((st, idx) => {
                  const avg = calculateStudentPeriodicAverage(st.id, matchingSessions);
                  const examVal = getDerivedExamScore(st.id);
                  const merged = mergePeriodicWithExam(avg, examVal, periodicPercent, examPercent);
                  const avgLow = isBelowMinimum(avg, nilaiMinimal);
                  const mergedLow = isBelowMinimum(merged, nilaiMinimal);

                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 text-center text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900">{st.namaLengkap}</div>
                        <div className="text-[11px] text-slate-400 font-mono-tabular">
                          {st.noInduk}
                        </div>
                      </td>
                      {matchingSessions.map((sess) => {
                        const val = sess.scores?.[st.id] ?? null;
                        const low = isBelowMinimum(val, nilaiMinimal);
                        return (
                          <td key={sess.id} className="px-2 py-2 text-center">
                            <NumericInput
                              allowDecimal={true}
                              allowEmpty={true}
                              min={0}
                              max={100}
                              value={val}
                              onChangeValue={(v) => handleScoreChange(sess.id, st.id, v)}
                              ariaLabel={`${sess.title} ${st.namaLengkap}`}
                              className={`min-h-[44px] w-20 rounded-lg border px-2 py-1.5 text-sm text-center tabular-nums focus:outline-none ${
                                low
                                  ? 'border-red-300 bg-red-50 text-red-700 font-bold'
                                  : 'border-slate-200 text-slate-900 focus:border-emerald-700'
                              }`}
                            />
                          </td>
                        );
                      })}
                      <td
                        className={`px-3 py-2.5 text-center font-mono-tabular font-semibold ${
                          avgLow ? 'text-red-600' : 'text-slate-900'
                        }`}
                      >
                        {avg !== null ? formatScore(avg) : '-'}
                      </td>
                      <td className="px-2 py-2 text-center bg-slate-50/80">
                        <input
                          type="text"
                          disabled
                          readOnly
                          value={examVal !== null ? formatScore(examVal) : '-'}
                          title="Otomatis diambil dari nilai di menu Input Nilai"
                          aria-label={`Ujian Semester ${st.namaLengkap}`}
                          className="min-h-[44px] w-20 rounded-lg border border-slate-200 bg-slate-100 px-2 py-1.5 text-sm text-center text-slate-600 tabular-nums cursor-not-allowed"
                        />
                      </td>
                      <td
                        className={`px-3 py-2.5 text-center font-mono-tabular font-bold ${
                          mergedLow ? 'text-red-600' : 'text-emerald-900'
                        }`}
                      >
                        {merged !== null ? formatScore(merged) : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
