import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  Edit3,
  Maximize2,
  Plus,
  Printer,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  AcademicCalendarConfig,
  AcademicEvent,
  CalendarAgendaCategory,
  CalendarPaperOrientation,
  CalendarPaperSize,
  CalendarTemplateStyle,
  SchoolSettings,
} from '../types/rapor';
import { OFFICIAL_ACADEMIC_CALENDAR } from '../utils/calendarPreset';
import { toHijriParts } from '../utils/falak';
import { EmblemLogo } from './EmblemLogo';
import { HelpTooltipIcon } from './HelpTooltipIcon';
import { NumericInput } from './NumericInput';

interface AcademicCalendarPanelProps {
  calendar: AcademicCalendarConfig;
  settings: SchoolSettings;
  onSaveCalendar: (calendar: AcademicCalendarConfig) => Promise<void>;
}

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const DAY_HEADERS = ['Ahd', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

const PAPER_DIMENSIONS: Record<
  CalendarPaperSize,
  { label: string; widthMm: number; heightMm: number }
> = {
  F4: { label: 'F4 / Folio (215 × 330 mm)', widthMm: 215, heightMm: 330 },
  A4: { label: 'A4 (210 × 297 mm)', widthMm: 210, heightMm: 297 },
  A3: { label: 'A3 (297 × 420 mm)', widthMm: 297, heightMm: 420 },
  A2: { label: 'A2 (420 × 594 mm)', widthMm: 420, heightMm: 594 },
  A1: { label: 'A1 (594 × 841 mm)', widthMm: 594, heightMm: 841 },
};

const CATEGORY_META: Record<
  CalendarAgendaCategory,
  { label: string; defaultColor: string; badgeClass: string }
> = {
  ujian: {
    label: 'Ujian / Evaluasi',
    defaultColor: '#b91c1c',
    badgeClass: 'bg-red-50 text-red-800 border-red-200',
  },
  libur: {
    label: 'Libur / Perpulangan',
    defaultColor: '#d4a017',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
  },
  hari_besar: {
    label: 'Hari Besar Islam',
    defaultColor: '#047857',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  kegiatan: {
    label: 'Kegiatan Pesantren',
    defaultColor: '#064e3b',
    badgeClass: 'bg-emerald-50 text-emerald-950 border-emerald-300',
  },
  rapor: {
    label: 'Pembagian Rapor',
    defaultColor: '#b45309',
    badgeClass: 'bg-amber-50 text-amber-950 border-amber-300',
  },
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function buildMonthCells(year: number, month1Based: number) {
  const firstDay = new Date(Date.UTC(year, month1Based - 1, 1));
  const startWeekday = firstDay.getUTCDay(); // 0 = Sun
  const daysInMonth = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  const cells: Array<{ day: number | null; iso: string | null }> = [];
  for (let i = 0; i < startWeekday; i++) {
    cells.push({ day: null, iso: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      day: d,
      iso: `${year}-${pad2(month1Based)}-${pad2(d)}`,
    });
  }
  return cells;
}

function eventCoversDate(ev: AcademicEvent, isoDate: string): boolean {
  if (!ev.endDate || ev.endDate < ev.date) return ev.date === isoDate;
  return isoDate >= ev.date && isoDate <= ev.endDate;
}

function eventTouchesMonth(ev: AcademicEvent, year: number, month: number): boolean {
  const ym = `${year}-${pad2(month)}`;
  const startYm = ev.date.slice(0, 7);
  const endYm = ev.endDate && ev.endDate >= ev.date ? ev.endDate.slice(0, 7) : startYm;
  return startYm <= ym && endYm >= ym;
}

function eventStartsInMonth(ev: AcademicEvent, year: number, month: number): boolean {
  const ym = `${year}-${pad2(month)}`;
  return ev.date.slice(0, 7) === ym;
}

function formatShortDateRangeId(dateStr: string, endDateStr?: string): string {
  const [, m1, d1] = dateStr.split('-');
  const d1Num = Number(d1);
  const m1Short = MONTH_NAMES_ID[Number(m1) - 1]?.slice(0, 3) || m1;
  if (!endDateStr || endDateStr <= dateStr) {
    return `${d1Num} ${m1Short}`;
  }
  const [, m2, d2] = endDateStr.split('-');
  const d2Num = Number(d2);
  const m2Short = MONTH_NAMES_ID[Number(m2) - 1]?.slice(0, 3) || m2;
  if (m1 === m2) return `${d1Num}–${d2Num} ${m1Short}`;
  return `${d1Num} ${m1Short}–${d2Num} ${m2Short}`;
}

function getContrastTextColor(hex: string): string {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length !== 6) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return '#ffffff';
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0f172a' : '#ffffff';
}

function formatTableDateLabel(ev: AcademicEvent): string {
  if (ev.dateLabel?.trim()) return ev.dateLabel.trim();
  const [y1, m1, d1] = ev.date.split('-');
  const d1Num = Number(d1);
  if (!ev.endDate || ev.endDate <= ev.date) {
    return String(d1Num);
  }
  const [y2, m2, d2] = ev.endDate.split('-');
  const d2Num = Number(d2);
  if (y1 === y2 && m1 === m2) {
    return `${d1Num} - ${d2Num}`;
  }
  return formatShortDateRangeId(ev.date, ev.endDate);
}

function hijriMonthSpanLabel(year: number, month1Based: number): string {
  const daysInMonth = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  const startH = toHijriParts(`${year}-${pad2(month1Based)}-01`);
  const endH = toHijriParts(`${year}-${pad2(month1Based)}-${pad2(daysInMonth)}`);
  if (startH.month === endH.month && startH.year === endH.year) {
    return `${startH.monthName} ${startH.year} H`;
  }
  if (startH.year === endH.year) {
    return `${startH.monthName} – ${endH.monthName} ${endH.year} H`;
  }
  return `${startH.monthName} ${startH.year} – ${endH.monthName} ${endH.year} H`;
}

export const AcademicCalendarPanel: React.FC<AcademicCalendarPanelProps> = ({
  calendar,
  settings,
  onSaveCalendar,
}) => {
  const [draft, setDraft] = useState<AcademicCalendarConfig>({
    ...calendar,
    monthCount: calendar.monthCount === 12 ? 12 : 13,
    paperSize: calendar.paperSize || 'F4',
    paperOrientation: calendar.paperOrientation || 'landscape',
  });
  const [activeMonthIndex, setActiveMonthIndex] = useState<number>(0);
  const [editorViewMode, setEditorViewMode] = useState<'grid' | 'tabel'>(
    calendar.template === 'tabel' ? 'tabel' : 'grid'
  );
  const [printOptionsOpen, setPrintOptionsOpen] = useState(false);
  const [printMode, setPrintMode] = useState(false);
  const [zoomScale, setZoomScale] = useState<number | null>(null);
  const [textModalOpen, setTextModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    setDraft({
      ...calendar,
      monthCount: calendar.monthCount === 12 ? 12 : 13,
      paperSize: calendar.paperSize || 'F4',
      paperOrientation: calendar.paperOrientation || 'landscape',
    });
  }, [calendar]);

  // Add/Edit Event Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evForm, setEvForm] = useState<Omit<AcademicEvent, 'id'>>({
    date: `${calendar.startYear}-${pad2(calendar.startMonth)}-01`,
    endDate: '',
    dateLabel: '',
    title: '',
    category: 'kegiatan',
    color: CATEGORY_META.kegiatan.defaultColor,
    description: '',
  });

  // Editable Calendar Text Form
  const [textForm, setTextForm] = useState({
    customInstitution: '',
    customTitle: '',
    customSubtitle: '',
    semester1Label: '',
    semester2Label: '',
    customNotes: '',
  });

  // Generate 12 or 13 consecutive months starting from draft.startYear / draft.startMonth
  const totalMonths = draft.monthCount === 12 ? 12 : 13;
  const academicMonths = useMemo(() => {
    const list: Array<{ year: number; month: number; label: string; hijriSpan: string }> = [];
    for (let i = 0; i < totalMonths; i++) {
      const m0 = draft.startMonth - 1 + i;
      const y = draft.startYear + Math.floor(m0 / 12);
      const m = (m0 % 12) + 1;
      list.push({
        year: y,
        month: m,
        label: `${MONTH_NAMES_ID[m - 1]} ${y}`,
        hijriSpan: hijriMonthSpanLabel(y, m),
      });
    }
    return list;
  }, [draft.startYear, draft.startMonth, totalMonths]);

  const currentMonthInfo = academicMonths[activeMonthIndex] || academicMonths[0];
  const currentCells = useMemo(
    () => buildMonthCells(currentMonthInfo.year, currentMonthInfo.month),
    [currentMonthInfo]
  );

  const monthEvents = useMemo(() => {
    return draft.events
      .filter((ev) => eventTouchesMonth(ev, currentMonthInfo.year, currentMonthInfo.month))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [draft.events, currentMonthInfo]);

  const openAddModal = (isoDate?: string) => {
    setEditingEventId(null);
    setEvForm({
      date: isoDate || `${currentMonthInfo.year}-${pad2(currentMonthInfo.month)}-01`,
      endDate: '',
      dateLabel: '',
      title: '',
      category: 'kegiatan',
      color: CATEGORY_META.kegiatan.defaultColor,
      description: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (ev: AcademicEvent) => {
    setEditingEventId(ev.id);
    setEvForm({
      date: ev.date,
      endDate: ev.endDate || '',
      dateLabel: ev.dateLabel || '',
      title: ev.title,
      category: ev.category,
      color: ev.color,
      description: ev.description || '',
    });
    setModalOpen(true);
  };

  const openTextModal = () => {
    setTextForm({
      customInstitution: draft.customInstitution || settings.kopSurat?.line1 || settings.schoolName,
      customTitle: draft.customTitle || `KALENDER AKADEMIK TAHUN AJARAN ${draft.academicYear}`,
      customSubtitle:
        draft.customSubtitle ||
        `${settings.kopSurat?.line2 || 'Sekretariat Pendidikan Pesantren'} · ${settings.kopSurat?.line3 || settings.location}`,
      semester1Label: draft.semester1Label || 'SEMESTER GANJIL (1)',
      semester2Label: draft.semester2Label || 'SEMESTER GENAP (2)',
      customNotes: draft.customNotes || '',
    });
    setTextModalOpen(true);
  };

  const handleSaveTextForm = (e: React.FormEvent) => {
    e.preventDefault();
    setDraft((prev) => ({
      ...prev,
      customInstitution: textForm.customInstitution.trim() || undefined,
      customTitle: textForm.customTitle.trim() || undefined,
      customSubtitle: textForm.customSubtitle.trim() || undefined,
      semester1Label: textForm.semester1Label.trim() || 'SEMESTER GANJIL (1)',
      semester2Label: textForm.semester2Label.trim() || 'SEMESTER GENAP (2)',
      customNotes: textForm.customNotes.trim() || undefined,
    }));
    setTextModalOpen(false);
    setStatusMsg(null);
  };

  const handleSaveEventForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evForm.title.trim() || !evForm.date) return;

    const cleanEvent: AcademicEvent = {
      id: editingEventId || `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: evForm.date,
      endDate: evForm.endDate?.trim() ? evForm.endDate.trim() : undefined,
      dateLabel: evForm.dateLabel?.trim() ? evForm.dateLabel.trim() : undefined,
      title: evForm.title.trim(),
      category: evForm.category,
      color: evForm.color || CATEGORY_META[evForm.category].defaultColor,
      description: evForm.description?.trim() || undefined,
    };

    setDraft((prev) => ({
      ...prev,
      events: editingEventId
        ? prev.events.map((item) => (item.id === editingEventId ? cleanEvent : item))
        : [...prev.events, cleanEvent].sort((a, b) => a.date.localeCompare(b.date)),
    }));
    setModalOpen(false);
    setStatusMsg(null);
  };

  const handleDeleteEvent = (eventId: string) => {
    setDraft((prev) => ({
      ...prev,
      events: prev.events.filter((e) => e.id !== eventId),
    }));
  };

  const handlePersistCalendar = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      await onSaveCalendar(draft);
      setStatusMsg({
        type: 'success',
        text: 'Kalender Akademik (Miladi & Hijriah) beserta daftar agenda berhasil disimpan.',
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan kalender akademik.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLoadOfficialPreset = () => {
    setDraft({
      ...OFFICIAL_ACADEMIC_CALENDAR,
      paperSize: draft.paperSize || OFFICIAL_ACADEMIC_CALENDAR.paperSize,
      paperOrientation: draft.paperOrientation || OFFICIAL_ACADEMIC_CALENDAR.paperOrientation,
    });
    setActiveMonthIndex(0);
    setEditorViewMode('tabel');
    setStatusMsg({
      type: 'success',
      text: `Jadwal resmi Kalender Akademik 2026/2027 (${OFFICIAL_ACADEMIC_CALENDAR.events.length} agenda, Juli 2026 – Juli 2027) dimuat ke editor. Klik ikon Simpan untuk menyimpan ke server.`,
    });
  };

  const paperSize: CalendarPaperSize = draft.paperSize || 'F4';
  const paperOrientation: CalendarPaperOrientation = draft.paperOrientation || 'landscape';
  const baseDim = PAPER_DIMENSIONS[paperSize];
  const pageWidthMm = paperOrientation === 'landscape' ? baseDim.heightMm : baseDim.widthMm;
  const pageHeightMm = paperOrientation === 'landscape' ? baseDim.widthMm : baseDim.heightMm;

  // Compute screen zoom scale so A1/A2/A3 sheets fit inside viewport cleanly or follow manual Zoom In/Out
  const computeScreenScale = (): number => {
    if (zoomScale !== null) return zoomScale;
    if (typeof window === 'undefined') return 0.75;
    const availPx = Math.max(320, window.innerWidth - 64);
    const sheetPx = pageWidthMm * 3.7795275591; // 96dpi mm -> px
    return Math.min(1, Math.max(0.28, availPx / sheetPx));
  };

  const handleZoomOut = () => {
    const current = computeScreenScale();
    const next = Math.max(0.25, Math.round((current - 0.1) * 20) / 20);
    setZoomScale(next);
  };

  const handleZoomIn = () => {
    const current = computeScreenScale();
    const next = Math.min(2.0, Math.round((current + 0.1) * 20) / 20);
    setZoomScale(next);
  };

  // Group events per month: use starting month for Tabel Agenda so cross-month spans aren't duplicated
  const groupMonthsWithEvents = (
    monthsSlice: typeof academicMonths,
    mode: 'starts' | 'touches' = 'starts'
  ) =>
    monthsSlice.map((m) => ({
      month: m,
      events: draft.events
        .filter((ev) =>
          mode === 'starts'
            ? eventStartsInMonth(ev, m.year, m.month)
            : eventTouchesMonth(ev, m.year, m.month)
        )
        .sort((a, b) => a.date.localeCompare(b.date)),
    }));

  const displayInstitution =
    draft.customInstitution?.trim() || settings.kopSurat?.line1 || settings.schoolName;
  const displayTitle =
    draft.customTitle?.trim() || `KALENDER AKADEMIK TAHUN AJARAN ${draft.academicYear}`;
  const displaySubtitle =
    draft.customSubtitle?.trim() ||
    `${settings.kopSurat?.line2 || 'Sekretariat Pendidikan Pesantren'} · ${settings.kopSurat?.line3 || settings.location}`;
  const displaySem1Label = draft.semester1Label?.trim() || 'SEMESTER GANJIL (1)';
  const displaySem2Label = draft.semester2Label?.trim() || 'SEMESTER GENAP (2)';
  const displayNotes = draft.customNotes?.trim() || '';

  const renderPrintOptionsModal = () => {
    if (!printOptionsOpen) return null;
    return (
      <div
        className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="print-options-modal-title"
      >
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 id="print-options-modal-title" className="text-base font-bold text-slate-900">
              Pilihan Cetak Kalender Akademik
            </h2>
            <button
              type="button"
              onClick={() => setPrintOptionsOpen(false)}
              aria-label="Tutup pilihan cetak"
              title="Tutup"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="space-y-3.5">
            <div className="min-w-0">
              <label htmlFor="popup-cal-template" className="block text-xs font-semibold text-slate-700">
                Template Cetak Kalender
              </label>
              <select
                id="popup-cal-template"
                value={draft.template}
                onChange={(e) =>
                  setDraft({ ...draft, template: e.target.value as CalendarTemplateStyle })
                }
                className="mt-1 min-h-[44px] w-full min-w-0 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="tabel">Tabel Agenda Resmi (Ganjil &amp; Genap — Hijau Emas)</option>
                <option value="ugm">Poster Resmi Pesantren (Per Semester &amp; Bulan)</option>
                <option value="modern">Modern Pesantren (Per Semester &amp; Bulan)</option>
                <option value="klasik">Klasik Resmi Pondok</option>
                <option value="poster">Poster Tahunan Ringkas</option>
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor="popup-cal-paper" className="block text-xs font-semibold text-slate-700">
                Ukuran Kertas
              </label>
              <select
                id="popup-cal-paper"
                value={paperSize}
                onChange={(e) =>
                  setDraft({ ...draft, paperSize: e.target.value as CalendarPaperSize })
                }
                className="mt-1 min-h-[44px] w-full min-w-0 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {Object.entries(PAPER_DIMENSIONS).map(([key, info]) => (
                  <option key={key} value={key}>
                    {info.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor="popup-cal-orient" className="block text-xs font-semibold text-slate-700">
                Orientasi Kertas
              </label>
              <select
                id="popup-cal-orient"
                value={paperOrientation}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    paperOrientation: e.target.value as CalendarPaperOrientation,
                  })
                }
                className="mt-1 min-h-[44px] w-full min-w-0 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="portrait">Portrait (Tegak)</option>
                <option value="landscape">Landscape (Mendatar)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setPrintOptionsOpen(false)}
              className="min-h-[44px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => {
                setPrintOptionsOpen(false);
                setZoomScale(null);
                setPrintMode(true);
              }}
              aria-label={printMode ? 'Terapkan Pilihan Cetak' : 'Tampilkan Pratinjau Cetak'}
              title={printMode ? 'Terapkan Pilihan' : 'Tampilkan Pratinjau'}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-[#064e3b] px-4 py-2 text-sm font-semibold text-white hover:bg-[#065f46]"
            >
              <Printer className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Printable Full-Year Calendar Preview Mode (Supports F4, A4, A3, A2, A1)
  if (printMode) {
    const tpl = draft.template;
    const isClassic = tpl === 'klasik';
    const isPoster = tpl === 'poster';
    const isUgm = tpl === 'ugm';
    const isTabel = tpl === 'tabel';

    const sem1Months = academicMonths.slice(0, 6);
    const sem2Months = academicMonths.slice(6);
    const sem1Grouped = groupMonthsWithEvents(sem1Months, isTabel ? 'starts' : 'touches');
    const sem2Grouped = groupMonthsWithEvents(sem2Months, isTabel ? 'starts' : 'touches');

    const screenScale = computeScreenScale();
    const sheetPaddingMm = paperSize === 'A1' || paperSize === 'A2' ? 14 : 10;
    const isLargePoster =
      paperSize === 'A1' ||
      paperSize === 'A2' ||
      (paperSize === 'A3' && paperOrientation === 'landscape') ||
      (isUgm && paperOrientation === 'landscape');

    const renderMonthMiniCard = (
      mInfo: (typeof academicMonths)[number],
      variant: 'default' | 'ugm' = 'default'
    ) => {
      const cells = buildMonthCells(mInfo.year, mInfo.month);
      const headerBg =
        variant === 'ugm'
          ? 'bg-[#064e3b] text-white border-b-2 border-[#d4a017]'
          : isClassic
            ? 'border-b border-black bg-emerald-50 text-black'
            : 'bg-[#064e3b] text-white border-b border-[#d4a017]';

      return (
        <div
          key={`${mInfo.year}-${mInfo.month}`}
          className={`border ${
            isClassic
              ? 'border-black bg-white'
              : variant === 'ugm'
                ? 'border-[#064e3b]/35 rounded overflow-hidden bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
                : 'border-[#064e3b]/30 rounded-md overflow-hidden bg-white'
          }`}
        >
          <div className={`px-2 py-1 flex items-center justify-between text-[8.5pt] font-bold ${headerBg}`}>
            <span>{mInfo.label}</span>
            <span className="text-[7pt] font-normal text-[#f5d061]">{mInfo.hijriSpan}</span>
          </div>
          <table className="w-full border-collapse text-center">
            <thead>
              <tr
                className={`border-b border-slate-300 text-[7pt] font-semibold ${
                  variant === 'ugm' ? 'bg-[#ecfdf5]' : 'bg-emerald-50/70'
                }`}
              >
                {DAY_HEADERS.map((d, di) => (
                  <th
                    key={d}
                    className={`py-0.5 ${
                      di === 0 ? 'text-red-700' : di === 5 ? 'text-[#064e3b]' : 'text-slate-700'
                    }`}
                  >
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: Math.ceil(cells.length / 7) }).map((_, weekIdx) => (
                <tr key={weekIdx} className="border-b border-slate-100 last:border-b-0">
                  {cells.slice(weekIdx * 7, weekIdx * 7 + 7).map((cell, di) => {
                    if (!cell.day || !cell.iso) {
                      return (
                        <td
                          key={di}
                          className="h-[28px] p-0.5 align-top border-r border-slate-100 last:border-r-0"
                        />
                      );
                    }
                    const h = toHijriParts(cell.iso);
                    const dayEvents = draft.events.filter((ev) => eventCoversDate(ev, cell.iso!));
                    const primaryEv = dayEvents[0];
                    return (
                      <td
                        key={cell.iso}
                        style={primaryEv ? { backgroundColor: `${primaryEv.color}20` } : undefined}
                        className="h-[28px] p-0.5 align-top border-r border-slate-100 last:border-r-0"
                      >
                        <div className="flex items-start justify-between px-0.5 leading-none">
                          <span
                            className={`text-[7.5pt] font-bold tabular-nums ${
                              di === 0 ? 'text-red-700' : 'text-slate-900'
                            }`}
                          >
                            {cell.day}
                          </span>
                          <span className="text-[5.5pt] text-slate-500 tabular-nums">{h.day}</span>
                        </div>
                        <div className="mt-0.5 flex h-1.5 items-center justify-center gap-0.5">
                          {dayEvents.slice(0, 3).map((ev) => (
                            <span
                              key={ev.id}
                              style={{ backgroundColor: ev.color }}
                              className="inline-block h-1 w-2.5 rounded-full"
                            />
                          ))}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    };

    const renderKopHeader = () => (
      <div className="flex items-center justify-center gap-4 border-b-4 border-double border-[#064e3b] pb-2 mb-3 text-center">
        {settings.kopSurat?.showLogo && (
          <EmblemLogo src={settings.kopLogoUrl} className="w-11 h-11 shrink-0" />
        )}
        <div>
          <div className="font-bold text-[12pt] uppercase tracking-wide text-[#064e3b]">
            {displayInstitution}
          </div>
          <div className="font-bold text-[11pt] uppercase mt-0.5 text-slate-900">
            {displayTitle}
          </div>
          <div className="text-[8.5pt] text-slate-700">{displaySubtitle}</div>
        </div>
      </div>
    );

    const renderMonthAgendaBlock = (
      grouped: ReturnType<typeof groupMonthsWithEvents>,
      variant: 'default' | 'ugm' = 'default'
    ) => (
      <div
        className={`grid gap-2.5 ${
          variant === 'ugm' ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'
        }`}
      >
        {grouped.map(({ month, events }) => (
          <div
            key={`ag-${month.year}-${month.month}`}
            className={`rounded border p-2 ${
              variant === 'ugm'
                ? 'border-[#064e3b]/30 bg-white'
                : isClassic
                  ? 'border-black bg-white'
                  : 'border-[#064e3b]/25 bg-white'
            }`}
          >
            <div
              className={`flex items-center justify-between border-b pb-1 mb-1.5 text-[8pt] font-bold ${
                variant === 'ugm'
                  ? 'border-[#d4a017] text-[#064e3b]'
                  : 'border-[#d4a017] text-[#064e3b]'
              }`}
            >
              <span>{month.label}</span>
              <span className="text-[6.5pt] font-normal text-slate-500">{month.hijriSpan}</span>
            </div>
            {events.length === 0 ? (
              <div className="text-[7pt] italic text-slate-400">Tidak ada agenda khusus</div>
            ) : (
              <ul className="space-y-1 text-[7.5pt]">
                {events.map((ev) => (
                  <li key={`${month.month}-${ev.id}`} className="flex items-start gap-1.5 leading-snug">
                    <span
                      style={{ backgroundColor: ev.color }}
                      className="mt-1 inline-block h-2 w-2 rounded-full shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="font-bold tabular-nums text-slate-900">
                        {formatShortDateRangeId(ev.date, ev.endDate)}:
                      </span>{' '}
                      <span className="text-slate-800">{ev.title}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    );

    const renderUgmBanner = () => (
      <div className="rounded-md overflow-hidden border border-[#064e3b] mb-3 bg-white">
        <div className="bg-[#064e3b] text-white px-5 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {settings.kopSurat?.showLogo && (
              <div className="bg-white rounded-full p-1 shrink-0 border-2 border-[#d4a017]">
                <EmblemLogo src={settings.kopLogoUrl} className="w-11 h-11" />
              </div>
            )}
            <div>
              <div className="text-[9pt] font-semibold uppercase tracking-widest text-[#f5d061]">
                {displayInstitution}
              </div>
              <h1 className="text-[14pt] font-extrabold tracking-tight uppercase leading-tight text-white">
                {displayTitle}
              </h1>
              <div className="text-[8pt] text-emerald-100 mt-0.5">{displaySubtitle}</div>
            </div>
          </div>
          <div className="text-right shrink-0 border-l border-[#d4a017]/50 pl-4">
            <div className="text-[7.5pt] uppercase tracking-wider text-[#f5d061] font-semibold">
              Sistem Kalender Ganda
            </div>
            <div className="text-[10pt] font-bold text-white">Masehi &amp; Hijriah</div>
            <div className="text-[7.5pt] text-emerald-100 tabular-nums">
              Ukuran Cetak: {paperSize} ({paperOrientation === 'landscape' ? 'Landscape' : 'Portrait'})
            </div>
          </div>
        </div>
        <div className="h-1.5 bg-[#d4a017]" />
      </div>
    );

    const renderUgmSemesterSection = (
      title: string,
      subtitle: string,
      monthsSlice: typeof academicMonths,
      grouped: ReturnType<typeof groupMonthsWithEvents>
    ) => (
      <section className="rounded-md border border-[#064e3b]/35 bg-white overflow-hidden">
        <div className="bg-[#065f46] text-white px-3.5 py-1.5 flex items-center justify-between border-b-2 border-[#d4a017]">
          <span className="text-[10pt] font-bold uppercase tracking-wide">{title}</span>
          <span className="text-[8pt] text-[#f5d061] font-semibold">{subtitle}</span>
        </div>
        <div
          className={`p-2.5 grid gap-3 ${
            paperOrientation === 'landscape' || paperSize === 'A1' || paperSize === 'A2'
              ? 'grid-cols-12 items-start'
              : 'grid-cols-1'
          }`}
        >
          <div
            className={
              paperOrientation === 'landscape' || paperSize === 'A1' || paperSize === 'A2'
                ? 'col-span-7 grid grid-cols-3 gap-2'
                : 'grid grid-cols-3 gap-2'
            }
          >
            {monthsSlice.map((m) => renderMonthMiniCard(m, 'ugm'))}
          </div>
          <div
            className={
              paperOrientation === 'landscape' || paperSize === 'A1' || paperSize === 'A2'
                ? 'col-span-5 space-y-1.5'
                : 'space-y-1.5'
            }
          >
            <div className="text-[8.5pt] font-bold uppercase tracking-wide text-[#064e3b] border-b border-[#d4a017] pb-0.5">
              Agenda Kegiatan Per Bulan
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {grouped.map(({ month, events }) => (
                <div
                  key={`ugm-ag-${month.year}-${month.month}`}
                  className="rounded border border-[#064e3b]/20 bg-white p-1.5"
                >
                  <div className="flex items-center justify-between border-b border-[#d4a017]/70 pb-0.5 mb-1">
                    <span className="text-[7.5pt] font-bold text-[#064e3b]">{month.label}</span>
                    <span className="text-[6pt] text-slate-500">{month.hijriSpan}</span>
                  </div>
                  {events.length === 0 ? (
                    <div className="text-[6.5pt] italic text-slate-400">—</div>
                  ) : (
                    <ul className="space-y-0.5 text-[7pt]">
                      {events.map((ev) => (
                        <li
                          key={`ugm-ev-${month.month}-${ev.id}`}
                          className="flex items-start gap-1 leading-tight"
                        >
                          <span
                            style={{ backgroundColor: ev.color }}
                            className="mt-1 inline-block h-1.5 w-1.5 rounded-full shrink-0"
                          />
                          <span className="text-slate-800">
                            <strong className="tabular-nums text-slate-950">
                              {formatShortDateRangeId(ev.date, ev.endDate)}
                            </strong>{' '}
                            {ev.title}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    );

    const renderTabelSemesterRows = (
      semLabel: string,
      grouped: ReturnType<typeof groupMonthsWithEvents>,
      variant: 'sem1' | 'sem2'
    ) => {
      const totalSemRows = grouped.reduce(
        (sum, grp) => sum + 1 + Math.max(1, grp.events.length),
        0
      );
      const stripClass =
        variant === 'sem1'
          ? 'bg-[#064e3b] text-[#f5d061]'
          : 'bg-[#fef3c7] text-[#064e3b]';

      return grouped.map((grp, monthIdx) => {
        const rows = grp.events;
        return (
          <React.Fragment key={`tbl-m-${variant}-${grp.month.year}-${grp.month.month}`}>
            <tr className="bg-[#ecfdf5]">
              {monthIdx === 0 && (
                <td
                  rowSpan={totalSemRows}
                  className={`border border-[#064e3b] w-7 p-0 text-center align-middle ${stripClass}`}
                >
                  <div
                    style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                    className="mx-auto py-2 font-extrabold tracking-widest uppercase text-[8pt] whitespace-nowrap"
                  >
                    {semLabel}
                  </div>
                </td>
              )}
              <td
                colSpan={4}
                className="border border-[#064e3b]/60 px-2.5 py-1 text-center font-bold text-[#064e3b] text-[8.5pt]"
              >
                <span>{grp.month.label}</span>
                <span className="ml-2 font-normal text-[7pt] text-[#065f46]/80">
                  ({grp.month.hijriSpan})
                </span>
              </td>
            </tr>
            {rows.length === 0 ? (
              <tr className="bg-white h-[22px]">
                <td className="border border-[#064e3b]/35 px-1.5 py-0.5 text-center tabular-nums text-slate-400">
                  —
                </td>
                <td className="border border-[#064e3b]/35 px-2 py-0.5 text-center text-slate-400">
                  —
                </td>
                <td className="border border-[#064e3b]/35 px-2.5 py-0.5 italic text-slate-400">
                  Tidak ada agenda khusus
                </td>
                <td className="border border-[#064e3b]/35 px-2.5 py-0.5" />
              </tr>
            ) : (
              rows.map((ev, evIdx) => {
                const textColor = getContrastTextColor(ev.color);
                return (
                  <tr key={`tbl-ev-${grp.month.month}-${ev.id}`} className="bg-white h-[22px]">
                    <td className="border border-[#064e3b]/35 px-1.5 py-0.5 text-center tabular-nums text-slate-900">
                      {evIdx + 1}
                    </td>
                    <td
                      style={{ backgroundColor: ev.color, color: textColor }}
                      className="border border-[#064e3b]/50 px-2 py-0.5 text-center font-bold tabular-nums"
                    >
                      {formatTableDateLabel(ev)}
                    </td>
                    <td className="border border-[#064e3b]/35 px-2.5 py-0.5 font-medium text-slate-900">
                      {ev.title}
                    </td>
                    <td className="border border-[#064e3b]/35 px-2.5 py-0.5 text-slate-700">
                      {ev.description || ''}
                    </td>
                  </tr>
                );
              })
            )}
          </React.Fragment>
        );
      });
    };

    const renderTabelTemplate = () => (
      <article style={sheetStyle} className="cal-print-sheet font-sans">
        {renderUgmBanner()}

        <table className="w-full border-collapse border border-[#064e3b] text-[8pt] bg-white">
          <thead>
            <tr className="bg-[#064e3b] text-[#f5d061] border-b-2 border-[#d4a017]">
              <th className="border border-[#064e3b] w-7 py-1.5" aria-label="Semester" />
              <th className="border border-[#064e3b] w-9 px-1.5 py-1.5 text-center font-bold uppercase">
                NO.
              </th>
              <th className="border border-[#064e3b] w-28 px-2 py-1.5 text-center font-bold uppercase">
                TANGGAL
              </th>
              <th className="border border-[#064e3b] px-2.5 py-1.5 text-center font-bold uppercase">
                KEGIATAN
              </th>
              <th className="border border-[#064e3b] w-[26%] px-2.5 py-1.5 text-center font-bold uppercase">
                KETERANGAN
              </th>
            </tr>
          </thead>
          <tbody>
            {renderTabelSemesterRows(displaySem1Label, sem1Grouped, 'sem1')}
            {renderTabelSemesterRows(displaySem2Label, sem2Grouped, 'sem2')}
          </tbody>
        </table>

        {renderFooterLegendAndSign()}
      </article>
    );

    const renderFooterLegendAndSign = () => (
      <div className="mt-3 border-t border-[#d4a017] pt-2.5 space-y-2 text-[7.5pt]">
        {displayNotes && (
          <div className="rounded border border-[#064e3b]/25 bg-[#ecfdf5]/50 px-3 py-1.5 text-[#064e3b]">
            <span className="font-bold uppercase mr-1.5">Catatan:</span>
            <span className="whitespace-pre-line">{displayNotes}</span>
          </div>
        )}
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-bold text-[#064e3b] uppercase">Keterangan Warna:</span>
            {Object.entries(CATEGORY_META).map(([k, meta]) => (
              <span key={k} className="inline-flex items-center gap-1 font-medium text-slate-800">
                <span
                  style={{ backgroundColor: meta.defaultColor }}
                  className="inline-block h-2.5 w-2.5 rounded-full"
                />
                {meta.label}
              </span>
            ))}
          </div>
          <div className="text-center min-w-[55mm] shrink-0">
            <p>{settings.location}, .........................</p>
            <p>{settings.headmasterTitle}</p>
            <div className="h-9" />
            <p className="font-bold underline underline-offset-4 text-[#064e3b]">
              {settings.headmasterName}
            </p>
          </div>
        </div>
      </div>
    );

    const sheetStyle: React.CSSProperties = {
      width: `${pageWidthMm}mm`,
      minHeight: `${pageHeightMm}mm`,
      padding: `${sheetPaddingMm}mm`,
      margin: '0 auto 24px auto',
      background: '#ffffff',
      color: '#000000',
      boxSizing: 'border-box',
      boxShadow: '0 4px 24px rgba(15, 23, 42, 0.1)',
      border: '1px solid #cbd5e1',
      WebkitPrintColorAdjust: 'exact',
      printColorAdjust: 'exact',
    };

    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-200 print:static print:bg-white">
        {/* Dynamic exact paper size CSS for window.print() */}
        <style>{`
          @media print {
            @page {
              size: ${pageWidthMm}mm ${pageHeightMm}mm;
              margin: 8mm;
            }
            .cal-zoom-outer {
              width: auto !important;
            }
            .cal-zoom-stage {
              transform: none !important;
              width: auto !important;
            }
            .cal-print-sheet {
              width: 100% !important;
              min-height: calc(${pageHeightMm}mm - 16mm) !important;
              padding: 0 !important;
              margin: 0 !important;
              border: none !important;
              box-shadow: none !important;
              page-break-after: always;
              break-after: page;
            }
            .cal-print-sheet:last-child {
              page-break-after: auto;
              break-after: auto;
            }
          }
        `}</style>

        <div className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white px-3 sm:px-4 py-2 shadow-sm">
          <div className="mx-auto max-w-7xl flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPrintMode(false)}
                aria-label="Kembali ke Editor Kalender"
                title="Kembali ke Editor Kalender"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setPrintOptionsOpen(true)}
                aria-label={`Ubah pilihan cetak kalender (${paperSize} ${paperOrientation})`}
                title={`Pilihan Cetak (${paperSize} · ${paperOrientation === 'landscape' ? 'Landscape' : 'Portrait'})`}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[#064e3b] hover:bg-slate-100"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setZoomScale(null)}
                  aria-label="Paskan zoom ke layar"
                  title="Pas Layar"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-md text-[#064e3b] hover:bg-white"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleZoomOut}
                  disabled={screenScale <= 0.25}
                  aria-label="Perkecil pratinjau (Zoom Out)"
                  title="Zoom Out"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-md text-slate-700 hover:bg-white disabled:opacity-40"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="min-w-[46px] text-center text-xs font-semibold tabular-nums text-slate-800">
                  {Math.round(screenScale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  disabled={screenScale >= 2.0}
                  aria-label="Perbesar pratinjau (Zoom In)"
                  title="Zoom In"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-md text-slate-700 hover:bg-white disabled:opacity-40"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => window.print()}
                aria-label={`Cetak Kalender (${paperSize})`}
                title={`Cetak Kalender (${paperSize})`}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-[#064e3b] text-white hover:bg-[#065f46]"
              >
                <Printer className="h-4 w-4" />
              </button>

              <HelpTooltipIcon
                title="Pratinjau Cetak Kalender"
                description="Pratinjau dokumen kalender akademik sesuai ukuran kertas (A1–A4 / F4) dan orientasi yang dipilih."
                iconLegend={[
                  { label: 'Panah Kiri', desc: 'Kembali ke editor kalender.' },
                  { label: 'Pengaturan', desc: 'Ubah template, ukuran kertas, atau orientasi.' },
                  { label: 'Pas Layar', desc: 'Sesuaikan ukuran pratinjau agar pas dengan lebar layar.' },
                  { label: 'Zoom Out / In', desc: 'Perkecil atau perbesar pratinjau halaman.' },
                  { label: 'Printer', desc: 'Cetak atau simpan PDF kalender akademik.' },
                ]}
              />
            </div>
          </div>
        </div>

        <div className="print-container py-6 px-4 overflow-auto">
          <div
            className="cal-zoom-outer mx-auto"
            style={{
              width: `${pageWidthMm * screenScale}mm`,
            }}
          >
            <div
              className="cal-zoom-stage origin-top-left"
              style={{
                transform: screenScale !== 1 ? `scale(${screenScale})` : undefined,
                width: `${pageWidthMm}mm`,
              }}
            >
            {isTabel ? (
              renderTabelTemplate()
            ) : isUgm ? (
              isLargePoster ? (
                <article style={sheetStyle} className="cal-print-sheet font-sans">
                  {renderUgmBanner()}
                  <div className="space-y-3">
                    {renderUgmSemesterSection(
                      displaySem1Label,
                      `${sem1Months[0].label} – ${sem1Months[sem1Months.length - 1].label}`,
                      sem1Months,
                      sem1Grouped
                    )}
                    {renderUgmSemesterSection(
                      displaySem2Label,
                      `${sem2Months[0].label} – ${sem2Months[sem2Months.length - 1].label}`,
                      sem2Months,
                      sem2Grouped
                    )}
                  </div>
                  {renderFooterLegendAndSign()}
                </article>
              ) : (
                <>
                  <article style={sheetStyle} className="cal-print-sheet font-sans">
                    {renderUgmBanner()}
                    {renderUgmSemesterSection(
                      displaySem1Label,
                      `${sem1Months[0].label} – ${sem1Months[sem1Months.length - 1].label}`,
                      sem1Months,
                      sem1Grouped
                    )}
                    {renderFooterLegendAndSign()}
                  </article>
                  <article style={sheetStyle} className="cal-print-sheet font-sans">
                    {renderUgmBanner()}
                    {renderUgmSemesterSection(
                      displaySem2Label,
                      `${sem2Months[0].label} – ${sem2Months[sem2Months.length - 1].label}`,
                      sem2Months,
                      sem2Grouped
                    )}
                    {renderFooterLegendAndSign()}
                  </article>
                </>
              )
            ) : isPoster ? (
              <article style={sheetStyle} className="cal-print-sheet font-sans">
                {renderKopHeader()}
                <div className="grid grid-cols-4 gap-2">
                  {academicMonths.map((m) => renderMonthMiniCard(m))}
                </div>
                <div className="mt-3 space-y-2.5 border-t border-[#d4a017] pt-2.5">
                  <div>
                    <div className="text-[8.5pt] font-bold uppercase text-[#064e3b] mb-1">
                      Agenda {displaySem1Label} — Per Bulan
                    </div>
                    {renderMonthAgendaBlock(sem1Grouped)}
                  </div>
                  <div>
                    <div className="text-[8.5pt] font-bold uppercase text-[#064e3b] mb-1">
                      Agenda {displaySem2Label} — Per Bulan
                    </div>
                    {renderMonthAgendaBlock(sem2Grouped)}
                  </div>
                </div>
                {renderFooterLegendAndSign()}
              </article>
            ) : (
              <>
                <article style={sheetStyle} className="cal-print-sheet font-sans">
                  {renderKopHeader()}
                  <div className="grid grid-cols-3 gap-2.5">
                    {sem1Months.map((m) => renderMonthMiniCard(m))}
                  </div>
                  <div className="mt-4 border-t border-[#d4a017] pt-3">
                    <div className="text-[9.5pt] font-bold mb-2 uppercase text-[#064e3b]">
                      Agenda Pendidikan {displaySem1Label} ({sem1Months[0].label} –{' '}
                      {sem1Months[sem1Months.length - 1].label})
                    </div>
                    {renderMonthAgendaBlock(sem1Grouped)}
                  </div>
                </article>

                <article style={sheetStyle} className="cal-print-sheet font-sans">
                  {renderKopHeader()}
                  <div className="grid grid-cols-3 gap-2.5">
                    {sem2Months.map((m) => renderMonthMiniCard(m))}
                  </div>
                  <div className="mt-4 border-t border-[#d4a017] pt-3">
                    <div className="text-[9.5pt] font-bold mb-2 uppercase text-[#064e3b]">
                      Agenda Pendidikan {displaySem2Label} ({sem2Months[0].label} –{' '}
                      {sem2Months[sem2Months.length - 1].label})
                    </div>
                    {renderMonthAgendaBlock(sem2Grouped)}
                  </div>
                  {renderFooterLegendAndSign()}
                </article>
              </>
            )}
            </div>
          </div>
        </div>
        {renderPrintOptionsModal()}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-slate-900">
            Kalender Akademik (Miladi &amp; Hijriah)
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Kelola agenda ujian, libur, dan kegiatan semester dalam tampilan kalender atau tabel hijau-emas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleLoadOfficialPreset}
            aria-label="Muat Jadwal Resmi 2026/2027"
            title="Muat Jadwal Resmi 2026/2027 (Juli 2026 – Juli 2027)"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => openAddModal()}
            aria-label="Tambah Agenda Kalender"
            title="Tambah Agenda"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={openTextModal}
            aria-label="Edit Tulisan Kalender Akademik"
            title="Edit Tulisan Kalender"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100"
          >
            <Type className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setPrintOptionsOpen(true)}
            aria-label={`Pratinjau & Cetak Kalender (${paperSize})`}
            title={`Pratinjau & Cetak (${paperSize})`}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-[#064e3b] bg-emerald-50 text-[#064e3b] hover:bg-emerald-100"
          >
            <Printer className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handlePersistCalendar}
            disabled={saving}
            aria-label="Simpan Kalender Akademik"
            title={saving ? 'Menyimpan...' : 'Simpan Kalender'}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-[#064e3b] text-white hover:bg-[#065f46] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
          </button>
          <HelpTooltipIcon
            title="Kalender Akademik Pesantren"
            description="Mengelola jadwal akademik tahunan (12 atau 13 bulan) dalam tampilan grid Miladi/Hijriah maupun tabel Semester Ganjil & Genap."
            iconLegend={[
              { label: 'Putar Ulang', desc: 'Muat jadwal resmi 2026/2027 (Juli 2026 – Juli 2027).' },
              { label: 'Tambah (+)', desc: 'Tambahkan agenda kegiatan atau libur baru.' },
              { label: 'Huruf (T)', desc: 'Sunting judul kop, label semester, dan catatan kaki.' },
              { label: 'Printer', desc: 'Pilih ukuran kertas (A1–A4 / F4) dan buka pratinjau cetak.' },
              { label: 'Simpan', desc: 'Simpan seluruh perubahan kalender ke database.' },
            ]}
          />
        </div>
      </div>

      {statusMsg && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            statusMsg.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Cycle, Template & Paper Size Config */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7 gap-3.5">
        <div className="min-w-0">
          <label htmlFor="cal-ay" className="block text-xs font-medium text-slate-600">
            Label Tahun Ajaran
          </label>
          <input
            id="cal-ay"
            type="text"
            value={draft.academicYear}
            onChange={(e) => setDraft({ ...draft, academicYear: e.target.value })}
            className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="cal-start-month" className="block text-xs font-medium text-slate-600">
            Bulan Awal
          </label>
          <select
            id="cal-start-month"
            value={draft.startMonth}
            onChange={(e) => setDraft({ ...draft, startMonth: Number(e.target.value) })}
            className="mt-1 min-h-[44px] w-full min-w-0 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {MONTH_NAMES_ID.map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="cal-month-count" className="block text-xs font-medium text-slate-600">
            Durasi Bulan
          </label>
          <select
            id="cal-month-count"
            value={totalMonths}
            onChange={(e) => setDraft({ ...draft, monthCount: Number(e.target.value) })}
            className="mt-1 min-h-[44px] w-full min-w-0 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value={13}>13 Bulan (Jul–Jul)</option>
            <option value={12}>12 Bulan (Jul–Jun)</option>
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="cal-start-year" className="block text-xs font-medium text-slate-600">
            Tahun Mulai (Masehi)
          </label>
          <NumericInput
            id="cal-start-year"
            min={2020}
            max={2040}
            emptyFallback={2026}
            value={draft.startYear}
            onChangeValue={(val) => setDraft({ ...draft, startYear: val ?? 2026 })}
            className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="cal-template" className="block text-xs font-medium text-slate-600">
            Template Cetak
          </label>
          <select
            id="cal-template"
            value={draft.template}
            onChange={(e) =>
              setDraft({ ...draft, template: e.target.value as CalendarTemplateStyle })
            }
            className="mt-1 min-h-[44px] w-full min-w-0 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="tabel">Tabel Agenda Resmi (Ganjil &amp; Genap — Hijau Emas)</option>
            <option value="ugm">Poster Resmi Pesantren (Per Semester &amp; Bulan)</option>
            <option value="modern">Modern Pesantren (Per Semester &amp; Bulan)</option>
            <option value="klasik">Klasik Resmi Pondok</option>
            <option value="poster">Poster Tahunan Ringkas</option>
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="cal-paper-size" className="block text-xs font-medium text-slate-600">
            Ukuran Kertas
          </label>
          <select
            id="cal-paper-size"
            value={paperSize}
            onChange={(e) =>
              setDraft({ ...draft, paperSize: e.target.value as CalendarPaperSize })
            }
            className="mt-1 min-h-[44px] w-full min-w-0 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {Object.entries(PAPER_DIMENSIONS).map(([key, info]) => (
              <option key={key} value={key}>
                {info.label}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="cal-orientation" className="block text-xs font-medium text-slate-600">
            Orientasi Cetak
          </label>
          <select
            id="cal-orientation"
            value={paperOrientation}
            onChange={(e) =>
              setDraft({ ...draft, paperOrientation: e.target.value as CalendarPaperOrientation })
            }
            className="mt-1 min-h-[44px] w-full min-w-0 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </div>
      </div>

      {/* View Mode Switcher: Grid Bulanan vs Tabel Agenda (Ganjil & Genap) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#064e3b]/20 bg-white p-1">
          <button
            type="button"
            onClick={() => setEditorViewMode('grid')}
            className={`min-h-[44px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              editorViewMode === 'grid'
                ? 'bg-[#064e3b] text-[#f5d061]'
                : 'text-slate-700 hover:bg-emerald-50'
            }`}
          >
            Grid Bulanan
          </button>
          <button
            type="button"
            onClick={() => setEditorViewMode('tabel')}
            className={`min-h-[44px] rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              editorViewMode === 'tabel'
                ? 'bg-[#064e3b] text-[#f5d061]'
                : 'text-slate-700 hover:bg-emerald-50'
            }`}
          >
            Tabel Agenda (Ganjil &amp; Genap)
          </button>
        </div>
        <div className="text-xs text-slate-600 font-medium">
          Judul aktif: <span className="font-bold text-[#064e3b]">{displayTitle}</span>
        </div>
      </div>

      {editorViewMode === 'tabel' ? (
        <div className="rounded-xl border border-[#064e3b]/30 bg-white overflow-hidden shadow-sm">
          <div className="bg-[#064e3b] text-white px-4 py-3 border-b-2 border-[#d4a017] flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#f5d061]">
                {displayInstitution}
              </div>
              <div className="text-sm font-bold">{displayTitle}</div>
            </div>
            <span className="text-xs text-emerald-100">{displaySubtitle}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-xs">
              <thead>
                <tr className="bg-[#065f46] text-[#f5d061] border-b border-[#d4a017]">
                  <th className="w-8 border-r border-[#064e3b] py-2.5 text-center" aria-label="Semester" />
                  <th className="w-12 border-r border-[#064e3b] px-2 py-2.5 text-center font-bold">
                    NO.
                  </th>
                  <th className="w-36 border-r border-[#064e3b] px-3 py-2.5 text-center font-bold">
                    TANGGAL
                  </th>
                  <th className="border-r border-[#064e3b] px-3 py-2.5 text-left font-bold">
                    KEGIATAN
                  </th>
                  <th className="w-[26%] border-r border-[#064e3b] px-3 py-2.5 text-left font-bold">
                    KETERANGAN
                  </th>
                  <th className="w-24 px-2 py-2.5 text-center font-bold">AKSI</th>
                </tr>
              </thead>
              <tbody>
                {[
                  {
                    label: displaySem1Label,
                    months: groupMonthsWithEvents(academicMonths.slice(0, 6), 'starts'),
                    stripCls: 'bg-[#064e3b] text-[#f5d061]',
                  },
                  {
                    label: displaySem2Label,
                    months: groupMonthsWithEvents(academicMonths.slice(6), 'starts'),
                    stripCls: 'bg-[#fef3c7] text-[#064e3b]',
                  },
                ].map((semBlock, semIdx) => {
                  const totalRows = semBlock.months.reduce(
                    (sum, grp) => sum + 1 + Math.max(1, grp.events.length),
                    0
                  );
                  return semBlock.months.map((grp, monthIdx) => (
                    <React.Fragment key={`ed-tbl-${semIdx}-${grp.month.year}-${grp.month.month}`}>
                      <tr className="bg-[#ecfdf5] border-y border-[#064e3b]/25">
                        {monthIdx === 0 && (
                          <td
                            rowSpan={totalRows}
                            className={`w-8 border-r border-[#064e3b]/40 p-0 text-center align-middle ${semBlock.stripCls}`}
                          >
                            <div
                              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                              className="mx-auto py-3 font-extrabold tracking-widest uppercase text-xs whitespace-nowrap"
                            >
                              {semBlock.label}
                            </div>
                          </td>
                        )}
                        <td colSpan={4} className="px-3 py-2 font-bold text-[#064e3b]">
                          <span>{grp.month.label}</span>
                          <span className="ml-2 text-[11px] font-normal text-emerald-800/80">
                            ({grp.month.hijriSpan})
                          </span>
                        </td>
                        <td className="px-2 py-1 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              openAddModal(`${grp.month.year}-${pad2(grp.month.month)}-01`)
                            }
                            aria-label={`Tambah agenda di ${grp.month.label}`}
                            title={`Tambah agenda di ${grp.month.label}`}
                            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-[#064e3b]/30 bg-white text-[#064e3b] hover:bg-emerald-100"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                      {grp.events.length === 0 ? (
                        <tr className="border-b border-slate-100 bg-white">
                          <td className="px-2 py-2 text-center text-slate-400">—</td>
                          <td className="px-3 py-2 text-center text-slate-400">—</td>
                          <td colSpan={2} className="px-3 py-2 italic text-slate-400">
                            Belum ada agenda di bulan {grp.month.label}
                          </td>
                          <td className="px-2 py-2" />
                        </tr>
                      ) : (
                        grp.events.map((ev, evIdx) => {
                          const textColor = getContrastTextColor(ev.color);
                          return (
                            <tr
                              key={`ed-ev-${grp.month.month}-${ev.id}`}
                              className="border-b border-slate-100 bg-white hover:bg-slate-50/70"
                            >
                              <td className="px-2 py-1.5 text-center font-medium tabular-nums text-slate-700 border-r border-slate-100">
                                {evIdx + 1}
                              </td>
                              <td
                                style={{ backgroundColor: ev.color, color: textColor }}
                                className="px-2.5 py-1.5 text-center font-bold tabular-nums border-r border-slate-200"
                              >
                                {formatTableDateLabel(ev)}
                              </td>
                              <td className="px-3 py-1.5 font-semibold text-slate-900 border-r border-slate-100">
                                {ev.title}
                              </td>
                              <td className="px-3 py-1.5 text-slate-600 border-r border-slate-100">
                                {ev.description || ''}
                              </td>
                              <td className="px-2 py-1 text-center">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(ev)}
                                    aria-label={`Edit agenda ${ev.title}`}
                                    title={`Edit ${ev.title}`}
                                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-emerald-50 hover:text-[#064e3b]"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteEvent(ev.id)}
                                    aria-label={`Hapus agenda ${ev.title}`}
                                    title={`Hapus ${ev.title}`}
                                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </React.Fragment>
                  ));
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          {/* Month Strip Selector */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {academicMonths.map((m, idx) => {
              const prefix = `${m.year}-${pad2(m.month)}`;
              const count = draft.events.filter((ev) => ev.date.startsWith(prefix)).length;
              return (
                <button
                  key={`${m.year}-${m.month}`}
                  type="button"
                  onClick={() => setActiveMonthIndex(idx)}
                  className={`min-h-[44px] rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                    activeMonthIndex === idx
                      ? 'border-[#d4a017] bg-[#064e3b] text-[#f5d061]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-emerald-50'
                  }`}
                >
                  <span>
                    {MONTH_NAMES_ID[m.month - 1].slice(0, 3)} {m.year}
                  </span>
                  {count > 0 && (
                    <span
                      className={`ml-1.5 rounded px-1.5 py-0.5 text-[10px] tabular-nums ${
                        activeMonthIndex === idx
                          ? 'bg-[#d4a017]/25 text-[#f5d061]'
                          : 'bg-emerald-50 text-[#064e3b]'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            {/* Dual Miladi + Hijri Calendar Grid */}
            <div className="xl:col-span-2 rounded-xl border border-[#064e3b]/25 bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#d4a017] bg-[#064e3b] px-4 py-3 text-white">
                <div className="flex items-center gap-2">
                  <CalendarIcon className="h-4 w-4 text-[#f5d061]" />
                  <span className="text-sm font-bold">{currentMonthInfo.label}</span>
                </div>
                <span className="text-xs font-medium text-[#f5d061]">
                  {currentMonthInfo.hijriSpan}
                </span>
              </div>

              <div className="grid grid-cols-7 border-b border-slate-200 bg-[#ecfdf5] text-center text-xs font-semibold">
                {DAY_HEADERS.map((d, di) => (
                  <div
                    key={d}
                    className={`py-2.5 ${
                      di === 0 ? 'text-red-600' : di === 5 ? 'text-[#064e3b]' : 'text-slate-700'
                    }`}
                  >
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
                {currentCells.map((cell, idx) => {
                  if (!cell.day || !cell.iso) {
                    return (
                      <div key={`empty-${idx}`} className="min-h-[76px] sm:min-h-[88px] bg-slate-50/50" />
                    );
                  }
                  const h = toHijriParts(cell.iso);
                  const dayEvents = draft.events.filter((ev) => eventCoversDate(ev, cell.iso!));
                  const colIdx = idx % 7;

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => openAddModal(cell.iso!)}
                      className="min-h-[76px] sm:min-h-[88px] p-1.5 sm:p-2 text-left flex flex-col justify-between hover:bg-emerald-50/40 transition-colors focus-visible:outline-2 focus-visible:outline-[#064e3b]"
                    >
                      <div className="flex items-start justify-between gap-1 w-full">
                        <span
                          className={`text-xs sm:text-sm font-bold tabular-nums ${
                            colIdx === 0
                              ? 'text-red-600'
                              : colIdx === 5
                                ? 'text-[#064e3b]'
                                : 'text-slate-900'
                          }`}
                        >
                          {cell.day}
                        </span>
                        <span className="text-[10px] font-medium text-slate-500 tabular-nums">
                          {h.day} {h.monthName.slice(0, 3)}
                        </span>
                      </div>

                      <div className="w-full space-y-0.5 mt-1">
                        {dayEvents.slice(0, 2).map((ev) => (
                          <div
                            key={ev.id}
                            style={{ backgroundColor: `${ev.color}20`, color: ev.color }}
                            className="truncate rounded px-1 py-0.5 text-[10px] font-semibold leading-tight"
                          >
                            {ev.title}
                          </div>
                        ))}
                        {dayEvents.length > 2 && (
                          <div className="text-[9px] font-semibold text-slate-500">
                            +{dayEvents.length - 2} lagi
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

        {/* Agenda List + Category Legend */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-bold text-slate-900 mb-3">
              Agenda {currentMonthInfo.label}
            </h2>
            {monthEvents.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada agenda tercatat di bulan ini. Klik salah satu tanggal di kalender atau tombol Tambah Agenda.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[360px] overflow-y-auto">
                {monthEvents.map((ev) => {
                  const cat = CATEGORY_META[ev.category];
                  return (
                    <div
                      key={ev.id}
                      className="rounded-lg border border-slate-200 p-3 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            style={{ backgroundColor: ev.color }}
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                          />
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {ev.title}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-tabular">
                          {ev.date}
                          {ev.endDate ? ` s/d ${ev.endDate}` : ''} · {toHijriParts(ev.date).formatted}
                        </div>
                        <span
                          className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${cat.badgeClass}`}
                        >
                          {cat.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(ev)}
                          aria-label={`Edit agenda ${ev.title}`}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-emerald-900"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(ev.id)}
                          aria-label={`Hapus agenda ${ev.title}`}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Total Agenda Tahun Ajaran: {draft.events.length} Kegiatan
              </h3>
              <div className="flex flex-wrap gap-2">
                {Object.entries(CATEGORY_META).map(([k, meta]) => (
                  <span
                    key={k}
                    className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-semibold ${meta.badgeClass}`}
                  >
                    <span
                      style={{ backgroundColor: meta.defaultColor }}
                      className="h-2 w-2 rounded-full"
                    />
                    {meta.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
        </>
      )}

      {/* Add/Edit Agenda Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="agenda-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 id="agenda-modal-title" className="text-base font-bold text-slate-900">
                {editingEventId ? 'Edit Agenda Akademik' : 'Tambah Agenda Akademik'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal agenda"
                title="Tutup"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEventForm} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Nama Agenda *</label>
                <input
                  type="text"
                  required
                  value={evForm.title}
                  onChange={(e) => setEvForm({ ...evForm, title: e.target.value })}
                  placeholder="Contoh: Ujian Akhir Semester 1 / Libur Maulid"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Tanggal Mulai *</label>
                  <input
                    type="date"
                    required
                    value={evForm.date}
                    onChange={(e) => setEvForm({ ...evForm, date: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Tanggal Selesai (Opsional)
                  </label>
                  <input
                    type="date"
                    value={evForm.endDate || ''}
                    onChange={(e) => setEvForm({ ...evForm, endDate: e.target.value })}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Teks Tanggal di Tabel (Opsional)
                </label>
                <input
                  type="text"
                  value={evForm.dateLabel || ''}
                  onChange={(e) => setEvForm({ ...evForm, dateLabel: e.target.value })}
                  placeholder="Contoh: 24-26 atau 4\\5 Feb - 17 Maret"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block text-xs font-medium text-slate-700">Kategori</label>
                  <select
                    value={evForm.category}
                    onChange={(e) => {
                      const cat = e.target.value as CalendarAgendaCategory;
                      setEvForm({
                        ...evForm,
                        category: cat,
                        color: CATEGORY_META[cat].defaultColor,
                      });
                    }}
                    className="mt-1 min-h-[44px] w-full min-w-0 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {Object.entries(CATEGORY_META).map(([k, meta]) => (
                      <option key={k} value={k}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Warna Penanda</label>
                  <input
                    type="color"
                    value={evForm.color}
                    onChange={(e) => setEvForm({ ...evForm, color: e.target.value })}
                    className="mt-1 h-[44px] w-full rounded-lg border border-slate-300 bg-white p-1 cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Keterangan Tambahan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={evForm.description || ''}
                  onChange={(e) => setEvForm({ ...evForm, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-lg bg-[#064e3b] px-5 py-2 text-sm font-semibold text-white hover:bg-[#065f46]"
                >
                  Simpan Agenda
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Calendar Custom Text Modal */}
      {textModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cal-text-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 id="cal-text-modal-title" className="text-base font-bold text-slate-900">
                Edit Tulisan Kalender Akademik
              </h2>
              <button
                type="button"
                onClick={() => setTextModalOpen(false)}
                aria-label="Tutup editor tulisan kalender"
                title="Tutup"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTextForm} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Nama Lembaga / Kop Atas
                </label>
                <input
                  type="text"
                  value={textForm.customInstitution}
                  onChange={(e) =>
                    setTextForm({ ...textForm, customInstitution: e.target.value })
                  }
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Judul Utama Kalender
                </label>
                <input
                  type="text"
                  value={textForm.customTitle}
                  onChange={(e) => setTextForm({ ...textForm, customTitle: e.target.value })}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Subjudul / Alamat Sekretariat
                </label>
                <input
                  type="text"
                  value={textForm.customSubtitle}
                  onChange={(e) => setTextForm({ ...textForm, customSubtitle: e.target.value })}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Label Semester 1
                  </label>
                  <input
                    type="text"
                    value={textForm.semester1Label}
                    onChange={(e) =>
                      setTextForm({ ...textForm, semester1Label: e.target.value })
                    }
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Label Semester 2
                  </label>
                  <input
                    type="text"
                    value={textForm.semester2Label}
                    onChange={(e) =>
                      setTextForm({ ...textForm, semester2Label: e.target.value })
                    }
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Catatan Kaki / Keterangan Tambahan Kalender
                </label>
                <textarea
                  rows={2}
                  value={textForm.customNotes}
                  onChange={(e) => setTextForm({ ...textForm, customNotes: e.target.value })}
                  placeholder="Contoh: Jadwal dapat berubah sewaktu-waktu sesuai kebijakan Pengasuh."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTextModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-lg bg-[#064e3b] px-5 py-2 text-sm font-semibold text-white hover:bg-[#065f46]"
                >
                  Terapkan Tulisan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {renderPrintOptionsModal()}
    </div>
  );
};
