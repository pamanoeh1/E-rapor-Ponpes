import React, { useEffect, useMemo, useState } from 'react';
import { Save, Sparkles } from 'lucide-react';
import type {
  AkhlaqOption,
  AttendancePointWeights,
  DailyAttendanceRecord,
  PromotionScheme,
  SemesterExtras,
  Student,
  Subject,
  SubjectGrade,
} from '../../types/rapor';
import {
  calculateStudentCombinedSummary,
  DEFAULT_ATTENDANCE_WEIGHTS,
  evaluatePromotion,
  formatScore,
  sortStudentsAktifFirst,
} from '../../utils/calculations';
import { HelpTooltipIcon } from '../HelpTooltipIcon';
import { NumericInput } from '../NumericInput';

interface StepExtrasProps {
  className: string;
  students: Student[];
  subjects: Subject[];
  grades: SubjectGrade[];
  dailyAttendance: DailyAttendanceRecord[];
  nilaiMinimal: number;
  skemaKenaikan: PromotionScheme;
  attendanceWeights?: AttendancePointWeights;
  initialExtras: SemesterExtras[];
  onSaveExtras: (extras: SemesterExtras[]) => Promise<void>;
}

export const StepExtras: React.FC<StepExtrasProps> = ({
  className,
  students,
  subjects,
  grades,
  dailyAttendance,
  nilaiMinimal,
  skemaKenaikan,
  attendanceWeights = DEFAULT_ATTENDANCE_WEIGHTS,
  initialExtras,
  onSaveExtras,
}) => {
  const sortedStudents = useMemo(() => sortStudentsAktifFirst(students), [students]);
  const [semester, setSemester] = useState<1 | 2>(1);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(sortedStudents[0]?.id || '');
  const [extras, setExtras] = useState<SemesterExtras[]>(initialExtras);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setExtras(initialExtras);
  }, [initialExtras]);

  const activeStudent = sortedStudents.find((s) => s.id === selectedStudentId) || sortedStudents[0];

  const getRecord = (studentId: string): SemesterExtras => {
    return (
      extras.find((e) => e.studentId === studentId && e.semester === semester) || {
        studentId,
        semester,
        sakit: 0,
        izin: 0,
        tanpaKeterangan: 0,
        akhlaq: '',
        catatanWaliKelas: '',
        kenaikanStatus: '',
        kenaikanKelas: '',
      }
    );
  };

  const updateRecord = (studentId: string, patch: Partial<SemesterExtras>) => {
    setExtras((prev) => {
      const idx = prev.findIndex((e) => e.studentId === studentId && e.semester === semester);
      const base =
        idx !== -1
          ? prev[idx]
          : {
              studentId,
              semester,
              sakit: 0,
              izin: 0,
              tanpaKeterangan: 0,
              akhlaq: '' as AkhlaqOption,
              catatanWaliKelas: '',
              kenaikanStatus: '' as const,
              kenaikanKelas: '',
            };
      const updated = { ...base, ...patch };
      if (idx !== -1) {
        return prev.map((item, i) => (i === idx ? updated : item));
      }
      return [...prev, updated];
    });
  };

  const promoEval = useMemo(() => {
    if (!activeStudent) return null;
    const summary = calculateStudentCombinedSummary(
      activeStudent.id,
      subjects,
      grades,
      dailyAttendance,
      nilaiMinimal,
      attendanceWeights,
      extras
    );
    return evaluatePromotion(summary, nilaiMinimal, skemaKenaikan, {
      studentId: activeStudent.id,
      subjects,
      grades,
      dailyAttendance,
      attendanceWeights,
    });
  }, [
    activeStudent,
    subjects,
    grades,
    dailyAttendance,
    nilaiMinimal,
    skemaKenaikan,
    attendanceWeights,
    extras,
  ]);

  const applyRecommendedAll = () => {
    setExtras((prev) => {
      const next = [...prev];
      for (const st of sortedStudents) {
        const summary = calculateStudentCombinedSummary(
          st.id,
          subjects,
          grades,
          dailyAttendance,
          nilaiMinimal,
          attendanceWeights,
          next
        );
        const res = evaluatePromotion(summary, nilaiMinimal, skemaKenaikan, {
          studentId: st.id,
          subjects,
          grades,
          dailyAttendance,
          attendanceWeights,
        });
        if (!res.status) continue;
        const idx = next.findIndex((e) => e.studentId === st.id && e.semester === 2);
        if (idx !== -1) {
          next[idx] = { ...next[idx], kenaikanStatus: res.status };
        } else {
          next.push({
            studentId: st.id,
            semester: 2,
            sakit: 0,
            izin: 0,
            tanpaKeterangan: 0,
            akhlaq: '',
            catatanWaliKelas: '',
            kenaikanStatus: res.status,
            kenaikanKelas: '',
          });
        }
      }
      return next;
    });
    const skemaLabel =
      skemaKenaikan === 'skema_1'
        ? 'Skema 1 (Semester 2)'
        : skemaKenaikan === 'skema_3'
          ? 'Skema 3 (Mapel Wajib/Penting)'
          : 'Skema 2 (Gabungan Sem 1 & 2)';
    setMessage({
      type: 'success',
      text: `Status kenaikan otomatis diterapkan berdasarkan ${skemaLabel} dengan batas minimal ${nilaiMinimal}. Klik Simpan Perubahan.`,
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await onSaveExtras(extras);
      setMessage({
        type: 'success',
        text: `Kehadiran, Akhlaq, Catatan Wali Kelas & Kenaikan Semester ${semester} berhasil disimpan.`,
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan data kehadiran & catatan.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (sortedStudents.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-sm font-semibold text-slate-800">
          Belum ada santri di kelas {className}.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Tambahkan santri di Langkah 3 terlebih dahulu.
        </p>
      </div>
    );
  }

  const record = activeStudent ? getRecord(activeStudent.id) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Langkah 5: Kehadiran, Akhlaq, Catatan Wali Kelas &amp; Kenaikan
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Aturan Kenaikan Aktif:{' '}
            <strong>
              {skemaKenaikan === 'skema_1'
                ? 'Skema 1 (Penilaian Semester 2)'
                : skemaKenaikan === 'skema_3'
                  ? 'Skema 3 (Mapel Wajib / Penting)'
                  : 'Skema 2 (Gabungan Semester 1 & 2)'}
            </strong>{' '}
            · Nilai Minimal: <strong>{nilaiMinimal}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {semester === 2 && (
            <button
              type="button"
              onClick={applyRecommendedAll}
              title="Hitung Otomatis Semua Santri"
              aria-label="Hitung Otomatis Semua Santri"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-emerald-800 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 shrink-0"
            >
              <Sparkles className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            title={saving ? 'Menyimpan...' : 'Simpan Semua Perubahan'}
            aria-label={saving ? 'Menyimpan perubahan' : 'Simpan Semua Perubahan'}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 disabled:opacity-50 shrink-0"
          >
            <Save className="h-4 w-4" />
          </button>
          <HelpTooltipIcon
            title="Akhlaq, Catatan & Kenaikan"
            description="Isi penilaian Akhlaq (Baik = +10 poin, Sedang = +5 poin, Jelek = 0 poin sebelum dibagi), catatan wali kelas, dan status kenaikan kelas Semester 2. Catatan panjang otomatis disesuaikan ukurannya agar tetap muat 1 halaman F4."
            iconLegend={[
              { label: 'Bintang (Sparkles)', desc: 'Hitung otomatis status naik/bertahan semua santri sesuai skema aktif dari Admin.' },
              { label: 'Simpan (Disket)', desc: 'Simpan kehadiran, akhlaq, catatan, dan status kenaikan.' },
            ]}
          />
        </div>
      </div>

      {/* Selector Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full min-w-0">
          <div className="flex items-center rounded-lg bg-slate-100 p-1 shrink-0">
            <button
              type="button"
              onClick={() => setSemester(1)}
              className={`min-h-[44px] flex-1 sm:flex-none px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                semester === 1 ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Semester 1
            </button>
            <button
              type="button"
              onClick={() => setSemester(2)}
              className={`min-h-[44px] flex-1 sm:flex-none px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                semester === 2 ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Semester 2
            </button>
          </div>

          <div className="flex items-center gap-2 flex-1 min-w-0 max-w-full">
            <label
              htmlFor="extras-student-select"
              className="text-xs font-semibold text-slate-600 shrink-0"
            >
              Santri:
            </label>
            <select
              id="extras-student-select"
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

      {activeStudent && record && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Ketidakhadiran & Akhlaq */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Rekap Ketidakhadiran</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Otomatis terisi saat Wali Kelas menyimpan Absensi Harian, atau dapat disesuaikan manual.
              </p>
              <div className="mt-3 grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="sakit-input" className="block text-xs font-medium text-slate-600">
                    Sakit (kali)
                  </label>
                  <NumericInput
                    id="sakit-input"
                    min={0}
                    emptyFallback={0}
                    value={record.sakit}
                    onChangeValue={(val) =>
                      updateRecord(activeStudent.id, { sakit: val ?? 0 })
                    }
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="izin-input" className="block text-xs font-medium text-slate-600">
                    Izin (kali)
                  </label>
                  <NumericInput
                    id="izin-input"
                    min={0}
                    emptyFallback={0}
                    value={record.izin}
                    onChangeValue={(val) =>
                      updateRecord(activeStudent.id, { izin: val ?? 0 })
                    }
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="alpa-input" className="block text-xs font-medium text-slate-600">
                    Tanpa Ket. (kali)
                  </label>
                  <NumericInput
                    id="alpa-input"
                    min={0}
                    emptyFallback={0}
                    value={record.tanpaKeterangan}
                    onChangeValue={(val) =>
                      updateRecord(activeStudent.id, {
                        tanpaKeterangan: val ?? 0,
                      })
                    }
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-5">
              <h3 className="text-sm font-bold text-slate-900">Penilaian Akhlaq</h3>
                  <div className="mt-3 flex flex-wrap gap-3">
                {(['Baik', 'Sedang', 'Jelek'] as const).map((opt) => (
                  <label
                    key={opt}
                    className={`min-h-[44px] flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                      record.akhlaq === opt
                        ? 'border-emerald-800 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`akhlaq-${activeStudent.id}-${semester}`}
                      checked={record.akhlaq === opt}
                      onChange={() => updateRecord(activeStudent.id, { akhlaq: opt })}
                      className="text-emerald-800"
                    />
                    <span>
                      {opt}
                      <span className="ml-1 text-[11px] text-slate-500">
                        ({opt === 'Baik' ? '+10' : opt === 'Sedang' ? '+5' : '+0'})
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {semester === 2 && (
              <div className="border-t border-slate-100 pt-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    Keterangan Kenaikan Kelas (Semester 2)
                  </h3>
                  {promoEval?.status && (
                    <span className="text-xs text-slate-600 tabular-nums">
                      Rata-rata Evaluasi:{' '}
                      <strong
                        className={
                          promoEval.status === 'naik' ? 'text-emerald-800' : 'text-red-600'
                        }
                      >
                        {formatScore(promoEval.evaluatedScore)} (
                        {promoEval.status === 'naik' ? 'Memenuhi Naik' : 'Di Bawah Minimal'})
                      </strong>
                    </span>
                  )}
                </div>

                {promoEval?.failedWajibSubjects && promoEval.failedWajibSubjects.length > 0 && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    <strong>Mapel Wajib di bawah KKM ({nilaiMinimal}):</strong>{' '}
                    {promoEval.failedWajibSubjects.join(', ')}
                  </div>
                )}

                <div className="flex flex-wrap gap-3">
                  <label
                    className={`min-h-[44px] flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium ${
                      record.kenaikanStatus === 'naik'
                        ? 'border-emerald-800 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`kenaikan-${activeStudent.id}`}
                      checked={record.kenaikanStatus === 'naik'}
                      onChange={() =>
                        updateRecord(activeStudent.id, { kenaikanStatus: 'naik' })
                      }
                    />
                    <span>Naik Ke Kelas</span>
                  </label>
                  <label
                    className={`min-h-[44px] flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium ${
                      record.kenaikanStatus === 'bertahan'
                        ? 'border-red-600 bg-red-50 text-red-700 font-bold'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`kenaikan-${activeStudent.id}`}
                      checked={record.kenaikanStatus === 'bertahan'}
                      onChange={() =>
                        updateRecord(activeStudent.id, { kenaikanStatus: 'bertahan' })
                      }
                    />
                    <span>Bertahan Di Kelas</span>
                  </label>
                </div>
                <div>
                  <label
                    htmlFor="kenaikan-kelas-input"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Tuliskan Kelas Tujuan / Kelas Bertahan (misal: 2A)
                  </label>
                  <input
                    id="kenaikan-kelas-input"
                    type="text"
                    value={record.kenaikanKelas}
                    onChange={(e) =>
                      updateRecord(activeStudent.id, { kenaikanKelas: e.target.value })
                    }
                    placeholder="Contoh: 2A"
                    className="mt-1 min-h-[44px] w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Catatan Wali Kelas */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col">
            <h3 className="text-sm font-bold text-slate-900">Catatan Wali Kelas</h3>
            <p className="text-xs text-slate-500 mt-1">
              Narasi motivasi atau pesan khusus dari wali kelas yang dicetak tepat di bawah baris Akhlaq pada rapor santri.
            </p>
            <textarea
              rows={7}
              value={record.catatanWaliKelas}
              onChange={(e) =>
                updateRecord(activeStudent.id, { catatanWaliKelas: e.target.value })
              }
              aria-label="Catatan Wali Kelas"
              placeholder="Tuliskan catatan perkembangan belajar, kedisiplinan, atau motivasi untuk santri..."
              className="mt-3 w-full flex-1 rounded-lg border border-slate-300 p-3.5 text-sm text-slate-900 leading-relaxed focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
            />
          </div>
        </div>
      )}
    </div>
  );
};
