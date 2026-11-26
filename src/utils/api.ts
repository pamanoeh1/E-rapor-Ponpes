import type {
  AcademicCalendarConfig,
  ActivityLogEntry,
  ClassRecord,
  ClassWorkspaceData,
  DailyAttendanceRecord,
  PeriodicAssessmentSession,
  PortalStateResponse,
  SchoolSettings,
  SemesterExtras,
  Student,
  Subject,
  SubjectGrade,
  TataTertibContent,
} from '../types/rapor';
import type {
  FalakHijriCalendarData,
  FalakPrayerTimesData,
  FalakQiblaData,
} from './falak';

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Permintaan gagal (${res.status})`);
  }
  return data as T;
}

export const api = {
  getPortal: (academicYear?: string) =>
    requestJson<PortalStateResponse>(
      academicYear ? `/api/portal?academicYear=${encodeURIComponent(academicYear)}` : '/api/portal'
    ),

  setupAdminPin: (pin: string) =>
    requestJson<{ token: string; role: 'admin' }>('/api/auth/admin/setup', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),

  loginAdmin: (pin: string) =>
    requestJson<{ token: string; role: 'admin' }>('/api/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),

  setupClassPin: (classId: string, pin: string) =>
    requestJson<{ token: string; role: 'wali_kelas'; classId: string }>(
      `/api/auth/class/${encodeURIComponent(classId)}/setup`,
      {
        method: 'POST',
        body: JSON.stringify({ pin }),
      }
    ),

  loginClass: (classId: string, pin: string) =>
    requestJson<{ token: string; role: 'wali_kelas'; classId: string }>(
      `/api/auth/class/${encodeURIComponent(classId)}/login`,
      {
        method: 'POST',
        body: JSON.stringify({ pin }),
      }
    ),

  getAdminState: (token: string) =>
    requestJson<{
      settings: SchoolSettings;
      tataTertib: TataTertibContent;
      academicCalendar: AcademicCalendarConfig;
      activityLogs: ActivityLogEntry[];
      classes: PortalStateResponse['classes'];
      fullClassesForExport: ClassRecord[];
      envAdminOverride: boolean;
    }>('/api/admin/state', {}, token),

  getAdminLogs: (token: string) =>
    requestJson<{ activityLogs: ActivityLogEntry[] }>('/api/admin/logs', {}, token),

  updateAdminCalendar: (token: string, calendar: AcademicCalendarConfig) =>
    requestJson<{ academicCalendar: AcademicCalendarConfig }>(
      '/api/admin/calendar',
      {
        method: 'PUT',
        body: JSON.stringify(calendar),
      },
      token
    ),

  updateAdminSettings: (
    token: string,
    payload: Partial<SchoolSettings> & { newAdminPin?: string }
  ) =>
    requestJson<{ settings: SchoolSettings }>(
      '/api/admin/settings',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token
    ),

  createAcademicYear: (
    token: string,
    payload: { year: string; cloneStructure: boolean; sourceYear?: string; setActive?: boolean }
  ) =>
    requestJson<{ settings: SchoolSettings; classes: PortalStateResponse['classes'] }>(
      '/api/admin/academic-years',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  setActiveAcademicYear: (token: string, year: string) =>
    requestJson<{ settings: SchoolSettings }>(
      '/api/admin/academic-years/active',
      {
        method: 'PUT',
        body: JSON.stringify({ year }),
      },
      token
    ),

  updateTataTertib: (token: string, payload: TataTertibContent) =>
    requestJson<{ tataTertib: TataTertibContent }>(
      '/api/admin/tata-tertib',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token
    ),

  importAllStudentsAdmin: (
    token: string,
    academicYear: string,
    students: Array<Partial<Student> & { targetClassName?: string }>
  ) =>
    requestJson<{
      added: number;
      updated: number;
      skipped: number;
      classes: PortalStateResponse['classes'];
    }>(
      '/api/admin/students/import-all',
      {
        method: 'POST',
        body: JSON.stringify({ academicYear, students }),
      },
      token
    ),

  createClass: (
    token: string,
    payload: {
      name: string;
      tingkat: string;
      academicYear: string;
      waliKelas: string;
      accessCode?: string;
    }
  ) =>
    requestJson<{ classSummary: PortalStateResponse['classes'][number] }>(
      '/api/admin/classes',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  updateClass: (
    token: string,
    classId: string,
    payload: {
      name?: string;
      tingkat?: string;
      academicYear?: string;
      waliKelas?: string;
      accessCode?: string;
    }
  ) =>
    requestJson<{ classSummary: PortalStateResponse['classes'][number] }>(
      `/api/admin/classes/${encodeURIComponent(classId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token
    ),

  deleteClass: (token: string, classId: string) =>
    requestJson<{ ok: boolean }>(
      `/api/admin/classes/${encodeURIComponent(classId)}`,
      { method: 'DELETE' },
      token
    ),

  updateClassWajibSubjects: (token: string, classId: string, wajibSubjectIds: string[]) =>
    requestJson<{ subjects: Subject[] }>(
      `/api/admin/classes/${encodeURIComponent(classId)}/wajib-subjects`,
      {
        method: 'PUT',
        body: JSON.stringify({ wajibSubjectIds }),
      },
      token
    ),

  getClassWorkspace: (token: string, classId: string) =>
    requestJson<ClassWorkspaceData>(
      `/api/classes/${encodeURIComponent(classId)}/workspace`,
      {},
      token
    ),

  changeOwnClassPin: (token: string, classId: string, currentPin: string, newPin: string) =>
    requestJson<{ ok: boolean }>(
      `/api/classes/${encodeURIComponent(classId)}/pin`,
      {
        method: 'PUT',
        body: JSON.stringify({ currentPin, newPin }),
      },
      token
    ),

  saveSubjects: (token: string, classId: string, subjects: Subject[]) =>
    requestJson<{ subjects: Subject[] }>(
      `/api/classes/${encodeURIComponent(classId)}/subjects`,
      {
        method: 'PUT',
        body: JSON.stringify({ subjects }),
      },
      token
    ),

  createStudent: (token: string, classId: string, student: Omit<Student, 'id' | 'classId'>) =>
    requestJson<{ student: Student; students: Student[] }>(
      `/api/classes/${encodeURIComponent(classId)}/students`,
      {
        method: 'POST',
        body: JSON.stringify(student),
      },
      token
    ),

  updateStudent: (token: string, classId: string, studentId: string, student: Partial<Student>) =>
    requestJson<{ student: Student; students: Student[] }>(
      `/api/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(studentId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(student),
      },
      token
    ),

  importStudents: (token: string, classId: string, students: Omit<Student, 'id'>[]) =>
    requestJson<{ added: number; updated: number; students: Student[] }>(
      `/api/classes/${encodeURIComponent(classId)}/students/import`,
      {
        method: 'POST',
        body: JSON.stringify({ students }),
      },
      token
    ),

  deleteStudent: (token: string, classId: string, studentId: string) =>
    requestJson<{ students: Student[] }>(
      `/api/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(studentId)}`,
      { method: 'DELETE' },
      token
    ),

  saveGrades: (token: string, classId: string, grades: SubjectGrade[]) =>
    requestJson<{ grades: SubjectGrade[] }>(
      `/api/classes/${encodeURIComponent(classId)}/grades`,
      {
        method: 'PUT',
        body: JSON.stringify({ grades }),
      },
      token
    ),

  savePeriodicAssessments: (
    token: string,
    classId: string,
    sessions: PeriodicAssessmentSession[]
  ) =>
    requestJson<{ periodicAssessments: PeriodicAssessmentSession[]; grades?: SubjectGrade[] }>(
      `/api/classes/${encodeURIComponent(classId)}/periodic-assessments`,
      {
        method: 'PUT',
        body: JSON.stringify({ sessions }),
      },
      token
    ),

  deletePeriodicAssessment: (token: string, classId: string, sessionId: string) =>
    requestJson<{ periodicAssessments: PeriodicAssessmentSession[] }>(
      `/api/classes/${encodeURIComponent(classId)}/periodic-assessments/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
      token
    ),

  saveDailyAttendance: (
    token: string,
    classId: string,
    record: DailyAttendanceRecord
  ) =>
    requestJson<{ dailyAttendance: DailyAttendanceRecord[]; extras: SemesterExtras[] }>(
      `/api/classes/${encodeURIComponent(classId)}/attendance`,
      {
        method: 'PUT',
        body: JSON.stringify(record),
      },
      token
    ),

  deleteDailyAttendance: (token: string, classId: string, semester: 1 | 2, date: string) =>
    requestJson<{ dailyAttendance: DailyAttendanceRecord[]; extras: SemesterExtras[] }>(
      `/api/classes/${encodeURIComponent(classId)}/attendance/${semester}/${encodeURIComponent(date)}`,
      { method: 'DELETE' },
      token
    ),

  saveExtras: (token: string, classId: string, extras: SemesterExtras[]) =>
    requestJson<{ extras: SemesterExtras[] }>(
      `/api/classes/${encodeURIComponent(classId)}/extras`,
      {
        method: 'PUT',
        body: JSON.stringify({ extras }),
      },
      token
    ),

  // DigitalFalak Proxy Endpoints
  getFalakPrayer: (params: { tgl: number; bln: number; lat: number; lon: number; tz: number }) =>
    requestJson<FalakPrayerTimesData>(
      `/api/falak/prayer?tgl=${params.tgl}&bln=${params.bln}&lat=${params.lat}&lon=${params.lon}&tz=${params.tz}`
    ),

  getFalakQibla: (params: { lat: number; lon: number }) =>
    requestJson<FalakQiblaData>(`/api/falak/qibla?lat=${params.lat}&lon=${params.lon}`),

  getFalakCalendar: (params: {
    tgl: number;
    bln: number;
    thn: number;
    lat: number;
    lon: number;
    tz: number;
  }) =>
    requestJson<FalakHijriCalendarData>(
      `/api/falak/calendar?tgl=${params.tgl}&bln=${params.bln}&thn=${params.thn}&lat=${params.lat}&lon=${params.lon}&tz=${params.tz}`
    ),
};
