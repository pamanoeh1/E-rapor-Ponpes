import type {
  AkhlaqOption,
  AttendancePointWeights,
  ClassRecord,
  DailyAttendanceRecord,
  PeriodicAssessmentSession,
  PromotionScheme,
  SchoolSettings,
  SemesterExtras,
  Student,
  Subject,
  SubjectGrade,
} from '../types/rapor';

export const DEFAULT_ATTENDANCE_WEIGHTS: AttendancePointWeights = {
  hadir: 1,
  sakit: 0.8,
  izin: 0.5,
  alpa: 0,
};

const DIGITS = [
  'Nol',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
];

function wholeNumberToWordsNoPuluh(n: number): string {
  if (n === 10) return 'Sepuluh';
  if (n === 100) return 'Seratus';
  const str = String(Math.floor(n));
  return str
    .split('')
    .map((ch) => DIGITS[parseInt(ch, 10)] ?? ch)
    .join(' ');
}

/**
 * Converts numeric score into Indonesian words WITHOUT "Puluh" or "Belas" for multi-digit numbers.
 * Example: 89.5 -> "Delapan Sembilan Koma Lima", 7.5 -> "Tujuh Koma Lima", 10 -> "Sepuluh".
 */
export function angkaKeHuruf(nilai: number | null | undefined): string {
  if (nilai === null || nilai === undefined || Number.isNaN(nilai)) {
    return '';
  }
  const rounded = Math.round(nilai * 100) / 100;
  if (rounded < 0) return '';

  const str = String(rounded);
  if (!str.includes('.')) {
    return wholeNumberToWordsNoPuluh(rounded);
  }

  const [wholePart, decPart] = str.split('.');
  const wholeInt = parseInt(wholePart, 10);
  const wholeWords = wholeNumberToWordsNoPuluh(wholeInt);

  const decDigits = decPart
    .split('')
    .map((d) => DIGITS[parseInt(d, 10)] ?? d)
    .join(' ');

  return `${wholeWords} Koma ${decDigits}`.trim();
}

export function formatScore(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '-';
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(val * factor) / factor;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(decimals).replace(/\.?0+$/, '').replace('.', ',');
}

export function formatFixedDecimals(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '-';
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(val * factor) / factor;
  return rounded.toFixed(decimals).replace('.', ',');
}

export function isBelowMinimum(val: number | null | undefined, nilaiMinimal = 6): boolean {
  if (val === null || val === undefined || Number.isNaN(val)) return false;
  return val < nilaiMinimal;
}

export function sortStudentsAktifFirst(students: Student[]): Student[] {
  return [...students].sort((a, b) => {
    const aInactive = a.statusAktif === 'tidak_aktif' ? 1 : 0;
    const bInactive = b.statusAktif === 'tidak_aktif' ? 1 : 0;
    if (aInactive !== bInactive) return aInactive - bInactive;
    return 0;
  });
}

export function validateSubjectWeights(
  subject: Pick<Subject, 'bacaPercent' | 'tulisPercent' | 'absensiPercent' | 'componentWeights'>
): {
  valid: boolean;
  error?: string;
} {
  const abs = Number(subject.absensiPercent ?? 0);
  const btSum = Math.round((subject.bacaPercent + subject.tulisPercent + abs) * 100) / 100;
  if (subject.bacaPercent < 0 || subject.tulisPercent < 0 || abs < 0 || btSum !== 100) {
    return {
      valid: false,
      error: `Total bobot Baca (${subject.bacaPercent}%) + Tulis (${subject.tulisPercent}%) + Absensi (${abs}%) harus tepat 100% (saat ini ${btSum}%).`,
    };
  }
  if (subject.componentWeights?.enabled) {
    const { tugasPercent, ulanganPercent, ujianPercent } = subject.componentWeights;
    const compSum = Math.round((tugasPercent + ulanganPercent + ujianPercent) * 100) / 100;
    if (tugasPercent < 0 || ulanganPercent < 0 || ujianPercent < 0 || compSum !== 100) {
      return {
        valid: false,
        error: `Total bobot Komponen Tugas + Ulangan + Ujian harus tepat 100% (saat ini ${compSum}%).`,
      };
    }
  }
  return { valid: true };
}

export interface StudentAttendanceStats {
  totalDays: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  weightedPoints: number;
  attendanceScore: number | null;
}

/**
 * Calculates attendance counts & score for a student in a semester from dailyAttendance.
 * Every active student defaults to Hadir unless marked Sakit, Izin, or Alpa.
 * Uses configurable point proportions (default: Hadir 1, Sakit 0.8, Izin 0.5, Alpa 0).
 */
export function calculateStudentAttendanceStats(
  studentId: string,
  semester: 1 | 2,
  dailyAttendance: DailyAttendanceRecord[],
  nilaiMinimal = 6,
  attendanceWeights: AttendancePointWeights = DEFAULT_ATTENDANCE_WEIGHTS
): StudentAttendanceStats {
  const records = dailyAttendance.filter((d) => d.semester === semester);
  if (records.length === 0) {
    return {
      totalDays: 0,
      hadir: 0,
      sakit: 0,
      izin: 0,
      alpa: 0,
      weightedPoints: 0,
      attendanceScore: null,
    };
  }

  let hadir = 0;
  let sakit = 0;
  let izin = 0;
  let alpa = 0;

  for (const rec of records) {
    const st = rec.absentStatuses?.[studentId];
    if (st === 'sakit') sakit += 1;
    else if (st === 'izin') izin += 1;
    else if (st === 'alpa') alpa += 1;
    else hadir += 1;
  }

  const totalDays = records.length;
  const maxScale = nilaiMinimal <= 10 ? 10 : 100;
  const wHadir = Number(attendanceWeights?.hadir ?? 1);
  const wSakit = Number(attendanceWeights?.sakit ?? 0.8);
  const wIzin = Number(attendanceWeights?.izin ?? 0.5);
  const wAlpa = Number(attendanceWeights?.alpa ?? 0);

  const weightedPoints =
    Math.round((hadir * wHadir + sakit * wSakit + izin * wIzin + alpa * wAlpa) * 100) / 100;
  const maxWeightPerDay = Math.max(wHadir, 1);
  const attendanceScore = Math.min(
    maxScale,
    Math.max(0, Math.round((weightedPoints / (totalDays * maxWeightPerDay)) * maxScale * 100) / 100)
  );

  return { totalDays, hadir, sakit, izin, alpa, weightedPoints, attendanceScore };
}

/**
 * Computes weighted subject final score from Baca, Tulis, optional Absensi, and optional components.
 */
export function calculateSubjectFinalScore(
  grade: SubjectGrade | undefined,
  subject: Subject,
  attendanceScore: number | null = null
): number | null {
  if (!grade && !(subject.absensiPercent > 0 && attendanceScore !== null)) return null;

  const hasBaca =
    grade?.bacaAngka !== null && grade?.bacaAngka !== undefined && !Number.isNaN(grade.bacaAngka);
  const hasTulis =
    grade?.tulisAngka !== null && grade?.tulisAngka !== undefined && !Number.isNaN(grade.tulisAngka);
  const absPercent = Number(subject.absensiPercent ?? 0);
  const hasAbs = absPercent > 0 && attendanceScore !== null;

  if (!hasBaca && !hasTulis && !hasAbs) return null;

  let weightedSum = 0;
  let activeWeight = 0;

  if (hasBaca) {
    weightedSum += (grade!.bacaAngka as number) * subject.bacaPercent;
    activeWeight += subject.bacaPercent;
  }
  if (hasTulis) {
    weightedSum += (grade!.tulisAngka as number) * subject.tulisPercent;
    activeWeight += subject.tulisPercent;
  }
  if (hasAbs) {
    weightedSum += (attendanceScore as number) * absPercent;
    activeWeight += absPercent;
  }

  let btScore: number | null = activeWeight > 0 ? weightedSum / activeWeight : null;

  if (subject.componentWeights?.enabled && grade) {
    const hasTugas = grade.tugas !== null && !Number.isNaN(grade.tugas);
    const hasUlangan = grade.ulangan !== null && !Number.isNaN(grade.ulangan);
    const hasUjian = grade.ujian !== null && !Number.isNaN(grade.ujian);
    if (hasTugas || hasUlangan || hasUjian) {
      const compScore =
        (grade.tugas ?? 0) * (subject.componentWeights.tugasPercent / 100) +
        (grade.ulangan ?? 0) * (subject.componentWeights.ulanganPercent / 100) +
        (grade.ujian ?? 0) * (subject.componentWeights.ujianPercent / 100);
      if (btScore !== null) {
        btScore = (btScore + compScore) / 2;
      } else {
        btScore = compScore;
      }
    }
  }

  return btScore !== null ? Math.round(btScore * 100) / 100 : null;
}

/**
 * Calculates average score for a student across periodic assessments (Harian/Mingguan/Bulanan).
 */
export function calculateStudentPeriodicAverage(
  studentId: string,
  sessions: PeriodicAssessmentSession[]
): number | null {
  const vals: number[] = [];
  for (const s of sessions) {
    const v = s.scores?.[studentId];
    if (v !== null && v !== undefined && !Number.isNaN(Number(v))) {
      vals.push(Number(v));
    }
  }
  if (vals.length === 0) return null;
  const avg = vals.reduce((acc, n) => acc + n, 0) / vals.length;
  return Math.round(avg * 100) / 100;
}

/**
 * Combines periodic assessment average with semester exam score according to percentages.
 */
export function mergePeriodicWithExam(
  periodicAvg: number | null,
  examScore: number | null,
  periodicPercent = 40,
  examPercent = 60
): number | null {
  if (periodicAvg === null && examScore === null) return null;
  if (periodicAvg !== null && examScore === null) return periodicAvg;
  if (periodicAvg === null && examScore !== null) return examScore;
  const totalPct = periodicPercent + examPercent;
  if (totalPct <= 0) return periodicAvg;
  const merged = ((periodicAvg as number) * periodicPercent + (examScore as number) * examPercent) / totalPct;
  return Math.round(merged * 100) / 100;
}

export function getAkhlaqBonusPoints(akhlaq?: AkhlaqOption): number {
  if (akhlaq === 'Baik') return 10;
  if (akhlaq === 'Sedang') return 5;
  return 0;
}

/**
 * Pulls the semester exam value automatically from Input Nilai (StepGrades) instead of manual periodic entry.
 */
export function getExamScoreFromInputNilai(
  grade: SubjectGrade | undefined,
  targetColumn: 'tulis' | 'baca' | 'keduanya'
): number | null {
  if (!grade) return null;
  const hasBaca =
    grade.bacaAngka !== null && grade.bacaAngka !== undefined && !Number.isNaN(grade.bacaAngka);
  const hasTulis =
    grade.tulisAngka !== null && grade.tulisAngka !== undefined && !Number.isNaN(grade.tulisAngka);

  if (targetColumn === 'tulis') return hasTulis ? grade.tulisAngka : null;
  if (targetColumn === 'baca') return hasBaca ? grade.bacaAngka : null;
  if (hasBaca && hasTulis) {
    return Math.round((((grade.bacaAngka as number) + (grade.tulisAngka as number)) / 2) * 100) / 100;
  }
  if (hasTulis) return grade.tulisAngka;
  if (hasBaca) return grade.bacaAngka;
  return null;
}

/**
 * Syncs monthly periodic assessment averages of Admin-designated Wajib subjects into Nilai Tulis.
 */
export function syncMonthlyWajibToTulisGrades(
  students: Pick<Student, 'id'>[],
  subjects: Subject[],
  grades: SubjectGrade[],
  sessions: PeriodicAssessmentSession[]
): SubjectGrade[] {
  const wajibSubjects = subjects.filter((s) => s.isWajib);
  if (wajibSubjects.length === 0) return grades;

  const gradeMap = new Map<string, SubjectGrade>();
  for (const g of grades) {
    gradeMap.set(`${g.studentId}__${g.subjectId}__${g.semester}`, g);
  }

  for (const sub of wajibSubjects) {
    for (const sem of [1, 2] as const) {
      const monthlySessions = sessions.filter(
        (s) => s.subjectId === sub.id && s.semester === sem && s.type === 'bulanan'
      );
      if (monthlySessions.length === 0) continue;

      for (const st of students) {
        const avg = calculateStudentPeriodicAverage(st.id, monthlySessions);
        if (avg === null) continue;
        const key = `${st.id}__${sub.id}__${sem}`;
        const base: SubjectGrade = gradeMap.get(key) || {
          studentId: st.id,
          subjectId: sub.id,
          semester: sem,
          bacaAngka: null,
          bacaHuruf: '',
          tulisAngka: null,
          tulisHuruf: '',
          tugas: null,
          ulangan: null,
          ujian: null,
        };
        gradeMap.set(key, {
          ...base,
          tulisAngka: avg,
          tulisHuruf: angkaKeHuruf(avg),
          ulangan: avg,
        });
      }
    }
  }

  return Array.from(gradeMap.values());
}

export interface StudentSemesterSummary {
  totalBaca: number;
  totalTulis: number;
  akhlaqBonus: number;
  totalFinal: number;
  avgBaca: number;
  avgTulis: number;
  avgFinal: number;
  gradedCountBaca: number;
  gradedCountTulis: number;
  gradedCountFinal: number;
}

export interface StudentCombinedSummary {
  sem1: StudentSemesterSummary;
  sem2: StudentSemesterSummary;
  combinedTotalBaca: number;
  combinedTotalTulis: number;
  combinedTotalFinal: number;
  combinedAvgBaca: number;
  combinedAvgTulis: number;
  combinedAvgFinal: number;
}

function summarizeSingleSemester(
  studentId: string,
  semester: 1 | 2,
  subjects: Subject[],
  grades: SubjectGrade[],
  dailyAttendance: DailyAttendanceRecord[],
  nilaiMinimal: number,
  attendanceWeights: AttendancePointWeights,
  extras: SemesterExtras[] = []
): StudentSemesterSummary {
  const gradeMap = new Map<string, SubjectGrade>();
  for (const g of grades) {
    if (g.studentId === studentId && g.semester === semester) {
      gradeMap.set(g.subjectId, g);
    }
  }

  const attStats = calculateStudentAttendanceStats(
    studentId,
    semester,
    dailyAttendance,
    nilaiMinimal,
    attendanceWeights
  );

  let totalBaca = 0;
  let totalTulis = 0;
  let rawTotalFinal = 0;
  let gradedCountBaca = 0;
  let gradedCountTulis = 0;
  let gradedCountFinal = 0;

  for (const sub of subjects) {
    const g = gradeMap.get(sub.id);
    if (g?.bacaAngka !== null && g?.bacaAngka !== undefined && !Number.isNaN(g.bacaAngka)) {
      totalBaca += g.bacaAngka;
      gradedCountBaca += 1;
    }
    if (g?.tulisAngka !== null && g?.tulisAngka !== undefined && !Number.isNaN(g.tulisAngka)) {
      totalTulis += g.tulisAngka;
      gradedCountTulis += 1;
    }
    const finalScore = calculateSubjectFinalScore(g, sub, attStats.attendanceScore);
    if (finalScore !== null) {
      rawTotalFinal += finalScore;
      gradedCountFinal += 1;
    }
  }

  const ex = extras.find((e) => e.studentId === studentId && e.semester === semester);
  const hasAnyScore = gradedCountFinal > 0 || gradedCountBaca > 0 || gradedCountTulis > 0;
  const akhlaqBonus = hasAnyScore ? getAkhlaqBonusPoints(ex?.akhlaq) : 0;
  const totalFinal = Math.round((rawTotalFinal + akhlaqBonus) * 100) / 100;

  return {
    totalBaca: Math.round(totalBaca * 100) / 100,
    totalTulis: Math.round(totalTulis * 100) / 100,
    akhlaqBonus,
    totalFinal,
    avgBaca: gradedCountBaca > 0 ? Math.round((totalBaca / gradedCountBaca) * 100) / 100 : 0,
    avgTulis: gradedCountTulis > 0 ? Math.round((totalTulis / gradedCountTulis) * 100) / 100 : 0,
    avgFinal: gradedCountFinal > 0 ? Math.round((totalFinal / gradedCountFinal) * 100) / 100 : 0,
    gradedCountBaca,
    gradedCountTulis,
    gradedCountFinal,
  };
}

export function calculateStudentCombinedSummary(
  studentId: string,
  subjects: Subject[],
  grades: SubjectGrade[],
  dailyAttendance: DailyAttendanceRecord[] = [],
  nilaiMinimal = 6,
  attendanceWeights: AttendancePointWeights = DEFAULT_ATTENDANCE_WEIGHTS,
  extras: SemesterExtras[] = []
): StudentCombinedSummary {
  const sem1 = summarizeSingleSemester(
    studentId,
    1,
    subjects,
    grades,
    dailyAttendance,
    nilaiMinimal,
    attendanceWeights,
    extras
  );
  const sem2 = summarizeSingleSemester(
    studentId,
    2,
    subjects,
    grades,
    dailyAttendance,
    nilaiMinimal,
    attendanceWeights,
    extras
  );

  const combinedTotalBaca = Math.round((sem1.totalBaca + sem2.totalBaca) * 100) / 100;
  const combinedTotalTulis = Math.round((sem1.totalTulis + sem2.totalTulis) * 100) / 100;
  const combinedTotalFinal = Math.round((sem1.totalFinal + sem2.totalFinal) * 100) / 100;

  const totalCountBaca = sem1.gradedCountBaca + sem2.gradedCountBaca;
  const totalCountTulis = sem1.gradedCountTulis + sem2.gradedCountTulis;
  const totalCountFinal = sem1.gradedCountFinal + sem2.gradedCountFinal;

  return {
    sem1,
    sem2,
    combinedTotalBaca,
    combinedTotalTulis,
    combinedTotalFinal,
    combinedAvgBaca:
      totalCountBaca > 0 ? Math.round((combinedTotalBaca / totalCountBaca) * 100) / 100 : 0,
    combinedAvgTulis:
      totalCountTulis > 0 ? Math.round((combinedTotalTulis / totalCountTulis) * 100) / 100 : 0,
    combinedAvgFinal:
      totalCountFinal > 0 ? Math.round((combinedTotalFinal / totalCountFinal) * 100) / 100 : 0,
  };
}

export function evaluatePromotion(
  summary: StudentCombinedSummary,
  nilaiMinimal: number,
  skema: PromotionScheme,
  context?: {
    studentId: string;
    subjects: Subject[];
    grades: SubjectGrade[];
    dailyAttendance?: DailyAttendanceRecord[];
    attendanceWeights?: AttendancePointWeights;
  }
): { status: 'naik' | 'bertahan' | ''; evaluatedScore: number; failedWajibSubjects?: string[] } {
  if (skema === 'skema_1') {
    if (summary.sem2.gradedCountFinal === 0) return { status: '', evaluatedScore: 0 };
    return {
      status: summary.sem2.avgFinal >= nilaiMinimal ? 'naik' : 'bertahan',
      evaluatedScore: summary.sem2.avgFinal,
    };
  }

  if (skema === 'skema_3' && context) {
    const wajibSubjects = context.subjects.filter((s) => s.isWajib);
    if (wajibSubjects.length > 0) {
      const dailyAtt = context.dailyAttendance || [];
      const weights = context.attendanceWeights || DEFAULT_ATTENDANCE_WEIGHTS;
      const att1 = calculateStudentAttendanceStats(
        context.studentId,
        1,
        dailyAtt,
        nilaiMinimal,
        weights
      );
      const att2 = calculateStudentAttendanceStats(
        context.studentId,
        2,
        dailyAtt,
        nilaiMinimal,
        weights
      );

      let wajibSum = 0;
      let wajibCount = 0;
      const failedWajibSubjects: string[] = [];

      for (const sub of wajibSubjects) {
        const g1 = context.grades.find(
          (g) => g.studentId === context.studentId && g.subjectId === sub.id && g.semester === 1
        );
        const g2 = context.grades.find(
          (g) => g.studentId === context.studentId && g.subjectId === sub.id && g.semester === 2
        );
        const s1 = calculateSubjectFinalScore(g1, sub, att1.attendanceScore);
        const s2 = calculateSubjectFinalScore(g2, sub, att2.attendanceScore);

        let subScore: number | null = null;
        if (s1 !== null && s2 !== null) {
          subScore = Math.round(((s1 + s2) / 2) * 100) / 100;
        } else if (s2 !== null) {
          subScore = s2;
        } else if (s1 !== null) {
          subScore = s1;
        }

        if (subScore !== null) {
          wajibSum += subScore;
          wajibCount += 1;
          if (subScore < nilaiMinimal) {
            failedWajibSubjects.push(sub.name);
          }
        }
      }

      if (wajibCount === 0) {
        return { status: '', evaluatedScore: 0, failedWajibSubjects: [] };
      }

      const evaluatedScore = Math.round((wajibSum / wajibCount) * 100) / 100;
      return {
        status: failedWajibSubjects.length === 0 ? 'naik' : 'bertahan',
        evaluatedScore,
        failedWajibSubjects,
      };
    }
  }

  const hasAny = summary.sem1.gradedCountFinal > 0 || summary.sem2.gradedCountFinal > 0;
  if (!hasAny) return { status: '', evaluatedScore: 0 };
  return {
    status: summary.combinedAvgFinal >= nilaiMinimal ? 'naik' : 'bertahan',
    evaluatedScore: summary.combinedAvgFinal,
  };
}

/**
 * Computes ranking for active students in a class (inactive students excluded).
 */
export function calculateClassRankings(
  studentIds: string[],
  subjects: Subject[],
  grades: SubjectGrade[],
  semester: 1 | 2,
  dailyAttendance: DailyAttendanceRecord[] = [],
  nilaiMinimal = 6,
  inactiveStudentIds: Set<string> = new Set(),
  attendanceWeights: AttendancePointWeights = DEFAULT_ATTENDANCE_WEIGHTS,
  extras: SemesterExtras[] = []
): Map<string, number | null> {
  const scores: Array<{ studentId: string; score: number; hasGrades: boolean }> = studentIds
    .filter((id) => !inactiveStudentIds.has(id))
    .map((studentId) => {
      const summary = calculateStudentCombinedSummary(
        studentId,
        subjects,
        grades,
        dailyAttendance,
        nilaiMinimal,
        attendanceWeights,
        extras
      );
      if (semester === 1) {
        return {
          studentId,
          score: summary.sem1.totalFinal,
          hasGrades: summary.sem1.gradedCountFinal > 0,
        };
      }
      const useCombined = summary.sem1.gradedCountFinal > 0 && summary.sem2.gradedCountFinal > 0;
      const hasGrades = summary.sem2.gradedCountFinal > 0 || summary.sem1.gradedCountFinal > 0;
      return {
        studentId,
        score: useCombined ? summary.combinedTotalFinal : summary.sem2.totalFinal,
        hasGrades,
      };
    });

  const rankedList = scores
    .filter((s) => s.hasGrades)
    .sort((a, b) => b.score - a.score);

  const rankMap = new Map<string, number | null>();
  for (const id of studentIds) {
    rankMap.set(id, null);
  }

  let currentRank = 1;
  for (let i = 0; i < rankedList.length; i++) {
    if (i > 0 && rankedList[i].score < rankedList[i - 1].score) {
      currentRank = i + 1;
    }
    rankMap.set(rankedList[i].studentId, currentRank);
  }

  return rankMap;
}

export interface FinalAverageReportRow {
  student: Student;
  sem1Total: number;
  sem2Total: number;
  combinedTotal: number;
  average: number;
  rank: number | null;
  keterangan: 'Naik' | 'Dinaikkan' | 'Istirahat';
  isBelowMin: boolean;
  isInactive: boolean;
}

/**
 * Generates sorted rows for "Laporan Hasil Ulangan Semester I & II" (Laporan Akhir Rata-Rata),
 * ordered by highest combined score (active students) and placing inactive students ("Istirahat") at bottom.
 */
export function buildFinalAverageReportRows(
  students: Student[],
  subjects: Subject[],
  grades: SubjectGrade[],
  extras: SemesterExtras[],
  dailyAttendance: DailyAttendanceRecord[] = [],
  nilaiMinimal = 6,
  skemaKenaikan: PromotionScheme = 'skema_2',
  attendanceWeights: AttendancePointWeights = DEFAULT_ATTENDANCE_WEIGHTS
): FinalAverageReportRow[] {
  const activeRows: Array<Omit<FinalAverageReportRow, 'rank'>> = [];
  const inactiveRows: Array<Omit<FinalAverageReportRow, 'rank'>> = [];

  for (const student of students) {
    const isInactive = student.statusAktif === 'tidak_aktif';
    const summary = calculateStudentCombinedSummary(
      student.id,
      subjects,
      grades,
      dailyAttendance,
      nilaiMinimal,
      attendanceWeights,
      extras
    );
    // Match Pondok ledger totals (Baca + Tulis + Akhlaq bonus per semester)
    const sem1Total =
      summary.sem1.gradedCountBaca + summary.sem1.gradedCountTulis > 0
        ? Math.round((summary.sem1.totalBaca + summary.sem1.totalTulis + summary.sem1.akhlaqBonus) * 100) /
          100
        : 0;
    const sem2Total =
      summary.sem2.gradedCountBaca + summary.sem2.gradedCountTulis > 0
        ? Math.round((summary.sem2.totalBaca + summary.sem2.totalTulis + summary.sem2.akhlaqBonus) * 100) /
          100
        : 0;
    const combinedTotal = Math.round((sem1Total + sem2Total) * 100) / 100;

    const promoEval = evaluatePromotion(summary, nilaiMinimal, skemaKenaikan, {
      studentId: student.id,
      subjects,
      grades,
      dailyAttendance,
      attendanceWeights,
    });
    const evaluatedAvg =
      skemaKenaikan === 'skema_1' && summary.sem2.gradedCountFinal > 0
        ? summary.sem2.avgFinal
        : summary.combinedAvgFinal;

    const belowMin =
      promoEval.status === 'bertahan' || isBelowMinimum(evaluatedAvg, nilaiMinimal);
    const ex2 = extras.find((e) => e.studentId === student.id && e.semester === 2);

    let keterangan: 'Naik' | 'Dinaikkan' | 'Istirahat' = 'Naik';
    if (isInactive) {
      keterangan = 'Istirahat';
    } else if (ex2?.kenaikanStatus === 'bertahan' || belowMin) {
      keterangan = 'Dinaikkan';
    } else {
      keterangan = 'Naik';
    }

    const row: Omit<FinalAverageReportRow, 'rank'> = {
      student,
      sem1Total,
      sem2Total,
      combinedTotal,
      average: Math.round(evaluatedAvg * 100) / 100,
      keterangan,
      isBelowMin: belowMin,
      isInactive,
    };

    if (isInactive) {
      inactiveRows.push(row);
    } else {
      activeRows.push(row);
    }
  }

  activeRows.sort((a, b) => b.combinedTotal - a.combinedTotal);

  const result: FinalAverageReportRow[] = [];
  let currentRank = 1;
  for (let i = 0; i < activeRows.length; i++) {
    if (i > 0 && activeRows[i].combinedTotal < activeRows[i - 1].combinedTotal) {
      currentRank = i + 1;
    }
    result.push({ ...activeRows[i], rank: currentRank });
  }
  for (let j = 0; j < inactiveRows.length; j++) {
    result.push({ ...inactiveRows[j], rank: activeRows.length + j + 1 });
  }

  return result;
}

/**
 * Sanitizes raw numeric input strings so deleting leaves empty "" (never forces "0")
 * and typing e.g. "60" over "0" becomes "60", never "060".
 */
export function sanitizeNumericDraft(raw: string, allowDecimal = true): string {
  const normalized = raw.replace(/,/g, '.');
  let cleaned = '';
  let seenDot = false;

  for (const ch of normalized) {
    if (ch >= '0' && ch <= '9') {
      cleaned += ch;
    } else if (allowDecimal && ch === '.' && !seenDot) {
      cleaned += ch;
      seenDot = true;
    }
  }

  if (!cleaned) return '';
  if (cleaned === '.') return '0.';
  if (cleaned.startsWith('.')) cleaned = `0${cleaned}`;

  // Strip redundant leading zeros before integer digits ("060" -> "60", "00" -> "0", keep "0.5")
  return cleaned.replace(/^0+(?=\d)/, '');
}

export interface SubjectAverageMetric {
  subjectName: string;
  avgScore: number;
  gradedCount: number;
  classCount: number;
}

export interface AcademicYearDashboardMetrics {
  academicYear: string;
  totalClasses: number;
  totalSantri: number;
  activeSantri: number;
  inactiveSantri: number;
  avgScoreOverall: number | null;
  completionRatePercent: number;
  filledGradeSlots: number;
  expectedGradeSlots: number;
  passingSantriCount: number;
  evaluatedSantriCount: number;
  passingRatePercent: number;
  subjectAverages: SubjectAverageMetric[];
}

export interface ClassFilterOption {
  value: string;
  label: string;
  classIds: string[];
  kind: 'all' | 'level' | 'class';
}

/**
 * Extracts a normalized level label such as "Kelas 1" from "Kelas 1A", "1B", or "Tingkat 1 (Wustha/Ula)".
 */
export function extractClassLevelGroup(cls: Pick<ClassRecord, 'name' | 'tingkat'>): string {
  const nameClean = (cls.name || '').trim();
  const nameMatch = /^(?:kelas\s*)?(\d+)\s*[a-zA-Z]?$/i.exec(nameClean);
  if (nameMatch) {
    return `Kelas ${nameMatch[1]}`;
  }
  const tingkatClean = (cls.tingkat || '').trim();
  const tingkatMatch = /(?:tingkat|kelas)\s*(\d+)/i.exec(tingkatClean);
  if (tingkatMatch) {
    return `Kelas ${tingkatMatch[1]}`;
  }
  const anyDigit = /(\d+)/.exec(nameClean);
  if (anyDigit) {
    return `Kelas ${anyDigit[1]}`;
  }
  return tingkatClean || nameClean || 'Lainnya';
}

/**
 * Builds dropdown filter options grouping sub-classes by level (e.g., Semua Kelas 1) plus individual classes.
 */
export function buildClassFilterOptions(classes: ClassRecord[]): ClassFilterOption[] {
  if (classes.length === 0) {
    return [{ value: 'all', label: 'Semua Kelas', classIds: [], kind: 'all' }];
  }

  const allIds = classes.map((c) => c.id);
  const options: ClassFilterOption[] = [
    { value: 'all', label: `Semua Kelas (${classes.length})`, classIds: allIds, kind: 'all' },
  ];

  const levelMap = new Map<string, ClassRecord[]>();
  for (const cls of classes) {
    const lvl = extractClassLevelGroup(cls);
    const list = levelMap.get(lvl) || [];
    list.push(cls);
    levelMap.set(lvl, list);
  }

  for (const [lvl, list] of levelMap.entries()) {
    const shortNames = list.map((c) => c.name.replace(/^kelas\s+/i, '')).join(', ');
    options.push({
      value: `level:${lvl}`,
      label: `Semua ${lvl} (${shortNames})`,
      classIds: list.map((c) => c.id),
      kind: 'level',
    });
  }

  for (const cls of classes) {
    options.push({
      value: `class:${cls.id}`,
      label: cls.name,
      classIds: [cls.id],
      kind: 'class',
    });
  }

  return options;
}

export interface GeneralChampionRow {
  rank: number;
  studentId: string;
  noInduk: string;
  studentName: string;
  classId: string;
  className: string;
  totalScore: number;
  averageScore: number;
  isBelowMin: boolean;
}

/**
 * Ranks active students across one or more classes (e.g. all subclasses of Kelas 1) to find Juara Umum.
 */
export function calculateGeneralChampions(
  classes: ClassRecord[],
  settings: SchoolSettings,
  targetAcademicYear?: string,
  filterClassIds?: string[]
): GeneralChampionRow[] {
  const academicYear = targetAcademicYear || settings.academicYear;
  const filterSet = filterClassIds && filterClassIds.length > 0 ? new Set(filterClassIds) : null;
  const targetClasses = classes.filter(
    (c) => c.academicYear === academicYear && (!filterSet || filterSet.has(c.id))
  );

  const nilaiMinimal = Number(settings.nilaiMinimal ?? 6);
  const skema = settings.skemaKenaikan || 'skema_2';
  const weights = settings.attendanceWeights || DEFAULT_ATTENDANCE_WEIGHTS;

  const entries: Array<Omit<GeneralChampionRow, 'rank'>> = [];

  for (const cls of targetClasses) {
    const subjects = [...(cls.subjects || [])].sort((a, b) => a.order - b.order);
    const grades = cls.grades || [];
    const dailyAttendance = cls.dailyAttendance || [];
    const extras = cls.extras || [];

    for (const st of cls.students) {
      if (st.statusAktif === 'tidak_aktif') continue;
      const summary = calculateStudentCombinedSummary(
        st.id,
        subjects,
        grades,
        dailyAttendance,
        nilaiMinimal,
        weights,
        extras
      );
      const hasAny = summary.sem1.gradedCountFinal > 0 || summary.sem2.gradedCountFinal > 0;
      if (!hasAny) continue;

      const sem1Total =
        summary.sem1.gradedCountBaca + summary.sem1.gradedCountTulis > 0
          ? Math.round((summary.sem1.totalBaca + summary.sem1.totalTulis + summary.sem1.akhlaqBonus) * 100) /
            100
          : 0;
      const sem2Total =
        summary.sem2.gradedCountBaca + summary.sem2.gradedCountTulis > 0
          ? Math.round((summary.sem2.totalBaca + summary.sem2.totalTulis + summary.sem2.akhlaqBonus) * 100) /
            100
          : 0;
      const combinedTotal = Math.round((sem1Total + sem2Total) * 100) / 100;

      const useSem2Only = skema === 'skema_1' && summary.sem2.gradedCountFinal > 0;
      const totalScore = useSem2Only ? sem2Total : combinedTotal;
      const averageScore = useSem2Only ? summary.sem2.avgFinal : summary.combinedAvgFinal;

      entries.push({
        studentId: st.id,
        noInduk: st.noInduk,
        studentName: st.namaLengkap,
        classId: cls.id,
        className: cls.name,
        totalScore,
        averageScore: Math.round(averageScore * 100) / 100,
        isBelowMin: isBelowMinimum(averageScore, nilaiMinimal),
      });
    }
  }

  entries.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return b.averageScore - a.averageScore;
  });

  const ranked: GeneralChampionRow[] = [];
  let currentRank = 1;
  for (let i = 0; i < entries.length; i++) {
    if (
      i > 0 &&
      (entries[i].totalScore < entries[i - 1].totalScore ||
        entries[i].averageScore < entries[i - 1].averageScore)
    ) {
      currentRank = i + 1;
    }
    ranked.push({ ...entries[i], rank: currentRank });
  }

  return ranked;
}

/**
 * Calculates Admin Dashboard KPI statistics for the selected academic year (optionally filtered by class IDs).
 */
export function calculateAcademicYearMetrics(
  classes: ClassRecord[],
  settings: SchoolSettings,
  targetAcademicYear?: string,
  filterClassIds?: string[]
): AcademicYearDashboardMetrics {
  const academicYear = targetAcademicYear || settings.academicYear;
  const filterSet = filterClassIds && filterClassIds.length > 0 ? new Set(filterClassIds) : null;
  const yearClasses = classes.filter(
    (c) => c.academicYear === academicYear && (!filterSet || filterSet.has(c.id))
  );

  let totalSantri = 0;
  let activeSantri = 0;
  let inactiveSantri = 0;
  let filledGradeSlots = 0;
  let expectedGradeSlots = 0;
  let passingSantriCount = 0;
  let evaluatedSantriCount = 0;

  const subjectAccum = new Map<
    string,
    { displayName: string; total: number; count: number; classIds: Set<string>; firstOrder: number }
  >();
  let orderSeq = 0;

  const nilaiMinimal = Number(settings.nilaiMinimal ?? 6);
  const skema = settings.skemaKenaikan || 'skema_2';
  const weights = settings.attendanceWeights || DEFAULT_ATTENDANCE_WEIGHTS;

  for (const cls of yearClasses) {
    totalSantri += cls.students.length;
    const activeStudents = cls.students.filter((st) => st.statusAktif !== 'tidak_aktif');
    activeSantri += activeStudents.length;
    inactiveSantri += cls.students.length - activeStudents.length;

    const subjects = [...(cls.subjects || [])].sort((a, b) => a.order - b.order);
    const grades = cls.grades || [];
    const dailyAttendance = cls.dailyAttendance || [];
    const extras = cls.extras || [];

    // Sem 1 + Sem 2 expected slots per active student
    expectedGradeSlots += activeStudents.length * subjects.length * 2;

    for (const st of activeStudents) {
      const summary = calculateStudentCombinedSummary(
        st.id,
        subjects,
        grades,
        dailyAttendance,
        nilaiMinimal,
        weights,
        extras
      );
      const promo = evaluatePromotion(summary, nilaiMinimal, skema, {
        studentId: st.id,
        subjects,
        grades,
        dailyAttendance,
        attendanceWeights: weights,
      });
      if (promo.status !== '') {
        evaluatedSantriCount += 1;
        if (promo.status === 'naik') {
          passingSantriCount += 1;
        }
      }

      for (const sem of [1, 2] as const) {
        const att = calculateStudentAttendanceStats(
          st.id,
          sem,
          dailyAttendance,
          nilaiMinimal,
          weights
        );
        for (const sub of subjects) {
          const g = grades.find(
            (item) => item.studentId === st.id && item.subjectId === sub.id && item.semester === sem
          );
          if (
            g &&
            ((g.bacaAngka !== null && g.bacaAngka !== undefined && !Number.isNaN(g.bacaAngka)) ||
              (g.tulisAngka !== null && g.tulisAngka !== undefined && !Number.isNaN(g.tulisAngka)))
          ) {
            filledGradeSlots += 1;
          }

          const finalScore = calculateSubjectFinalScore(g, sub, att.attendanceScore);
          if (finalScore !== null) {
            const key = sub.name.trim().toLowerCase();
            if (!subjectAccum.has(key)) {
              orderSeq += 1;
              subjectAccum.set(key, {
                displayName: sub.name.trim(),
                total: 0,
                count: 0,
                classIds: new Set(),
                firstOrder: orderSeq,
              });
            }
            const bucket = subjectAccum.get(key)!;
            bucket.total += finalScore;
            bucket.count += 1;
            bucket.classIds.add(cls.id);
          }
        }
      }
    }
  }

  const subjectAverages: SubjectAverageMetric[] = Array.from(subjectAccum.values())
    .sort((a, b) => a.firstOrder - b.firstOrder)
    .map((b) => ({
      subjectName: b.displayName,
      avgScore: b.count > 0 ? Math.round((b.total / b.count) * 100) / 100 : 0,
      gradedCount: b.count,
      classCount: b.classIds.size,
    }));

  const overallTotal = subjectAverages.reduce((acc, s) => acc + s.avgScore * s.gradedCount, 0);
  const overallCount = subjectAverages.reduce((acc, s) => acc + s.gradedCount, 0);

  return {
    academicYear,
    totalClasses: yearClasses.length,
    totalSantri,
    activeSantri,
    inactiveSantri,
    avgScoreOverall:
      overallCount > 0 ? Math.round((overallTotal / overallCount) * 100) / 100 : null,
    completionRatePercent:
      expectedGradeSlots > 0
        ? Math.min(100, Math.round((filledGradeSlots / expectedGradeSlots) * 1000) / 10)
        : 0,
    filledGradeSlots,
    expectedGradeSlots,
    passingSantriCount,
    evaluatedSantriCount,
    passingRatePercent:
      evaluatedSantriCount > 0
        ? Math.round((passingSantriCount / evaluatedSantriCount) * 1000) / 10
        : 0,
    subjectAverages,
  };
}

/**
 * Renames the active academic year in-place without duplicating entries in `academicYears`.
 */
export function renameActiveAcademicYear(
  currentAcademicYear: string,
  academicYears: string[],
  nextAcademicYear: string
): { academicYear: string; academicYears: string[]; changed: boolean } {
  const trimmedNext = nextAcademicYear.trim();
  if (!trimmedNext) {
    return {
      academicYear: currentAcademicYear,
      academicYears: Array.from(new Set(academicYears.filter(Boolean))),
      changed: false,
    };
  }

  const baseList = academicYears.length > 0 ? academicYears : [currentAcademicYear];
  if (trimmedNext === currentAcademicYear) {
    const deduped = Array.from(new Set(baseList.filter(Boolean)));
    if (!deduped.includes(trimmedNext)) deduped.push(trimmedNext);
    return {
      academicYear: trimmedNext,
      academicYears: deduped,
      changed: false,
    };
  }

  const alreadyHasNext = baseList.includes(trimmedNext);
  const updatedYears: string[] = [];
  let replaced = false;

  for (const yr of baseList) {
    if (!yr) continue;
    if (yr === currentAcademicYear) {
      if (!alreadyHasNext && !replaced) {
        updatedYears.push(trimmedNext);
        replaced = true;
      }
      continue;
    }
    if (!updatedYears.includes(yr)) {
      updatedYears.push(yr);
    }
  }

  if (!updatedYears.includes(trimmedNext)) {
    updatedYears.push(trimmedNext);
  }

  return {
    academicYear: trimmedNext,
    academicYears: updatedYears,
    changed: true,
  };
}

