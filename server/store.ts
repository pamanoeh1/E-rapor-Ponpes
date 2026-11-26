import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AcademicCalendarConfig,
  ActivityActorRole,
  ActivityLogEntry,
  ClassRecord,
  PublicClassSummary,
  SchoolSettings,
  SemesterExtras,
  Student,
  Subject,
  SubjectGrade,
  TataTertibContent,
} from '../src/types/rapor.ts';
import { angkaKeHuruf, DEFAULT_ATTENDANCE_WEIGHTS } from '../src/utils/calculations.ts';
import { OFFICIAL_ACADEMIC_CALENDAR } from '../src/utils/calendarPreset.ts';

export interface DatabaseSchema {
  settings: SchoolSettings;
  adminPinHash: string | null;
  tataTertib: TataTertibContent;
  academicCalendar: AcademicCalendarConfig;
  activityLogs: ActivityLogEntry[];
  classes: ClassRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'rapor-db.json');

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SESSION_SECRET;
}

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPin(pin: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(pin, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function verifyPlaintextConstantTime(input: string, expected: string): boolean {
  const a = Buffer.from(input, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface TokenPayload {
  role: 'admin' | 'wali_kelas';
  classId?: string;
  exp: number;
}

export function signToken(payload: Omit<TokenPayload, 'exp'>): string {
  const full: TokenPayload = {
    ...payload,
    exp: Date.now() + 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function createDefaultSubjects(prefix: string): Subject[] {
  const names = [
    'Shoraf',
    'Nahwu',
    'Tauhid',
    'Fiqh',
    'Faraidl',
    'Tajwid',
    'Akhlaq',
    'Tafsir',
    'Hadits',
    'Tarikh',
    "Ushul / Qawa'idl Fiqh",
    'Ushul Tafsir',
    'Ushul Hadits',
    'Balaghah',
    'Mantiq',
    'Arudl',
    'Bahasa Arab',
  ];
  const wajibDefaults = new Set(['Shoraf', 'Nahwu', 'Tauhid', 'Fiqh']);
  return names.map((name, idx) => ({
    id: `${prefix}-sub-${idx + 1}`,
    name,
    order: idx + 1,
    bacaPercent: 50,
    tulisPercent: 50,
    absensiPercent: 0,
    isWajib: wajibDefaults.has(name),
    componentWeights: {
      enabled: false,
      tugasPercent: 20,
      ulanganPercent: 30,
      ujianPercent: 50,
    },
  }));
}

export const DEFAULT_TATA_TERTIB: TataTertibContent = {
  tataTertibTitle: 'TATA TERTIB SANTRI PUTERA',
  tataTertibSubtitle: 'PONDOK PESANTREN & PANTI YATAMA\nNURUL MUHIBBIN',
  tataTertibItems: [
    'Selalu mengikuti pelajaran, kegiatan dengan rajin dan tekun serta mengikuti segala peraturan-peraturannya.',
    "Sholat Fardhu lima waktu berjama'ah di Mushalla sampai selesai wirid dan sholat sunnat sesudahnya (Zhuhur, Magrib dan Isya).",
    'Membayar iuran dan sumbangan suka rela untuk pengajar sebelum tanggal 05 setiap bulan dan sumbangan sosial setiap hari ahad.',
    "Mengenakan seragam pondok pesantren apabila menghadiri undangan atas nama pon - pes atau mengikuti pelajaran sehari-hari (pakai sarung, Kemeja lengan Panjang warna putih dan kupiah putih) serta pakaian putih mengikuti pengajian malam selasa dan malam jum'at.",
    'Memasak, mandi, Qadha hajat, parkir sepeda, tidur, menjemur pakaian dan lain-lain mesti pada tempat yang sudah ditentukan.',
    'Memelihara kebersihan dan kelestarian Pondok Pesantren dengan tidak membuang sampah sembarangan dan tidak mengotori / merusak bangunan atau sarana lainnya.',
    'Selalu siap melaksanakan tugas apabila ditunjuk oleh pengasuh, seksi pengajar seperti menghadiri undangan, gotong royong atau kegiatan ibadah serta pendidikan.',
    'Tidak boleh keluar kompleks pada hari libur sesudah jam 17.00 s/d 06.30 kecuali dapat izin dari petugas sekretariat dan tidak boleh masuk kompleks pada hari dan jam seperti di atas kecuali melapor kepada petugas sekretariat.',
    'Tidak boleh melakukan kegiatan di luar kamar sesudah jam 22.15 s/d 02.00, untuk Malam Selasa jam 22.45 s/d 02.00 kecuali untuk qadha hajat, bersuci atau kegiatan Ponpes.',
    'Tidak boleh membawa keluarga atau siapa saja memasuki kawasan asrama sebelum ada izin dari petugas sekretariat.',
    'Tidak boleh membawa barang yang tidak ada hubungannya dengan pendidikan dan keperluan pondok sehari-hari (seperti HP, Alat-alat mainan dan hiburan) demikian pula tidak boleh membawa buku majalah atau apa saja namanya yang sifatnya hiburan, dongeng, roman, atau ajaran yang tidak sesuai dengan program pendidikan Pondok Pesantren.',
    'Tidak boleh belajar di luar kompleks sebelum ada izin dari Pengasuh dan tidak boleh menjadi anggota partai / organisasi sosial kemasyarakatan tertentu.',
    'Tidak boleh merokok bagi santri, baik di dalam kompleks maupun di luar kompleks.',
    'Tidak boleh bersenda gurau yang mengakibatkan teman yang lain merasa terganggu.',
    'Tidak ada izin keluar kompleks pada hari tidak libur kecuali santri yang sakit dan dimintakan izin oleh petugas kesehatan atau dijemput orang tua / wali, dan bila keluar kompleks tanpa izin kami anggap berhenti secara tidak hormat.',
    'Segera melaporkan kepada pengasuh atau pengajar apabila mengetahui santri berbuat mungkar atau yang merusak citra pondok pesantren apabila tidak mampu menegurnya atau tidak berhenti sesudah ditegur baik di dalam atau di luar kompleks.',
    'Menjaga diri selaku penuntut ilmu dari hal-hal yang merusak atau menurunkan kepercayaan kepada thalabatul ilmi atau lembaga pendidikan pondok pesantren.',
    'Menjunjung tinggi perintah agama dan menjauhi yang dilarangnya serta tidak melakukan hal - hal yang bertentangan dengan pemerintah / Undang-undang Republik Indonesia.',
  ],
  tataTertibClosing:
    'Demikian tata tertib yang pelaksanaannya diawasi oleh pengasuh, koordinator seksi, seksi keamanan dan ketertiban, santri yang tidak mentaati tata tertib tersebut akan dipanggil oleh pengasuh atau koordinator seksi atau ketua sekamtib untuk diberikan salah satu dari tiga sangsi, diberi teguran / peringatan, diberi hukuman yang sifatnya pembinaan atau diberhentikan dengan tidak hormat.',
  ketentuanTitle: 'KETERANGAN - KETERANGAN\nTATA TERTIB DISIPLIN PELAJARAN',
  fakWajibHeading: 'A. FAK WAJIB (NILAI STANDAR RATA-RATA : 6)',
  fakWajibList: ['Fiqh', 'Tauhid', 'Nahwu', 'Sharf'],
  izinKeluarHeading: 'B. IZIN KELUAR KOMPLEK / IZIN TERLAMBAT MASUK',
  izinKeluarItems: [
    'Sebanyak lebih 10 x dalam 1 tahun, maka akan dikenakan sangsi : Tidak Naik Kelas',
  ],
  izinPelajaranHeading: 'C. IZIN TIDAK MENGIKUTI PELAJARAN',
  izinPelajaranItems: [
    'Sebanyak 40 x dalam 1 tahun, Disyaratkan nilai rata-rata Fak Wajib : (6,5) untuk Naik Kelas',
    'Sebanyak 41 x s/d 50 x dalam 1 tahun, Disyaratkan nilai rata-rata Fak Wajib : (7) untuk Naik Kelas',
    'Sebanyak 51 x s/d 60 x dalam 1 tahun, Disyaratkan nilai rata-rata Fak Wajib : (7,5) untuk Naik Kelas',
  ],
  tujuanTataTertibHeading: 'TUJUAN TATA TERTIB',
  tujuanTataTertibText:
    'Supaya apabila tertinggal pelajaran, seperti karena izin keluar, maka menjadi terpacu mengulang pelajaran kembali, dengan acuan nilai yang sudah ditentukan tersebut dan agar jangan ditinggalkan sama sekali.',
  pelanggaranFatalHeading: 'PELANGGARAN – PELANGGARAN FATAL',
  pelanggaranFatalSubheading: 'YANG SANGSINYA DI SKORSING ATAU DIBERHENTIKAN',
  pelanggaranFatalItems: [
    'Mencuri',
    'Merokok',
    'Membawa Hp',
    'Keluar tanpa izin',
    'Melakukan tindak pidana',
    'Melakukan hubungan terlarang sesama / lawan jenis',
    'Mengikuti ajaran / aliran yang bertentangan dengan program pendidikan Pondok Pesantren',
    'Membawa tamu ke dalam kawasan Pondok tanpa izin dari petugas sekretariat',
    'Mengajak santri lain untuk melanggar Tata Tertib',
  ],
  nasehatHeading: 'NASEHAT - NASEHAT\nPENGASUH',
  nasehatItems: [
    '“Tidak akan sukses seseorang, baik dalam urusan dunia maupun akhirat kecuali dengan disiplin.”',
    '“Bersungguh-sungguhlah Belajar, Muthala’ah dan Berkelakuan yang baik, karna dengan 3 hal itulah kalian akan sukses menggunakan masa muda.”',
    '“Kehilangan masa muda itu adalah kehilangan segalanya !”',
  ],
};

function createSeedGradesForClass1A(subjects: Subject[]): SubjectGrade[] {
  // 0-10 scale matching Pondok Pesantren Nurul Muhibbin evaluation sheet
  const scoresByStudent: Record<string, Array<[number, number]>> = {
    'st-1a-1': [
      [8.0, 8.5], [8.0, 7.6], [7.0, 6.5], [8.0, 7.0], [8.0, 9.0], [7.5, 9.0], [8.0, 8.5], [7.0, 8.5], [8.0, 9.0],
      [8.0, 7.0], [8.0, 8.5], [7.5, 8.0], [8.0, 7.5], [7.5, 8.0], [7.0, 7.5], [7.5, 7.5], [8.5, 9.0],
    ],
    'st-1a-2': [
      [7.5, 6.8], [7.5, 5.5], [6.5, 5.0], [7.0, 6.5], [8.0, 7.0], [7.0, 8.5], [7.5, 8.0], [6.0, 7.5], [7.5, 7.5],
      [7.0, 6.5], [6.5, 7.0], [6.5, 6.8], [6.5, 7.0], [6.0, 6.5], [5.5, 6.0], [6.0, 6.5], [7.5, 7.8],
    ],
    'st-1a-3': [
      [8.5, 9.0], [8.5, 8.5], [8.5, 8.5], [8.5, 8.0], [9.0, 9.5], [8.5, 9.0], [9.0, 9.5], [8.5, 9.0], [9.0, 9.0],
      [8.5, 8.5], [8.5, 9.0], [8.5, 8.5], [8.5, 8.5], [8.0, 8.5], [8.0, 8.5], [8.0, 8.0], [9.0, 9.5],
    ],
  };

  const result: SubjectGrade[] = [];
  for (const [studentId, pairs] of Object.entries(scoresByStudent)) {
    subjects.forEach((sub, idx) => {
      const [b1, t1] = pairs[idx] ?? [7.5, 7.5];
      const b2 = Math.min(10, Math.round((b1 + 0.3) * 10) / 10);
      const t2 = Math.min(10, Math.round((t1 + 0.2) * 10) / 10);
      result.push({
        studentId,
        subjectId: sub.id,
        semester: 1,
        bacaAngka: b1,
        bacaHuruf: angkaKeHuruf(b1),
        tulisAngka: t1,
        tulisHuruf: angkaKeHuruf(t1),
        tugas: null,
        ulangan: null,
        ujian: null,
      });
      result.push({
        studentId,
        subjectId: sub.id,
        semester: 2,
        bacaAngka: b2,
        bacaHuruf: angkaKeHuruf(b2),
        tulisAngka: t2,
        tulisHuruf: angkaKeHuruf(t2),
        tugas: null,
        ulangan: null,
        ujian: null,
      });
    });
  }
  return result;
}

const DEFAULT_SETTINGS: SchoolSettings = {
  schoolName: 'PONDOK PESANTREN & PANTI YATAMA NURUL MUHIBBIN',
  academicYear: '1447-1448 H / 2026-2027 M',
  academicYears: ['2025 / 2026', '1447-1448 H / 2026-2027 M'],
  headmasterName: 'KH. Muhammad Bakhiet, AM',
  headmasterTitle: 'Pimpinan / Pengasuh',
  location: 'Barabai',
  nilaiMinimal: 6,
  skemaKenaikan: 'skema_2',
  periodicScheme: 'bebas',
  attendanceWeights: { ...DEFAULT_ATTENDANCE_WEIGHTS },
  printTemplate: 'executive',
  printFormatting: {
    fontFamily: 'times',
    fontSizePt: 11,
    lineHeight: 1.38,
    tableHeaderBg: '#ecf5ee',
    tableHeaderText: '#0f172a',
    tableCellPad: 'normal',
    tableBorderPx: 1,
    tableZebra: false,
    nilaiLayout: 'standar',
  },
  kopSurat: {
    enabled: true,
    showLogo: true,
    line1: 'PONDOK PESANTREN & PANTI YATAMA NURUL MUHIBBIN',
    line2: 'SEKRETARIAT PENDIDIKAN DINIYAH PUTERA',
    line3: 'Barabai, Kab. Hulu Sungai Tengah, Kalimantan Selatan',
    borderStyle: 'double',
    align: 'center',
    line1Pt: 12,
    line2Pt: 9.5,
    textColor: '#000000',
  },
  appLogoUrl: '',
  kopLogoUrl: '',
  faviconUrl: '',
};

export const DEFAULT_ACADEMIC_CALENDAR: AcademicCalendarConfig = OFFICIAL_ACADEMIC_CALENDAR;

function createInitialDb(): DatabaseSchema {
  const subs1A = createDefaultSubjects('1a');
  const subs1B = createDefaultSubjects('1b');
  const subs2A = createDefaultSubjects('2a');
  const subsArchive = createDefaultSubjects('arch-1a');

  const students1A: Student[] = [
    {
      id: 'st-1a-1',
      classId: 'kelas-1a',
      noInduk: '2026001',
      namaLengkap: 'Ahmad Zaini Arifin',
      statusAktif: 'aktif',
      jenisKelamin: 'Laki-laki',
      tempatLahir: 'Barabai',
      tanggalLahir: '14 Rabiul Awal 1433 H / 7 Februari 2012',
      agama: 'Islam',
      anakKe: '2 (Dua)',
      statusKeluarga: 'Anak Kandung',
      alamatSantri: 'Jl. Murakata No. 18, Barabai, Kab. Hulu Sungai Tengah',
      diterimaKelas: '1A (Satu A)',
      diterimaTanggal: '15 Juli 2026',
      sekolahAsalNama: 'MIN 1 Hulu Sungai Tengah',
      sekolahAsalAlamat: 'Barabai, Kalimantan Selatan',
      noSttb: 'MI-15/00412/2026',
      namaAyah: 'H. Muhammad Yusuf',
      namaIbu: 'Hj. Siti Fatimah',
      alamatOrtu: 'Jl. Murakata No. 18, Barabai, Kab. Hulu Sungai Tengah',
      pekerjaanOrtu: 'Wiraswasta',
      namaWali: '-',
      alamatWali: '-',
      pekerjaanWali: '-',
    },
    {
      id: 'st-1a-2',
      classId: 'kelas-1a',
      noInduk: '2026002',
      namaLengkap: 'Muhammad Nuruddin',
      statusAktif: 'aktif',
      jenisKelamin: 'Laki-laki',
      tempatLahir: 'Kandangan',
      tanggalLahir: '22 Juni 2012',
      agama: 'Islam',
      anakKe: '1 (Satu)',
      statusKeluarga: 'Yatim',
      alamatSantri: 'Desa Sungai Raya, Kec. Sungai Raya, Kab. HSS',
      diterimaKelas: '1A (Satu A)',
      diterimaTanggal: '15 Juli 2026',
      sekolahAsalNama: 'SDN 2 Sungai Raya',
      sekolahAsalAlamat: 'Kandangan, Kab. Hulu Sungai Selatan',
      noSttb: 'DN-15/00891/2026',
      namaAyah: 'Alm. Abdurrahman',
      namaIbu: 'Halimah',
      alamatOrtu: 'Desa Sungai Raya, Kec. Sungai Raya, Kab. HSS',
      pekerjaanOrtu: 'Penjahit',
      namaWali: 'H. Gazali Rahman',
      alamatWali: 'Desa Sungai Raya, Kab. HSS',
      pekerjaanWali: 'Petani',
    },
    {
      id: 'st-1a-3',
      classId: 'kelas-1a',
      noInduk: '2026003',
      namaLengkap: 'Abdullah Syafiq',
      statusAktif: 'aktif',
      jenisKelamin: 'Laki-laki',
      tempatLahir: 'Amuntai',
      tanggalLahir: '3 Oktober 2011',
      agama: 'Islam',
      anakKe: '3 (Tiga)',
      statusKeluarga: 'Anak Kandung',
      alamatSantri: 'Jl. Norman Umar No. 45, Amuntai, Kab. HSU',
      diterimaKelas: '1A (Satu A)',
      diterimaTanggal: '15 Juli 2026',
      sekolahAsalNama: 'SDN Kebun Sari 1',
      sekolahAsalAlamat: 'Amuntai Tengah, Kalimantan Selatan',
      noSttb: 'DN-15/00954/2026',
      namaAyah: 'Ustadz H. Mahfuzh',
      namaIbu: 'Norlaila',
      alamatOrtu: 'Jl. Norman Umar No. 45, Amuntai, Kab. HSU',
      pekerjaanOrtu: 'Guru Agama',
      namaWali: '-',
      alamatWali: '-',
      pekerjaanWali: '-',
    },
  ];

  const extras1A: SemesterExtras[] = [
    {
      studentId: 'st-1a-1',
      semester: 1,
      sakit: 1,
      izin: 0,
      tanpaKeterangan: 0,
      akhlaq: 'Baik',
      catatanWaliKelas: 'Pertahankan kedisiplinan dalam muthalaah kitab kuning dan sholat berjamaah.',
      kenaikanStatus: '',
      kenaikanKelas: '',
    },
    {
      studentId: 'st-1a-1',
      semester: 2,
      sakit: 0,
      izin: 1,
      tanpaKeterangan: 0,
      akhlaq: 'Baik',
      catatanWaliKelas: 'Alhamdulillah nilai Fak Wajib sangat baik. Terus tingkatkan hafalan kaidah Nahwu dan Shoraf.',
      kenaikanStatus: 'naik',
      kenaikanKelas: '2A',
    },
    {
      studentId: 'st-1a-2',
      semester: 1,
      sakit: 2,
      izin: 1,
      tanpaKeterangan: 0,
      akhlaq: 'Baik',
      catatanWaliKelas: 'Perlu pendampingan tambahan pada Tauhid dan Fiqh tulisan.',
      kenaikanStatus: '',
      kenaikanKelas: '',
    },
    {
      studentId: 'st-1a-2',
      semester: 2,
      sakit: 1,
      izin: 1,
      tanpaKeterangan: 0,
      akhlaq: 'Baik',
      catatanWaliKelas: 'Menunjukkan perkembangan yang menggembirakan di semester genap. Tetap istiqamah.',
      kenaikanStatus: 'naik',
      kenaikanKelas: '2A',
    },
    {
      studentId: 'st-1a-3',
      semester: 1,
      sakit: 0,
      izin: 0,
      tanpaKeterangan: 0,
      akhlaq: 'Baik',
      catatanWaliKelas: 'Sangat menonjol dalam Fiqh dan Bahasa Arab. Jadilah teladan bagi santri lain.',
      kenaikanStatus: '',
      kenaikanKelas: '',
    },
    {
      studentId: 'st-1a-3',
      semester: 2,
      sakit: 0,
      izin: 0,
      tanpaKeterangan: 0,
      akhlaq: 'Baik',
      catatanWaliKelas: 'Prestasi sangat memuaskan dan kehadiran sempurna sepanjang tahun ajaran.',
      kenaikanStatus: 'naik',
      kenaikanKelas: '2A',
    },
  ];

  return {
    settings: DEFAULT_SETTINGS,
    adminPinHash: null,
    tataTertib: DEFAULT_TATA_TERTIB,
    academicCalendar: DEFAULT_ACADEMIC_CALENDAR,
    activityLogs: [
      {
        id: 'log-init',
        timestamp: new Date().toISOString(),
        actorRole: 'admin',
        actorLabel: 'Sistem Awal',
        action: 'INIT_SYSTEM',
        summary: 'Inisialisasi sistem E-Rapor Nurul Muhibbin & data contoh.',
      },
    ],
    classes: [
      {
        id: 'kelas-1a',
        name: 'Kelas 1A',
        tingkat: 'Tingkat 1 (Wustha/Ula)',
        academicYear: '1447-1448 H / 2026-2027 M',
        waliKelas: 'Ustadz Ahmad Fauzi, S.Pd.I',
        pinHash: null,
        subjects: subs1A,
        students: students1A,
        grades: createSeedGradesForClass1A(subs1A),
        periodicAssessments: [],
        extras: extras1A,
        dailyAttendance: [
          {
            date: '2026-08-03',
            semester: 1,
            absentStatuses: { 'st-1a-1': 'sakit', 'st-1a-2': 'izin' },
            notes: { 'st-1a-1': 'Demam ringan', 'st-1a-2': 'Acara keluarga' },
          },
          {
            date: '2026-08-04',
            semester: 1,
            absentStatuses: { 'st-1a-2': 'sakit' },
            notes: { 'st-1a-2': 'Istirahat di klinik pondok' },
          },
        ],
      },
      {
        id: 'kelas-1b',
        name: 'Kelas 1B',
        tingkat: 'Tingkat 1 (Wustha/Ula)',
        academicYear: '1447-1448 H / 2026-2027 M',
        waliKelas: 'Ustadz Muhammad Ridwan',
        pinHash: null,
        subjects: subs1B,
        students: [],
        grades: [],
        periodicAssessments: [],
        extras: [],
        dailyAttendance: [],
      },
      {
        id: 'kelas-2a',
        name: 'Kelas 2A',
        tingkat: 'Tingkat 2',
        academicYear: '1447-1448 H / 2026-2027 M',
        waliKelas: 'Ustadz H. Abdurrahman, Lc.',
        pinHash: null,
        subjects: subs2A,
        students: [],
        grades: [],
        periodicAssessments: [],
        extras: [],
        dailyAttendance: [],
      },
      {
        id: 'kelas-1a-2025',
        name: 'Kelas 1A',
        tingkat: 'Tingkat 1 (Arsip)',
        academicYear: '2025 / 2026',
        waliKelas: 'Ustadz Ahmad Fauzi, S.Pd.I',
        pinHash: null,
        subjects: subsArchive,
        students: [
          {
            ...students1A[0],
            id: 'st-arch-1',
            classId: 'kelas-1a-2025',
            noInduk: '2025001',
            namaLengkap: 'Muhammad Sahal',
          },
        ],
        grades: subsArchive.map((sub) => ({
          studentId: 'st-arch-1',
          subjectId: sub.id,
          semester: 2,
          bacaAngka: 8,
          bacaHuruf: 'Delapan',
          tulisAngka: 8.5,
          tulisHuruf: 'Delapan Koma Lima',
          tugas: null,
          ulangan: null,
          ujian: null,
        })),
        periodicAssessments: [],
        extras: [
          {
            studentId: 'st-arch-1',
            semester: 2,
            sakit: 0,
            izin: 0,
            tanpaKeterangan: 0,
            akhlaq: 'Baik',
            catatanWaliKelas: 'Arsip tahun ajaran 2025/2026.',
            kenaikanStatus: 'naik',
            kenaikanKelas: '2A',
          },
        ],
        dailyAttendance: [],
      },
    ],
  };
}

function migrateDb(raw: DatabaseSchema): DatabaseSchema {
  const settings: SchoolSettings = {
    ...DEFAULT_SETTINGS,
    ...raw.settings,
    periodicScheme: raw.settings?.periodicScheme === 'bulanan_wajib' ? 'bulanan_wajib' : 'bebas',
    academicYears:
      Array.isArray(raw.settings?.academicYears) && raw.settings.academicYears.length > 0
        ? raw.settings.academicYears
        : [raw.settings?.academicYear || DEFAULT_SETTINGS.academicYear],
    attendanceWeights: {
      ...DEFAULT_ATTENDANCE_WEIGHTS,
      ...(raw.settings?.attendanceWeights || {}),
    },
    printFormatting: {
      ...DEFAULT_SETTINGS.printFormatting,
      ...(raw.settings?.printFormatting || {}),
    },
    kopSurat: {
      ...DEFAULT_SETTINGS.kopSurat,
      ...(raw.settings?.kopSurat || {}),
    },
    appLogoUrl: typeof raw.settings?.appLogoUrl === 'string' ? raw.settings.appLogoUrl : '',
    kopLogoUrl: typeof raw.settings?.kopLogoUrl === 'string' ? raw.settings.kopLogoUrl : '',
    faviconUrl: typeof raw.settings?.faviconUrl === 'string' ? raw.settings.faviconUrl : '',
  };

  const classes: ClassRecord[] = (raw.classes || []).map((cls) => ({
    ...cls,
    subjects: (cls.subjects || []).map((s) => ({
      ...s,
      absensiPercent: Number(s.absensiPercent ?? 0),
      isWajib: Boolean(s.isWajib),
    })),
    students: (cls.students || []).map((st) => ({
      ...st,
      statusAktif: st.statusAktif || 'aktif',
    })),
    periodicAssessments: Array.isArray(cls.periodicAssessments) ? cls.periodicAssessments : [],
    dailyAttendance: Array.isArray(cls.dailyAttendance) ? cls.dailyAttendance : [],
  }));

  return {
    ...raw,
    settings,
    tataTertib: { ...DEFAULT_TATA_TERTIB, ...(raw.tataTertib || {}) },
    academicCalendar: raw.academicCalendar?.events
      ? {
          ...DEFAULT_ACADEMIC_CALENDAR,
          ...raw.academicCalendar,
          monthCount: raw.academicCalendar.monthCount === 12 ? 12 : 13,
        }
      : DEFAULT_ACADEMIC_CALENDAR,
    activityLogs: Array.isArray(raw.activityLogs) ? raw.activityLogs : [],
    classes,
  };
}

export function appendActivityLog(
  db: DatabaseSchema,
  entry: {
    actorRole: ActivityActorRole;
    actorLabel: string;
    classId?: string;
    className?: string;
    action: string;
    summary: string;
  }
): void {
  if (!Array.isArray(db.activityLogs)) {
    db.activityLogs = [];
  }
  db.activityLogs.unshift({
    id: `log-${crypto.randomBytes(4).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (db.activityLogs.length > 500) {
    db.activityLogs = db.activityLogs.slice(0, 500);
  }
}

let cachedDb: DatabaseSchema | null = null;

export function readDb(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDb();
    writeDb(initial);
    return initial;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as DatabaseSchema;
    cachedDb = migrateDb(raw);
    return cachedDb;
  } catch {
    const initial = createInitialDb();
    writeDb(initial);
    return initial;
  }
}

export function writeDb(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  cachedDb = db;
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function toPublicClassSummary(cls: ClassRecord): PublicClassSummary {
  return {
    id: cls.id,
    name: cls.name,
    tingkat: cls.tingkat,
    academicYear: cls.academicYear,
    waliKelas: cls.waliKelas,
    studentCount: cls.students.length,
    pinConfigured: Boolean(cls.pinHash),
  };
}
