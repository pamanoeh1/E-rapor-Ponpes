export type PrintTemplateStyle = 'classic' | 'executive' | 'compact';
export type PromotionScheme = 'skema_1' | 'skema_2' | 'skema_3';
export type PeriodicScheme = 'bebas' | 'bulanan_wajib';
export type NilaiTableLayout = 'standar' | 'huruf_lebar' | 'kompak';

export interface KopSuratConfig {
  enabled: boolean;
  showLogo: boolean;
  line1: string;
  line2: string;
  line3: string;
  borderStyle: 'double' | 'single' | 'none';
  align: 'center' | 'left';
  line1Pt?: number;
  line2Pt?: number;
  textColor?: string;
}

export interface PrintPageFormatting {
  fontFamily: 'times' | 'lora' | 'sans';
  fontSizePt: number;
  lineHeight: number;
  tableHeaderBg?: string;
  tableHeaderText?: string;
  tableCellPad?: 'compact' | 'normal' | 'relaxed';
  tableBorderPx?: number;
  tableZebra?: boolean;
  nilaiLayout?: NilaiTableLayout;
}

export interface AttendancePointWeights {
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
}

export interface SchoolSettings {
  schoolName: string;
  academicYear: string;
  academicYears: string[];
  headmasterName: string;
  headmasterTitle: string;
  location: string;
  nilaiMinimal: number;
  skemaKenaikan: PromotionScheme;
  periodicScheme?: PeriodicScheme;
  attendanceWeights: AttendancePointWeights;
  printTemplate: PrintTemplateStyle;
  printFormatting: PrintPageFormatting;
  kopSurat: KopSuratConfig;
  appLogoUrl?: string;
  kopLogoUrl?: string;
  faviconUrl?: string;
}

export interface TataTertibContent {
  tataTertibTitle: string;
  tataTertibSubtitle: string;
  tataTertibItems: string[];
  tataTertibClosing: string;
  ketentuanTitle: string;
  fakWajibHeading: string;
  fakWajibList: string[];
  izinKeluarHeading: string;
  izinKeluarItems: string[];
  izinPelajaranHeading: string;
  izinPelajaranItems: string[];
  tujuanTataTertibHeading: string;
  tujuanTataTertibText: string;
  pelanggaranFatalHeading: string;
  pelanggaranFatalSubheading: string;
  pelanggaranFatalItems: string[];
  nasehatHeading: string;
  nasehatItems: string[];
  // Optional Word-editor custom HTML overrides (sanitized on server and client)
  customHal2KetentuanHtml?: string;
  customHal2PelanggaranHtml?: string;
  customHal3TataTertibHtml?: string;
}

export interface ComponentWeights {
  enabled: boolean;
  tugasPercent: number;
  ulanganPercent: number;
  ujianPercent: number;
}

export interface Subject {
  id: string;
  name: string;
  order: number;
  bacaPercent: number;
  tulisPercent: number;
  absensiPercent: number;
  isWajib?: boolean;
  componentWeights: ComponentWeights;
}

export type StudentActiveStatus = 'aktif' | 'tidak_aktif';

export interface Student {
  id: string;
  classId: string;
  noInduk: string;
  namaLengkap: string;
  statusAktif: StudentActiveStatus;
  jenisKelamin: string;
  tempatLahir: string;
  tanggalLahir: string;
  agama: string;
  anakKe: string;
  statusKeluarga: string;
  alamatSantri: string;
  diterimaKelas: string;
  diterimaTanggal: string;
  sekolahAsalNama: string;
  sekolahAsalAlamat: string;
  noSttb: string;
  namaAyah: string;
  namaIbu: string;
  alamatOrtu: string;
  pekerjaanOrtu: string;
  namaWali: string;
  alamatWali: string;
  pekerjaanWali: string;
}

export interface SubjectGrade {
  studentId: string;
  subjectId: string;
  semester: 1 | 2;
  bacaAngka: number | null;
  bacaHuruf: string;
  tulisAngka: number | null;
  tulisHuruf: string;
  tugas: number | null;
  ulangan: number | null;
  ujian: number | null;
}

export type PeriodicAssessmentType = 'harian' | 'mingguan' | 'bulanan';

export interface PeriodicAssessmentSession {
  id: string;
  subjectId: string;
  semester: 1 | 2;
  type: PeriodicAssessmentType;
  title: string;
  date: string; // YYYY-MM-DD
  scores: Record<string, number | null>;
}

export type AkhlaqOption = 'Baik' | 'Sedang' | 'Jelek' | '';

export interface SemesterExtras {
  studentId: string;
  semester: 1 | 2;
  sakit: number;
  izin: number;
  tanpaKeterangan: number;
  akhlaq: AkhlaqOption;
  catatanWaliKelas: string;
  kenaikanStatus: 'naik' | 'bertahan' | '';
  kenaikanKelas: string;
}

export type AttendanceAbsenceStatus = 'sakit' | 'izin' | 'alpa';

export interface DailyAttendanceRecord {
  date: string; // YYYY-MM-DD
  semester: 1 | 2;
  // All active students in the class default to "hadir" unless listed here
  absentStatuses: Record<string, AttendanceAbsenceStatus>;
  // Optional per-student notes (keterangan) for that day
  notes?: Record<string, string>;
}

export type ActivityActorRole = 'admin' | 'wali_kelas';

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actorRole: ActivityActorRole;
  actorLabel: string;
  classId?: string;
  className?: string;
  action: string;
  summary: string;
}

export type CalendarAgendaCategory = 'ujian' | 'libur' | 'hari_besar' | 'kegiatan' | 'rapor';
export type CalendarTemplateStyle = 'klasik' | 'modern' | 'poster' | 'ugm' | 'tabel';
export type CalendarPaperSize = 'F4' | 'A4' | 'A3' | 'A2' | 'A1';
export type CalendarPaperOrientation = 'portrait' | 'landscape';

export interface AcademicEvent {
  id: string;
  date: string; // YYYY-MM-DD
  endDate?: string;
  dateLabel?: string;
  title: string;
  category: CalendarAgendaCategory;
  color: string;
  description?: string;
}

export interface AcademicCalendarConfig {
  academicYear: string;
  startYear: number;
  startMonth: number; // 1..12
  monthCount?: number; // 12 or 13
  template: CalendarTemplateStyle;
  paperSize?: CalendarPaperSize;
  paperOrientation?: CalendarPaperOrientation;
  customInstitution?: string;
  customTitle?: string;
  customSubtitle?: string;
  semester1Label?: string;
  semester2Label?: string;
  customNotes?: string;
  events: AcademicEvent[];
}

export interface PublicClassSummary {
  id: string;
  name: string;
  tingkat: string;
  academicYear: string;
  waliKelas: string;
  studentCount: number;
  pinConfigured: boolean;
}

export interface ClassRecord {
  id: string;
  name: string;
  tingkat: string;
  academicYear: string;
  waliKelas: string;
  pinHash: string | null;
  subjects: Subject[];
  students: Student[];
  grades: SubjectGrade[];
  periodicAssessments: PeriodicAssessmentSession[];
  extras: SemesterExtras[];
  dailyAttendance: DailyAttendanceRecord[];
}

export interface PortalStateResponse {
  settings: SchoolSettings;
  selectedAcademicYear: string;
  adminNeedsSetup: boolean;
  classes: PublicClassSummary[];
}

export interface ClassWorkspaceData {
  classInfo: PublicClassSummary;
  settings: SchoolSettings;
  tataTertib: TataTertibContent;
  subjects: Subject[];
  students: Student[];
  grades: SubjectGrade[];
  periodicAssessments: PeriodicAssessmentSession[];
  extras: SemesterExtras[];
  dailyAttendance: DailyAttendanceRecord[];
}

export interface AuthSession {
  token: string;
  role: 'admin' | 'wali_kelas';
  classId?: string;
}
