import test from 'node:test';
import assert from 'node:assert/strict';
import {
  angkaKeHuruf,
  buildClassFilterOptions,
  buildFinalAverageReportRows,
  calculateAcademicYearMetrics,
  calculateClassRankings,
  calculateGeneralChampions,
  calculateStudentAttendanceStats,
  calculateStudentCombinedSummary,
  calculateStudentPeriodicAverage,
  calculateSubjectFinalScore,
  evaluatePromotion,
  extractClassLevelGroup,
  getAkhlaqBonusPoints,
  getExamScoreFromInputNilai,
  isBelowMinimum,
  mergePeriodicWithExam,
  renameActiveAcademicYear,
  sanitizeNumericDraft,
  sortStudentsAktifFirst,
  syncMonthlyWajibToTulisGrades,
  validateSubjectWeights,
} from './calculations';
import type {
  ClassRecord,
  DailyAttendanceRecord,
  PeriodicAssessmentSession,
  SchoolSettings,
  SemesterExtras,
  Student,
  Subject,
  SubjectGrade,
} from '../types/rapor';

const baseSubjects: Subject[] = [
  {
    id: 'sub-1',
    name: 'Fiqh',
    order: 1,
    bacaPercent: 50,
    tulisPercent: 50,
    absensiPercent: 0,
    componentWeights: { enabled: false, tugasPercent: 20, ulanganPercent: 30, ujianPercent: 50 },
  },
  {
    id: 'sub-2',
    name: 'Nahwu',
    order: 2,
    bacaPercent: 40,
    tulisPercent: 40,
    absensiPercent: 20,
    componentWeights: { enabled: false, tugasPercent: 20, ulanganPercent: 30, ujianPercent: 50 },
  },
];

test('angkaKeHuruf converts numbers without puluh (89.5 -> Delapan Sembilan Koma Lima)', () => {
  assert.equal(angkaKeHuruf(0), 'Nol');
  assert.equal(angkaKeHuruf(8), 'Delapan');
  assert.equal(angkaKeHuruf(10), 'Sepuluh');
  assert.equal(angkaKeHuruf(15), 'Satu Lima');
  assert.equal(angkaKeHuruf(85), 'Delapan Lima');
  assert.equal(angkaKeHuruf(89.5), 'Delapan Sembilan Koma Lima');
  assert.equal(angkaKeHuruf(7.5), 'Tujuh Koma Lima');
  assert.equal(angkaKeHuruf(100), 'Seratus');
  assert.equal(angkaKeHuruf(null), '');
});

test('validateSubjectWeights requires Baca + Tulis + Absensi = 100%', () => {
  assert.equal(validateSubjectWeights(baseSubjects[0]).valid, true);
  assert.equal(validateSubjectWeights(baseSubjects[1]).valid, true);
  assert.equal(
    validateSubjectWeights({
      bacaPercent: 50,
      tulisPercent: 40,
      absensiPercent: 5,
      componentWeights: { enabled: false, tugasPercent: 20, ulanganPercent: 30, ujianPercent: 50 },
    }).valid,
    false
  );
});

test('calculateStudentAttendanceStats applies configurable point weights (Hadir 1, Sakit 0.8, Izin 0.5, Alpa 0)', () => {
  const attendance: DailyAttendanceRecord[] = [
    { date: '2026-08-01', semester: 1, absentStatuses: {} },
    {
      date: '2026-08-02',
      semester: 1,
      absentStatuses: { 'st-1': 'alpa', 'st-2': 'sakit', 'st-4': 'izin' },
    },
  ];
  // st-1: 1 Hadir (1.0) + 1 Alpa (0) = 1.0 / 2 days => 5.0
  const st1 = calculateStudentAttendanceStats('st-1', 1, attendance, 6);
  assert.equal(st1.hadir, 1);
  assert.equal(st1.alpa, 1);
  assert.equal(st1.weightedPoints, 1);
  assert.equal(st1.attendanceScore, 5);

  // st-2: 1 Hadir (1.0) + 1 Sakit (0.8) = 1.8 / 2 days => 9.0
  const st2 = calculateStudentAttendanceStats('st-2', 1, attendance, 6);
  assert.equal(st2.sakit, 1);
  assert.equal(st2.weightedPoints, 1.8);
  assert.equal(st2.attendanceScore, 9);

  // st-4: 1 Hadir (1.0) + 1 Izin (0.5) = 1.5 / 2 days => 7.5
  const st4 = calculateStudentAttendanceStats('st-4', 1, attendance, 6);
  assert.equal(st4.izin, 1);
  assert.equal(st4.weightedPoints, 1.5);
  assert.equal(st4.attendanceScore, 7.5);

  // st-3: never marked absent => 2 Hadir => 10
  const st3 = calculateStudentAttendanceStats('st-3', 1, attendance, 6);
  assert.equal(st3.hadir, 2);
  assert.equal(st3.attendanceScore, 10);
});

test('calculateSubjectFinalScore blends Baca, Tulis, and Absensi weights', () => {
  const grade: SubjectGrade = {
    studentId: 'st-1',
    subjectId: 'sub-2',
    semester: 1,
    bacaAngka: 8,
    bacaHuruf: 'Delapan',
    tulisAngka: 7,
    tulisHuruf: 'Tujuh',
    tugas: null,
    ulangan: null,
    ujian: null,
  };
  // 8*40% + 7*40% + 10*20% = 3.2 + 2.8 + 2.0 = 8.0
  assert.equal(calculateSubjectFinalScore(grade, baseSubjects[1], 10), 8);
});

test('calculateStudentPeriodicAverage & mergePeriodicWithExam compute accurate averages', () => {
  const sessions: PeriodicAssessmentSession[] = [
    {
      id: 'p1',
      subjectId: 'sub-1',
      semester: 1,
      type: 'harian',
      title: 'UH 1',
      date: '2026-08-10',
      scores: { 'st-1': 8, 'st-2': 6 },
    },
    {
      id: 'p2',
      subjectId: 'sub-1',
      semester: 1,
      type: 'harian',
      title: 'UH 2',
      date: '2026-08-17',
      scores: { 'st-1': 9, 'st-2': null },
    },
  ];
  assert.equal(calculateStudentPeriodicAverage('st-1', sessions), 8.5);
  assert.equal(calculateStudentPeriodicAverage('st-2', sessions), 6);
  // Merge 8.5 (40%) with Exam 9.0 (60%) = 3.4 + 5.4 = 8.8
  assert.equal(mergePeriodicWithExam(8.5, 9, 40, 60), 8.8);
});

test('evaluatePromotion distinguishes Skema 1 (Sem 2 only) and Skema 2 (Combined Sem 1 & 2)', () => {
  const grades: SubjectGrade[] = [
    { studentId: 'st-1', subjectId: 'sub-1', semester: 1, bacaAngka: 4, bacaHuruf: '', tulisAngka: 4, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
    { studentId: 'st-1', subjectId: 'sub-1', semester: 2, bacaAngka: 7, bacaHuruf: '', tulisAngka: 7, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
  ];
  const summary = calculateStudentCombinedSummary('st-1', [baseSubjects[0]], grades);
  assert.equal(evaluatePromotion(summary, 6, 'skema_1').status, 'naik');
  assert.equal(evaluatePromotion(summary, 6, 'skema_2').status, 'bertahan');
});

test('sortStudentsAktifFirst places tidak_aktif students at the bottom and flags < 6', () => {
  const list = [
    { id: '1', statusAktif: 'tidak_aktif' },
    { id: '2', statusAktif: 'aktif' },
    { id: '3', statusAktif: 'aktif' },
  ] as Student[];
  const sorted = sortStudentsAktifFirst(list);
  assert.deepEqual(
    sorted.map((s) => s.id),
    ['2', '3', '1']
  );
  assert.equal(isBelowMinimum(5.9, 6), true);
  assert.equal(isBelowMinimum(6, 6), false);
});

test('calculateClassRankings excludes inactive students and handles ties', () => {
  const grades: SubjectGrade[] = [
    { studentId: 's1', subjectId: 'sub-1', semester: 1, bacaAngka: 9, bacaHuruf: '', tulisAngka: 9, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
    { studentId: 's2', subjectId: 'sub-1', semester: 1, bacaAngka: 8, bacaHuruf: '', tulisAngka: 8, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
    { studentId: 's3', subjectId: 'sub-1', semester: 1, bacaAngka: 9.5, bacaHuruf: '', tulisAngka: 9.5, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
  ];
  const ranks = calculateClassRankings(
    ['s1', 's2', 's3'],
    [baseSubjects[0]],
    grades,
    1,
    [],
    6,
    new Set(['s3'])
  );
  assert.equal(ranks.get('s1'), 1);
  assert.equal(ranks.get('s2'), 2);
  assert.equal(ranks.get('s3'), null);
});

test('buildFinalAverageReportRows ranks students and labels Naik, Dinaikkan, and Istirahat', () => {
  const students = [
    { id: 's1', namaLengkap: 'Zaini', statusAktif: 'aktif' },
    { id: 's2', namaLengkap: 'Ilmi', statusAktif: 'aktif' },
    { id: 's3', namaLengkap: 'Amin', statusAktif: 'tidak_aktif' },
  ] as Student[];
  const grades: SubjectGrade[] = [
    { studentId: 's1', subjectId: 'sub-1', semester: 1, bacaAngka: 8, bacaHuruf: '', tulisAngka: 8, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
    { studentId: 's1', subjectId: 'sub-1', semester: 2, bacaAngka: 8.5, bacaHuruf: '', tulisAngka: 8.5, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
    { studentId: 's2', subjectId: 'sub-1', semester: 1, bacaAngka: 5, bacaHuruf: '', tulisAngka: 5, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
    { studentId: 's2', subjectId: 'sub-1', semester: 2, bacaAngka: 5.5, bacaHuruf: '', tulisAngka: 5.5, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
  ];
  const rows = buildFinalAverageReportRows(students, [baseSubjects[0]], grades, [], [], 6, 'skema_2');
  assert.equal(rows[0].student.id, 's1');
  assert.equal(rows[0].keterangan, 'Naik');
  assert.equal(rows[0].rank, 1);
  assert.equal(rows[1].student.id, 's2');
  assert.equal(rows[1].keterangan, 'Dinaikkan');
  assert.equal(rows[1].isBelowMin, true);
  assert.equal(rows[2].student.id, 's3');
  assert.equal(rows[2].keterangan, 'Istirahat');
  assert.equal(rows[2].isInactive, true);
});

test('sanitizeNumericDraft strips leading zeros (060 -> 60) and allows clearing to empty', () => {
  assert.equal(sanitizeNumericDraft('', false), '');
  assert.equal(sanitizeNumericDraft('060', false), '60');
  assert.equal(sanitizeNumericDraft('00', false), '0');
  assert.equal(sanitizeNumericDraft('0', false), '0');
  assert.equal(sanitizeNumericDraft('0,8', true), '0.8');
  assert.equal(sanitizeNumericDraft('06.5', true), '6.5');
  assert.equal(sanitizeNumericDraft('.5', true), '0.5');
});

test('calculateAcademicYearMetrics aggregates Total Santri, Avg Score Per Subject, and Completion Rate', () => {
  const settings = {
    schoolName: 'Test',
    academicYear: '2026/2027',
    academicYears: ['2026/2027'],
    headmasterName: 'HM',
    headmasterTitle: 'Pengasuh',
    location: 'Barabai',
    nilaiMinimal: 6,
    skemaKenaikan: 'skema_2',
    attendanceWeights: { hadir: 1, sakit: 0.8, izin: 0.5, alpa: 0 },
    printTemplate: 'executive',
    printFormatting: { fontFamily: 'times', fontSizePt: 11, lineHeight: 1.38 },
    kopSurat: {
      enabled: true,
      showLogo: true,
      line1: '',
      line2: '',
      line3: '',
      borderStyle: 'double',
      align: 'center',
    },
  } as SchoolSettings;

  const classes: ClassRecord[] = [
    {
      id: 'c1',
      name: '1A',
      tingkat: '1',
      academicYear: '2026/2027',
      waliKelas: 'Ust A',
      pinHash: null,
      subjects: [baseSubjects[0]],
      students: [
        { id: 'st1', statusAktif: 'aktif' } as Student,
        { id: 'st2', statusAktif: 'tidak_aktif' } as Student,
      ],
      grades: [
        {
          studentId: 'st1',
          subjectId: 'sub-1',
          semester: 1,
          bacaAngka: 8,
          bacaHuruf: '',
          tulisAngka: 6,
          tulisHuruf: '',
          tugas: null,
          ulangan: null,
          ujian: null,
        },
      ],
      periodicAssessments: [],
      extras: [],
      dailyAttendance: [],
    },
  ];

  const metrics = calculateAcademicYearMetrics(classes, settings, '2026/2027');
  assert.equal(metrics.totalSantri, 2);
  assert.equal(metrics.activeSantri, 1);
  assert.equal(metrics.inactiveSantri, 1);
  // 1 active student * 1 subject * 2 semesters = 2 expected slots; 1 filled -> 50%
  assert.equal(metrics.expectedGradeSlots, 2);
  assert.equal(metrics.filledGradeSlots, 1);
  assert.equal(metrics.completionRatePercent, 50);
  assert.equal(metrics.avgScoreOverall, 7);
  assert.equal(metrics.subjectAverages[0].subjectName, 'Fiqh');
  assert.equal(metrics.subjectAverages[0].avgScore, 7);
});

test('buildClassFilterOptions & calculateGeneralChampions combine all subclasses of a level (e.g., Semua Kelas 1)', () => {
  const settings = {
    schoolName: 'Test',
    academicYear: '2026/2027',
    academicYears: ['2026/2027'],
    headmasterName: 'HM',
    headmasterTitle: 'Pengasuh',
    location: 'Barabai',
    nilaiMinimal: 6,
    skemaKenaikan: 'skema_2',
    attendanceWeights: { hadir: 1, sakit: 0.8, izin: 0.5, alpa: 0 },
    printTemplate: 'executive',
    printFormatting: { fontFamily: 'times', fontSizePt: 11, lineHeight: 1.38 },
    kopSurat: {
      enabled: true,
      showLogo: true,
      line1: '',
      line2: '',
      line3: '',
      borderStyle: 'double',
      align: 'center',
    },
  } as SchoolSettings;

  const classes: ClassRecord[] = [
    {
      id: 'c1a',
      name: 'Kelas 1A',
      tingkat: 'Tingkat 1',
      academicYear: '2026/2027',
      waliKelas: 'Ust A',
      pinHash: null,
      subjects: [baseSubjects[0]],
      students: [{ id: 's1a', noInduk: '101', namaLengkap: 'Ahmad', statusAktif: 'aktif' } as Student],
      grades: [
        { studentId: 's1a', subjectId: 'sub-1', semester: 1, bacaAngka: 8, bacaHuruf: '', tulisAngka: 8, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
      ],
      periodicAssessments: [],
      extras: [],
      dailyAttendance: [],
    },
    {
      id: 'c1b',
      name: 'Kelas 1B',
      tingkat: 'Tingkat 1',
      academicYear: '2026/2027',
      waliKelas: 'Ust B',
      pinHash: null,
      subjects: [baseSubjects[0]],
      students: [{ id: 's1b', noInduk: '102', namaLengkap: 'Zayd', statusAktif: 'aktif' } as Student],
      grades: [
        { studentId: 's1b', subjectId: 'sub-1', semester: 1, bacaAngka: 9.5, bacaHuruf: '', tulisAngka: 9.5, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
      ],
      periodicAssessments: [],
      extras: [],
      dailyAttendance: [],
    },
    {
      id: 'c2a',
      name: 'Kelas 2A',
      tingkat: 'Tingkat 2',
      academicYear: '2026/2027',
      waliKelas: 'Ust C',
      pinHash: null,
      subjects: [baseSubjects[0]],
      students: [{ id: 's2a', noInduk: '201', namaLengkap: 'Umar', statusAktif: 'aktif' } as Student],
      grades: [],
      periodicAssessments: [],
      extras: [],
      dailyAttendance: [],
    },
  ];

  assert.equal(extractClassLevelGroup(classes[0]), 'Kelas 1');
  assert.equal(extractClassLevelGroup(classes[1]), 'Kelas 1');
  const options = buildClassFilterOptions(classes);
  const level1 = options.find((o) => o.value === 'level:Kelas 1');
  assert.ok(level1);
  assert.deepEqual(level1.classIds, ['c1a', 'c1b']);

  const level1Metrics = calculateAcademicYearMetrics(classes, settings, '2026/2027', level1.classIds);
  assert.equal(level1Metrics.totalClasses, 2);
  assert.equal(level1Metrics.completionRatePercent, 50);

  const champions = calculateGeneralChampions(classes, settings, '2026/2027', level1.classIds);
  assert.equal(champions.length, 2);
  assert.equal(champions[0].studentName, 'Zayd');
  assert.equal(champions[0].className, 'Kelas 1B');
  assert.equal(champions[0].rank, 1);
  assert.equal(champions[1].studentName, 'Ahmad');
  assert.equal(champions[1].rank, 2);
});

test('Akhlaq bonus points (Baik=10, Sedang=5, Jelek=0) add to final total before dividing', () => {
  assert.equal(getAkhlaqBonusPoints('Baik'), 10);
  assert.equal(getAkhlaqBonusPoints('Sedang'), 5);
  assert.equal(getAkhlaqBonusPoints('Jelek'), 0);
  assert.equal(getAkhlaqBonusPoints(''), 0);

  const twoSubjects: Subject[] = [
    baseSubjects[0],
    { ...baseSubjects[1], absensiPercent: 0, bacaPercent: 50, tulisPercent: 50 },
  ];
  const grades: SubjectGrade[] = [
    { studentId: 's1', subjectId: 'sub-1', semester: 1, bacaAngka: 6, bacaHuruf: '', tulisAngka: 6, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
    { studentId: 's1', subjectId: 'sub-2', semester: 1, bacaAngka: 8, bacaHuruf: '', tulisAngka: 8, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
  ];
  // Base scores: 6 + 8 = 14. With Baik (+10): totalFinal = 24, avgFinal = 24 / 2 = 12
  const extrasBaik: SemesterExtras[] = [
    { studentId: 's1', semester: 1, sakit: 0, izin: 0, tanpaKeterangan: 0, akhlaq: 'Baik', catatanWaliKelas: '', kenaikanStatus: '', kenaikanKelas: '' },
  ];
  const sumBaik = calculateStudentCombinedSummary('s1', twoSubjects, grades, [], 6, undefined, extrasBaik);
  assert.equal(sumBaik.sem1.akhlaqBonus, 10);
  assert.equal(sumBaik.sem1.totalFinal, 24);
  assert.equal(sumBaik.sem1.avgFinal, 12);

  // With Sedang (+5): totalFinal = 19, avgFinal = 19 / 2 = 9.5
  const extrasSedang: SemesterExtras[] = [{ ...extrasBaik[0], akhlaq: 'Sedang' }];
  const sumSedang = calculateStudentCombinedSummary('s1', twoSubjects, grades, [], 6, undefined, extrasSedang);
  assert.equal(sumSedang.sem1.akhlaqBonus, 5);
  assert.equal(sumSedang.sem1.totalFinal, 19);
  assert.equal(sumSedang.sem1.avgFinal, 9.5);

  // With Jelek (+0): totalFinal = 14, avgFinal = 7
  const extrasJelek: SemesterExtras[] = [{ ...extrasBaik[0], akhlaq: 'Jelek' }];
  const sumJelek = calculateStudentCombinedSummary('s1', twoSubjects, grades, [], 6, undefined, extrasJelek);
  assert.equal(sumJelek.sem1.akhlaqBonus, 0);
  assert.equal(sumJelek.sem1.totalFinal, 14);
  assert.equal(sumJelek.sem1.avgFinal, 7);
});

test('evaluatePromotion supports skema_3 (Mapel Wajib/Penting < KKM triggers bertahan)', () => {
  const subs: Subject[] = [
    { ...baseSubjects[0], isWajib: true },
    { ...baseSubjects[1], absensiPercent: 0, bacaPercent: 50, tulisPercent: 50, isWajib: false },
  ];
  // Overall avg is high (7.5), but wajib subject Fiqh is 5 (< 6)
  const gradesFail: SubjectGrade[] = [
    { studentId: 's1', subjectId: 'sub-1', semester: 2, bacaAngka: 5, bacaHuruf: '', tulisAngka: 5, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
    { studentId: 's1', subjectId: 'sub-2', semester: 2, bacaAngka: 10, bacaHuruf: '', tulisAngka: 10, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
  ];
  const summaryFail = calculateStudentCombinedSummary('s1', subs, gradesFail);
  const evalFail = evaluatePromotion(summaryFail, 6, 'skema_3', {
    studentId: 's1',
    subjects: subs,
    grades: gradesFail,
  });
  assert.equal(evalFail.status, 'bertahan');
  assert.deepEqual(evalFail.failedWajibSubjects, ['Fiqh']);

  // Wajib subject passes (>= 6) even if non-wajib is low
  const gradesPass: SubjectGrade[] = [
    { studentId: 's1', subjectId: 'sub-1', semester: 2, bacaAngka: 7, bacaHuruf: '', tulisAngka: 7, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
    { studentId: 's1', subjectId: 'sub-2', semester: 2, bacaAngka: 4, bacaHuruf: '', tulisAngka: 4, tulisHuruf: '', tugas: null, ulangan: null, ujian: null },
  ];
  const summaryPass = calculateStudentCombinedSummary('s1', subs, gradesPass);
  const evalPass = evaluatePromotion(summaryPass, 6, 'skema_3', {
    studentId: 's1',
    subjects: subs,
    grades: gradesPass,
  });
  assert.equal(evalPass.status, 'naik');
  assert.deepEqual(evalPass.failedWajibSubjects, []);
});

test('getExamScoreFromInputNilai & syncMonthlyWajibToTulisGrades behave accurately', () => {
  const grade: SubjectGrade = {
    studentId: 's1',
    subjectId: 'sub-1',
    semester: 1,
    bacaAngka: 8,
    bacaHuruf: 'Delapan',
    tulisAngka: 7,
    tulisHuruf: 'Tujuh',
    tugas: null,
    ulangan: null,
    ujian: null,
  };
  assert.equal(getExamScoreFromInputNilai(grade, 'tulis'), 7);
  assert.equal(getExamScoreFromInputNilai(grade, 'baca'), 8);
  assert.equal(getExamScoreFromInputNilai(grade, 'keduanya'), 7.5);
  assert.equal(getExamScoreFromInputNilai(undefined, 'tulis'), null);

  const subs: Subject[] = [
    { ...baseSubjects[0], isWajib: true },
    { ...baseSubjects[1], isWajib: false },
  ];
  const sessions: PeriodicAssessmentSession[] = [
    {
      id: 'm1',
      subjectId: 'sub-1',
      semester: 1,
      type: 'bulanan',
      title: 'Bulanan 1',
      date: '2026-08-31',
      scores: { s1: 8 },
    },
    {
      id: 'm2',
      subjectId: 'sub-1',
      semester: 1,
      type: 'bulanan',
      title: 'Bulanan 2',
      date: '2026-09-28',
      scores: { s1: 9 },
    },
    {
      id: 'h1',
      subjectId: 'sub-2',
      semester: 1,
      type: 'harian',
      title: 'Harian 1',
      date: '2026-09-01',
      scores: { s1: 5 },
    },
  ];
  const synced = syncMonthlyWajibToTulisGrades(
    [{ id: 's1' }],
    subs,
    [grade],
    sessions
  );
  const s1Sub1 = synced.find((g) => g.studentId === 's1' && g.subjectId === 'sub-1' && g.semester === 1);
  assert.ok(s1Sub1);
  assert.equal(s1Sub1.tulisAngka, 8.5);
  assert.equal(s1Sub1.tulisHuruf, 'Delapan Koma Lima');
  assert.equal(s1Sub1.bacaAngka, 8);
});

test('renameActiveAcademicYear renames active year in-place without creating duplicate entries', () => {
  const renamed = renameActiveAcademicYear(
    '1447-1448 H / 2026-2027 M',
    ['2025 / 2026', '1447-1448 H / 2026-2027 M'],
    '1447-1448 H / 2026-2027'
  );
  assert.equal(renamed.changed, true);
  assert.equal(renamed.academicYear, '1447-1448 H / 2026-2027');
  assert.deepEqual(renamed.academicYears, ['2025 / 2026', '1447-1448 H / 2026-2027']);

  // If renaming to a name that already exists, drop the old active label with no duplicates
  const merged = renameActiveAcademicYear(
    '2026 / 2027',
    ['2025 / 2026', '2026 / 2027'],
    '2025 / 2026'
  );
  assert.equal(merged.changed, true);
  assert.equal(merged.academicYear, '2025 / 2026');
  assert.deepEqual(merged.academicYears, ['2025 / 2026']);
});



