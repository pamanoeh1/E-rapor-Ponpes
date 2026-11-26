import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, Save, Trash2 } from 'lucide-react';
import type {
  AttendanceAbsenceStatus,
  AttendancePointWeights,
  DailyAttendanceRecord,
  Student,
} from '../../types/rapor';
import {
  calculateStudentAttendanceStats,
  DEFAULT_ATTENDANCE_WEIGHTS,
  formatScore,
  sortStudentsAktifFirst,
} from '../../utils/calculations';
import { HelpTooltipIcon } from '../HelpTooltipIcon';

interface StepAttendanceProps {
  className: string;
  students: Student[];
  nilaiMinimal: number;
  attendanceWeights?: AttendancePointWeights;
  dailyAttendance: DailyAttendanceRecord[];
  onSaveDay: (record: DailyAttendanceRecord) => Promise<void>;
  onDeleteDay: (semester: 1 | 2, date: string) => Promise<void>;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export const StepAttendance: React.FC<StepAttendanceProps> = ({
  className,
  students,
  nilaiMinimal,
  attendanceWeights = DEFAULT_ATTENDANCE_WEIGHTS,
  dailyAttendance,
  onSaveDay,
  onDeleteDay,
}) => {
  const [semester, setSemester] = useState<1 | 2>(1);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const sortedStudents = useMemo(() => sortStudentsAktifFirst(students), [students]);
  const activeStudents = useMemo(
    () => sortedStudents.filter((s) => s.statusAktif !== 'tidak_aktif'),
    [sortedStudents]
  );

  const existingRecord = dailyAttendance.find(
    (d) => d.semester === semester && d.date === selectedDate
  );

  const [draftAbsent, setDraftAbsent] = useState<Record<string, AttendanceAbsenceStatus>>(
    existingRecord?.absentStatuses || {}
  );
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>(
    existingRecord?.notes || {}
  );

  useEffect(() => {
    const found = dailyAttendance.find((d) => d.semester === semester && d.date === selectedDate);
    setDraftAbsent(found?.absentStatuses || {});
    setDraftNotes(found?.notes || {});
  }, [dailyAttendance, semester, selectedDate]);

  const handleDateChange = (newDate: string, nextSem: 1 | 2 = semester) => {
    setSelectedDate(newDate);
    setSemester(nextSem);
    const found = dailyAttendance.find((d) => d.semester === nextSem && d.date === newDate);
    setDraftAbsent(found?.absentStatuses || {});
    setDraftNotes(found?.notes || {});
    setMessage(null);
  };

  const setStudentStatus = (
    studentId: string,
    status: 'hadir' | AttendanceAbsenceStatus
  ) => {
    setDraftAbsent((prev) => {
      const next = { ...prev };
      if (status === 'hadir') {
        delete next[studentId];
      } else {
        next[studentId] = status;
      }
      return next;
    });
  };

  const setStudentNote = (studentId: string, note: string) => {
    setDraftNotes((prev) => {
      const next = { ...prev };
      if (!note) {
        delete next[studentId];
      } else {
        next[studentId] = note;
      }
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await onSaveDay({
        date: selectedDate,
        semester,
        absentStatuses: draftAbsent,
        notes: draftNotes,
      });
      setMessage({
        type: 'success',
        text: `Absensi & keterangan tanggal ${selectedDate} (Semester ${semester}) tersimpan. Rekap Sakit/Izin/Alpa dan Nilai Absensi otomatis diperbarui.`,
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan absensi harian.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDate = async (date: string) => {
    try {
      await onDeleteDay(semester, date);
      if (date === selectedDate) {
        setDraftAbsent({});
        setDraftNotes({});
      }
      setMessage({ type: 'success', text: `Catatan absensi tanggal ${date} dihapus.` });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus tanggal absensi.',
      });
    }
  };

  const recordedDates = useMemo(
    () =>
      dailyAttendance
        .filter((d) => d.semester === semester)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [dailyAttendance, semester]
  );

  if (students.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-sm font-semibold text-slate-800">
          Belum ada data santri di kelas {className}.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Tambahkan santri di Langkah 3 sebelum menginput kehadiran harian.
        </p>
      </div>
    );
  }

  const STATUS_OPTIONS = [
    { id: 'hadir' as const, label: 'Hadir', activeClass: 'bg-emerald-900 text-white' },
    { id: 'sakit' as const, label: 'Sakit', activeClass: 'bg-amber-600 text-white' },
    { id: 'izin' as const, label: 'Izin', activeClass: 'bg-sky-700 text-white' },
    { id: 'alpa' as const, label: 'Alpa', activeClass: 'bg-red-600 text-white' },
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Input Kehadiran Harian &amp; Keterangan
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Semua santri aktif otomatis berstatus <strong>Hadir</strong>. Bobot poin aktif:{' '}
            <span className="font-mono-tabular font-semibold text-emerald-900">
              Hadir {attendanceWeights.hadir} · Sakit {attendanceWeights.sakit} · Izin{' '}
              {attendanceWeights.izin} · Alpa {attendanceWeights.alpa}
            </span>
            .
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            title={saving ? 'Menyimpan...' : `Simpan Absensi (${selectedDate})`}
            aria-label={saving ? 'Menyimpan absensi' : `Simpan Absensi (${selectedDate})`}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 disabled:opacity-50 shrink-0"
          >
            <Save className="h-4 w-4" />
          </button>
          <HelpTooltipIcon
            title="Absensi Harian"
            description="Catat kehadiran harian santri per tanggal. Secara default seluruh santri aktif otomatis berstatus Hadir; cukup ubah santri yang Sakit, Izin, atau Alpa lalu simpan."
            iconLegend={[
              { label: 'Simpan (Disket)', desc: 'Simpan catatan kehadiran tanggal terpilih dan perbarui rekap semester otomatis.' },
              { label: 'Sampah', desc: 'Hapus riwayat absensi pada tanggal tertentu.' },
            ]}
          />
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => handleDateChange(selectedDate, 1)}
              className={`min-h-[44px] px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                semester === 1 ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Semester 1
            </button>
            <button
              type="button"
              onClick={() => handleDateChange(selectedDate, 2)}
              className={`min-h-[44px] px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                semester === 2 ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Semester 2
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="attendance-date" className="text-xs font-semibold text-slate-600">
              Tanggal:
            </label>
            <input
              id="attendance-date"
              type="date"
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value, semester)}
              className="min-h-[44px] rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 tabular-nums"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600">
          <CalendarCheck className="h-4 w-4 text-emerald-800" />
          <span className="tabular-nums">
            {recordedDates.length} hari tercatat pada Semester {semester}
          </span>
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-3">
          {/* Mobile Cards (< md) */}
          <div className="md:hidden space-y-3">
            {activeStudents.map((st, idx) => {
              const current = draftAbsent[st.id] || 'hadir';
              return (
                <div
                  key={st.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {idx + 1}. {st.namaLengkap}
                    </div>
                    <div className="text-xs text-slate-400 font-mono-tabular">{st.noInduk}</div>
                  </div>
                  <div className="grid grid-cols-4 rounded-lg bg-slate-100 p-1 gap-1">
                    {STATUS_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStudentStatus(st.id, opt.id)}
                        className={`min-h-[44px] inline-flex items-center justify-center rounded-md px-2 text-xs font-semibold transition-colors ${
                          current === opt.id
                            ? opt.activeClass
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={draftNotes[st.id] || ''}
                    onChange={(e) => setStudentNote(st.id, e.target.value)}
                    placeholder="Keterangan (opsional, misal: demam / pulang)"
                    aria-label={`Keterangan ${st.namaLengkap}`}
                    className="min-h-[44px] w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-800"
                  />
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
                  <th className="px-3 py-3">Nama Santri</th>
                  <th className="px-3 py-3">Status ({selectedDate})</th>
                  <th className="px-3 py-3 min-w-[180px]">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeStudents.map((st, idx) => {
                  const current = draftAbsent[st.id] || 'hadir';
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 text-center text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900">{st.namaLengkap}</div>
                        <div className="text-xs text-slate-400 font-mono-tabular">{st.noInduk}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="inline-flex items-center rounded-lg bg-slate-100 p-1 gap-1">
                          {STATUS_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setStudentStatus(st.id, opt.id)}
                              className={`min-h-[44px] inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                                current === opt.id
                                  ? opt.activeClass
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              <span>{opt.label}</span>
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          value={draftNotes[st.id] || ''}
                          onChange={(e) => setStudentNote(st.id, e.target.value)}
                          placeholder="Catatan sakit/izin..."
                          aria-label={`Keterangan ${st.namaLengkap}`}
                          className="min-h-[44px] w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-emerald-700 focus:outline-none"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recorded Dates + Semester Summary */}
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-bold text-slate-900 mb-2">
              Riwayat Tanggal Tersimpan (Sem {semester})
            </h3>
            {recordedDates.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada tanggal tersimpan. Pilih tanggal lalu klik Simpan Absensi.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {recordedDates.map((d) => {
                  const absCount = Object.keys(d.absentStatuses || {}).length;
                  const noteCount = Object.keys(d.notes || {}).length;
                  return (
                    <div
                      key={d.date}
                      className={`flex items-center justify-between rounded-lg border px-3 py-1.5 text-xs ${
                        d.date === selectedDate
                          ? 'border-emerald-800 bg-emerald-50/70'
                          : 'border-slate-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleDateChange(d.date, semester)}
                        className="min-h-[40px] flex-1 text-left font-medium text-slate-800 hover:text-emerald-900"
                      >
                        <span className="font-mono-tabular">{d.date}</span>
                        <span className="ml-2 text-slate-500">
                          · {absCount === 0 ? 'Hadir Semua' : `${absCount} Berhalangan`}
                          {noteCount > 0 ? ` · ${noteCount} ket` : ''}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDate(d.date)}
                        aria-label={`Hapus absensi ${d.date}`}
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-bold text-slate-900 mb-2">
              Rekap Nilai Absensi (Sem {semester})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-1.5">Santri</th>
                    <th className="py-1.5 text-center">S/I/A</th>
                    <th className="py-1.5 text-right">Nilai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeStudents.map((st) => {
                    const stats = calculateStudentAttendanceStats(
                      st.id,
                      semester,
                      dailyAttendance,
                      nilaiMinimal,
                      attendanceWeights
                    );
                    return (
                      <tr key={st.id}>
                        <td className="py-1.5 font-medium text-slate-800 truncate max-w-[130px]">
                          {st.namaLengkap}
                        </td>
                        <td className="py-1.5 text-center font-mono-tabular text-slate-600">
                          {stats.sakit}/{stats.izin}/{stats.alpa}
                        </td>
                        <td className="py-1.5 text-right font-mono-tabular font-semibold text-emerald-900">
                          {stats.attendanceScore !== null
                            ? formatScore(stats.attendanceScore)
                            : '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
