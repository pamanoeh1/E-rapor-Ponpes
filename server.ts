import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  appendActivityLog,
  createDefaultSubjects,
  DEFAULT_ACADEMIC_CALENDAR,
  hashPin,
  readDb,
  signToken,
  toPublicClassSummary,
  verifyPin,
  verifyPlaintextConstantTime,
  verifyToken,
  writeDb,
} from './server/store.ts';
import type { DatabaseSchema, TokenPayload } from './server/store.ts';
import type {
  AcademicCalendarConfig,
  AcademicEvent,
  ClassRecord,
  DailyAttendanceRecord,
  PeriodicAssessmentSession,
  SemesterExtras,
  Student,
  Subject,
  SubjectGrade,
  TataTertibContent,
} from './src/types/rapor.ts';
import {
  computeQiblaDegreeFallback,
  formatDegreeDms,
  parseQiblaAzimuthDegree,
  toHijriParts,
} from './src/utils/falak.ts';
import {
  renameActiveAcademicYear,
  syncMonthlyWajibToTulisGrades,
} from './src/utils/calculations.ts';
import { sanitizePrintHtml } from './src/utils/sanitize.ts';

function sanitizeImageDataUrl(val: unknown): string | undefined {
  if (val === '') return '';
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.length > 2_800_000) return undefined;
  if (
    /^data:image\/(?:png|jpe?g|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon)(?:;charset=[^;,]+)?(?:;base64,[a-z0-9+/=]+|,[\s\S]+)$/i.test(
      trimmed
    )
  ) {
    return trimmed;
  }
  return undefined;
}

interface AuthenticatedRequest extends Request {
  auth?: TokenPayload;
}

function logActor(
  db: DatabaseSchema,
  req: AuthenticatedRequest,
  action: string,
  summary: string,
  cls?: ClassRecord
): void {
  const isAdmin = req.auth?.role === 'admin';
  appendActivityLog(db, {
    actorRole: isAdmin ? 'admin' : 'wali_kelas',
    actorLabel: isAdmin
      ? 'Admin Utama'
      : cls
        ? `Wali Kelas (${cls.name})`
        : 'Wali Kelas',
    classId: cls?.id,
    className: cls?.name,
    action,
    summary,
  });
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : null;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesi telah berakhir. Silakan masuk ulang.' });
    return;
  }
  req.auth = payload;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.auth?.role !== 'admin') {
      res.status(403).json({ error: 'Akses khusus Admin Utama.' });
      return;
    }
    next();
  });
}

function requireClassOrAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    const { classId } = req.params;
    if (req.auth?.role === 'admin' || req.auth?.classId === classId) {
      next();
      return;
    }
    res.status(403).json({ error: 'Anda tidak memiliki akses ke kelas ini.' });
  });
}

function validateWeights(subjects: Subject[]): string | null {
  for (const s of subjects) {
    const abs = Number(s.absensiPercent ?? 0);
    const btSum =
      Math.round((Number(s.bacaPercent) + Number(s.tulisPercent) + abs) * 100) / 100;
    if (s.bacaPercent < 0 || s.tulisPercent < 0 || abs < 0 || btSum !== 100) {
      return `Total bobot Baca + Tulis + Absensi untuk mapel "${s.name}" harus tepat 100% (saat ini ${btSum}%).`;
    }
    if (s.componentWeights?.enabled) {
      const compSum =
        Math.round(
          (Number(s.componentWeights.tugasPercent) +
            Number(s.componentWeights.ulanganPercent) +
            Number(s.componentWeights.ujianPercent)) *
            100
        ) / 100;
      if (
        s.componentWeights.tugasPercent < 0 ||
        s.componentWeights.ulanganPercent < 0 ||
        s.componentWeights.ujianPercent < 0 ||
        compSum !== 100
      ) {
        return `Total bobot Komponen Tugas + Ulangan + Ujian untuk "${s.name}" harus tepat 100% (saat ini ${compSum}%).`;
      }
    }
  }
  return null;
}

function normalizeStudentInput(
  row: Partial<Student>,
  classId: string,
  existingId?: string
): Student {
  return {
    id: existingId || `st-${crypto.randomBytes(4).toString('hex')}`,
    classId,
    noInduk: String(row.noInduk || '').trim() || '-',
    namaLengkap: String(row.namaLengkap || '').trim(),
    statusAktif: row.statusAktif === 'tidak_aktif' ? 'tidak_aktif' : 'aktif',
    jenisKelamin: String(row.jenisKelamin || 'Laki-laki').trim(),
    tempatLahir: String(row.tempatLahir || '').trim(),
    tanggalLahir: String(row.tanggalLahir || '').trim(),
    agama: String(row.agama || 'Islam').trim(),
    anakKe: String(row.anakKe || '').trim(),
    statusKeluarga: String(row.statusKeluarga || 'Anak Kandung').trim(),
    alamatSantri: String(row.alamatSantri || '').trim(),
    diterimaKelas: String(row.diterimaKelas || '').trim(),
    diterimaTanggal: String(row.diterimaTanggal || '').trim(),
    sekolahAsalNama: String(row.sekolahAsalNama || '').trim(),
    sekolahAsalAlamat: String(row.sekolahAsalAlamat || '').trim(),
    noSttb: String(row.noSttb || '').trim(),
    namaAyah: String(row.namaAyah || '').trim(),
    namaIbu: String(row.namaIbu || '').trim(),
    alamatOrtu: String(row.alamatOrtu || '').trim(),
    pekerjaanOrtu: String(row.pekerjaanOrtu || '').trim(),
    namaWali: String(row.namaWali || '').trim(),
    alamatWali: String(row.alamatWali || '').trim(),
    pekerjaanWali: String(row.pekerjaanWali || '').trim(),
  };
}

function syncAttendanceToExtras(cls: ClassRecord, semester: 1 | 2): void {
  const records = cls.dailyAttendance.filter((d) => d.semester === semester);
  if (records.length === 0) return;

  for (const st of cls.students) {
    let sakit = 0;
    let izin = 0;
    let alpa = 0;
    for (const rec of records) {
      const status = rec.absentStatuses?.[st.id];
      if (status === 'sakit') sakit += 1;
      else if (status === 'izin') izin += 1;
      else if (status === 'alpa') alpa += 1;
    }
    const idx = cls.extras.findIndex((e) => e.studentId === st.id && e.semester === semester);
    if (idx !== -1) {
      cls.extras[idx] = { ...cls.extras[idx], sakit, izin, tanpaKeterangan: alpa };
    } else {
      cls.extras.push({
        studentId: st.id,
        semester,
        sakit,
        izin,
        tanpaKeterangan: alpa,
        akhlaq: '',
        catatanWaliKelas: '',
        kenaikanStatus: '',
        kenaikanKelas: '',
      });
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Public Microsite Portal Data (filtered by selected academicYear or active year)
  app.get('/api/portal', (req: Request, res: Response) => {
    const db = readDb();
    const envAdminCode = process.env.ADMIN_ACCESS_CODE?.trim();
    const adminNeedsSetup = !envAdminCode && !db.adminPinHash;
    const requestedYear =
      typeof req.query.academicYear === 'string' && req.query.academicYear.trim()
        ? req.query.academicYear.trim()
        : db.settings.academicYear;

    const yearClasses = db.classes.filter((c) => c.academicYear === requestedYear);
    res.json({
      settings: db.settings,
      selectedAcademicYear: requestedYear,
      adminNeedsSetup,
      classes: yearClasses.map(toPublicClassSummary),
    });
  });

  // First-Run Admin PIN Claim
  app.post('/api/auth/admin/setup', (req: Request, res: Response) => {
    const db = readDb();
    const envAdminCode = process.env.ADMIN_ACCESS_CODE?.trim();
    if (envAdminCode || db.adminPinHash) {
      res.status(403).json({ error: 'Kode akses Admin sudah dikonfigurasi.' });
      return;
    }
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (pin.length < 4) {
      res.status(400).json({ error: 'Kode akses Admin minimal 4 karakter.' });
      return;
    }
    db.adminPinHash = hashPin(pin);
    appendActivityLog(db, {
      actorRole: 'admin',
      actorLabel: 'Admin Utama',
      action: 'ADMIN_SETUP',
      summary: 'Aktivasi kode akses Admin Utama pertama kali.',
    });
    writeDb(db);
    res.json({ token: signToken({ role: 'admin' }), role: 'admin' });
  });

  // Admin Login
  app.post('/api/auth/admin/login', (req: Request, res: Response) => {
    const db = readDb();
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!pin) {
      res.status(400).json({ error: 'Masukkan kode akses Admin.' });
      return;
    }
    const envAdminCode = process.env.ADMIN_ACCESS_CODE?.trim();
    let valid = false;
    if (envAdminCode) {
      valid = verifyPlaintextConstantTime(pin, envAdminCode);
    } else if (db.adminPinHash) {
      valid = verifyPin(pin, db.adminPinHash);
    }
    if (!valid) {
      res.status(401).json({ error: 'Kode akses Admin Utama tidak sesuai.' });
      return;
    }
    appendActivityLog(db, {
      actorRole: 'admin',
      actorLabel: 'Admin Utama',
      action: 'ADMIN_LOGIN',
      summary: 'Admin Utama masuk ke dasbor pengelolaan.',
    });
    writeDb(db);
    res.json({ token: signToken({ role: 'admin' }), role: 'admin' });
  });

  // First-Run Class PIN Setup
  app.post('/api/auth/class/:classId/setup', (req: Request, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    if (cls.pinHash) {
      res.status(403).json({ error: 'Kode akses kelas sudah aktif. Silakan masukkan PIN kelas.' });
      return;
    }
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (pin.length < 4) {
      res.status(400).json({ error: 'Kode akses kelas minimal 4 karakter.' });
      return;
    }
    cls.pinHash = hashPin(pin);
    appendActivityLog(db, {
      actorRole: 'wali_kelas',
      actorLabel: `Wali Kelas (${cls.name})`,
      classId: cls.id,
      className: cls.name,
      action: 'CLASS_PIN_SETUP',
      summary: `Pengaturan kode akses awal untuk ${cls.name}.`,
    });
    writeDb(db);
    res.json({
      token: signToken({ role: 'wali_kelas', classId: cls.id }),
      role: 'wali_kelas',
      classId: cls.id,
    });
  });

  // Class / Wali Kelas Login
  app.post('/api/auth/class/:classId/login', (req: Request, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!pin || !verifyPin(pin, cls.pinHash)) {
      res.status(401).json({ error: 'Kode akses kelas salah.' });
      return;
    }
    appendActivityLog(db, {
      actorRole: 'wali_kelas',
      actorLabel: `Wali Kelas (${cls.name})`,
      classId: cls.id,
      className: cls.name,
      action: 'CLASS_LOGIN',
      summary: `Wali Kelas (${cls.waliKelas}) masuk ke ruang kerja ${cls.name}.`,
    });
    writeDb(db);
    res.json({
      token: signToken({ role: 'wali_kelas', classId: cls.id }),
      role: 'wali_kelas',
      classId: cls.id,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ role: req.auth?.role, classId: req.auth?.classId });
  });

  // Admin: Full State
  app.get('/api/admin/state', requireAdmin, (_req: Request, res: Response) => {
    const db = readDb();
    res.json({
      settings: db.settings,
      tataTertib: db.tataTertib,
      academicCalendar: db.academicCalendar,
      activityLogs: db.activityLogs || [],
      classes: db.classes.map(toPublicClassSummary),
      fullClassesForExport: db.classes.map((c) => ({ ...c, pinHash: null })),
      envAdminOverride: Boolean(process.env.ADMIN_ACCESS_CODE?.trim()),
    });
  });

  // Admin: Activity Logs
  app.get('/api/admin/logs', requireAdmin, (_req: Request, res: Response) => {
    const db = readDb();
    res.json({ activityLogs: db.activityLogs || [] });
  });

  // Admin: Update Academic Calendar
  app.put('/api/admin/calendar', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const body = (req.body || {}) as Partial<AcademicCalendarConfig>;
    const validCategories = new Set(['ujian', 'libur', 'hari_besar', 'kegiatan', 'rapor']);
    const events: AcademicEvent[] = Array.isArray(body.events)
      ? body.events
          .filter((ev) => ev && typeof ev.date === 'string' && typeof ev.title === 'string' && ev.title.trim())
          .map((ev) => ({
            id: ev.id && String(ev.id).trim() ? String(ev.id).trim() : `ev-${crypto.randomBytes(3).toString('hex')}`,
            date: String(ev.date).slice(0, 10),
            endDate: ev.endDate ? String(ev.endDate).slice(0, 10) : undefined,
            dateLabel: ev.dateLabel ? String(ev.dateLabel).trim().slice(0, 60) : undefined,
            title: String(ev.title).trim().slice(0, 160),
            category: validCategories.has(ev.category) ? ev.category : 'kegiatan',
            color: /^#[0-9a-f]{3,6}$/i.test(String(ev.color || '')) ? String(ev.color) : '#064e3b',
            description: ev.description ? String(ev.description).trim().slice(0, 300) : undefined,
          }))
      : db.academicCalendar?.events || DEFAULT_ACADEMIC_CALENDAR.events;

    const template =
      body.template === 'klasik' ||
      body.template === 'modern' ||
      body.template === 'poster' ||
      body.template === 'ugm' ||
      body.template === 'tabel'
        ? body.template
        : db.academicCalendar?.template || 'ugm';

    const validPaperSizes = new Set(['F4', 'A4', 'A3', 'A2', 'A1']);
    const paperSize =
      body.paperSize && validPaperSizes.has(body.paperSize)
        ? body.paperSize
        : db.academicCalendar?.paperSize || 'F4';

    const paperOrientation =
      body.paperOrientation === 'portrait' || body.paperOrientation === 'landscape'
        ? body.paperOrientation
        : db.academicCalendar?.paperOrientation ||
          (template === 'poster' || template === 'ugm' ? 'landscape' : 'portrait');

    db.academicCalendar = {
      academicYear:
        typeof body.academicYear === 'string' && body.academicYear.trim()
          ? body.academicYear.trim()
          : db.settings.academicYear,
      startYear: Number.isFinite(Number(body.startYear))
        ? Math.max(2000, Math.min(2100, Number(body.startYear)))
        : db.academicCalendar?.startYear || 2026,
      startMonth: Number.isFinite(Number(body.startMonth))
        ? Math.max(1, Math.min(12, Number(body.startMonth)))
        : db.academicCalendar?.startMonth || 7,
      monthCount:
        body.monthCount === 12 || body.monthCount === 13
          ? body.monthCount
          : db.academicCalendar?.monthCount || 13,
      template,
      paperSize,
      paperOrientation,
      customInstitution:
        typeof body.customInstitution === 'string'
          ? body.customInstitution.trim().slice(0, 200)
          : db.academicCalendar?.customInstitution,
      customTitle:
        typeof body.customTitle === 'string'
          ? body.customTitle.trim().slice(0, 200)
          : db.academicCalendar?.customTitle,
      customSubtitle:
        typeof body.customSubtitle === 'string'
          ? body.customSubtitle.trim().slice(0, 200)
          : db.academicCalendar?.customSubtitle,
      semester1Label:
        typeof body.semester1Label === 'string'
          ? body.semester1Label.trim().slice(0, 80)
          : db.academicCalendar?.semester1Label,
      semester2Label:
        typeof body.semester2Label === 'string'
          ? body.semester2Label.trim().slice(0, 80)
          : db.academicCalendar?.semester2Label,
      customNotes:
        typeof body.customNotes === 'string'
          ? body.customNotes.trim().slice(0, 500)
          : db.academicCalendar?.customNotes,
      events,
    };

    logActor(
      db,
      req,
      'UPDATE_CALENDAR',
      `Memperbarui Kalender Akademik (${events.length} agenda, template ${template}, ${paperSize}).`
    );
    writeDb(db);
    res.json({ academicCalendar: db.academicCalendar });
  });

  // Admin: Update Global Settings, Kop Surat, Promotion Rules, Attendance Weights & Admin PIN
  app.put('/api/admin/settings', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const {
      schoolName,
      academicYear,
      headmasterName,
      headmasterTitle,
      location,
      nilaiMinimal,
      skemaKenaikan,
      periodicScheme,
      attendanceWeights,
      printTemplate,
      printFormatting,
      kopSurat,
      appLogoUrl,
      kopLogoUrl,
      faviconUrl,
      newAdminPin,
    } = req.body ?? {};

    if (typeof schoolName === 'string' && schoolName.trim()) {
      db.settings.schoolName = schoolName.trim();
    }
    if (typeof academicYear === 'string' && academicYear.trim()) {
      const previousYear = db.settings.academicYear;
      const renamed = renameActiveAcademicYear(
        previousYear,
        db.settings.academicYears,
        academicYear
      );
      db.settings.academicYear = renamed.academicYear;
      db.settings.academicYears = renamed.academicYears;
      if (renamed.changed) {
        for (const cls of db.classes) {
          if (cls.academicYear === previousYear) {
            cls.academicYear = renamed.academicYear;
          }
        }
        if (db.academicCalendar && db.academicCalendar.academicYear === previousYear) {
          db.academicCalendar.academicYear = renamed.academicYear;
        }
      }
    }
    if (typeof headmasterName === 'string' && headmasterName.trim()) {
      db.settings.headmasterName = headmasterName.trim();
    }
    if (typeof headmasterTitle === 'string' && headmasterTitle.trim()) {
      db.settings.headmasterTitle = headmasterTitle.trim();
    }
    if (typeof location === 'string' && location.trim()) {
      db.settings.location = location.trim();
    }
    if (nilaiMinimal !== undefined && Number.isFinite(Number(nilaiMinimal))) {
      db.settings.nilaiMinimal = Math.max(0, Number(nilaiMinimal));
    }
    if (skemaKenaikan === 'skema_1' || skemaKenaikan === 'skema_2' || skemaKenaikan === 'skema_3') {
      db.settings.skemaKenaikan = skemaKenaikan;
    }
    if (periodicScheme === 'bebas' || periodicScheme === 'bulanan_wajib') {
      db.settings.periodicScheme = periodicScheme;
    }
    if (attendanceWeights && typeof attendanceWeights === 'object') {
      db.settings.attendanceWeights = {
        hadir: Math.max(0, Number(attendanceWeights.hadir ?? 1)),
        sakit: Math.max(0, Number(attendanceWeights.sakit ?? 0.8)),
        izin: Math.max(0, Number(attendanceWeights.izin ?? 0.5)),
        alpa: Math.max(0, Number(attendanceWeights.alpa ?? 0)),
      };
    }
    if (printTemplate === 'classic' || printTemplate === 'executive' || printTemplate === 'compact') {
      db.settings.printTemplate = printTemplate;
    }
    if (printFormatting && typeof printFormatting === 'object') {
      db.settings.printFormatting = {
        ...db.settings.printFormatting,
        ...printFormatting,
      };
    }
    if (kopSurat && typeof kopSurat === 'object') {
      db.settings.kopSurat = {
        ...db.settings.kopSurat,
        ...kopSurat,
      };
    }
    const cleanAppLogo = sanitizeImageDataUrl(appLogoUrl);
    if (cleanAppLogo !== undefined) {
      db.settings.appLogoUrl = cleanAppLogo;
    }
    const cleanKopLogo = sanitizeImageDataUrl(kopLogoUrl);
    if (cleanKopLogo !== undefined) {
      db.settings.kopLogoUrl = cleanKopLogo;
    }
    const cleanFavicon = sanitizeImageDataUrl(faviconUrl);
    if (cleanFavicon !== undefined) {
      db.settings.faviconUrl = cleanFavicon;
    }
    let pinChanged = false;
    if (typeof newAdminPin === 'string' && newAdminPin.trim()) {
      if (newAdminPin.trim().length < 4) {
        res.status(400).json({ error: 'Kode akses Admin minimal 4 karakter.' });
        return;
      }
      db.adminPinHash = hashPin(newAdminPin.trim());
      pinChanged = true;
    }
    logActor(
      db,
      req,
      pinChanged ? 'UPDATE_ADMIN_PIN_AND_SETTINGS' : 'UPDATE_SETTINGS',
      pinChanged
        ? 'Memperbarui pengaturan lembaga, poin absensi, dan kode akses Admin Utama.'
        : `Memperbarui pengaturan lembaga (KKM ${db.settings.nilaiMinimal}, skema ${db.settings.skemaKenaikan}, bobot absensi H:${db.settings.attendanceWeights.hadir}/S:${db.settings.attendanceWeights.sakit}/I:${db.settings.attendanceWeights.izin}/A:${db.settings.attendanceWeights.alpa}).`
    );
    writeDb(db);
    res.json({ settings: db.settings });
  });

  // Admin: Create New Academic Year (optionally clones classes & subjects WITHOUT students)
  app.post('/api/admin/academic-years', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const newYear = typeof req.body?.year === 'string' ? req.body.year.trim() : '';
    const cloneStructure = Boolean(req.body?.cloneStructure);
    const sourceYear =
      typeof req.body?.sourceYear === 'string' && req.body.sourceYear.trim()
        ? req.body.sourceYear.trim()
        : db.settings.academicYear;
    const setActive = req.body?.setActive !== false;

    if (!newYear) {
      res.status(400).json({ error: 'Nama tahun ajaran baru wajib diisi.' });
      return;
    }
    if (db.settings.academicYears.includes(newYear)) {
      res.status(400).json({ error: `Tahun ajaran "${newYear}" sudah ada.` });
      return;
    }

    db.settings.academicYears.push(newYear);
    if (cloneStructure) {
      const sourceClasses = db.classes.filter((c) => c.academicYear === sourceYear);
      for (const src of sourceClasses) {
        const newClassId = `kelas-${crypto.randomBytes(4).toString('hex')}`;
        db.classes.push({
          id: newClassId,
          name: src.name,
          tingkat: src.tingkat,
          academicYear: newYear,
          waliKelas: src.waliKelas,
          pinHash: src.pinHash,
          subjects: src.subjects.map((s, idx) => ({
            ...s,
            id: `${newClassId}-sub-${idx + 1}`,
          })),
          students: [],
          grades: [],
          periodicAssessments: [],
          extras: [],
          dailyAttendance: [],
        });
      }
    }
    if (setActive) {
      db.settings.academicYear = newYear;
    }
    logActor(
      db,
      req,
      'CREATE_ACADEMIC_YEAR',
      `Menambahkan tahun ajaran baru "${newYear}"${cloneStructure ? ` (menyalin struktur dari ${sourceYear})` : ''}.`
    );
    writeDb(db);
    res.status(201).json({
      settings: db.settings,
      classes: db.classes.map(toPublicClassSummary),
    });
  });

  // Admin: Set Active Academic Year
  app.put('/api/admin/academic-years/active', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const year = typeof req.body?.year === 'string' ? req.body.year.trim() : '';
    if (!year || !db.settings.academicYears.includes(year)) {
      res.status(400).json({ error: 'Tahun ajaran tidak valid.' });
      return;
    }
    db.settings.academicYear = year;
    logActor(db, req, 'SET_ACTIVE_YEAR', `Mengaktifkan tahun ajaran "${year}" di portal.`);
    writeDb(db);
    res.json({ settings: db.settings });
  });

  // Admin: Update Editable Tata Tertib & Word-Style Printable Pages
  app.put('/api/admin/tata-tertib', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const body = req.body as Partial<TataTertibContent>;
    db.tataTertib = {
      ...db.tataTertib,
      ...body,
      customHal2KetentuanHtml:
        body.customHal2KetentuanHtml !== undefined
          ? sanitizePrintHtml(body.customHal2KetentuanHtml)
          : db.tataTertib.customHal2KetentuanHtml,
      customHal2PelanggaranHtml:
        body.customHal2PelanggaranHtml !== undefined
          ? sanitizePrintHtml(body.customHal2PelanggaranHtml)
          : db.tataTertib.customHal2PelanggaranHtml,
      customHal3TataTertibHtml:
        body.customHal3TataTertibHtml !== undefined
          ? sanitizePrintHtml(body.customHal3TataTertibHtml)
          : db.tataTertib.customHal3TataTertibHtml,
    };
    logActor(db, req, 'UPDATE_PRINT_PAGES', 'Memperbarui teks halaman cetak Tata Tertib & Ketentuan.');
    writeDb(db);
    res.json({ tataTertib: db.tataTertib });
  });

  // Admin: Bulk Import All Students Across Classes (by class name in target academic year)
  app.post('/api/admin/students/import-all', requireAdmin, (req: Request, res: Response) => {
    const db = readDb();
    const targetYear =
      typeof req.body?.academicYear === 'string' && req.body.academicYear.trim()
        ? req.body.academicYear.trim()
        : db.settings.academicYear;
    const rows = Array.isArray(req.body?.students)
      ? (req.body.students as Array<Partial<Student> & { targetClassName?: string }>)
      : [];

    if (rows.length === 0) {
      res.status(400).json({ error: 'Tidak ada data santri untuk diimpor.' });
      return;
    }

    const yearClasses = db.classes.filter((c) => c.academicYear === targetYear);
    let added = 0;
    let updated = 0;
    let skipped = 0;

    for (const row of rows) {
      const nama = String(row.namaLengkap || '').trim();
      const classLabel = String(row.targetClassName || '').trim();
      if (!nama || !classLabel) {
        skipped += 1;
        continue;
      }

      const targetClass = yearClasses.find(
        (c) =>
          c.name.toLowerCase() === classLabel.toLowerCase() ||
          c.name.replace(/^kelas\s+/i, '').toLowerCase() ===
            classLabel.replace(/^kelas\s+/i, '').toLowerCase()
      );
      if (!targetClass) {
        skipped += 1;
        continue;
      }

      const noInduk = String(row.noInduk || '').trim() || '-';
      const existingIdx = targetClass.students.findIndex(
        (s) =>
          (noInduk !== '-' && s.noInduk.toLowerCase() === noInduk.toLowerCase()) ||
          s.namaLengkap.toLowerCase() === nama.toLowerCase()
      );

      if (existingIdx !== -1) {
        targetClass.students[existingIdx] = normalizeStudentInput(
          { ...targetClass.students[existingIdx], ...row },
          targetClass.id,
          targetClass.students[existingIdx].id
        );
        updated += 1;
      } else {
        targetClass.students.push(normalizeStudentInput(row, targetClass.id));
        added += 1;
      }
    }

    logActor(
      db,
      req,
      'ADMIN_IMPORT_ALL_STUDENTS',
      `Impor massal biodata santri Tahun Ajaran ${targetYear}: ${added} baru, ${updated} diperbarui, ${skipped} dilewati.`
    );
    writeDb(db);
    res.json({ added, updated, skipped, classes: db.classes.map(toPublicClassSummary) });
  });

  // Admin: Create Class (Langkah 1)
  app.post('/api/admin/classes', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const tingkat = typeof req.body?.tingkat === 'string' ? req.body.tingkat.trim() : '';
    const academicYear =
      typeof req.body?.academicYear === 'string' && req.body.academicYear.trim()
        ? req.body.academicYear.trim()
        : db.settings.academicYear;
    const waliKelas = typeof req.body?.waliKelas === 'string' ? req.body.waliKelas.trim() : '';
    const accessCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';

    if (!name || !waliKelas) {
      res.status(400).json({ error: 'Nama kelas dan nama lengkap Wali Kelas wajib diisi.' });
      return;
    }
    if (accessCode && accessCode.length < 4) {
      res.status(400).json({ error: 'Kode akses kelas minimal 4 karakter.' });
      return;
    }
    if (!db.settings.academicYears.includes(academicYear)) {
      db.settings.academicYears.push(academicYear);
    }

    const id = `kelas-${crypto.randomBytes(4).toString('hex')}`;
    const newClass: ClassRecord = {
      id,
      name,
      tingkat: tingkat || '-',
      academicYear,
      waliKelas,
      pinHash: accessCode ? hashPin(accessCode) : null,
      subjects: createDefaultSubjects(id),
      students: [],
      grades: [],
      periodicAssessments: [],
      extras: [],
      dailyAttendance: [],
    };
    db.classes.push(newClass);
    logActor(
      db,
      req,
      'CREATE_CLASS',
      `Menambahkan kelas "${name}" (Wali Kelas: ${waliKelas}, TA: ${academicYear}).`,
      newClass
    );
    writeDb(db);
    res.status(201).json({ classSummary: toPublicClassSummary(newClass) });
  });

  // Admin: Update Class or Reset Class PIN
  app.put('/api/admin/classes/:classId', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    const { name, tingkat, academicYear, waliKelas, accessCode } = req.body ?? {};
    if (typeof name === 'string' && name.trim()) cls.name = name.trim();
    if (typeof tingkat === 'string') cls.tingkat = tingkat.trim();
    if (typeof academicYear === 'string' && academicYear.trim()) {
      cls.academicYear = academicYear.trim();
    }
    if (typeof waliKelas === 'string' && waliKelas.trim()) cls.waliKelas = waliKelas.trim();
    let pinReset = false;
    if (typeof accessCode === 'string' && accessCode.trim()) {
      if (accessCode.trim().length < 4) {
        res.status(400).json({ error: 'Kode akses kelas minimal 4 karakter.' });
        return;
      }
      cls.pinHash = hashPin(accessCode.trim());
      pinReset = true;
    }
    logActor(
      db,
      req,
      pinReset ? 'RESET_CLASS_PIN' : 'UPDATE_CLASS',
      pinReset
        ? `Mereset kode akses (PIN) dan data kelas ${cls.name}.`
        : `Memperbarui data kelas ${cls.name} (Wali Kelas: ${cls.waliKelas}).`,
      cls
    );
    writeDb(db);
    res.json({ classSummary: toPublicClassSummary(cls) });
  });

  // Admin: Delete Class
  app.delete('/api/admin/classes/:classId', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const idx = db.classes.findIndex((c) => c.id === req.params.classId);
    if (idx === -1) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    const removed = db.classes[idx];
    db.classes.splice(idx, 1);
    logActor(db, req, 'DELETE_CLASS', `Menghapus kelas "${removed.name}" (${removed.academicYear}).`);
    writeDb(db);
    res.json({ ok: true });
  });

  // Admin: Set Mapel Wajib / Penting per Class
  app.put('/api/admin/classes/:classId/wajib-subjects', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    const wajibIds = Array.isArray(req.body?.wajibSubjectIds)
      ? new Set(req.body.wajibSubjectIds.map((id: unknown) => String(id)))
      : new Set<string>();

    cls.subjects = cls.subjects.map((s) => ({
      ...s,
      isWajib: wajibIds.has(s.id),
    }));

    const selectedNames = cls.subjects.filter((s) => s.isWajib).map((s) => s.name);
    logActor(
      db,
      req,
      'UPDATE_WAJIB_SUBJECTS',
      `Menetapkan ${selectedNames.length} mapel wajib di ${cls.name}${selectedNames.length > 0 ? `: ${selectedNames.join(', ')}` : ''}.`,
      cls
    );
    writeDb(db);
    res.json({ subjects: cls.subjects });
  });

  // Class Workspace Data
  app.get('/api/classes/:classId/workspace', requireClassOrAdmin, (req: Request, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    res.json({
      classInfo: toPublicClassSummary(cls),
      settings: db.settings,
      tataTertib: db.tataTertib,
      subjects: [...cls.subjects].sort((a, b) => a.order - b.order),
      students: cls.students,
      grades: cls.grades,
      periodicAssessments: cls.periodicAssessments || [],
      extras: cls.extras,
      dailyAttendance: cls.dailyAttendance,
    });
  });

  // Wali Kelas changes own class PIN
  app.put('/api/classes/:classId/pin', requireClassOrAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    const { currentPin, newPin } = req.body ?? {};
    if (typeof newPin !== 'string' || newPin.trim().length < 4) {
      res.status(400).json({ error: 'Kode akses baru minimal 4 karakter.' });
      return;
    }
    if (req.auth?.role !== 'admin' && cls.pinHash) {
      if (typeof currentPin !== 'string' || !verifyPin(currentPin.trim(), cls.pinHash)) {
        res.status(401).json({ error: 'Kode akses lama tidak sesuai.' });
        return;
      }
    }
    cls.pinHash = hashPin(newPin.trim());
    logActor(db, req, 'CHANGE_CLASS_PIN', `Mengubah kode akses kelas ${cls.name}.`, cls);
    writeDb(db);
    res.json({ ok: true });
  });

  // Langkah 2: Update Subjects & Weight Percentages (including Absensi %)
  app.put('/api/classes/:classId/subjects', requireClassOrAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    const incoming = Array.isArray(req.body?.subjects) ? (req.body.subjects as Subject[]) : null;
    if (!incoming || incoming.length === 0) {
      res.status(400).json({ error: 'Minimal harus ada 1 mata pelajaran.' });
      return;
    }

    const isAdmin = req.auth?.role === 'admin';
    const existingById = new Map(cls.subjects.map((ex) => [ex.id, ex]));
    const normalized: Subject[] = incoming.map((s, idx) => {
      const id =
        s.id && String(s.id).trim()
          ? String(s.id).trim()
          : `${cls.id}-sub-${crypto.randomBytes(3).toString('hex')}`;
      const existingSub = existingById.get(id);
      return {
        id,
        name: String(s.name || '').trim() || `Mapel ${idx + 1}`,
        order: idx + 1,
        bacaPercent: Number(s.bacaPercent ?? 50),
        tulisPercent: Number(s.tulisPercent ?? 50),
        absensiPercent: Number(s.absensiPercent ?? 0),
        isWajib: isAdmin ? Boolean(s.isWajib) : Boolean(existingSub?.isWajib),
        componentWeights: {
          enabled: Boolean(s.componentWeights?.enabled),
          tugasPercent: Number(s.componentWeights?.tugasPercent ?? 20),
          ulanganPercent: Number(s.componentWeights?.ulanganPercent ?? 30),
          ujianPercent: Number(s.componentWeights?.ujianPercent ?? 50),
        },
      };
    });

    const errMsg = validateWeights(normalized);
    if (errMsg) {
      res.status(400).json({ error: errMsg });
      return;
    }

    cls.subjects = normalized;
    logActor(
      db,
      req,
      'UPDATE_SUBJECTS',
      `Memperbarui ${normalized.length} mata pelajaran & bobot nilai di ${cls.name}.`,
      cls
    );
    writeDb(db);
    res.json({ subjects: cls.subjects });
  });

  // Langkah 3: Add Student
  app.post('/api/classes/:classId/students', requireClassOrAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    const data = req.body as Partial<Student>;
    if (!data.namaLengkap || !data.namaLengkap.trim()) {
      res.status(400).json({ error: 'Nama Lengkap santri wajib diisi.' });
      return;
    }
    const student = normalizeStudentInput(data, cls.id);
    cls.students.push(student);
    logActor(
      db,
      req,
      'ADD_STUDENT',
      `Menambahkan santri "${student.namaLengkap}" ke ${cls.name}.`,
      cls
    );
    writeDb(db);
    res.status(201).json({ student, students: cls.students });
  });

  // Langkah 3: Update Student
  app.put('/api/classes/:classId/students/:studentId', requireClassOrAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    const idx = cls.students.findIndex((s) => s.id === req.params.studentId);
    if (idx === -1) {
      res.status(404).json({ error: 'Santri tidak ditemukan.' });
      return;
    }
    const existing = cls.students[idx];
    const data = req.body as Partial<Student>;
    if (!data.namaLengkap || !String(data.namaLengkap).trim()) {
      res.status(400).json({ error: 'Nama Lengkap santri wajib diisi.' });
      return;
    }
    cls.students[idx] = normalizeStudentInput({ ...existing, ...data }, cls.id, existing.id);
    logActor(
      db,
      req,
      'UPDATE_STUDENT',
      `Memperbarui biodata santri "${cls.students[idx].namaLengkap}" (${cls.students[idx].statusAktif === 'tidak_aktif' ? 'Tidak Aktif' : 'Aktif'}) di ${cls.name}.`,
      cls
    );
    writeDb(db);
    res.json({ student: cls.students[idx], students: cls.students });
  });

  // Langkah 3: Bulk Import Students from Excel
  app.post('/api/classes/:classId/students/import', requireClassOrAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    const rows = Array.isArray(req.body?.students) ? (req.body.students as Partial<Student>[]) : [];
    if (rows.length === 0) {
      res.status(400).json({ error: 'Tidak ada data santri untuk diimpor.' });
      return;
    }

    let added = 0;
    let updated = 0;

    for (const row of rows) {
      const nama = String(row.namaLengkap || '').trim();
      if (!nama) continue;
      const noInduk = String(row.noInduk || '').trim() || '-';

      const existingIdx = cls.students.findIndex(
        (s) =>
          (noInduk !== '-' && s.noInduk.toLowerCase() === noInduk.toLowerCase()) ||
          s.namaLengkap.toLowerCase() === nama.toLowerCase()
      );

      if (existingIdx !== -1) {
        cls.students[existingIdx] = normalizeStudentInput(
          { ...cls.students[existingIdx], ...row, noInduk },
          cls.id,
          cls.students[existingIdx].id
        );
        updated += 1;
      } else {
        cls.students.push(normalizeStudentInput({ ...row, noInduk }, cls.id));
        added += 1;
      }
    }

    logActor(
      db,
      req,
      'IMPORT_STUDENTS',
      `Impor Excel biodata santri di ${cls.name}: ${added} ditambahkan, ${updated} diperbarui.`,
      cls
    );
    writeDb(db);
    res.json({ added, updated, students: cls.students });
  });

  // Langkah 3: Delete Student
  app.delete('/api/classes/:classId/students/:studentId', requireClassOrAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    const target = cls.students.find((s) => s.id === req.params.studentId);
    cls.students = cls.students.filter((s) => s.id !== req.params.studentId);
    cls.grades = cls.grades.filter((g) => g.studentId !== req.params.studentId);
    cls.extras = cls.extras.filter((e) => e.studentId !== req.params.studentId);
    logActor(
      db,
      req,
      'DELETE_STUDENT',
      `Menghapus data santri "${target?.namaLengkap || req.params.studentId}" dari ${cls.name}.`,
      cls
    );
    writeDb(db);
    res.json({ students: cls.students });
  });

  // Langkah 4: Upsert Grades (batch)
  app.put('/api/classes/:classId/grades', requireClassOrAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    const incoming = Array.isArray(req.body?.grades) ? (req.body.grades as SubjectGrade[]) : [];
    const isAdmin = req.auth?.role === 'admin';
    const isMonthlyWajibMode = db.settings.periodicScheme === 'bulanan_wajib';
    const wajibIdSet = new Set(cls.subjects.filter((s) => s.isWajib).map((s) => s.id));

    let count = 0;
    for (const g of incoming) {
      if (!g.studentId || !g.subjectId || (g.semester !== 1 && g.semester !== 2)) continue;
      const idx = cls.grades.findIndex(
        (eg) =>
          eg.studentId === g.studentId &&
          eg.subjectId === g.subjectId &&
          eg.semester === g.semester
      );
      const existingGrade = idx !== -1 ? cls.grades[idx] : undefined;
      const lockTulisForWali = !isAdmin && isMonthlyWajibMode && wajibIdSet.has(g.subjectId);

      const record: SubjectGrade = {
        studentId: g.studentId,
        subjectId: g.subjectId,
        semester: g.semester,
        bacaAngka: g.bacaAngka === null || g.bacaAngka === undefined ? null : Number(g.bacaAngka),
        bacaHuruf: String(g.bacaHuruf || '').trim(),
        tulisAngka: lockTulisForWali
          ? existingGrade?.tulisAngka ?? null
          : g.tulisAngka === null || g.tulisAngka === undefined
            ? null
            : Number(g.tulisAngka),
        tulisHuruf: lockTulisForWali
          ? existingGrade?.tulisHuruf ?? ''
          : String(g.tulisHuruf || '').trim(),
        tugas: g.tugas === null || g.tugas === undefined ? null : Number(g.tugas),
        ulangan: g.ulangan === null || g.ulangan === undefined ? null : Number(g.ulangan),
        ujian: g.ujian === null || g.ujian === undefined ? null : Number(g.ujian),
      };
      if (idx !== -1) {
        cls.grades[idx] = record;
      } else {
        cls.grades.push(record);
      }
      count += 1;
    }
    logActor(
      db,
      req,
      'UPDATE_GRADES',
      `Menyimpan ${count} entri nilai rapor di ${cls.name}.`,
      cls
    );
    writeDb(db);
    res.json({ grades: cls.grades });
  });

  // Periodic Assessments (Ulangan Harian / Mingguan / Bulanan)
  app.put('/api/classes/:classId/periodic-assessments', requireClassOrAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    if (!Array.isArray(cls.periodicAssessments)) {
      cls.periodicAssessments = [];
    }
    const incoming = Array.isArray(req.body?.sessions)
      ? (req.body.sessions as PeriodicAssessmentSession[])
      : [];
    const isAdmin = req.auth?.role === 'admin';
    const isMonthlyWajibMode = db.settings.periodicScheme === 'bulanan_wajib';
    const wajibIdSet = new Set(cls.subjects.filter((s) => s.isWajib).map((s) => s.id));

    let savedCount = 0;
    for (const s of incoming) {
      if (!s.subjectId || (s.semester !== 1 && s.semester !== 2)) continue;
      const type = s.type === 'mingguan' || s.type === 'bulanan' ? s.type : 'harian';

      if (isMonthlyWajibMode && !isAdmin) {
        if (!wajibIdSet.has(String(s.subjectId))) {
          continue;
        }
      }

      const effectiveType = isMonthlyWajibMode && !isAdmin ? 'bulanan' : type;
      const id = s.id && String(s.id).trim() ? String(s.id).trim() : `pa-${crypto.randomBytes(4).toString('hex')}`;
      const cleanScores: Record<string, number | null> = {};
      if (s.scores && typeof s.scores === 'object') {
        for (const [stId, val] of Object.entries(s.scores)) {
          cleanScores[stId] =
            val === null || val === undefined || val === ('' as unknown)
              ? null
              : Number(val);
        }
      }
      const entry: PeriodicAssessmentSession = {
        id,
        subjectId: String(s.subjectId),
        semester: s.semester,
        type: effectiveType,
        title: String(s.title || `Ulangan ${effectiveType}`).trim().slice(0, 80),
        date: String(s.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
        scores: cleanScores,
      };
      const idx = cls.periodicAssessments.findIndex((p) => p.id === id);
      if (idx !== -1) {
        cls.periodicAssessments[idx] = entry;
      } else {
        cls.periodicAssessments.push(entry);
      }
      savedCount += 1;
    }

    if (isMonthlyWajibMode) {
      cls.grades = syncMonthlyWajibToTulisGrades(
        cls.students,
        cls.subjects,
        cls.grades,
        cls.periodicAssessments
      );
    }

    logActor(
      db,
      req,
      'SAVE_PERIODIC_ASSESSMENT',
      `Menyimpan ${savedCount} sesi ulangan berkala di ${cls.name}${isMonthlyWajibMode ? ' (sinkron otomatis ke Nilai Tulis mapel wajib)' : ''}.`,
      cls
    );
    writeDb(db);
    res.json({ periodicAssessments: cls.periodicAssessments, grades: cls.grades });
  });

  app.delete(
    '/api/classes/:classId/periodic-assessments/:sessionId',
    requireClassOrAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const db = readDb();
      const cls = db.classes.find((c) => c.id === req.params.classId);
      if (!cls) {
        res.status(404).json({ error: 'Kelas tidak ditemukan.' });
        return;
      }
      cls.periodicAssessments = (cls.periodicAssessments || []).filter(
        (p) => p.id !== req.params.sessionId
      );
      logActor(
        db,
        req,
        'DELETE_PERIODIC_ASSESSMENT',
        `Menghapus sesi ulangan berkala (${req.params.sessionId}) di ${cls.name}.`,
        cls
      );
      writeDb(db);
      res.json({ periodicAssessments: cls.periodicAssessments });
    }
  );

  // Daily Attendance: Upsert daily record with optional notes & auto-sync totals to SemesterExtras
  app.put('/api/classes/:classId/attendance', requireClassOrAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    const record = req.body as Partial<DailyAttendanceRecord>;
    if (!record.date || (record.semester !== 1 && record.semester !== 2)) {
      res.status(400).json({ error: 'Tanggal dan semester wajib diisi.' });
      return;
    }

    const sanitizedStatuses: DailyAttendanceRecord['absentStatuses'] = {};
    if (record.absentStatuses && typeof record.absentStatuses === 'object') {
      for (const [stId, val] of Object.entries(record.absentStatuses)) {
        if (val === 'sakit' || val === 'izin' || val === 'alpa') {
          sanitizedStatuses[stId] = val;
        }
      }
    }

    const sanitizedNotes: Record<string, string> = {};
    if (record.notes && typeof record.notes === 'object') {
      for (const [stId, val] of Object.entries(record.notes)) {
        const trimmed = typeof val === 'string' ? val.trim().slice(0, 200) : '';
        if (trimmed) {
          sanitizedNotes[stId] = trimmed;
        }
      }
    }

    const idx = cls.dailyAttendance.findIndex(
      (d) => d.date === record.date && d.semester === record.semester
    );
    const entry: DailyAttendanceRecord = {
      date: record.date,
      semester: record.semester,
      absentStatuses: sanitizedStatuses,
      notes: sanitizedNotes,
    };

    if (idx !== -1) {
      cls.dailyAttendance[idx] = entry;
    } else {
      cls.dailyAttendance.push(entry);
    }

    syncAttendanceToExtras(cls, record.semester);
    const absCount = Object.keys(sanitizedStatuses).length;
    logActor(
      db,
      req,
      'SAVE_ATTENDANCE',
      `Menyimpan absensi tanggal ${record.date} (Sem ${record.semester}) di ${cls.name} (${absCount} berhalangan).`,
      cls
    );
    writeDb(db);
    res.json({ dailyAttendance: cls.dailyAttendance, extras: cls.extras });
  });

  // Delete a Daily Attendance Date
  app.delete(
    '/api/classes/:classId/attendance/:semester/:date',
    requireClassOrAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const db = readDb();
      const cls = db.classes.find((c) => c.id === req.params.classId);
      if (!cls) {
        res.status(404).json({ error: 'Kelas tidak ditemukan.' });
        return;
      }
      const semester = Number(req.params.semester) as 1 | 2;
      const date = req.params.date;
      cls.dailyAttendance = cls.dailyAttendance.filter(
        (d) => !(d.semester === semester && d.date === date)
      );
      syncAttendanceToExtras(cls, semester);
      logActor(
        db,
        req,
        'DELETE_ATTENDANCE',
        `Menghapus catatan absensi tanggal ${date} (Sem ${semester}) di ${cls.name}.`,
        cls
      );
      writeDb(db);
      res.json({ dailyAttendance: cls.dailyAttendance, extras: cls.extras });
    }
  );

  // Langkah 5: Upsert Kehadiran, Akhlaq, Catatan Wali Kelas & Kenaikan Kelas
  app.put('/api/classes/:classId/extras', requireClassOrAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = readDb();
    const cls = db.classes.find((c) => c.id === req.params.classId);
    if (!cls) {
      res.status(404).json({ error: 'Kelas tidak ditemukan.' });
      return;
    }
    const incoming = Array.isArray(req.body?.extras) ? (req.body.extras as SemesterExtras[]) : [];
    for (const item of incoming) {
      if (!item.studentId || (item.semester !== 1 && item.semester !== 2)) continue;
      const idx = cls.extras.findIndex(
        (e) => e.studentId === item.studentId && e.semester === item.semester
      );
      const record: SemesterExtras = {
        studentId: item.studentId,
        semester: item.semester,
        sakit: Math.max(0, Number(item.sakit || 0)),
        izin: Math.max(0, Number(item.izin || 0)),
        tanpaKeterangan: Math.max(0, Number(item.tanpaKeterangan || 0)),
        akhlaq: item.akhlaq || '',
        catatanWaliKelas: String(item.catatanWaliKelas || ''),
        kenaikanStatus: item.kenaikanStatus || '',
        kenaikanKelas: String(item.kenaikanKelas || '').trim(),
      };
      if (idx !== -1) {
        cls.extras[idx] = record;
      } else {
        cls.extras.push(record);
      }
    }
    logActor(
      db,
      req,
      'UPDATE_EXTRAS',
      `Memperbarui catatan wali kelas, akhlaq & status kenaikan di ${cls.name}.`,
      cls
    );
    writeDb(db);
    res.json({ extras: cls.extras });
  });

  // DigitalFalak Public API Proxy (SSRF-safe fixed origin + 15-min TTL cache + offline fallback)
  const falakCache = new Map<string, { expiresAt: number; payload: unknown }>();
  const FALAK_TTL_MS = 15 * 60 * 1000;

  async function fetchFalakCached<T>(
    cacheKey: string,
    url: string,
    fallback: () => T,
    mapRemote: (json: Record<string, unknown>) => T | null
  ): Promise<T> {
    const hit = falakCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.payload as T;
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const resp = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      clearTimeout(timeout);
      if (resp.ok) {
        const raw = (await resp.json()) as Record<string, unknown>;
        const mapped = mapRemote(raw);
        if (mapped) {
          falakCache.set(cacheKey, { expiresAt: Date.now() + FALAK_TTL_MS, payload: mapped });
          return mapped;
        }
      }
    } catch {
      // Fall back gracefully when offline or rate-limited
    }
    return fallback();
  }

  function parseBoundedNum(val: unknown, fallback: number, min: number, max: number): number {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  app.get('/api/falak/prayer', async (req: Request, res: Response) => {
    const now = new Date();
    const tgl = Math.trunc(parseBoundedNum(req.query.tgl, now.getDate(), 1, 31));
    const bln = Math.trunc(parseBoundedNum(req.query.bln, now.getMonth() + 1, 1, 12));
    const lat = parseBoundedNum(req.query.lat, -2.5833, -90, 90);
    const lon = parseBoundedNum(req.query.lon, 115.3833, -180, 180);
    const tz = parseBoundedNum(req.query.tz, 8, -12, 14);

    type PrayerRes = {
      tanggal: string;
      imsak: string;
      shubuh: string;
      terbit: string;
      dhuha: string;
      dzuhur: string;
      ashar: string;
      maghrib: string;
      isya: string;
      selisih?: string;
      bayangan_qiblat?: string;
      source: 'digitalfalak' | 'offline-fallback';
    };

    const url = `https://www.digitalfalak.com/api.php?tgl=${tgl}&bln=${bln}&lat=${lat}&lon=${lon}&tz=${tz}`;
    const result = await fetchFalakCached<PrayerRes>(
      `prayer:${tgl}:${bln}:${lat.toFixed(2)}:${lon.toFixed(2)}:${tz}`,
      url,
      () => ({
        tanggal: `${String(tgl).padStart(2, '0')}-${String(bln).padStart(2, '0')}-${now.getFullYear()}`,
        imsak: '04:40',
        shubuh: '04:50',
        terbit: '06:08',
        dhuha: '06:34',
        dzuhur: '12:14',
        ashar: '15:35',
        maghrib: '18:18',
        isya: '19:30',
        selisih: '0 menit',
        bayangan_qiblat: '16:12',
        source: 'offline-fallback',
      }),
      (raw) => {
        if (raw.status !== 'success' || !raw.data || typeof raw.data !== 'object') return null;
        const d = raw.data as Record<string, string>;
        return {
          tanggal: String(d.tanggal || ''),
          imsak: String(d.imsak || '-'),
          shubuh: String(d.shubuh || '-'),
          terbit: String(d.terbit || '-'),
          dhuha: String(d.dhuha || '-'),
          dzuhur: String(d.dzuhur || '-'),
          ashar: String(d.ashar || '-'),
          maghrib: String(d.maghrib || '-'),
          isya: String(d.isya || '-'),
          selisih: d.selisih ? String(d.selisih) : undefined,
          bayangan_qiblat: d.bayangan_qiblat ? String(d.bayangan_qiblat) : undefined,
          source: 'digitalfalak',
        };
      }
    );
    res.json(result);
  });

  app.get('/api/falak/qibla', async (req: Request, res: Response) => {
    const lat = parseBoundedNum(req.query.lat, -2.5833, -90, 90);
    const lon = parseBoundedNum(req.query.lon, 115.3833, -180, 180);

    type QiblaRes = {
      arah_kiblat: string;
      degree: number;
      catatan: string;
      source: 'digitalfalak' | 'offline-fallback';
    };

    const url = `https://www.digitalfalak.com/api/kiblat.php?lat=${lat}&lon=${lon}`;
    const result = await fetchFalakCached<QiblaRes>(
      `qibla:${lat.toFixed(3)}:${lon.toFixed(3)}`,
      url,
      () => {
        const deg = computeQiblaDegreeFallback(lat, lon);
        return {
          arah_kiblat: `${formatDegreeDms(deg)} (Barat Laut)`,
          degree: deg,
          catatan: 'Perhitungan falakiyah lokal searah jarum jam dari Utara Sejati.',
          source: 'offline-fallback',
        };
      },
      (raw) => {
        if (raw.status !== 'success' || !raw.data || typeof raw.data !== 'object') return null;
        const d = raw.data as Record<string, string>;
        return {
          arah_kiblat: String(d.arah_kiblat || ''),
          degree: parseQiblaAzimuthDegree(d.arah_kiblat, lat, lon),
          catatan: String(d.catatan || 'Arah kiblat diukur dari Utara Sejati searah jarum jam.'),
          source: 'digitalfalak',
        };
      }
    );
    res.json(result);
  });

  app.get('/api/falak/calendar', async (req: Request, res: Response) => {
    const now = new Date();
    const tgl = Math.trunc(parseBoundedNum(req.query.tgl, now.getDate(), 1, 31));
    const bln = Math.trunc(parseBoundedNum(req.query.bln, now.getMonth() + 1, 1, 12));
    const thn = Math.trunc(parseBoundedNum(req.query.thn, now.getFullYear(), 1900, 2100));
    const lat = parseBoundedNum(req.query.lat, -2.5833, -90, 90);
    const lon = parseBoundedNum(req.query.lon, 115.3833, -180, 180);
    const tz = parseBoundedNum(req.query.tz, 8, -12, 14);

    type CalRes = {
      masehi: string;
      hijriah: { tanggal: number; bulan: number; nama_bulan: string; tahun: number };
      source: 'digitalfalak' | 'offline-fallback';
    };

    const iso = `${thn}-${String(bln).padStart(2, '0')}-${String(tgl).padStart(2, '0')}`;
    const url = `https://www.digitalfalak.com/api/kalender.php?tgl=${tgl}&bln=${bln}&thn=${thn}&lat=${lat}&lon=${lon}&tz=${tz}`;

    const result = await fetchFalakCached<CalRes>(
      `cal:${iso}:${lat.toFixed(2)}:${lon.toFixed(2)}:${tz}`,
      url,
      () => {
        const h = toHijriParts(iso);
        return {
          masehi: iso,
          hijriah: {
            tanggal: h.day,
            bulan: h.month,
            nama_bulan: h.monthName,
            tahun: h.year,
          },
          source: 'offline-fallback',
        };
      },
      (raw) => {
        if (raw.status !== 'success' || !raw.data || typeof raw.data !== 'object') return null;
        const d = raw.data as {
          masehi?: string;
          hijriah?: { tanggal: number; bulan: number; nama_bulan: string; tahun: number };
        };
        if (!d.hijriah) return null;
        return {
          masehi: String(d.masehi || iso),
          hijriah: d.hijriah,
          source: 'digitalfalak',
        };
      }
    );
    res.json(result);
  });

  // Vite Dev Middleware or Production Static Files
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(process.cwd(), 'dist');

  if (!isProd || !fs.existsSync(distPath)) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server E-Rapor Nurul Muhibbin berjalan di http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
