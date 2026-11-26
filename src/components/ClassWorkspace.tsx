import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  KeyRound,
  LogOut,
  Menu,
  Printer,
  Users,
  X,
} from 'lucide-react';
import type {
  AuthSession,
  ClassWorkspaceData,
  DailyAttendanceRecord,
  PeriodicAssessmentSession,
  SemesterExtras,
  Student,
  Subject,
  SubjectGrade,
} from '../types/rapor';
import { api } from '../utils/api';
import { DEFAULT_ATTENDANCE_WEIGHTS } from '../utils/calculations';
import { StepSubjects } from './steps/StepSubjects';
import { StepStudents } from './steps/StepStudents';
import { StepAttendance } from './steps/StepAttendance';
import { StepPeriodicGrades } from './steps/StepPeriodicGrades';
import { StepGrades } from './steps/StepGrades';
import { StepExtras } from './steps/StepExtras';
import { PrintEngineF4, type PagePack } from './PrintEngineF4';
import { EmblemLogo } from './EmblemLogo';

interface ClassWorkspaceProps {
  classId: string;
  session: AuthSession;
  onBackToPortal: () => void;
  onBackToAdmin?: () => void;
  onLogout: () => void;
}

type WorkspaceStep =
  | 'subjects'
  | 'students'
  | 'attendance'
  | 'periodic'
  | 'grades'
  | 'extras'
  | 'security'
  | 'print';

export const ClassWorkspace: React.FC<ClassWorkspaceProps> = ({
  classId,
  session,
  onBackToPortal,
  onBackToAdmin,
  onLogout,
}) => {
  const [data, setData] = useState<ClassWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState<WorkspaceStep>('students');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [printInitialPack, setPrintInitialPack] = useState<PagePack>('semua');

  // Change own class PIN form
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMessage, setPinMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [pinSaving, setPinSaving] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const ws = await api.getClassWorkspace(session.token, classId);
      setData(ws);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat ruang kerja kelas.');
    } finally {
      setLoading(false);
    }
  }, [session.token, classId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600">Memuat data kelas...</div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center">
          <p className="text-sm font-semibold text-red-700">
            {error || 'Data kelas tidak tersedia.'}
          </p>
          <button
            type="button"
            onClick={onBackToPortal}
            className="mt-4 min-h-[44px] rounded-lg bg-emerald-900 px-4 py-2 text-xs font-semibold text-white"
          >
            Kembali ke Portal
          </button>
        </div>
      </div>
    );
  }

  if (activeStep === 'print') {
    return (
      <PrintEngineF4
        workspace={data}
        initialPagePack={printInitialPack}
        onBack={() => setActiveStep('grades')}
      />
    );
  }

  const handleSaveSubjects = async (subjects: Subject[]) => {
    const res = await api.saveSubjects(session.token, classId, subjects);
    setData((prev) => (prev ? { ...prev, subjects: res.subjects } : prev));
  };

  const handleCreateStudent = async (student: Omit<Student, 'id' | 'classId'>) => {
    const res = await api.createStudent(session.token, classId, student);
    setData((prev) => (prev ? { ...prev, students: res.students } : prev));
  };

  const handleUpdateStudent = async (studentId: string, student: Partial<Student>) => {
    const res = await api.updateStudent(session.token, classId, studentId, student);
    setData((prev) => (prev ? { ...prev, students: res.students } : prev));
  };

  const handleDeleteStudent = async (studentId: string) => {
    const res = await api.deleteStudent(session.token, classId, studentId);
    setData((prev) =>
      prev
        ? {
            ...prev,
            students: res.students,
            grades: prev.grades.filter((g) => g.studentId !== studentId),
            extras: prev.extras.filter((e) => e.studentId !== studentId),
          }
        : prev
    );
  };

  const handleBulkImportStudents = async (rows: Omit<Student, 'id'>[]) => {
    const res = await api.importStudents(session.token, classId, rows);
    setData((prev) => (prev ? { ...prev, students: res.students } : prev));
    return { added: res.added, updated: res.updated };
  };

  const handleSaveDailyAttendance = async (record: DailyAttendanceRecord) => {
    const res = await api.saveDailyAttendance(session.token, classId, record);
    setData((prev) =>
      prev
        ? {
            ...prev,
            dailyAttendance: res.dailyAttendance,
            extras: res.extras,
          }
        : prev
    );
  };

  const handleDeleteDailyAttendance = async (semester: 1 | 2, date: string) => {
    const res = await api.deleteDailyAttendance(session.token, classId, semester, date);
    setData((prev) =>
      prev
        ? {
            ...prev,
            dailyAttendance: res.dailyAttendance,
            extras: res.extras,
          }
        : prev
    );
  };

  const handleSavePeriodic = async (sessions: PeriodicAssessmentSession[]) => {
    const res = await api.savePeriodicAssessments(session.token, classId, sessions);
    setData((prev) =>
      prev
        ? {
            ...prev,
            periodicAssessments: res.periodicAssessments,
            ...(res.grades ? { grades: res.grades } : {}),
          }
        : prev
    );
  };

  const handleSaveGrades = async (grades: SubjectGrade[]) => {
    const res = await api.saveGrades(session.token, classId, grades);
    setData((prev) => (prev ? { ...prev, grades: res.grades } : prev));
  };

  const handleSaveExtras = async (extras: SemesterExtras[]) => {
    const res = await api.saveExtras(session.token, classId, extras);
    setData((prev) => (prev ? { ...prev, extras: res.extras } : prev));
  };

  const handlePinChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMessage(null);
    if (newPin.trim().length < 4) {
      setPinMessage({ type: 'error', text: 'Kode akses baru minimal 4 karakter.' });
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      setPinMessage({ type: 'error', text: 'Konfirmasi kode akses tidak cocok.' });
      return;
    }
    setPinSaving(true);
    try {
      await api.changeOwnClassPin(session.token, classId, currentPin, newPin.trim());
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinMessage({ type: 'success', text: 'Kode akses kelas berhasil diperbarui.' });
    } catch (err) {
      setPinMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengubah kode akses.',
      });
    } finally {
      setPinSaving(false);
    }
  };

  const steps: Array<{ id: Exclude<WorkspaceStep, 'print'>; label: string; icon: React.ReactNode }> =
    [
      { id: 'subjects', label: 'Mapel & Bobot', icon: <BookOpen className="h-4 w-4" /> },
      { id: 'students', label: 'Data Santri', icon: <Users className="h-4 w-4" /> },
      { id: 'attendance', label: 'Absensi Harian', icon: <CalendarCheck className="h-4 w-4" /> },
      { id: 'periodic', label: 'Ulangan Berkala', icon: <ClipboardCheck className="h-4 w-4" /> },
      { id: 'grades', label: 'Input Nilai', icon: <FileSpreadsheet className="h-4 w-4" /> },
      { id: 'extras', label: 'Akhlaq & Kenaikan', icon: <Award className="h-4 w-4" /> },
      { id: 'security', label: 'PIN Kelas', icon: <KeyRound className="h-4 w-4" /> },
    ];

  const openPrintMode = (pack: PagePack) => {
    setDrawerOpen(false);
    setPrintInitialPack(pack);
    setActiveStep('print');
  };

  const selectStep = (st: Exclude<WorkspaceStep, 'print'>) => {
    setActiveStep(st);
    setDrawerOpen(false);
  };

  const attendanceWeights = data.settings.attendanceWeights || DEFAULT_ATTENDANCE_WEIGHTS;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div className="p-4 space-y-5">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <EmblemLogo src={data.settings.appLogoUrl} className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate">{data.classInfo.name}</div>
            <div className="text-[11px] text-slate-500 truncate">{data.classInfo.waliKelas}</div>
          </div>
        </div>

        <nav aria-label="Menu Ruang Kerja Kelas" className="space-y-1">
          {steps.map((st) => {
            const active = activeStep === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => selectStep(st.id)}
                className={`min-h-[44px] w-full flex items-center gap-3 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-emerald-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {st.icon}
                <span className="truncate">{st.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 pt-4 space-y-1.5">
          <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Pencetakan &amp; Laporan F4
          </div>
          <button
            type="button"
            onClick={() => openPrintMode('semua')}
            className="min-h-[44px] w-full flex items-center gap-2.5 rounded-lg bg-emerald-900 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Printer className="h-4 w-4" />
            <span>Cetak Rapor F4</span>
          </button>
          <button
            type="button"
            onClick={() => openPrintMode('laporan_pengasuh')}
            className="min-h-[44px] w-full flex items-center gap-2.5 rounded-lg border border-emerald-800 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
          >
            <FileText className="h-4 w-4" />
            <span>Laporan Pengasuh</span>
          </button>
          <button
            type="button"
            onClick={() => openPrintMode('laporan_rata_rata')}
            className="min-h-[44px] w-full flex items-center gap-2.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <BarChart3 className="h-4 w-4" />
            <span>Laporan Akhir Rata-Rata</span>
          </button>
        </div>
      </div>

      <div className="border-t border-slate-100 p-4 space-y-2">
        <button
          type="button"
          onClick={onBackToAdmin || onBackToPortal}
          className="min-h-[44px] w-full flex items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{onBackToAdmin ? 'Kembali ke Admin' : 'Kembali ke Portal'}</span>
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="min-h-[44px] w-full flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50/70 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
        >
          <LogOut className="h-4 w-4" />
          <span>Keluar Sesi</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Permanent Left Sidebar (>= 1024px) */}
      <aside className="no-print hidden lg:block w-64 shrink-0 border-r border-slate-200 bg-white sticky top-0 h-screen overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile & Tablet Slide-Over Drawer (< 1024px) */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 transition-opacity"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Navigasi Ruang Kerja Kelas"
            className="relative z-10 w-72 max-w-[85vw] h-full bg-white shadow-2xl border-r border-slate-200 flex flex-col"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <span className="text-sm font-bold text-slate-900">Menu {data.classInfo.name}</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup menu navigasi"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{sidebarContent}</div>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white px-4 sm:px-6 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Buka menu navigasi"
                className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 shrink-0"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  {steps.find((s) => s.id === activeStep)?.label} — {data.classInfo.name}
                </h1>
                <div className="text-[11px] text-slate-500 truncate">
                  Wali Kelas: {data.classInfo.waliKelas} · {data.classInfo.academicYear}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openPrintMode('laporan_rata_rata')}
                title="Laporan Rata-Rata"
                aria-label="Laporan Rata-Rata"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
              >
                <BarChart3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => openPrintMode('semua')}
                title="Cetak Rapor F4"
                aria-label="Cetak Rapor F4"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 text-white hover:bg-emerald-800"
              >
                <Printer className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Class Context Stat Cards */}
        <div className="no-print border-b border-slate-200 bg-slate-50/70 px-4 sm:px-6 py-3">
          <div className="mx-auto max-w-6xl grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500">Total Santri</div>
                <div className="text-base font-bold text-slate-900 tabular-nums">
                  {data.students.length}
                </div>
              </div>
              <Users className="h-4 w-4 text-emerald-800 shrink-0" aria-hidden="true" />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500">Mata Pelajaran</div>
                <div className="text-base font-bold text-slate-900 tabular-nums">
                  {data.subjects.length}
                </div>
              </div>
              <BookOpen className="h-4 w-4 text-emerald-800 shrink-0" aria-hidden="true" />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500">KKM Minimal</div>
                <div className="text-base font-bold text-emerald-900 tabular-nums">
                  {data.settings.nilaiMinimal ?? 6}
                </div>
              </div>
              <Award className="h-4 w-4 text-emerald-800 shrink-0" aria-hidden="true" />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex items-center justify-between gap-2 min-w-0">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500">Poin H / S / I / A</div>
                <div className="text-sm font-bold text-slate-900 tabular-nums truncate">
                  {attendanceWeights.hadir}/{attendanceWeights.sakit}/{attendanceWeights.izin}/
                  {attendanceWeights.alpa}
                </div>
              </div>
              <CalendarCheck className="h-4 w-4 text-emerald-800 shrink-0" aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* Main Step Viewport */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-5 sm:pt-7 pb-24">
          {activeStep === 'subjects' && (
            <StepSubjects
              initialSubjects={data.subjects}
              isAdmin={session.role === 'admin'}
              onSave={handleSaveSubjects}
            />
          )}
          {activeStep === 'students' && (
            <StepStudents
              classId={classId}
              className={data.classInfo.name}
              students={data.students}
              onCreate={handleCreateStudent}
              onUpdate={handleUpdateStudent}
              onDelete={handleDeleteStudent}
              onBulkImport={handleBulkImportStudents}
            />
          )}
          {activeStep === 'attendance' && (
            <StepAttendance
              className={data.classInfo.name}
              students={data.students}
              nilaiMinimal={data.settings.nilaiMinimal ?? 6}
              attendanceWeights={attendanceWeights}
              dailyAttendance={data.dailyAttendance || []}
              onSaveDay={handleSaveDailyAttendance}
              onDeleteDay={handleDeleteDailyAttendance}
            />
          )}
          {activeStep === 'periodic' && (
            <StepPeriodicGrades
              className={data.classInfo.name}
              students={data.students}
              subjects={data.subjects}
              grades={data.grades}
              initialSessions={data.periodicAssessments || []}
              nilaiMinimal={data.settings.nilaiMinimal ?? 6}
              periodicScheme={data.settings.periodicScheme ?? 'bebas'}
              isAdmin={session.role === 'admin'}
              onSavePeriodic={handleSavePeriodic}
              onApplyToGrades={handleSaveGrades}
            />
          )}
          {activeStep === 'grades' && (
            <StepGrades
              className={data.classInfo.name}
              students={data.students}
              subjects={data.subjects}
              initialGrades={data.grades}
              dailyAttendance={data.dailyAttendance || []}
              extras={data.extras}
              nilaiMinimal={data.settings.nilaiMinimal ?? 6}
              periodicScheme={data.settings.periodicScheme ?? 'bebas'}
              isAdmin={session.role === 'admin'}
              attendanceWeights={attendanceWeights}
              onSaveGrades={handleSaveGrades}
            />
          )}
          {activeStep === 'extras' && (
            <StepExtras
              className={data.classInfo.name}
              students={data.students}
              subjects={data.subjects}
              grades={data.grades}
              dailyAttendance={data.dailyAttendance || []}
              nilaiMinimal={data.settings.nilaiMinimal ?? 6}
              skemaKenaikan={data.settings.skemaKenaikan ?? 'skema_2'}
              attendanceWeights={attendanceWeights}
              initialExtras={data.extras}
              onSaveExtras={handleSaveExtras}
            />
          )}
          {activeStep === 'security' && (
            <div className="max-w-lg rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-900/10 text-emerald-900">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Ubah Kode Akses {data.classInfo.name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Wali kelas dapat memperbarui PIN akses kelasnya sendiri di sini.
                  </p>
                </div>
              </div>

              <form onSubmit={handlePinChange} className="space-y-4 pt-2">
                {session.role !== 'admin' && (
                  <div>
                    <label htmlFor="old-pin" className="block text-xs font-medium text-slate-700">
                      Kode Akses Lama
                    </label>
                    <input
                      id="old-pin"
                      type="password"
                      required
                      value={currentPin}
                      onChange={(e) => setCurrentPin(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="new-pin" className="block text-xs font-medium text-slate-700">
                    Kode Akses Baru (minimal 4 karakter)
                  </label>
                  <input
                    id="new-pin"
                    type="password"
                    required
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="confirm-new-pin"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Ulangi Kode Akses Baru
                  </label>
                  <input
                    id="confirm-new-pin"
                    type="password"
                    required
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                {pinMessage && (
                  <div
                    className={`rounded-lg border px-3.5 py-2.5 text-sm ${
                      pinMessage.type === 'error'
                        ? 'border-red-200 bg-red-50 text-red-700'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    }`}
                  >
                    {pinMessage.text}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={pinSaving}
                  className="min-h-[44px] rounded-lg bg-emerald-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {pinSaving ? 'Menyimpan...' : 'Simpan Kode Akses Baru'}
                </button>
              </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
