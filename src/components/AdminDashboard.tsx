import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  FileEdit,
  HardDriveDownload,
  LayoutGrid,
  LogOut,
  Menu,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AcademicCalendarConfig,
  ActivityLogEntry,
  AuthSession,
  ClassRecord,
  PeriodicScheme,
  PromotionScheme,
  PublicClassSummary,
  SchoolSettings,
  TataTertibContent,
} from '../types/rapor';
import { api } from '../utils/api';
import { DEFAULT_ATTENDANCE_WEIGHTS } from '../utils/calculations';
import { readImageFileAsDataUrl } from '../utils/favicon';
import { downloadInfinityFreePhpPackage } from '../utils/phpExport';
import {
  downloadStudentTemplate,
  parseStudentExcel,
  type ParsedStudentRow,
} from '../utils/excel';
import { WordPageEditor } from './WordPageEditor';
import { ExcelPreviewModal } from './ExcelPreviewModal';
import { ActivityLogTable } from './ActivityLogTable';
import { AcademicCalendarPanel } from './AcademicCalendarPanel';
import { DashboardWidget } from './DashboardWidget';
import { EmblemLogo } from './EmblemLogo';
import { HelpTooltipIcon } from './HelpTooltipIcon';
import { NumericInput } from './NumericInput';

interface AdminDashboardProps {
  session: AuthSession;
  onOpenClass: (classId: string) => void;
  onBackToPortal: () => void;
  onLogout: () => void;
  onSettingsUpdated?: (settings: SchoolSettings) => void;
}

type AdminTab = 'classes' | 'calendar' | 'word_editor' | 'settings' | 'logs' | 'hosting';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  session,
  onOpenClass,
  onBackToPortal,
  onLogout,
  onSettingsUpdated,
}) => {
  const [tab, setTab] = useState<AdminTab>('classes');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<SchoolSettings | null>(null);
  const [tataTertib, setTataTertib] = useState<TataTertibContent | null>(null);
  const [academicCalendar, setAcademicCalendar] = useState<AcademicCalendarConfig | null>(null);
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [classes, setClasses] = useState<PublicClassSummary[]>([]);
  const [fullClasses, setFullClasses] = useState<ClassRecord[]>([]);
  const [envAdminOverride, setEnvAdminOverride] = useState(false);

  const [selectedYear, setSelectedYear] = useState<string>('');
  const [persistedActiveYear, setPersistedActiveYear] = useState<string>('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Class Create/Edit modal
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [clsForm, setClsForm] = useState({
    name: '',
    tingkat: '',
    academicYear: '',
    waliKelas: '',
    accessCode: '',
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // New Academic Year Modal
  const [yearModalOpen, setYearModalOpen] = useState(false);
  const [newYearInput, setNewYearInput] = useState('');
  const [cloneStructure, setCloneStructure] = useState(true);
  const [setNewYearActive, setSetNewYearActive] = useState(true);

  // Admin Master Student Excel Import Preview
  const adminFileRef = useRef<HTMLInputElement | null>(null);
  const [pendingMasterStudents, setPendingMasterStudents] = useState<ParsedStudentRow[] | null>(
    null
  );
  const [importingMaster, setImportingMaster] = useState(false);

  // Admin PIN change
  const [newAdminPin, setNewAdminPin] = useState('');

  // Admin Compulsory (Wajib) Subjects per Class
  const [wajibTargetClassId, setWajibTargetClassId] = useState<string>('');
  const [wajibSelectedIds, setWajibSelectedIds] = useState<string[]>([]);
  const [wajibSaving, setWajibSaving] = useState(false);

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminState(session.token);
      setSettings(res.settings);
      setPersistedActiveYear(res.settings.academicYear);
      setTataTertib(res.tataTertib);
      setAcademicCalendar(res.academicCalendar);
      setActivityLogs(res.activityLogs || []);
      setClasses(res.classes);
      setFullClasses(res.fullClassesForExport);
      setEnvAdminOverride(res.envAdminOverride);
      setSelectedYear((prev) => prev || res.settings.academicYear);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memuat panel admin.',
      });
    } finally {
      setLoading(false);
    }
  }, [session.token]);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  const handleRefreshLogs = async () => {
    setLogsLoading(true);
    try {
      const res = await api.getAdminLogs(session.token);
      setActivityLogs(res.activityLogs || []);
    } finally {
      setLogsLoading(false);
    }
  };

  const yearOptions = useMemo(() => {
    if (!settings) return [];
    const set = new Set<string>([
      settings.academicYear,
      ...(settings.academicYears || []),
      ...classes.map((c) => c.academicYear),
    ]);
    return Array.from(set).filter(Boolean);
  }, [settings, classes]);

  const visibleClasses = useMemo(() => {
    if (!selectedYear) return classes;
    return classes.filter((c) => c.academicYear === selectedYear);
  }, [classes, selectedYear]);

  const yearFullClasses = useMemo(() => {
    const yr = selectedYear || settings?.academicYear || '';
    return fullClasses.filter((c) => !yr || c.academicYear === yr);
  }, [fullClasses, selectedYear, settings?.academicYear]);

  useEffect(() => {
    if (yearFullClasses.length === 0) {
      setWajibTargetClassId('');
      setWajibSelectedIds([]);
      return;
    }
    const target =
      yearFullClasses.find((c) => c.id === wajibTargetClassId) || yearFullClasses[0];
    if (target.id !== wajibTargetClassId) {
      setWajibTargetClassId(target.id);
    }
    setWajibSelectedIds(target.subjects.filter((s) => s.isWajib).map((s) => s.id));
  }, [yearFullClasses, wajibTargetClassId]);

  const activeWajibClass = useMemo(
    () => yearFullClasses.find((c) => c.id === wajibTargetClassId) || yearFullClasses[0] || null,
    [yearFullClasses, wajibTargetClassId]
  );

  const toggleWajibSubject = (subjectId: string) => {
    setWajibSelectedIds((prev) =>
      prev.includes(subjectId) ? prev.filter((id) => id !== subjectId) : [...prev, subjectId]
    );
  };

  const handleSaveWajibSubjects = async () => {
    if (!activeWajibClass) return;
    setWajibSaving(true);
    setMessage(null);
    try {
      const res = await api.updateClassWajibSubjects(
        session.token,
        activeWajibClass.id,
        wajibSelectedIds
      );
      setFullClasses((prev) =>
        prev.map((c) =>
          c.id === activeWajibClass.id ? { ...c, subjects: res.subjects } : c
        )
      );
      setMessage({
        type: 'success',
        text: `Daftar Mapel Wajib/Penting untuk ${activeWajibClass.name} (${wajibSelectedIds.length} mapel) berhasil disimpan.`,
      });
      await handleRefreshLogs();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan Mapel Wajib/Penting.',
      });
    } finally {
      setWajibSaving(false);
    }
  };

  const openCreateClass = () => {
    setEditingClassId(null);
    setClsForm({
      name: '',
      tingkat: '',
      academicYear: selectedYear || settings?.academicYear || '',
      waliKelas: '',
      accessCode: '',
    });
    setClassModalOpen(true);
  };

  const openEditClass = (cls: PublicClassSummary) => {
    setEditingClassId(cls.id);
    setClsForm({
      name: cls.name,
      tingkat: cls.tingkat,
      academicYear: cls.academicYear,
      waliKelas: cls.waliKelas,
      accessCode: '',
    });
    setClassModalOpen(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSaving(true);
    try {
      if (editingClassId) {
        await api.updateClass(session.token, editingClassId, clsForm);
        setMessage({ type: 'success', text: `Data ${clsForm.name} berhasil diperbarui.` });
      } else {
        await api.createClass(session.token, clsForm);
        setMessage({ type: 'success', text: `Kelas ${clsForm.name} berhasil ditambahkan.` });
      }
      setClassModalOpen(false);
      await loadAdmin();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan data kelas.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClass = async (classId: string) => {
    try {
      await api.deleteClass(session.token, classId);
      setConfirmDeleteId(null);
      setMessage({ type: 'success', text: 'Kelas telah dihapus.' });
      await loadAdmin();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus kelas.',
      });
    }
  };

  const handleCreateAcademicYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newYearInput.trim()) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await api.createAcademicYear(session.token, {
        year: newYearInput.trim(),
        cloneStructure,
        sourceYear: selectedYear || settings?.academicYear,
        setActive: setNewYearActive,
      });
      setSettings(res.settings);
      setClasses(res.classes);
      setSelectedYear(newYearInput.trim());
      setNewYearInput('');
      setYearModalOpen(false);
      setMessage({
        type: 'success',
        text: `Tahun ajaran ${res.settings.academicYear} dibuat. Data santri tahun baru wajib diunggah ulang agar bersih dari tahun sebelumnya.`,
      });
      await loadAdmin();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menambah tahun ajaran baru.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSetActiveYear = async (year: string) => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await api.setActiveAcademicYear(session.token, year);
      setSettings(res.settings);
      setPersistedActiveYear(res.settings.academicYear);
      onSettingsUpdated?.(res.settings);
      setMessage({
        type: 'success',
        text: `Tahun ajaran aktif diubah ke ${res.settings.academicYear}.`,
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengaktifkan tahun ajaran.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAdminMasterFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMessage(null);
    try {
      const parsed = await parseStudentExcel(file, '');
      if (parsed.length === 0) {
        setMessage({
          type: 'error',
          text: 'File Excel kosong atau kolom "Nama Lengkap" tidak ditemukan.',
        });
        return;
      }
      setPendingMasterStudents(parsed);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file Excel master santri.',
      });
    } finally {
      if (adminFileRef.current) adminFileRef.current.value = '';
    }
  };

  const confirmAdminMasterImport = async () => {
    if (!pendingMasterStudents) return;
    setImportingMaster(true);
    setMessage(null);
    try {
      const targetYear = selectedYear || settings?.academicYear || '';
      const res = await api.importAllStudentsAdmin(
        session.token,
        targetYear,
        pendingMasterStudents
      );
      setPendingMasterStudents(null);
      setMessage({
        type: 'success',
        text: `Impor massal selesai untuk Tahun Ajaran ${targetYear}: ${res.added} santri ditambahkan, ${res.updated} diperbarui${
          res.skipped > 0 ? `, ${res.skipped} dilewati (kelas tidak cocok)` : ''
        }.`,
      });
      await loadAdmin();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan impor semua santri.',
      });
    } finally {
      setImportingMaster(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setMessage(null);
    const prevYear = persistedActiveYear || settings.academicYear;
    try {
      const res = await api.updateAdminSettings(session.token, {
        ...settings,
        newAdminPin: newAdminPin.trim() || undefined,
      });
      setSettings(res.settings);
      setPersistedActiveYear(res.settings.academicYear);
      if (selectedYear === prevYear) {
        setSelectedYear(res.settings.academicYear);
      }
      setNewAdminPin('');
      onSettingsUpdated?.(res.settings);
      setMessage({
        type: 'success',
        text: 'Pengaturan Pondok Pesantren, logo/favicon, nilai minimal, proporsi absensi & keamanan Admin berhasil disimpan.',
      });
      if (res.settings.academicYear !== prevYear) {
        await loadAdmin();
      } else {
        await handleRefreshLogs();
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWordEditorAll = async (
    nextSettings: Partial<SchoolSettings>,
    nextTataTertib: TataTertibContent
  ) => {
    const [settingsRes, ttRes] = await Promise.all([
      api.updateAdminSettings(session.token, nextSettings),
      api.updateTataTertib(session.token, nextTataTertib),
    ]);
    setSettings(settingsRes.settings);
    setTataTertib(ttRes.tataTertib);
    onSettingsUpdated?.(settingsRes.settings);
    setMessage({
      type: 'success',
      text: 'Desain halaman cetak, Kop Surat, dan template nilai berhasil disimpan.',
    });
    await handleRefreshLogs();
  };

  const handleSaveCalendar = async (nextCal: AcademicCalendarConfig) => {
    const res = await api.updateAdminCalendar(session.token, nextCal);
    setAcademicCalendar(res.academicCalendar);
    await handleRefreshLogs();
  };

  if (loading || !settings || !tataTertib || !academicCalendar) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600">Memuat Panel Admin Utama...</div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'classes', label: 'Kelas & Tahun Ajaran', icon: <LayoutGrid className="h-4 w-4" /> },
    { id: 'calendar', label: 'Kalender Akademik', icon: <CalendarDays className="h-4 w-4" /> },
    { id: 'word_editor', label: 'Edit Halaman & Kop', icon: <FileEdit className="h-4 w-4" /> },
    { id: 'settings', label: 'Pengaturan & Absensi', icon: <Settings className="h-4 w-4" /> },
    { id: 'logs', label: 'Log Aktivitas', icon: <Activity className="h-4 w-4" /> },
    { id: 'hosting', label: 'Paket PHP & MySQL', icon: <HardDriveDownload className="h-4 w-4" /> },
  ];

  const selectTab = (next: AdminTab) => {
    setTab(next);
    setDrawerOpen(false);
    if (next === 'logs') {
      handleRefreshLogs();
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div className="p-4 space-y-5">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <EmblemLogo src={settings.appLogoUrl} className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate">Admin Utama</div>
            <div className="text-[11px] text-slate-500 truncate">{settings.academicYear}</div>
          </div>
        </div>

        <nav aria-label="Menu Admin Utama" className="space-y-1">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`min-h-[44px] w-full flex items-center gap-3 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-emerald-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-100 p-4 space-y-2">
        <button
          type="button"
          onClick={onBackToPortal}
          className="min-h-[44px] w-full flex items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Portal</span>
        </button>
        <button
          type="button"
          onClick={onLogout}
          className="min-h-[44px] w-full flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50/70 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
        >
          <LogOut className="h-4 w-4" />
          <span>Keluar Admin</span>
        </button>
      </div>
    </div>
  );

  const weights = settings.attendanceWeights || DEFAULT_ATTENDANCE_WEIGHTS;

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
            aria-label="Navigasi Admin Utama"
            className="relative z-10 w-72 max-w-[85vw] h-full bg-white shadow-2xl border-r border-slate-200 flex flex-col"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <span className="text-sm font-bold text-slate-900">Menu Admin Utama</span>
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

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile/Tablet Top Header (< 1024px) + Slim Desktop Breadcrumb Bar */}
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
                <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  {navItems.find((n) => n.id === tab)?.label}
                </div>
                <div className="text-[11px] text-slate-500 truncate">{settings.schoolName}</div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onBackToPortal}
                title="Kembali ke Portal"
                aria-label="Kembali ke Portal"
                className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-5 sm:pt-7 pb-24 space-y-6">
          {message && (
            <div
              className={`no-print rounded-xl border px-4 py-3 text-sm ${
                message.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {message.text}
            </div>
          )}

          {/* TAB 1: Manajemen Kelas, Tahun Ajaran & Impor Semua Data Santri */}
          {tab === 'classes' && (
            <div className="space-y-5">
              {/* Academic Year Archive Bar */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 overflow-hidden">
                <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 shrink-0">
                    <Calendar className="h-4 w-4 text-emerald-800" />
                    <span>Tahun Ajaran:</span>
                  </div>
                  <select
                    aria-label="Pilih tahun ajaran di admin"
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    className="min-h-[44px] min-w-0 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y} {y === settings.academicYear ? '(Aktif)' : '(Arsip)'}
                      </option>
                    ))}
                  </select>
                  {selectedYear !== settings.academicYear && (
                    <button
                      type="button"
                      onClick={() => handleSetActiveYear(selectedYear)}
                      disabled={saving}
                      title="Jadikan Tahun Aktif Portal"
                      aria-label="Jadikan Tahun Aktif Portal"
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-emerald-800 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 shrink-0"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setYearModalOpen(true)}
                  title="Buat Tahun Ajaran Baru"
                  aria-label="Buat Tahun Ajaran Baru"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 shrink-0 self-start sm:self-auto"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <DashboardWidget
                classes={fullClasses}
                settings={settings}
                academicYear={selectedYear || settings.academicYear}
              />

              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h1 className="text-lg font-bold text-slate-900">
                    Manajemen Kelas &amp; Impor Semua Santri ({selectedYear})
                  </h1>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Kelola kelas &amp; wali kelas, atau unggah 1 file Excel berisi biodata santri untuk semua kelas sekaligus.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      downloadStudentTemplate(
                        visibleClasses[0]?.name || 'Kelas 1A',
                        [],
                        true
                      )
                    }
                    title="Template Master Santri"
                    aria-label="Template Master Santri"
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shrink-0"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                  <input
                    ref={adminFileRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleAdminMasterFileSelect}
                    className="hidden"
                    id="excel-admin-all-students"
                  />
                  <label
                    htmlFor="excel-admin-all-students"
                    title="Impor Semua Data Santri"
                    aria-label="Impor Semua Data Santri"
                    className="min-h-[44px] min-w-[44px] cursor-pointer inline-flex items-center justify-center rounded-lg border border-emerald-800 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 shrink-0"
                  >
                    <Upload className="h-4 w-4" />
                  </label>
                  <button
                    type="button"
                    onClick={openCreateClass}
                    title="Tambah Kelas"
                    aria-label="Tambah Kelas"
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 shrink-0"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <HelpTooltipIcon
                    title="Manajemen Kelas & Santri"
                    description="Kelola daftar kelas, wali kelas, dan impor biodata seluruh santri dalam satu file Excel."
                    iconLegend={[
                      { label: 'Unduh (Panah Bawah)', desc: 'Unduh template Excel Master Santri untuk semua kelas.' },
                      { label: 'Unggah (Panah Atas)', desc: 'Impor biodata semua santri sekaligus dengan pratinjau.' },
                      { label: 'Tambah (+)', desc: 'Buat kelas baru atau tahun ajaran baru.' },
                      { label: 'Panah Luar / Pensil / Sampah', desc: 'Buka ruang kerja kelas, edit info kelas, atau hapus kelas.' },
                    ]}
                  />
                </div>
              </div>

              {/* Mobile Vertical Class Cards (< md) */}
              <div className="md:hidden space-y-3">
                {visibleClasses.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                    Belum ada kelas pada tahun ajaran {selectedYear}.
                  </div>
                ) : (
                  visibleClasses.map((cls) => (
                    <div
                      key={cls.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-base font-bold text-slate-900">{cls.name}</div>
                          <div className="text-xs text-slate-500">
                            {cls.tingkat} · {cls.academicYear}
                          </div>
                        </div>
                        <span className="text-xs font-semibold tabular-nums text-emerald-900">
                          {cls.studentCount} Santri
                        </span>
                      </div>
                      <div className="text-xs text-slate-700">Wali Kelas: {cls.waliKelas}</div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                        <span className="text-xs">
                          {cls.pinConfigured ? (
                            <span className="font-medium text-emerald-800">PIN Aktif</span>
                          ) : (
                            <span className="font-medium text-amber-700">PIN Belum Diatur</span>
                          )}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenClass(cls.id)}
                            title={`Buka Kelas ${cls.name}`}
                            aria-label={`Buka Kelas ${cls.name}`}
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-emerald-800 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditClass(cls)}
                            aria-label={`Edit ${cls.name}`}
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(cls.id)}
                            aria-label={`Hapus ${cls.name}`}
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      {confirmDeleteId === cls.id && (
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteClass(cls.id)}
                            className="min-h-[44px] rounded-lg bg-red-600 px-3 text-xs font-semibold text-white"
                          >
                            Ya, Hapus Kelas
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[44px] rounded-lg border border-slate-200 px-3 text-xs text-slate-600"
                          >
                            Batal
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Desktop Classes Table (>= md) */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Nama Kelas</th>
                      <th className="px-4 py-3">Tingkat</th>
                      <th className="px-4 py-3">Tahun Ajaran</th>
                      <th className="px-4 py-3">Wali Kelas</th>
                      <th className="px-4 py-3 text-center">Santri</th>
                      <th className="px-4 py-3">Status PIN</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleClasses.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">
                          Belum ada kelas pada tahun ajaran {selectedYear}. Tambahkan kelas baru atau salin dari tahun sebelumnya.
                        </td>
                      </tr>
                    ) : (
                      visibleClasses.map((cls) => (
                        <tr key={cls.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-semibold text-slate-900">{cls.name}</td>
                          <td className="px-4 py-3 text-slate-600">{cls.tingkat}</td>
                          <td className="px-4 py-3 text-slate-600">{cls.academicYear}</td>
                          <td className="px-4 py-3 text-slate-800">{cls.waliKelas}</td>
                          <td className="px-4 py-3 text-center tabular-nums font-medium">
                            {cls.studentCount}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {cls.pinConfigured ? (
                              <span className="font-medium text-emerald-800">PIN Aktif</span>
                            ) : (
                              <span className="font-medium text-amber-700">Belum Diatur</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {confirmDeleteId === cls.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteClass(cls.id)}
                                  className="min-h-[40px] rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white"
                                >
                                  Ya, Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="min-h-[40px] rounded border border-slate-200 px-2 py-1 text-xs text-slate-600"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenClass(cls.id)}
                                  title={`Buka Kelas ${cls.name}`}
                                  aria-label={`Buka Kelas ${cls.name}`}
                                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-emerald-800 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                                >
                                  <ExternalLink className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditClass(cls)}
                                  aria-label={`Edit ${cls.name}`}
                                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-emerald-800"
                                >
                                  <Edit3 className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(cls.id)}
                                  aria-label={`Hapus ${cls.name}`}
                                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: Kalender Akademik Miladi & Hijri */}
          {tab === 'calendar' && (
            <AcademicCalendarPanel
              calendar={academicCalendar}
              settings={settings}
              onSaveCalendar={handleSaveCalendar}
            />
          )}

          {/* TAB 3: Word-like Editor Halaman Cetak, Kop Surat & Template Nilai */}
          {tab === 'word_editor' && (
            <WordPageEditor
              settings={settings}
              tataTertib={tataTertib}
              onSaveAll={handleSaveWordEditorAll}
            />
          )}

          {/* TAB 4: Pengaturan Lembaga, KKM, Proporsi Poin Absensi, Skema & Mapel Wajib */}
          {tab === 'settings' && (
            <div className="max-w-3xl space-y-6">
              <form
                onSubmit={handleSaveSettings}
                className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <h1 className="text-lg font-bold text-slate-900">
                    Pengaturan Lembaga, Kenaikan Kelas, Poin Absensi &amp; Keamanan
                  </h1>
                  <HelpTooltipIcon
                    title="Pengaturan & Skema Penilaian"
                    description="Atur identitas pondok, bobot poin kehadiran, batas KKM, skema kenaikan kelas (1/2/3), dan skema ulangan berkala. Seluruh skema ini hanya dapat diubah oleh Admin Utama."
                    iconLegend={[
                      { label: 'Simpan (Disket)', desc: 'Simpan perubahan pengaturan lembaga, KKM, dan skema ke server.' },
                    ]}
                  />
                </div>
                <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Nama Lembaga / Pondok Pesantren
                  </label>
                  <input
                    type="text"
                    value={settings.schoolName}
                    onChange={(e) => setSettings({ ...settings, schoolName: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Tahun Ajaran Aktif
                    </label>
                    <input
                      type="text"
                      value={settings.academicYear}
                      onChange={(e) => setSettings({ ...settings, academicYear: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Kota / Lokasi
                    </label>
                    <input
                      type="text"
                      value={settings.location}
                      onChange={(e) => setSettings({ ...settings, location: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Jabatan Pimpinan (Hal. 1 Rapor)
                    </label>
                    <input
                      type="text"
                      value={settings.headmasterTitle}
                      onChange={(e) =>
                        setSettings({ ...settings, headmasterTitle: e.target.value })
                      }
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Nama Pimpinan / Pengasuh (Hal. 1 Rapor)
                    </label>
                    <input
                      type="text"
                      value={settings.headmasterName}
                      onChange={(e) =>
                        setSettings({ ...settings, headmasterName: e.target.value })
                      }
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {/* Edit Logo Aplikasi, Logo Kop Surat & Favicon */}
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <h2 className="text-sm font-bold text-slate-900">
                    Logo Aplikasi, Logo Kop Surat &amp; Favicon Browser
                  </h2>
                  <p className="text-xs text-slate-500">
                    Unggah gambar (PNG, JPG, SVG, WebP, atau ICO maks. 2 MB). Klik Simpan di bawah agar tersinkron ke seluruh perangkat.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Logo Aplikasi */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-lg border border-slate-200 bg-white flex items-center justify-center p-1 shrink-0">
                          <EmblemLogo src={settings.appLogoUrl} className="w-10 h-10" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800">Logo Aplikasi</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {settings.appLogoUrl ? 'Kustom aktif' : 'Logo bawaan'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <label
                          title="Unggah Logo Aplikasi"
                          aria-label="Unggah Logo Aplikasi"
                          className="min-h-[38px] flex-1 cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-800 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>Unggah</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (!f) return;
                              try {
                                const dataUrl = await readImageFileAsDataUrl(f, 512);
                                setSettings({ ...settings, appLogoUrl: dataUrl });
                              } catch (err) {
                                setMessage({
                                  type: 'error',
                                  text: err instanceof Error ? err.message : 'Gagal membaca file logo.',
                                });
                              }
                            }}
                          />
                        </label>
                        {settings.appLogoUrl && (
                          <button
                            type="button"
                            onClick={() => setSettings({ ...settings, appLogoUrl: '' })}
                            title="Reset Logo Aplikasi"
                            aria-label="Reset Logo Aplikasi"
                            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Logo Kop Surat */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-lg border border-slate-200 bg-white flex items-center justify-center p-1 shrink-0">
                          <EmblemLogo src={settings.kopLogoUrl} className="w-10 h-10" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800">Logo Kop Surat</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {settings.kopLogoUrl ? 'Kustom aktif' : 'Logo bawaan'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <label
                          title="Unggah Logo Kop Surat"
                          aria-label="Unggah Logo Kop Surat"
                          className="min-h-[38px] flex-1 cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-800 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>Unggah</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (!f) return;
                              try {
                                const dataUrl = await readImageFileAsDataUrl(f, 512);
                                setSettings({ ...settings, kopLogoUrl: dataUrl });
                              } catch (err) {
                                setMessage({
                                  type: 'error',
                                  text: err instanceof Error ? err.message : 'Gagal membaca file logo kop.',
                                });
                              }
                            }}
                          />
                        </label>
                        {settings.kopLogoUrl && (
                          <button
                            type="button"
                            onClick={() => setSettings({ ...settings, kopLogoUrl: '' })}
                            title="Reset Logo Kop Surat"
                            aria-label="Reset Logo Kop Surat"
                            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Favicon Tab Browser */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-lg border border-slate-200 bg-white flex items-center justify-center p-1 shrink-0">
                          <EmblemLogo src={settings.faviconUrl} className="w-8 h-8" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800">Favicon Browser</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {settings.faviconUrl ? 'Favicon kustom' : 'Favicon bawaan'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <label
                          title="Unggah Favicon"
                          aria-label="Unggah Favicon"
                          className="min-h-[38px] flex-1 cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-800 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>Unggah</span>
                          <input
                            type="file"
                            accept="image/png,image/x-icon,image/vnd.microsoft.icon,image/svg+xml,image/jpeg,image/webp"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (!f) return;
                              try {
                                const dataUrl = await readImageFileAsDataUrl(f, 128);
                                setSettings({ ...settings, faviconUrl: dataUrl });
                              } catch (err) {
                                setMessage({
                                  type: 'error',
                                  text: err instanceof Error ? err.message : 'Gagal membaca file favicon.',
                                });
                              }
                            }}
                          />
                        </label>
                        {settings.faviconUrl && (
                          <button
                            type="button"
                            onClick={() => setSettings({ ...settings, faviconUrl: '' })}
                            title="Reset Favicon"
                            aria-label="Reset Favicon"
                            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Proporsi Poin Nilai Kehadiran */}
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <h2 className="text-sm font-bold text-slate-900">
                    Proporsi Poin Nilai Absensi Harian
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tentukan bobot poin per hari untuk menghitung nilai kehadiran santri (standar: Hadir = 1, Sakit = 0,8, Izin = 0,5, Alpa = 0).
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label htmlFor="w-hadir" className="block text-xs font-medium text-slate-700">
                        Poin Hadir
                      </label>
                      <NumericInput
                        id="w-hadir"
                        allowDecimal={true}
                        min={0}
                        max={10}
                        emptyFallback={0}
                        value={weights.hadir}
                        onChangeValue={(val) =>
                          setSettings({
                            ...settings,
                            attendanceWeights: {
                              ...weights,
                              hadir: val ?? 0,
                            },
                          })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label htmlFor="w-sakit" className="block text-xs font-medium text-slate-700">
                        Poin Sakit
                      </label>
                      <NumericInput
                        id="w-sakit"
                        allowDecimal={true}
                        min={0}
                        max={10}
                        emptyFallback={0}
                        value={weights.sakit}
                        onChangeValue={(val) =>
                          setSettings({
                            ...settings,
                            attendanceWeights: {
                              ...weights,
                              sakit: val ?? 0,
                            },
                          })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label htmlFor="w-izin" className="block text-xs font-medium text-slate-700">
                        Poin Izin
                      </label>
                      <NumericInput
                        id="w-izin"
                        allowDecimal={true}
                        min={0}
                        max={10}
                        emptyFallback={0}
                        value={weights.izin}
                        onChangeValue={(val) =>
                          setSettings({
                            ...settings,
                            attendanceWeights: {
                              ...weights,
                              izin: val ?? 0,
                            },
                          })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label htmlFor="w-alpa" className="block text-xs font-medium text-slate-700">
                        Poin Alpa
                      </label>
                      <NumericInput
                        id="w-alpa"
                        allowDecimal={true}
                        min={0}
                        max={10}
                        emptyFallback={0}
                        value={weights.alpa}
                        onChangeValue={(val) =>
                          setSettings({
                            ...settings,
                            attendanceWeights: {
                              ...weights,
                              alpa: val ?? 0,
                            },
                          })
                        }
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                      />
                    </div>
                  </div>
                </div>

                {/* Nilai Minimal & Skema Kenaikan Kelas */}
                <div className="border-t border-slate-200 pt-4 space-y-4">
                  <h2 className="text-sm font-bold text-slate-900">
                    Ketentuan Nilai Minimal &amp; Skema Kenaikan Kelas
                  </h2>

                  <div>
                    <label
                      htmlFor="nilai-minimal"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Nilai Minimal Kenaikan Kelas (Standar: 6)
                    </label>
                    <NumericInput
                      id="nilai-minimal"
                      allowDecimal={true}
                      min={0}
                      max={100}
                      emptyFallback={0}
                      value={settings.nilaiMinimal ?? 6}
                      onChangeValue={(val) =>
                        setSettings({
                          ...settings,
                          nilaiMinimal: val ?? 0,
                        })
                      }
                      className="mt-1 min-h-[44px] w-40 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-tabular"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Nilai angka, huruf, dan rata-rata yang kurang dari batas ini otomatis ditandai merah pada input nilai, rapor F4, dan laporan akhir.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Skema Penilaian Kenaikan Kelas (Khusus Admin)
                    </label>
                    {(
                      [
                        {
                          id: 'skema_1' as PromotionScheme,
                          title: 'Skema 1 — Hanya Menilai Semester 2',
                          desc: 'Kenaikan kelas ditentukan berdasarkan nilai rata-rata Semester 2 saja.',
                        },
                        {
                          id: 'skema_2' as PromotionScheme,
                          title: 'Skema 2 — Gabungan Semester 1 & Semester 2',
                          desc: 'Kenaikan kelas ditentukan berdasarkan rata-rata gabungan nilai Semester 1 dan Semester 2.',
                        },
                        {
                          id: 'skema_3' as PromotionScheme,
                          title: 'Skema 3 — Mapel Wajib / Penting',
                          desc: 'Kenaikan kelas mewajibkan nilai akhir setiap Mapel Wajib / Penting memenuhi Nilai Minimal (KKM). Jika ada satu mapel wajib di bawah KKM, santri dinyatakan bertahan.',
                        },
                      ] as const
                    ).map((opt) => (
                      <label
                        key={opt.id}
                        className={`min-h-[44px] flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${
                          settings.skemaKenaikan === opt.id
                            ? 'border-emerald-800 bg-emerald-50/70'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="skema-kenaikan"
                          checked={settings.skemaKenaikan === opt.id}
                          onChange={() => setSettings({ ...settings, skemaKenaikan: opt.id })}
                          className="mt-1 text-emerald-800"
                        />
                        <div>
                          <div className="text-xs font-bold text-slate-900">{opt.title}</div>
                          <div className="text-[11px] text-slate-600 mt-0.5">{opt.desc}</div>
                        </div>
                      </label>
                    ))}
                  </div>

                  {/* Skema Penilaian Ulangan Berkala */}
                  <div className="space-y-2 border-t border-slate-100 pt-4">
                    <label className="block text-xs font-medium text-slate-700">
                      Skema Penilaian Ulangan Berkala (Khusus Admin)
                    </label>
                    {(
                      [
                        {
                          id: 'bebas' as PeriodicScheme,
                          title: 'Skema Bebas (Harian / Mingguan / Bulanan)',
                          desc: 'Wali kelas bebas memilih semua mata pelajaran dan jenis ulangan harian, mingguan, atau bulanan lalu menggabungkannya dengan ujian semester.',
                        },
                        {
                          id: 'bulanan_wajib' as PeriodicScheme,
                          title: 'Skema Ulangan Bulanan Wajib (Mapel Disetujui Admin)',
                          desc: 'Menu Ulangan Berkala hanya menampilkan Mapel Wajib yang dipilih Admin dan khusus Ulangan Bulanan (setiap libur bulanan). Nilai rata-rata ulangan bulanan otomatis menjadi Nilai Tulis semester; di Input Nilai wali kelas hanya mengisi Nilai Baca.',
                        },
                      ] as const
                    ).map((opt) => {
                      const activePeriodic = (settings.periodicScheme ?? 'bebas') === opt.id;
                      return (
                        <label
                          key={opt.id}
                          className={`min-h-[44px] flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${
                            activePeriodic
                              ? 'border-emerald-800 bg-emerald-50/70'
                              : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="radio"
                            name="skema-periodik"
                            checked={activePeriodic}
                            onChange={() =>
                              setSettings({ ...settings, periodicScheme: opt.id })
                            }
                            className="mt-1 text-emerald-800"
                          />
                          <div>
                            <div className="text-xs font-bold text-slate-900">{opt.title}</div>
                            <div className="text-[11px] text-slate-600 mt-0.5">{opt.desc}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-4">
                  <label className="block text-xs font-medium text-slate-700">
                    Ubah Kode Akses Admin Utama (kosongkan jika tidak ingin mengubah)
                  </label>
                  <input
                    type="password"
                    value={newAdminPin}
                    onChange={(e) => setNewAdminPin(e.target.value)}
                    disabled={envAdminOverride}
                    placeholder={
                      envAdminOverride
                        ? 'Diatur melalui environment variable ADMIN_ACCESS_CODE'
                        : 'Masukkan PIN baru (min. 4 karakter)'
                    }
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                title={saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
                aria-label={saving ? 'Menyimpan pengaturan' : 'Simpan Pengaturan'}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
              </button>
            </form>

            {/* Card Khusus Admin: Pengaturan Mapel Wajib / Penting per Kelas */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Pengaturan Mapel Wajib / Penting per Kelas
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pilih mata pelajaran wajib per kelas untuk Skema 3 (syarat lulus KKM kenaikan kelas) dan Skema Ulangan Bulanan Wajib.
                  </p>
                </div>
                <HelpTooltipIcon
                  title="Mapel Wajib per Kelas"
                  description="Tandai mata pelajaran wajib/penting untuk masing-masing kelas. Hanya Admin Utama yang dapat menetapkan daftar mapel wajib ini."
                  iconLegend={[
                    { label: 'Simpan (Disket)', desc: 'Simpan daftar Mapel Wajib untuk kelas yang dipilih.' },
                  ]}
                />
              </div>

              {yearFullClasses.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Belum ada kelas pada tahun ajaran {selectedYear}.
                </p>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0 flex-1 max-w-sm">
                      <label
                        htmlFor="wajib-class-select"
                        className="text-xs font-semibold text-slate-700 shrink-0"
                      >
                        Pilih Kelas:
                      </label>
                      <select
                        id="wajib-class-select"
                        value={activeWajibClass?.id || ''}
                        onChange={(e) => setWajibTargetClassId(e.target.value)}
                        className="min-h-[44px] min-w-0 w-full flex-1 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900"
                      >
                        {yearFullClasses.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.name} ({cls.subjects.filter((s) => s.isWajib).length} wajib)
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveWajibSubjects}
                      disabled={wajibSaving || !activeWajibClass}
                      title={wajibSaving ? 'Menyimpan...' : 'Simpan Mapel Wajib Kelas Ini'}
                      aria-label="Simpan Mapel Wajib Kelas Ini"
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 disabled:opacity-50 self-start sm:self-auto shrink-0"
                    >
                      <Save className="h-4 w-4" />
                    </button>
                  </div>

                  {activeWajibClass && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {activeWajibClass.subjects.map((sub) => {
                        const checked = wajibSelectedIds.includes(sub.id);
                        return (
                          <label
                            key={sub.id}
                            className={`min-h-[44px] flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                              checked
                                ? 'border-emerald-800 bg-emerald-50 text-emerald-950'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleWajibSubject(sub.id)}
                              className="rounded border-slate-300 text-emerald-800"
                            />
                            <span className="truncate">{sub.name}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
            </div>
          )}

          {/* TAB 5: Audit Log Aktivitas Admin & Wali Kelas */}
          {tab === 'logs' && (
            <ActivityLogTable
              logs={activityLogs}
              loading={logsLoading}
              onRefresh={handleRefreshLogs}
            />
          )}

          {/* TAB 6: Ekspor Paket PHP Native + MySQL (InfinityFree) */}
          {tab === 'hosting' && (
            <div className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h1 className="text-lg font-bold text-slate-900">
                  Ekspor Paket PHP Native + MySQL (Hosting InfinityFree)
                </h1>
                <HelpTooltipIcon
                  title="Ekspor PHP & MySQL"
                  description="Mengunduh paket instalasi PHP Native & SQL lengkap untuk diunggah ke hosting InfinityFree agar aplikasi berjalan antar perangkat."
                  iconLegend={[
                    { label: 'Unduh (Panah Bawah)', desc: 'Unduh arsip .zip paket PHP & skema MySQL.' },
                  ]}
                />
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Unduh arsip `.zip` berisi struktur &amp; data database MySQL terkini (`schema.sql`),
                koneksi PDO (`config.php`), endpoint backend PHP Native (`api.php`), serta antarmuka
                HTML5/TailwindCSS + SheetJS (`index.php`) untuk sinkronisasi antar perangkat di hosting InfinityFree.
              </p>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-1.5">
                <p className="font-semibold text-slate-900">Isi Paket yang Dihasilkan:</p>
                <p>
                  1. `schema.sql` — Tabel InnoDB (`settings`, `classes`, `subjects`, `students`,
                  `grades`, `semester_extras`) + seluruh data saat ini.
                </p>
                <p>2. `config.php` — Konfigurasi koneksi PDO MySQL untuk panel InfinityFree.</p>
                <p>
                  3. `api.php` — Endpoint REST PHP Native lengkap dengan hashing password &amp; token
                  sesi.
                </p>
                <p>4. `index.php` &amp; `README.txt` — Antarmuka siap pakai &amp; panduan instalasi.</p>
              </div>
              <button
                type="button"
                onClick={() => downloadInfinityFreePhpPackage(settings, tataTertib, fullClasses)}
                title="Download Paket PHP Native + MySQL (.zip)"
                aria-label="Download Paket PHP Native + MySQL (.zip)"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 text-white hover:bg-emerald-800"
              >
                <Download className="h-4 w-4" />
              </button>
            </div>
          )}
        </main>
      </div>

      {/* Create/Edit Class Modal */}
      {classModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="class-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 id="class-modal-title" className="text-base font-bold text-slate-900">
                {editingClassId ? 'Edit Data Kelas & Wali Kelas' : 'Tambah Kelas Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setClassModalOpen(false)}
                aria-label="Tutup modal kelas"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveClass} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Nama Kelas *</label>
                <input
                  type="text"
                  required
                  value={clsForm.name}
                  onChange={(e) => setClsForm({ ...clsForm, name: e.target.value })}
                  placeholder="Contoh: Kelas 1A"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Tingkat</label>
                <input
                  type="text"
                  value={clsForm.tingkat}
                  onChange={(e) => setClsForm({ ...clsForm, tingkat: e.target.value })}
                  placeholder="Contoh: Tingkat 1 (Ula / Wustha)"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Tahun Ajaran</label>
                <input
                  type="text"
                  value={clsForm.academicYear}
                  onChange={(e) => setClsForm({ ...clsForm, academicYear: e.target.value })}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Nama Lengkap Wali Kelas (beserta gelar) *
                </label>
                <input
                  type="text"
                  required
                  value={clsForm.waliKelas}
                  onChange={(e) => setClsForm({ ...clsForm, waliKelas: e.target.value })}
                  placeholder="Contoh: Ustadz Ahmad Fauzi, S.Pd.I"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {editingClassId
                    ? 'Reset Kode Akses Kelas (kosongkan jika tetap)'
                    : 'Kode Akses Kelas (PIN Wali Kelas, min 4 karakter)'}
                </label>
                <input
                  type="password"
                  value={clsForm.accessCode}
                  onChange={(e) => setClsForm({ ...clsForm, accessCode: e.target.value })}
                  placeholder="Kosongkan untuk diatur saat masuk pertama kali"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setClassModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] rounded-lg bg-emerald-900 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Kelas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Academic Year Modal */}
      {yearModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="year-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 id="year-modal-title" className="text-base font-bold text-slate-900">
                Buat Tahun Ajaran Baru
              </h2>
              <button
                type="button"
                onClick={() => setYearModalOpen(false)}
                aria-label="Tutup modal tahun ajaran"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateAcademicYear} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Nama Tahun Ajaran Baru *
                </label>
                <input
                  type="text"
                  required
                  value={newYearInput}
                  onChange={(e) => setNewYearInput(e.target.value)}
                  placeholder="Contoh: 1448-1449 H / 2027-2028 M"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cloneStructure}
                  onChange={(e) => setCloneStructure(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-emerald-800"
                />
                <span>
                  Salin struktur kelas &amp; daftar mata pelajaran dari <strong>{selectedYear}</strong>{' '}
                  (Data santri dikosongkan sehingga wali kelas / admin wajib upload ulang data santri tahun baru).
                </span>
              </label>

              <label className="min-h-[44px] flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={setNewYearActive}
                  onChange={(e) => setSetNewYearActive(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-800"
                />
                <span>Langsung aktifkan sebagai Tahun Ajaran utama di portal</span>
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setYearModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] rounded-lg bg-emerald-900 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {saving ? 'Membuat...' : 'Simpan Tahun Ajaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Preview Modal for Admin Master Student Import */}
      <ExcelPreviewModal
        open={Boolean(pendingMasterStudents)}
        title={`Pratinjau Impor Semua Santri (${selectedYear})`}
        subtitle="Pastikan kolom Kelas sesuai dengan nama kelas pada tahun ajaran ini sebelum menyimpan ke database."
        columns={[
          { key: 'targetClassName', label: 'Kelas Tujuan' },
          { key: 'noInduk', label: 'No. Induk' },
          { key: 'namaLengkap', label: 'Nama Lengkap' },
          { key: 'statusAktif', label: 'Status' },
          { key: 'namaAyah', label: 'Nama Ayah' },
        ]}
        rows={(pendingMasterStudents || []).map((r) => ({
          targetClassName: r.targetClassName || '(Tidak diisi)',
          noInduk: r.noInduk,
          namaLengkap: r.namaLengkap,
          statusAktif: r.statusAktif === 'tidak_aktif' ? 'Tidak Aktif' : 'Aktif',
          namaAyah: r.namaAyah || '-',
          _invalid: !r.targetClassName,
        }))}
        warningText="Baris tanpa kolom Kelas atau yang nama kelasnya tidak terdaftar pada tahun ajaran ini akan dilewati."
        confirmLabel="Simpan Semua Santri"
        loading={importingMaster}
        onConfirm={confirmAdminMasterImport}
        onCancel={() => setPendingMasterStudents(null)}
      />
    </div>
  );
};
