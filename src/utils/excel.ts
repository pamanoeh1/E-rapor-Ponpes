import * as XLSX from 'xlsx';
import type { Student, Subject, SubjectGrade } from '../types/rapor';
import { angkaKeHuruf } from './calculations';

export const BIODATA_HEADERS = [
  'No. Induk',
  'Nama Lengkap',
  'Status Aktif',
  'Jenis Kelamin',
  'Tempat Lahir',
  'Tanggal Lahir',
  'Agama',
  'Anak Ke-',
  'Status dalam Keluarga',
  'Alamat Santri',
  'Diterima Kelas',
  'Diterima Tanggal',
  'Sekolah Asal Nama',
  'Sekolah Asal Alamat',
  'No. STTB',
  'Nama Ayah',
  'Nama Ibu',
  'Alamat Orang Tua',
  'Pekerjaan Orang Tua',
  'Nama Wali',
  'Alamat Wali',
  'Pekerjaan Wali',
] as const;

export const ADMIN_MASTER_HEADERS = ['Kelas', ...BIODATA_HEADERS] as const;

export function downloadStudentTemplate(
  className: string,
  students: Student[] = [],
  includeClassColumn = false
): void {
  const toRow = (s: Student) => {
    const base: Record<string, string> = {
      'No. Induk': s.noInduk,
      'Nama Lengkap': s.namaLengkap,
      'Status Aktif': s.statusAktif === 'tidak_aktif' ? 'Tidak Aktif' : 'Aktif',
      'Jenis Kelamin': s.jenisKelamin,
      'Tempat Lahir': s.tempatLahir,
      'Tanggal Lahir': s.tanggalLahir,
      Agama: s.agama,
      'Anak Ke-': s.anakKe,
      'Status dalam Keluarga': s.statusKeluarga,
      'Alamat Santri': s.alamatSantri,
      'Diterima Kelas': s.diterimaKelas,
      'Diterima Tanggal': s.diterimaTanggal,
      'Sekolah Asal Nama': s.sekolahAsalNama,
      'Sekolah Asal Alamat': s.sekolahAsalAlamat,
      'No. STTB': s.noSttb,
      'Nama Ayah': s.namaAyah,
      'Nama Ibu': s.namaIbu,
      'Alamat Orang Tua': s.alamatOrtu,
      'Pekerjaan Orang Tua': s.pekerjaanOrtu,
      'Nama Wali': s.namaWali,
      'Alamat Wali': s.alamatWali,
      'Pekerjaan Wali': s.pekerjaanWali,
    };
    return includeClassColumn ? { Kelas: className, ...base } : base;
  };

  const sampleRow: Record<string, string> = {
    ...(includeClassColumn ? { Kelas: className || 'Kelas 1A' } : {}),
    'No. Induk': '2026001',
    'Nama Lengkap': 'Muhammad Zaini',
    'Status Aktif': 'Aktif',
    'Jenis Kelamin': 'Laki-laki',
    'Tempat Lahir': 'Barabai',
    'Tanggal Lahir': '12 Mei 2011',
    Agama: 'Islam',
    'Anak Ke-': '1',
    'Status dalam Keluarga': 'Anak Kandung',
    'Alamat Santri': 'Jl. Brigjen H. Hasan Basry, Barabai',
    'Diterima Kelas': className || '1A',
    'Diterima Tanggal': '15 Juli 2026',
    'Sekolah Asal Nama': 'SDN 1 Barabai',
    'Sekolah Asal Alamat': 'Barabai, Kab. Hulu Sungai Tengah',
    'No. STTB': 'DN-15/001234',
    'Nama Ayah': 'H. Abdurrahim',
    'Nama Ibu': 'Hj. Aminah',
    'Alamat Orang Tua': 'Jl. Brigjen H. Hasan Basry, Barabai',
    'Pekerjaan Orang Tua': 'Pedagang',
    'Nama Wali': '-',
    'Alamat Wali': '-',
    'Pekerjaan Wali': '-',
  };

  const rows = students.length > 0 ? students.map(toRow) : [sampleRow];
  const header = includeClassColumn ? [...ADMIN_MASTER_HEADERS] : [...BIODATA_HEADERS];
  const ws = XLSX.utils.json_to_sheet(rows, { header });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Biodata Santri');
  const safeName = className.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(
    wb,
    includeClassColumn
      ? 'Template_Master_Semua_Santri.xlsx'
      : `Template_Biodata_${safeName}.xlsx`
  );
}

function getField(row: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const foundKey = Object.keys(row).find(
      (rk) => rk.trim().toLowerCase() === k.trim().toLowerCase()
    );
    if (foundKey && row[foundKey] !== undefined && row[foundKey] !== null) {
      return String(row[foundKey]).trim();
    }
  }
  return '';
}

export interface ParsedStudentRow extends Omit<Student, 'id'> {
  targetClassName?: string;
}

export async function parseStudentExcel(
  file: File,
  classId: string
): Promise<ParsedStudentRow[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

  const results: ParsedStudentRow[] = [];
  for (const row of rawRows) {
    const namaLengkap = getField(row, ['Nama Lengkap', 'Nama', 'Nama Santri']);
    const noInduk = getField(row, ['No. Induk', 'No Induk', 'NIS', 'Nomor Induk']);
    if (!namaLengkap) continue;

    const rawStatus = getField(row, ['Status Aktif', 'Status', 'Keterangan']).toLowerCase();
    const statusAktif =
      rawStatus.includes('tidak') || rawStatus === 'nonaktif' || rawStatus === 'keluar'
        ? 'tidak_aktif'
        : 'aktif';

    results.push({
      classId,
      targetClassName: getField(row, ['Kelas', 'Nama Kelas', 'Rombel']) || undefined,
      noInduk: noInduk || '-',
      namaLengkap,
      statusAktif,
      jenisKelamin: getField(row, ['Jenis Kelamin', 'JK']) || 'Laki-laki',
      tempatLahir: getField(row, ['Tempat Lahir']),
      tanggalLahir: getField(row, ['Tanggal Lahir', 'Tgl Lahir']),
      agama: getField(row, ['Agama']) || 'Islam',
      anakKe: getField(row, ['Anak Ke-', 'Anak Ke']),
      statusKeluarga: getField(row, ['Status dalam Keluarga', 'Status Keluarga']) || 'Anak Kandung',
      alamatSantri: getField(row, ['Alamat Santri', 'Alamat']),
      diterimaKelas: getField(row, ['Diterima Kelas', 'Diterima di Pontren Kelas']),
      diterimaTanggal: getField(row, ['Diterima Tanggal', 'Diterima di Pontren Tanggal']),
      sekolahAsalNama: getField(row, ['Sekolah Asal Nama', 'Nama Sekolah Asal', 'Sekolah Asal']),
      sekolahAsalAlamat: getField(row, ['Sekolah Asal Alamat', 'Alamat Sekolah Asal']),
      noSttb: getField(row, ['No. STTB', 'No STTB', 'STTB']),
      namaAyah: getField(row, ['Nama Ayah', 'Ayah']),
      namaIbu: getField(row, ['Nama Ibu', 'Ibu']),
      alamatOrtu: getField(row, ['Alamat Orang Tua', 'Alamat Ortu']),
      pekerjaanOrtu: getField(row, ['Pekerjaan Orang Tua', 'Pekerjaan Ortu']),
      namaWali: getField(row, ['Nama Wali', 'Wali']),
      alamatWali: getField(row, ['Alamat Wali']),
      pekerjaanWali: getField(row, ['Pekerjaan Wali']),
    });
  }

  return results;
}

export function downloadGradesTemplate(
  className: string,
  semester: 1 | 2,
  students: Student[],
  subjects: Subject[],
  existingGrades: SubjectGrade[]
): void {
  const gradeLookup = new Map<string, SubjectGrade>();
  for (const g of existingGrades) {
    if (g.semester === semester) {
      gradeLookup.set(`${g.studentId}__${g.subjectId}`, g);
    }
  }

  const headers: string[] = ['No. Induk', 'Nama Santri'];
  for (const sub of subjects) {
    headers.push(`${sub.name} (Baca)`);
    headers.push(`${sub.name} (Tulis)`);
  }

  const rows = students.map((st) => {
    const row: Record<string, string | number> = {
      'No. Induk': st.noInduk,
      'Nama Santri': st.namaLengkap,
    };
    for (const sub of subjects) {
      const g = gradeLookup.get(`${st.id}__${sub.id}`);
      row[`${sub.name} (Baca)`] = g?.bacaAngka ?? '';
      row[`${sub.name} (Tulis)`] = g?.tulisAngka ?? '';
    }
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(rows, { header: headers });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `Nilai Sem ${semester}`);
  const safeName = className.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `Template_Nilai_${safeName}_Sem${semester}.xlsx`);
}

function parseNumericCell(val: unknown): number | null {
  if (val === undefined || val === null || val === '') return null;
  const normalized = String(val).trim().replace(',', '.');
  if (!normalized) return null;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

export interface GradePreviewSummaryRow {
  noInduk: string;
  namaLengkap: string;
  matched: boolean;
  subjectCount: number;
  sampleScores: string;
}

export async function parseGradesExcel(
  file: File,
  semester: 1 | 2,
  students: Student[],
  subjects: Subject[]
): Promise<{
  importedGrades: SubjectGrade[];
  matchedStudents: number;
  previewRows: GradePreviewSummaryRow[];
}> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

  const importedGrades: SubjectGrade[] = [];
  const previewRows: GradePreviewSummaryRow[] = [];
  let matchedStudents = 0;

  for (const row of rawRows) {
    const noInduk = getField(row, ['No. Induk', 'No Induk', 'Nomor Induk', 'NIS']);
    const nama = getField(row, ['Nama Santri', 'Nama Lengkap', 'Nama']);
    if (!noInduk && !nama) continue;

    const student =
      students.find((s) => noInduk && s.noInduk.toLowerCase() === noInduk.toLowerCase()) ||
      students.find((s) => nama && s.namaLengkap.toLowerCase() === nama.toLowerCase());

    if (!student) {
      previewRows.push({
        noInduk: noInduk || '-',
        namaLengkap: nama || '-',
        matched: false,
        subjectCount: 0,
        sampleScores: 'Santri tidak ditemukan di kelas ini',
      });
      continue;
    }

    matchedStudents += 1;
    let subjectCount = 0;
    const samples: string[] = [];

    for (const sub of subjects) {
      const bacaCol = Object.keys(row).find(
        (k) => k.trim().toLowerCase() === `${sub.name} (baca)`.toLowerCase()
      );
      const tulisCol = Object.keys(row).find(
        (k) => k.trim().toLowerCase() === `${sub.name} (tulis)`.toLowerCase()
      );

      if (!bacaCol && !tulisCol) continue;

      const bacaAngka = bacaCol ? parseNumericCell(row[bacaCol]) : null;
      const tulisAngka = tulisCol ? parseNumericCell(row[tulisCol]) : null;

      if (bacaAngka !== null || tulisAngka !== null) {
        subjectCount += 1;
        if (samples.length < 3) {
          samples.push(`${sub.name}: ${bacaAngka ?? '-'} / ${tulisAngka ?? '-'}`);
        }
        importedGrades.push({
          studentId: student.id,
          subjectId: sub.id,
          semester,
          bacaAngka,
          bacaHuruf: angkaKeHuruf(bacaAngka),
          tulisAngka,
          tulisHuruf: angkaKeHuruf(tulisAngka),
          tugas: null,
          ulangan: null,
          ujian: null,
        });
      }
    }

    previewRows.push({
      noInduk: student.noInduk,
      namaLengkap: student.namaLengkap,
      matched: true,
      subjectCount,
      sampleScores: samples.join(', ') || 'Kosong',
    });
  }

  return { importedGrades, matchedStudents, previewRows };
}
