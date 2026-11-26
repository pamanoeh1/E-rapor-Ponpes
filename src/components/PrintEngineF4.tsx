import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Maximize2,
  Printer,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ClassWorkspaceData,
  SemesterExtras,
  Student,
  SubjectGrade,
} from '../types/rapor';
import {
  angkaKeHuruf,
  buildFinalAverageReportRows,
  calculateClassRankings,
  calculateStudentCombinedSummary,
  DEFAULT_ATTENDANCE_WEIGHTS,
  formatFixedDecimals,
  formatScore,
  isBelowMinimum,
  sortStudentsAktifFirst,
} from '../utils/calculations';
import { sanitizePrintHtml } from '../utils/sanitize';
import { EmblemLogo } from './EmblemLogo';
import { HelpTooltipIcon } from './HelpTooltipIcon';

interface PrintEngineF4Props {
  workspace: ClassWorkspaceData;
  initialStudentId?: string;
  initialPagePack?: PagePack;
  onBack?: () => void;
}

type PrintScope = 'single' | 'all';
export type PagePack =
  | 'semua'
  | 'muka'
  | 'sem1'
  | 'sem2'
  | 'laporan_pengasuh'
  | 'laporan_rata_rata';

const DottedLineValue: React.FC<{ value?: string }> = ({ value }) => {
  const clean = value?.trim();
  return (
    <span className="inline-block w-full border-b border-dotted border-black min-h-[1.15em] leading-tight">
      {clean ? clean : '\u00A0'}
    </span>
  );
};

export const PrintEngineF4: React.FC<PrintEngineF4Props> = ({
  workspace,
  initialStudentId,
  initialPagePack = 'semua',
  onBack,
}) => {
  const { classInfo, settings, tataTertib, subjects, students, grades, extras, dailyAttendance } =
    workspace;

  const sortedStudents = useMemo(() => sortStudentsAktifFirst(students), [students]);
  const activeCount = useMemo(
    () => sortedStudents.filter((s) => s.statusAktif !== 'tidak_aktif').length,
    [sortedStudents]
  );
  const inactiveSet = useMemo(
    () => new Set(sortedStudents.filter((s) => s.statusAktif === 'tidak_aktif').map((s) => s.id)),
    [sortedStudents]
  );

  const [scope, setScope] = useState<PrintScope>(sortedStudents.length > 0 ? 'single' : 'all');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialStudentId && sortedStudents.some((s) => s.id === initialStudentId)
      ? initialStudentId
      : sortedStudents[0]?.id || ''
  );
  const [pagePack, setPagePack] = useState<PagePack>(initialPagePack);
  const [ledgerSemester, setLedgerSemester] = useState<1 | 2>(1);
  const [printOptionsOpen, setPrintOptionsOpen] = useState(true);
  const [hasEnteredPreview, setHasEnteredPreview] = useState(false);
  const [zoomScale, setZoomScale] = useState<number | null>(null);

  const nilaiMinimal = settings.nilaiMinimal ?? 6;
  const skemaKenaikan = settings.skemaKenaikan ?? 'skema_2';
  const attendanceWeights = settings.attendanceWeights || DEFAULT_ATTENDANCE_WEIGHTS;
  const printTemplate = settings.printTemplate || 'executive';
  const formatting = settings.printFormatting || {
    fontFamily: 'times',
    fontSizePt: 11,
    lineHeight: 1.38,
  };

  const sheetFontStyle: React.CSSProperties = {
    fontFamily:
      formatting.fontFamily === 'sans'
        ? '"Plus Jakarta Sans", sans-serif'
        : formatting.fontFamily === 'lora'
          ? '"Lora", Georgia, serif'
          : '"Times New Roman", "Lora", Georgia, serif',
    fontSize: `${formatting.fontSizePt}pt`,
    lineHeight: formatting.lineHeight,
  };

  const studentIds = useMemo(() => sortedStudents.map((s) => s.id), [sortedStudents]);
  const sem1Ranks = useMemo(
    () =>
      calculateClassRankings(
        studentIds,
        subjects,
        grades,
        1,
        dailyAttendance,
        nilaiMinimal,
        inactiveSet,
        attendanceWeights,
        extras
      ),
    [
      studentIds,
      subjects,
      grades,
      dailyAttendance,
      nilaiMinimal,
      inactiveSet,
      attendanceWeights,
      extras,
    ]
  );
  const sem2Ranks = useMemo(
    () =>
      calculateClassRankings(
        studentIds,
        subjects,
        grades,
        2,
        dailyAttendance,
        nilaiMinimal,
        inactiveSet,
        attendanceWeights,
        extras
      ),
    [
      studentIds,
      subjects,
      grades,
      dailyAttendance,
      nilaiMinimal,
      inactiveSet,
      attendanceWeights,
      extras,
    ]
  );

  const finalAverageRows = useMemo(
    () =>
      buildFinalAverageReportRows(
        sortedStudents,
        subjects,
        grades,
        extras,
        dailyAttendance,
        nilaiMinimal,
        skemaKenaikan,
        attendanceWeights
      ),
    [
      sortedStudents,
      subjects,
      grades,
      extras,
      dailyAttendance,
      nilaiMinimal,
      skemaKenaikan,
      attendanceWeights,
    ]
  );

  const targetStudents: Student[] = useMemo(() => {
    if (scope === 'all') return sortedStudents;
    const found = sortedStudents.find((s) => s.id === selectedStudentId);
    return found ? [found] : sortedStudents.slice(0, 1);
  }, [scope, sortedStudents, selectedStudentId]);

  const getGrade = (
    studentId: string,
    subjectId: string,
    semester: 1 | 2
  ): SubjectGrade | undefined =>
    grades.find(
      (g) => g.studentId === studentId && g.subjectId === subjectId && g.semester === semester
    );

  const getExtras = (studentId: string, semester: 1 | 2): SemesterExtras =>
    extras.find((e) => e.studentId === studentId && e.semester === semester) || {
      studentId,
      semester,
      sakit: 0,
      izin: 0,
      tanpaKeterangan: 0,
      akhlaq: '',
      catatanWaliKelas: '',
      kenaikanStatus: '',
      kenaikanKelas: '',
    };

  const renderKopSurat = () => {
    const kop = settings.kopSurat;
    if (!kop?.enabled) return null;

    const borderCls =
      kop.borderStyle === 'double'
        ? 'border-b-4 border-double border-black'
        : kop.borderStyle === 'single'
          ? 'border-b border-black'
          : '';

    return (
      <div
        style={{ color: kop.textColor || '#000000' }}
        className={`pb-2 mb-3 ${borderCls} flex items-center gap-3.5 ${
          kop.align === 'center' ? 'justify-center text-center' : 'justify-start text-left'
        }`}
      >
        {kop.showLogo && <EmblemLogo src={settings.kopLogoUrl} className="w-11 h-11 shrink-0" />}
        <div>
          {kop.line1 && (
            <div
              style={{ fontSize: `${kop.line1Pt || 12}pt` }}
              className="font-bold uppercase leading-tight tracking-wide"
            >
              {kop.line1}
            </div>
          )}
          {kop.line2 && (
            <div
              style={{ fontSize: `${kop.line2Pt || 9.5}pt` }}
              className="font-semibold uppercase mt-0.5"
            >
              {kop.line2}
            </div>
          )}
          {kop.line3 && <div className="text-[0.8em] mt-0.5">{kop.line3}</div>}
        </div>
      </div>
    );
  };

  const renderBiodataPage = (student: Student) => (
    <article
      key={`${student.id}-bio`}
      style={sheetFontStyle}
      className="f4-sheet text-black flex flex-col justify-between"
    >
      <div>
        <h2 className="text-center font-bold text-[1.18em] tracking-wide uppercase mb-5">
          KETERANGAN TENTANG DIRI SANTRI
        </h2>

        <div className="space-y-1 text-[1em] leading-[inherit]">
          <div className="font-bold mb-1">A. SANTRI</div>
          <table className="w-full border-collapse">
            <tbody>
              {[
                ['1.', 'Nama', student.namaLengkap],
                ['2.', 'No. Induk', student.noInduk],
                ['3.', 'Jenis Kelamin', student.jenisKelamin],
                [
                  '4.',
                  'Tempat / Tanggal Lahir',
                  [student.tempatLahir, student.tanggalLahir].filter(Boolean).join(', '),
                ],
                ['5.', 'Agama', student.agama],
                ['6.', 'Anak Ke', student.anakKe],
                ['7.', 'Status dalam Keluarga', student.statusKeluarga],
                ['8.', 'Alamat', student.alamatSantri],
              ].map(([no, label, val]) => (
                <tr key={label}>
                  <td className="w-6 pl-4 align-top py-[2px]">{no}</td>
                  <td className="w-48 align-top py-[2px]">{label}</td>
                  <td className="w-4 align-top py-[2px]">:</td>
                  <td className="align-top py-[2px]">
                    <DottedLineValue value={val} />
                  </td>
                </tr>
              ))}
              <tr>
                <td className="w-6 pl-4 align-top py-[2px]">9.</td>
                <td className="w-48 align-top py-[2px]">Diterima di Pontren</td>
                <td className="w-4 align-top py-[2px]"></td>
                <td></td>
              </tr>
              <tr>
                <td></td>
                <td className="pl-3 align-top py-[2px]">a. Kelas</td>
                <td className="align-top py-[2px]">:</td>
                <td className="py-[2px]">
                  <DottedLineValue value={student.diterimaKelas} />
                </td>
              </tr>
              <tr>
                <td></td>
                <td className="pl-3 align-top py-[2px]">b. Tanggal</td>
                <td className="align-top py-[2px]">:</td>
                <td className="py-[2px]">
                  <DottedLineValue value={student.diterimaTanggal} />
                </td>
              </tr>
              <tr>
                <td className="w-6 pl-4 align-top py-[2px]">10.</td>
                <td className="w-48 align-top py-[2px]">Sekolah asal</td>
                <td></td>
                <td></td>
              </tr>
              <tr>
                <td></td>
                <td className="pl-3 align-top py-[2px]">a. Nama Sekolah</td>
                <td className="align-top py-[2px]">:</td>
                <td className="py-[2px]">
                  <DottedLineValue value={student.sekolahAsalNama} />
                </td>
              </tr>
              <tr>
                <td></td>
                <td className="pl-3 align-top py-[2px]">b. Alamat</td>
                <td className="align-top py-[2px]">:</td>
                <td className="py-[2px]">
                  <DottedLineValue value={student.sekolahAsalAlamat} />
                </td>
              </tr>
              <tr>
                <td className="w-6 pl-4 align-top py-[2px]">11.</td>
                <td className="w-48 align-top py-[2px]">STTB</td>
                <td className="align-top py-[2px]">:</td>
                <td className="py-[2px]">
                  <DottedLineValue value={student.noSttb} />
                </td>
              </tr>
            </tbody>
          </table>

          <div className="font-bold pt-4 mb-1">B. ORANG TUA / WALI</div>
          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className="w-6 pl-4 align-top py-[2px]">1.</td>
                <td className="w-48 align-top py-[2px]">Nama Orang Tua</td>
                <td></td>
                <td></td>
              </tr>
              <tr>
                <td></td>
                <td className="pl-3 align-top py-[2px]">a. Ayah</td>
                <td className="align-top py-[2px]">:</td>
                <td className="py-[2px]">
                  <DottedLineValue value={student.namaAyah} />
                </td>
              </tr>
              <tr>
                <td></td>
                <td className="pl-3 align-top py-[2px]">b. Ibu</td>
                <td className="align-top py-[2px]">:</td>
                <td className="py-[2px]">
                  <DottedLineValue value={student.namaIbu} />
                </td>
              </tr>
              {[
                ['2.', 'Alamat Orang Tua', student.alamatOrtu],
                ['3.', 'Pekerjaan Orang Tua', student.pekerjaanOrtu],
                ['4.', 'Nama Wali', student.namaWali],
                ['5.', 'Alamat Wali', student.alamatWali],
                ['6.', 'Pekerjaan Wali', student.pekerjaanWali],
              ].map(([no, label, val]) => (
                <tr key={label}>
                  <td className="w-6 pl-4 align-top py-[2px]">{no}</td>
                  <td className="w-48 align-top py-[2px]">{label}</td>
                  <td className="w-4 align-top py-[2px]">:</td>
                  <td className="align-top py-[2px]">
                    <DottedLineValue value={val} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pas Foto 3x4 (Left) & Pimpinan / Pengasuh Signature (Right) */}
      <div className="mt-10 flex items-end justify-between px-8 pb-4">
        <div
          style={{ width: '30mm', height: '40mm' }}
          className="border border-black flex flex-col items-center justify-center text-center text-[0.95em] leading-[inherit]"
        >
          <span>Pas Foto</span>
          <span>3 x 4</span>
        </div>

        <div className="text-center min-w-[65mm]">
          <p className="text-[1em]">{settings.headmasterTitle}</p>
          <div className="h-24" />
          <p className="text-[1em] font-bold underline underline-offset-4">
            {settings.headmasterName}
          </p>
        </div>
      </div>
    </article>
  );

  const renderKetentuanPage = (keyPrefix: string) => {
    if (tataTertib.customHal2KetentuanHtml?.trim()) {
      return (
        <article
          key={`${keyPrefix}-ketentuan`}
          style={sheetFontStyle}
          className="f4-sheet text-black [&_ol]:list-decimal [&_ol]:pl-7 [&_ul]:list-disc [&_ul]:pl-7 [&_li]:my-1 [&_p]:my-1.5"
          dangerouslySetInnerHTML={{
            __html: sanitizePrintHtml(tataTertib.customHal2KetentuanHtml),
          }}
        />
      );
    }

    return (
      <article
        key={`${keyPrefix}-ketentuan`}
        style={sheetFontStyle}
        className="f4-sheet text-black"
      >
        <h2 className="text-center font-bold text-[1.14em] whitespace-pre-line uppercase leading-[inherit] mb-6">
          {tataTertib.ketentuanTitle}
        </h2>

        <div className="space-y-5 text-[1em] leading-[inherit]">
          <div>
            <h3 className="font-bold mb-1.5">{tataTertib.fakWajibHeading}</h3>
            <ol className="list-decimal pl-8 space-y-1">
              {tataTertib.fakWajibList.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ol>
          </div>

          <div>
            <h3 className="font-bold mb-1.5">{tataTertib.izinKeluarHeading}</h3>
            <ul className="list-disc pl-8 space-y-1.5">
              {tataTertib.izinKeluarItems.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-bold mb-1.5">{tataTertib.izinPelajaranHeading}</h3>
            <ul className="list-disc pl-8 space-y-2">
              {tataTertib.izinPelajaranItems.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>

          <div className="pt-4">
            <h3 className="text-center font-bold underline underline-offset-4 mb-2.5">
              {tataTertib.tujuanTataTertibHeading}
            </h3>
            <p className="text-justify leading-[inherit]">{tataTertib.tujuanTataTertibText}</p>
          </div>
        </div>
      </article>
    );
  };

  const renderPelanggaranNasehatPage = (keyPrefix: string) => {
    if (tataTertib.customHal2PelanggaranHtml?.trim()) {
      return (
        <article
          key={`${keyPrefix}-pelanggaran`}
          style={sheetFontStyle}
          className="f4-sheet text-black [&_ol]:list-decimal [&_ol]:pl-7 [&_ul]:list-disc [&_ul]:pl-7 [&_li]:my-1 [&_p]:my-1.5"
          dangerouslySetInnerHTML={{
            __html: sanitizePrintHtml(tataTertib.customHal2PelanggaranHtml),
          }}
        />
      );
    }

    return (
      <article
        key={`${keyPrefix}-pelanggaran`}
        style={sheetFontStyle}
        className="f4-sheet text-black"
      >
        <div className="text-center font-bold text-[1.09em] leading-[inherit] mb-5">
          <p>{tataTertib.pelanggaranFatalHeading}</p>
          <p>{tataTertib.pelanggaranFatalSubheading}</p>
        </div>

        <ol className="list-decimal pl-8 space-y-1.5 text-[1em] leading-[inherit] mb-10">
          {tataTertib.pelanggaranFatalItems.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ol>

        <div className="mt-10 pt-4">
          <h3 className="text-center font-bold text-[1.09em] whitespace-pre-line mb-6">
            {tataTertib.nasehatHeading}
          </h3>
          <div className="space-y-5 text-center italic text-[1em] px-6 leading-[inherit]">
            {tataTertib.nasehatItems.map((quote, i) => (
              <p key={i}>{quote}</p>
            ))}
          </div>
        </div>
      </article>
    );
  };

  const renderTataTertibPages = (keyPrefix: string) => {
    if (tataTertib.customHal3TataTertibHtml?.trim()) {
      return (
        <article
          key={`${keyPrefix}-tt-custom`}
          style={sheetFontStyle}
          className="f4-sheet text-black [&_ol]:list-decimal [&_ol]:pl-7 [&_ul]:list-disc [&_ul]:pl-7 [&_li]:my-1 [&_p]:my-1.5"
          dangerouslySetInnerHTML={{
            __html: sanitizePrintHtml(tataTertib.customHal3TataTertibHtml),
          }}
        />
      );
    }

    const firstHalf = tataTertib.tataTertibItems.slice(0, 10);
    const secondHalf = tataTertib.tataTertibItems.slice(10);

    return (
      <>
        <article key={`${keyPrefix}-tt-1`} style={sheetFontStyle} className="f4-sheet text-black">
          <div className="text-center font-bold text-[1.14em] leading-[inherit] mb-5">
            <p>{tataTertib.tataTertibTitle}</p>
            <p className="whitespace-pre-line">{tataTertib.tataTertibSubtitle}</p>
          </div>
          <ol className="list-decimal pl-7 space-y-2 text-[0.95em] text-justify leading-[inherit]">
            {firstHalf.map((item, idx) => (
              <li key={idx} className="pl-1">
                {item}
              </li>
            ))}
          </ol>
        </article>

        {(secondHalf.length > 0 || tataTertib.tataTertibClosing) && (
          <article key={`${keyPrefix}-tt-2`} style={sheetFontStyle} className="f4-sheet text-black">
            {secondHalf.length > 0 && (
              <ol
                start={11}
                className="list-decimal pl-7 space-y-2 text-[0.95em] text-justify leading-[inherit]"
              >
                {secondHalf.map((item, idx) => (
                  <li key={idx} className="pl-1">
                    {item}
                  </li>
                ))}
              </ol>
            )}
            {tataTertib.tataTertibClosing && (
              <p className="mt-5 text-[0.95em] text-justify leading-[inherit] indent-8">
                {tataTertib.tataTertibClosing}
              </p>
            )}
          </article>
        )}
      </>
    );
  };

  const renderSemesterPage = (student: Student, semester: 1 | 2) => {
    const summary = calculateStudentCombinedSummary(
      student.id,
      subjects,
      grades,
      dailyAttendance,
      nilaiMinimal,
      attendanceWeights,
      extras
    );
    const semSummary = semester === 1 ? summary.sem1 : summary.sem2;
    const rank = semester === 1 ? sem1Ranks.get(student.id) : sem2Ranks.get(student.id);
    const ex = getExtras(student.id, semester);

    const isExecutive = printTemplate === 'executive';
    const isCompact = printTemplate === 'compact';
    const nilaiLayout = formatting.nilaiLayout || 'standar';
    const tableBorderPx = formatting.tableBorderPx ?? 1;
    const tableHeaderBg =
      formatting.tableHeaderBg || (isExecutive ? '#ecf5ee' : '#ffffff');
    const tableHeaderText = formatting.tableHeaderText || '#000000';
    const tableZebra = Boolean(formatting.tableZebra);
    const tableCellPad = formatting.tableCellPad || 'normal';

    // Dynamic auto-fit for long Catatan Wali Kelas so report stays on 1 F4 page
    const catatanText = (ex.catatanWaliKelas || '').trim();
    const catatanLen = catatanText.length;
    const catatanLineCount = catatanText ? catatanText.split(/\r?\n/).length : 0;
    const isLongCatatan = catatanLen > 160 || catatanLineCount >= 4;
    const isVeryLongCatatan = catatanLen > 320 || catatanLineCount >= 7;
    const isExtremeCatatan = catatanLen > 520 || catatanLineCount >= 10;

    const cellPy = isVeryLongCatatan
      ? 'py-[1px]'
      : tableCellPad === 'compact'
        ? 'py-[1px]'
        : tableCellPad === 'relaxed'
          ? 'py-[4px]'
          : isCompact || nilaiLayout === 'kompak'
            ? 'py-[1.5px]'
            : isExecutive
              ? 'py-[3px]'
              : 'py-[2.5px]';

    const tableFont =
      isExtremeCatatan || nilaiLayout === 'kompak' || isCompact
        ? 'text-[0.84em]'
        : 'text-[0.91em]';
    const noColW = nilaiLayout === 'kompak' ? 'w-8' : 'w-9';
    const hurufColW =
      nilaiLayout === 'huruf_lebar'
        ? 'w-44'
        : nilaiLayout === 'kompak'
          ? 'w-28'
          : 'w-36';
    const angkaColW = nilaiLayout === 'kompak' ? 'w-10' : 'w-12';

    const cellBorderStyle: React.CSSProperties = {
      borderColor: '#000000',
      borderWidth: `${tableBorderPx}px`,
    };
    const headerCellStyle: React.CSSProperties = {
      ...cellBorderStyle,
      backgroundColor: tableHeaderBg,
      color: tableHeaderText,
    };
    const thWeightCls = isExecutive ? 'font-bold' : 'font-semibold';
    const summaryBg = isExecutive ? 'bg-slate-50' : '';

    const sem1TotalWithAkhlaq =
      Math.round((semSummary.totalBaca + semSummary.totalTulis + semSummary.akhlaqBonus) * 100) /
      100;
    const combinedTotalWithAkhlaq =
      Math.round(
        (summary.combinedTotalBaca +
          summary.combinedTotalTulis +
          summary.sem1.akhlaqBonus +
          summary.sem2.akhlaqBonus) *
          100
      ) / 100;

    const catatanTextCls = isExtremeCatatan
      ? 'text-[0.68em] leading-[1.15]'
      : isVeryLongCatatan
        ? 'text-[0.76em] leading-[1.2]'
        : isLongCatatan
          ? 'text-[0.84em] leading-[1.28]'
          : 'text-[0.95em] leading-[inherit]';

    return (
      <article
        key={`${student.id}-sem-${semester}`}
        style={sheetFontStyle}
        className="f4-sheet text-black overflow-hidden"
      >
        {/* Editable Kop Surat */}
        {renderKopSurat()}

        {/* Title */}
        <h2
          className={`text-center font-bold uppercase leading-[inherit] ${
            isExecutive ? 'text-[1.05em] tracking-wide' : 'text-[1.09em]'
          } ${isVeryLongCatatan ? 'mb-1.5' : 'mb-2.5'}`}
        >
          HASIL EVALUASI BELAJAR SANTRI TAHUN AJARAN{' '}
          {classInfo.academicYear || settings.academicYear}
        </h2>

        {/* Student Identity Info */}
        <div
          className={
            isExecutive
              ? `border border-black/80 bg-[#f8faf8] px-3 py-1 ${isVeryLongCatatan ? 'mb-1.5' : 'mb-2.5'}`
              : isVeryLongCatatan
                ? 'mb-1.5'
                : 'mb-2'
          }
        >
          <table className="w-full text-[0.95em] border-collapse leading-[inherit]">
            <tbody>
              <tr>
                <td className="w-28 py-0.5">Nama Santri</td>
                <td className="w-3 py-0.5">:</td>
                <td className="py-0.5 pr-4 font-semibold">{student.namaLengkap}</td>
                <td className="w-24 py-0.5">Kelas</td>
                <td className="w-3 py-0.5">:</td>
                <td className="py-0.5 w-36 font-medium">{classInfo.name}</td>
              </tr>
              <tr>
                <td className="py-0.5">Nomor Induk</td>
                <td className="py-0.5">:</td>
                <td className="py-0.5 pr-4 tabular-nums">{student.noInduk}</td>
                <td className="py-0.5">Semester</td>
                <td className="py-0.5">:</td>
                <td className="py-0.5">{semester === 1 ? 'I (Satu)' : 'II (Dua)'}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Tabel Nilai Mapel */}
        <table
          style={cellBorderStyle}
          className={`w-full border-collapse border border-black ${tableFont} leading-[inherit]`}
        >
          <thead>
            <tr>
              <th
                rowSpan={2}
                style={headerCellStyle}
                className={`border border-black px-1.5 py-1 ${noColW} text-center ${thWeightCls}`}
              >
                No.
              </th>
              <th
                rowSpan={2}
                style={headerCellStyle}
                className={`border border-black px-2 py-1 text-center ${thWeightCls}`}
              >
                Bidang Study
              </th>
              <th
                colSpan={2}
                style={headerCellStyle}
                className={`border border-black px-2 py-0.5 text-center ${thWeightCls}`}
              >
                Nilai Baca
              </th>
              <th
                colSpan={2}
                style={headerCellStyle}
                className={`border border-black px-2 py-0.5 text-center ${thWeightCls}`}
              >
                Nilai Tulis
              </th>
            </tr>
            <tr>
              <th
                style={headerCellStyle}
                className={`border border-black px-1 py-0.5 ${angkaColW} text-center ${thWeightCls}`}
              >
                Angka
              </th>
              <th
                style={headerCellStyle}
                className={`border border-black px-1.5 py-0.5 ${hurufColW} text-center ${thWeightCls}`}
              >
                Huruf
              </th>
              <th
                style={headerCellStyle}
                className={`border border-black px-1 py-0.5 ${angkaColW} text-center ${thWeightCls}`}
              >
                Angka
              </th>
              <th
                style={headerCellStyle}
                className={`border border-black px-1.5 py-0.5 ${hurufColW} text-center ${thWeightCls}`}
              >
                Huruf
              </th>
            </tr>
          </thead>
          <tbody>
            {subjects.map((sub, idx) => {
              const g = getGrade(student.id, sub.id, semester);
              const bacaAngka = g?.bacaAngka ?? null;
              const bacaHuruf = g?.bacaHuruf || angkaKeHuruf(bacaAngka);
              const tulisAngka = g?.tulisAngka ?? null;
              const tulisHuruf = g?.tulisHuruf || angkaKeHuruf(tulisAngka);

              const bacaLow = isBelowMinimum(bacaAngka, nilaiMinimal);
              const tulisLow = isBelowMinimum(tulisAngka, nilaiMinimal);
              const rowBg = tableZebra && idx % 2 === 1 ? 'bg-slate-50/80' : '';

              return (
                <tr key={sub.id} className={rowBg}>
                  <td
                    style={cellBorderStyle}
                    className={`border border-black px-1.5 ${cellPy} text-center tabular-nums`}
                  >
                    {idx + 1}
                  </td>
                  <td style={cellBorderStyle} className={`border border-black px-2 ${cellPy}`}>
                    {sub.name}
                  </td>
                  <td
                    style={cellBorderStyle}
                    className={`border border-black px-1.5 ${cellPy} text-center tabular-nums ${
                      bacaLow ? 'text-[#dc2626] bg-[#fee2e2] font-bold' : ''
                    }`}
                  >
                    {bacaAngka !== null ? formatScore(bacaAngka) : ''}
                  </td>
                  <td
                    style={cellBorderStyle}
                    className={`border border-black px-1.5 ${cellPy} text-[0.9em] leading-[1.2] ${
                      bacaLow ? 'text-[#dc2626] bg-[#fee2e2] font-semibold' : ''
                    }`}
                  >
                    {bacaHuruf}
                  </td>
                  <td
                    style={cellBorderStyle}
                    className={`border border-black px-1.5 ${cellPy} text-center tabular-nums ${
                      tulisLow ? 'text-[#dc2626] bg-[#fee2e2] font-bold' : ''
                    }`}
                  >
                    {tulisAngka !== null ? formatScore(tulisAngka) : ''}
                  </td>
                  <td
                    style={cellBorderStyle}
                    className={`border border-black px-1.5 ${cellPy} text-[0.9em] leading-[1.2] ${
                      tulisLow ? 'text-[#dc2626] bg-[#fee2e2] font-semibold' : ''
                    }`}
                  >
                    {tulisHuruf}
                  </td>
                </tr>
              );
            })}

            {semester === 1 ? (
              <>
                <tr className={summaryBg}>
                  <td
                    colSpan={2}
                    style={cellBorderStyle}
                    className="border border-black px-2 py-1 font-medium whitespace-nowrap"
                  >
                    Jumlah Nilai
                  </td>
                  <td
                    colSpan={4}
                    style={cellBorderStyle}
                    className="border border-black px-2 py-1 text-center font-semibold tabular-nums"
                  >
                    {semSummary.gradedCountBaca + semSummary.gradedCountTulis > 0
                      ? formatScore(sem1TotalWithAkhlaq)
                      : ''}
                  </td>
                </tr>
                <tr className={summaryBg}>
                  <td
                    colSpan={2}
                    style={cellBorderStyle}
                    className="border border-black px-2 py-1 font-medium whitespace-nowrap"
                  >
                    Rata-rata
                  </td>
                  <td
                    colSpan={4}
                    style={cellBorderStyle}
                    className={`border border-black px-2 py-1 text-center font-semibold tabular-nums ${
                      semSummary.gradedCountFinal > 0 &&
                      isBelowMinimum(semSummary.avgFinal, nilaiMinimal)
                        ? 'text-[#dc2626] bg-[#fee2e2] font-bold'
                        : ''
                    }`}
                  >
                    {semSummary.gradedCountFinal > 0 ? formatScore(semSummary.avgFinal) : ''}
                  </td>
                </tr>
                <tr className={summaryBg}>
                  <td
                    colSpan={2}
                    style={cellBorderStyle}
                    className="border border-black px-2 py-1 font-medium whitespace-nowrap"
                  >
                    Ranking
                  </td>
                  <td
                    colSpan={4}
                    style={cellBorderStyle}
                    className="border border-black px-2 py-1 text-center font-semibold tabular-nums"
                  >
                    {rank ? `Peringkat ${rank} dari ${activeCount} Santri` : '-'}
                  </td>
                </tr>
              </>
            ) : (
              <>
                {/* Keep No. column identical width to Semester 1 by splitting label internally inside colSpan=2 */}
                <tr className={summaryBg}>
                  <td colSpan={2} style={cellBorderStyle} className="border border-black p-0">
                    <div className="flex items-stretch">
                      <span className="w-[7.2em] min-w-[96px] shrink-0 border-r border-black px-2 py-1 font-medium whitespace-nowrap">
                        Jumlah Nilai
                      </span>
                      <span className="flex-1 px-2 py-1 whitespace-nowrap">
                        Semester I &amp; II
                      </span>
                    </div>
                  </td>
                  <td
                    colSpan={4}
                    style={cellBorderStyle}
                    className="border border-black px-2 py-1 text-center font-semibold tabular-nums"
                  >
                    {summary.combinedTotalBaca + summary.combinedTotalTulis > 0
                      ? formatScore(combinedTotalWithAkhlaq)
                      : ''}
                  </td>
                </tr>
                <tr className={summaryBg}>
                  <td colSpan={2} style={cellBorderStyle} className="border border-black p-0">
                    <div className="flex items-stretch">
                      <span className="w-[7.2em] min-w-[96px] shrink-0 border-r border-black px-2 py-1 font-medium flex items-center whitespace-nowrap">
                        Rata-rata
                      </span>
                      <div className="flex-1 divide-y divide-black">
                        <div className="px-2 py-0.5 whitespace-nowrap">Semester II</div>
                        <div className="px-2 py-0.5 whitespace-nowrap">Semester I &amp; II</div>
                      </div>
                    </div>
                  </td>
                  <td colSpan={4} style={cellBorderStyle} className="border border-black p-0">
                    <div className="divide-y divide-black text-center font-semibold tabular-nums">
                      <div
                        className={`px-2 py-0.5 ${
                          summary.sem2.gradedCountFinal > 0 &&
                          isBelowMinimum(summary.sem2.avgFinal, nilaiMinimal)
                            ? 'text-[#dc2626] bg-[#fee2e2] font-bold'
                            : ''
                        }`}
                      >
                        {summary.sem2.gradedCountFinal > 0
                          ? formatScore(summary.sem2.avgFinal)
                          : '\u00A0'}
                      </div>
                      <div
                        className={`px-2 py-0.5 ${
                          summary.combinedAvgFinal > 0 &&
                          isBelowMinimum(summary.combinedAvgFinal, nilaiMinimal)
                            ? 'text-[#dc2626] bg-[#fee2e2] font-bold'
                            : ''
                        }`}
                      >
                        {summary.combinedAvgFinal > 0
                          ? formatScore(summary.combinedAvgFinal)
                          : '\u00A0'}
                      </div>
                    </div>
                  </td>
                </tr>
                <tr className={summaryBg}>
                  <td
                    colSpan={2}
                    style={cellBorderStyle}
                    className="border border-black px-2 py-1 font-medium whitespace-nowrap"
                  >
                    Ranking
                  </td>
                  <td
                    colSpan={4}
                    style={cellBorderStyle}
                    className="border border-black px-2 py-1 text-center font-semibold tabular-nums"
                  >
                    {rank ? `Peringkat ${rank} dari ${activeCount} Santri` : '-'}
                  </td>
                </tr>
              </>
            )}
          </tbody>
        </table>

        {/* Ketidakhadiran */}
        <table
          style={cellBorderStyle}
          className={`w-full border-collapse border border-black ${tableFont} ${
            isVeryLongCatatan ? 'mt-1.5' : 'mt-2.5'
          }`}
        >
          <tbody>
            <tr>
              <td
                rowSpan={3}
                style={cellBorderStyle}
                className={`border border-black px-2 py-0.5 w-36 align-middle ${isExecutive ? 'bg-[#f8faf8] font-medium' : ''}`}
              >
                Ketidakhadiran
              </td>
              <td style={cellBorderStyle} className="border border-black px-2 py-0.5 w-44">
                Sakit
              </td>
              <td style={cellBorderStyle} className="border border-black px-2 py-0.5 tabular-nums">
                : {ex.sakit} <span className="float-right">kali</span>
              </td>
            </tr>
            <tr>
              <td style={cellBorderStyle} className="border border-black px-2 py-0.5">
                Izin
              </td>
              <td style={cellBorderStyle} className="border border-black px-2 py-0.5 tabular-nums">
                : {ex.izin} <span className="float-right">kali</span>
              </td>
            </tr>
            <tr>
              <td style={cellBorderStyle} className="border border-black px-2 py-0.5">
                Tanpa keterangan
              </td>
              <td style={cellBorderStyle} className="border border-black px-2 py-0.5 tabular-nums">
                : {ex.tanpaKeterangan} <span className="float-right">kali</span>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Akhlaq */}
        <table
          style={cellBorderStyle}
          className={`w-full border-collapse border border-black ${tableFont} ${
            isVeryLongCatatan ? 'mt-1' : 'mt-2'
          }`}
        >
          <tbody>
            <tr>
              <td
                style={cellBorderStyle}
                className={`border border-black px-2 py-0.5 w-36 ${isExecutive ? 'bg-[#f8faf8] font-medium' : ''}`}
              >
                Akhlaq
              </td>
              {(['Baik', 'Sedang', 'Jelek'] as const).map((opt) => (
                <td key={opt} style={cellBorderStyle} className="border border-black px-3 py-0.5">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block w-3.5 h-3.5 border border-black text-center leading-[12px] text-[0.85em] font-bold">
                      {ex.akhlaq === opt ? '✓' : ''}
                    </span>
                    <span>{opt}</span>
                  </span>
                </td>
              ))}
            </tr>
          </tbody>
        </table>

        {/* Catatan Wali Kelas tepat di bawah Akhlaq (Auto-fit font size on long text) */}
        <table
          style={cellBorderStyle}
          className={`w-full border-collapse border border-black ${tableFont} ${
            isVeryLongCatatan ? 'mt-1' : 'mt-2'
          }`}
        >
          <tbody>
            <tr>
              <td
                style={cellBorderStyle}
                className={`border border-black px-2.5 ${isVeryLongCatatan ? 'py-1' : 'py-1.5'} align-top`}
              >
                <div className="font-semibold mb-0.5">Catatan Wali Kelas :</div>
                <div
                  className={`${
                    isVeryLongCatatan ? 'min-h-[6mm]' : 'min-h-[9mm]'
                  } whitespace-pre-wrap break-words ${catatanTextCls}`}
                >
                  {catatanText || '\u00A0'}
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Keterangan Kenaikan Kelas (Khusus Semester 2) */}
        {semester === 2 && (
          <div className={`${isVeryLongCatatan ? 'mt-1.5' : 'mt-2.5'} text-[0.91em]`}>
            <span>Ket. </span>
            <span className={ex.kenaikanStatus === 'bertahan' ? 'line-through text-slate-500' : ''}>
              *Naik Ke Kelas :{' '}
              <span className="inline-block min-w-[24mm] border-b border-dotted border-black text-center font-semibold">
                {ex.kenaikanStatus === 'naik' ? ex.kenaikanKelas || '.....' : '\u00A0'}
              </span>
            </span>
            <span className="mx-2">/</span>
            <span
              className={
                ex.kenaikanStatus === 'naik'
                  ? 'line-through text-slate-500'
                  : ex.kenaikanStatus === 'bertahan'
                    ? 'text-[#dc2626] font-bold'
                    : ''
              }
            >
              *Bertahan Di Kelas :{' '}
              <span
                className={`inline-block min-w-[24mm] border-b border-dotted text-center font-semibold ${
                  ex.kenaikanStatus === 'bertahan'
                    ? 'border-[#dc2626] text-[#dc2626]'
                    : 'border-black'
                }`}
              >
                {ex.kenaikanStatus === 'bertahan' ? ex.kenaikanKelas || '.....' : '\u00A0'}
              </span>
            </span>
          </div>
        )}

        {/* Footer Tanda Tangan */}
        <div className={`${isVeryLongCatatan ? 'mt-2' : 'mt-4'} text-[0.95em]`}>
          <p>Mengetahui:</p>
          <div className="mt-1 flex justify-between px-10">
            <div className="text-center min-w-[55mm]">
              <p>Wali Kelas</p>
              <div className={isVeryLongCatatan ? 'h-10' : 'h-14'} />
              <p className="font-semibold">( {classInfo.waliKelas} )</p>
            </div>
            <div className="text-center min-w-[55mm]">
              <p>Orang Tua/Wali</p>
              <div className={isVeryLongCatatan ? 'h-10' : 'h-14'} />
              <p>( ............................................ )</p>
            </div>
          </div>
        </div>
      </article>
    );
  };

  const renderLaporanPengasuh = () => {
    const ranks = ledgerSemester === 1 ? sem1Ranks : sem2Ranks;
    const semesterLabel = ledgerSemester === 1 ? 'Pertama' : 'Kedua';

    const rowsWithStats = sortedStudents.map((st) => {
      const summary = calculateStudentCombinedSummary(
        st.id,
        subjects,
        grades,
        dailyAttendance,
        nilaiMinimal,
        attendanceWeights,
        extras
      );
      const semSum = ledgerSemester === 1 ? summary.sem1 : summary.sem2;
      const rank = ranks.get(st.id) ?? null;
      const isInactive = st.statusAktif === 'tidak_aktif';
      const totalCombined =
        Math.round((semSum.totalBaca + semSum.totalTulis + semSum.akhlaqBonus) * 100) / 100;
      const avgLow = semSum.gradedCountFinal > 0 && isBelowMinimum(semSum.avgFinal, nilaiMinimal);
      return {
        student: st,
        semSum,
        rank,
        isInactive,
        totalCombined,
        isBelowMin: avgLow,
      };
    });

    const filteredRows = rowsWithStats;

    return (
      <article className="f4-sheet-landscape text-black">
        <div className="text-center font-bold text-[12pt] uppercase tracking-wide mb-3">
          LAPORAN EVALUASI HASIL BELAJAR SANTRI {settings.schoolName.toUpperCase()}
        </div>

        {/* Metadata bar */}
        <div className="flex items-start justify-between text-[9.5pt] font-semibold mb-2.5 px-1">
          <table className="border-collapse">
            <tbody>
              <tr>
                <td className="w-32 py-0.5">Nama Wali Kelas</td>
                <td className="w-3 py-0.5">:</td>
                <td className="py-0.5">{classInfo.waliKelas}</td>
              </tr>
              <tr>
                <td className="py-0.5">Kelas</td>
                <td className="py-0.5">:</td>
                <td className="py-0.5">{classInfo.name}</td>
              </tr>
            </tbody>
          </table>

          <table className="border-collapse">
            <tbody>
              <tr>
                <td className="w-24 py-0.5">Semester</td>
                <td className="w-3 py-0.5">:</td>
                <td className="py-0.5">{semesterLabel}</td>
              </tr>
              <tr>
                <td className="py-0.5">Tahun</td>
                <td className="py-0.5">:</td>
                <td className="py-0.5">{classInfo.academicYear || settings.academicYear}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Ledger Matrix Table */}
        <table className="w-full border-collapse border border-black text-[8pt]">
          <thead>
            <tr className="bg-[#d9ead3]">
              <th rowSpan={2} className="border border-black px-1.5 py-1 text-center w-7 font-bold">
                No
              </th>
              <th rowSpan={2} className="border border-black px-2 py-1 text-center min-w-[140px] font-bold">
                NAMA
              </th>
              {subjects.map((sub) => (
                <th
                  key={sub.id}
                  colSpan={2}
                  className="border border-black px-1 py-0.5 text-center font-bold uppercase"
                >
                  {sub.name}
                </th>
              ))}
              <th rowSpan={2} className="border border-black px-1.5 py-1 text-center font-bold w-12">
                JUM
                <br />
                LAH
              </th>
              <th rowSpan={2} className="border border-black px-1.5 py-1 text-center font-bold w-12">
                RATA-
                <br />
                RATA
              </th>
              <th rowSpan={2} className="border border-black px-1.5 py-1 text-center font-bold w-10">
                RANK
              </th>
            </tr>
            <tr className="bg-[#d9ead3]">
              {subjects.map((sub) => (
                <React.Fragment key={`${sub.id}-bt`}>
                  <th className="border border-black px-1 py-0.5 text-center font-semibold w-7">
                    B
                  </th>
                  <th className="border border-black px-1 py-0.5 text-center font-semibold w-7">
                    T
                  </th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredRows.length === 0 ? (
              <tr>
                <td
                  colSpan={subjects.length * 2 + 5}
                  className="border border-black px-3 py-6 text-center text-slate-500"
                >
                  Tidak ada santri yang sesuai dengan filter pencarian atau peringkat.
                </td>
              </tr>
            ) : (
              filteredRows.map((row, idx) => (
                <tr
                  key={row.student.id}
                  className={row.isInactive ? 'bg-slate-100/80 text-slate-500' : ''}
                >
                  <td className="border border-black px-1 py-0.5 text-center tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="border border-black px-1.5 py-0.5 whitespace-nowrap">
                    {row.student.namaLengkap}
                    {row.isInactive ? ' (Tidak Aktif)' : ''}
                  </td>
                  {subjects.map((sub) => {
                    const g = getGrade(row.student.id, sub.id, ledgerSemester);
                    const bVal = g?.bacaAngka ?? null;
                    const tVal = g?.tulisAngka ?? null;
                    const bLow = isBelowMinimum(bVal, nilaiMinimal);
                    const tLow = isBelowMinimum(tVal, nilaiMinimal);
                    return (
                      <React.Fragment key={`${row.student.id}-${sub.id}`}>
                        <td
                          className={`border border-black px-1 py-0.5 text-center tabular-nums ${
                            bLow ? 'bg-[#fecaca] text-[#b91c1c] font-bold' : ''
                          }`}
                        >
                          {bVal !== null ? formatScore(bVal, 1) : ''}
                        </td>
                        <td
                          className={`border border-black px-1 py-0.5 text-center tabular-nums ${
                            tLow ? 'bg-[#fecaca] text-[#b91c1c] font-bold' : ''
                          }`}
                        >
                          {tVal !== null ? formatScore(tVal, 1) : ''}
                        </td>
                      </React.Fragment>
                    );
                  })}
                  <td className="border border-black px-1 py-0.5 text-center font-semibold tabular-nums">
                    {row.semSum.gradedCountBaca + row.semSum.gradedCountTulis > 0
                      ? formatScore(row.totalCombined, 1)
                      : ''}
                  </td>
                  <td
                    className={`border border-black px-1 py-0.5 text-center font-semibold tabular-nums ${
                      row.isBelowMin ? 'bg-[#fecaca] text-[#b91c1c] font-bold' : ''
                    }`}
                  >
                    {row.semSum.gradedCountFinal > 0 ? formatScore(row.semSum.avgFinal, 1) : ''}
                  </td>
                  <td className="border border-black px-1 py-0.5 text-center font-bold tabular-nums">
                    {row.isInactive ? '-' : row.rank ?? '-'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Footer Signature for Laporan Akhir Pengasuh */}
        <div className="mt-5 flex justify-between px-12 text-[9.5pt]">
          <div className="text-center min-w-[60mm]">
            <p>Mengetahui,</p>
            <p>{settings.headmasterTitle}</p>
            <div className="h-14" />
            <p className="font-bold underline underline-offset-4">{settings.headmasterName}</p>
          </div>
          <div className="text-center min-w-[60mm]">
            <p>{settings.location}, .........................</p>
            <p>Wali Kelas {classInfo.name}</p>
            <div className="h-14" />
            <p className="font-bold underline underline-offset-4">{classInfo.waliKelas}</p>
          </div>
        </div>
      </article>
    );
  };

  const renderLaporanRataRata = () => {
    const filteredRows = finalAverageRows;

    return (
      <article className="f4-sheet text-black font-serif-rapor">
        <div className="text-center leading-snug mb-2">
          <div className="font-bold text-[11.5pt]">
            Laporan Hasil Ulangan Semester I &amp; II Tahun Ajaran{' '}
            {classInfo.academicYear || settings.academicYear}
          </div>
          <div className="font-bold text-[11pt]">
            {settings.schoolName}
            {settings.location &&
            !settings.schoolName.toLowerCase().includes(settings.location.toLowerCase())
              ? ` ${settings.location}`
              : ''}
          </div>
          <div className="italic font-semibold text-[10pt] mt-0.5">
            KELAS ( {classInfo.name} )
          </div>
        </div>

        <table className="w-full border-collapse border border-black text-[8.5pt]">
          <thead>
            <tr>
              <th rowSpan={2} className="border border-black px-1.5 py-1 text-center w-8 font-bold">
                NO
              </th>
              <th rowSpan={2} className="border border-black px-2 py-1 text-center font-bold">
                NAMA
              </th>
              <th colSpan={2} className="border border-black px-2 py-0.5 text-center font-bold whitespace-nowrap">
                JUMLAH NILAI
              </th>
              <th rowSpan={2} className="border border-black px-2 py-1 text-center w-[18mm] font-bold whitespace-nowrap">
                JUMLAH
              </th>
              <th rowSpan={2} className="border border-black px-2 py-1 text-center w-[22mm] font-bold whitespace-nowrap">
                RATA-RATA
              </th>
              <th rowSpan={2} className="border border-black px-2 py-1 text-center w-[18mm] font-bold whitespace-nowrap">
                RANKING
              </th>
              <th rowSpan={2} className="border border-black px-2 py-1 text-center w-[24mm] font-bold whitespace-nowrap">
                KETERANGAN
              </th>
            </tr>
            <tr>
              <th className="border border-black px-2 py-0.5 text-center w-[22mm] font-bold whitespace-nowrap">
                SEMESTER I
              </th>
              <th className="border border-black px-2 py-0.5 text-center w-[22mm] font-bold whitespace-nowrap">
                SEMESTER II
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="border border-black px-3 py-6 text-center text-slate-500">
                  Tidak ada santri yang sesuai dengan filter pencarian atau peringkat.
                </td>
              </tr>
            ) : (
              filteredRows.map((row, idx) => (
                <tr key={row.student.id}>
                  <td className="border border-black px-1.5 py-[2px] text-center font-bold tabular-nums">
                    {idx + 1}
                  </td>
                  <td
                    className={`border border-black px-2 py-[2px] ${
                      row.isInactive ? 'bg-[#fecaca]' : ''
                    }`}
                  >
                    {row.student.namaLengkap}
                  </td>
                  <td className="border border-black px-1.5 py-[2px] text-center tabular-nums">
                    {row.sem1Total > 0 ? formatScore(row.sem1Total, 1) : '0'}
                  </td>
                  <td className="border border-black px-1.5 py-[2px] text-center tabular-nums">
                    {row.sem2Total > 0 ? formatScore(row.sem2Total, 1) : '0'}
                  </td>
                  <td className="border border-black px-1.5 py-[2px] text-center tabular-nums font-medium">
                    {row.combinedTotal > 0 ? formatScore(row.combinedTotal, 1) : '0'}
                  </td>
                  <td
                    className={`border border-black px-1.5 py-[2px] text-center tabular-nums ${
                      row.isBelowMin || row.isInactive ? 'text-[#dc2626] font-semibold' : ''
                    }`}
                  >
                    {formatFixedDecimals(row.average, 2)}
                  </td>
                  <td className="border border-black px-1.5 py-[2px] text-center font-bold tabular-nums">
                    {row.rank ?? '-'}
                  </td>
                  <td
                    className={`border border-black px-2 py-[2px] text-center ${
                      row.keterangan === 'Naik' ? '' : 'text-[#dc2626] italic'
                    }`}
                  >
                    {row.keterangan}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div className="mt-5 flex justify-end pr-2 text-[9.5pt]">
          <div className="text-center min-w-[54mm]">
            <p className="font-bold uppercase">WALI KELAS</p>
            <div className="h-12" />
            <p className="font-semibold">{classInfo.waliKelas}</p>
          </div>
        </div>
      </article>
    );
  };

  const isLedgerMode = pagePack === 'laporan_pengasuh';
  const isAverageReportMode = pagePack === 'laporan_rata_rata';
  const isFinalReportMode = isLedgerMode || isAverageReportMode;
  const sheetWidthMm = isLedgerMode ? 330 : 215;
  const sheetHeightMm = isLedgerMode ? 215 : 330;

  const computeScreenScale = (): number => {
    if (zoomScale !== null) return zoomScale;
    if (typeof window === 'undefined') return 0.75;
    const availPx = Math.max(320, window.innerWidth - 64);
    const sheetPx = sheetWidthMm * 3.7795275591;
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

  const renderPrintOptionsModal = () => {
    if (!printOptionsOpen) return null;
    const handleCancelModal = () => {
      if (!hasEnteredPreview && onBack) {
        onBack();
      } else {
        setPrintOptionsOpen(false);
        setHasEnteredPreview(true);
      }
    };

    return (
      <div
        className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="f4-print-options-title"
      >
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 id="f4-print-options-title" className="text-base font-bold text-slate-900">
              Pilihan Cetak Rapor F4
            </h2>
            <button
              type="button"
              onClick={handleCancelModal}
              aria-label="Tutup pilihan cetak rapor"
              title="Tutup"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="space-y-3.5">
            <div className="min-w-0">
              <label htmlFor="f4-popup-pack" className="block text-xs font-semibold text-slate-700">
                Paket Halaman Cetak
              </label>
              <select
                id="f4-popup-pack"
                value={pagePack}
                onChange={(e) => setPagePack(e.target.value as PagePack)}
                className="mt-1 min-h-[44px] w-full min-w-0 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="semua">Semua Halaman</option>
                <option value="muka">Halaman Muka (Hal 1-3)</option>
                <option value="sem1">Halaman Nilai S1 (Hal 4)</option>
                <option value="sem2">Halaman Nilai S2 (Hal 5)</option>
                <option value="laporan_pengasuh">Laporan Akhir Pengasuh</option>
                <option value="laporan_rata_rata">Laporan Akhir Rata-Rata</option>
              </select>
            </div>

            {isLedgerMode && (
              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1">Semester Laporan</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLedgerSemester(1)}
                    className={`min-h-[44px] rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      ledgerSemester === 1
                        ? 'border-emerald-900 bg-emerald-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Semester 1
                  </button>
                  <button
                    type="button"
                    onClick={() => setLedgerSemester(2)}
                    className={`min-h-[44px] rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      ledgerSemester === 2
                        ? 'border-emerald-900 bg-emerald-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Semester 2
                  </button>
                </div>
              </div>
            )}

            {!isFinalReportMode && (
              <>
                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-1">
                    Cakupan Cetak
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setScope('single')}
                      className={`min-h-[44px] rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        scope === 'single'
                          ? 'border-emerald-900 bg-emerald-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      1 Santri
                    </button>
                    <button
                      type="button"
                      onClick={() => setScope('all')}
                      className={`min-h-[44px] rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        scope === 'all'
                          ? 'border-emerald-900 bg-emerald-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Massal ({sortedStudents.length})
                    </button>
                  </div>
                </div>

                {scope === 'single' && sortedStudents.length > 0 && (
                  <div className="min-w-0">
                    <label
                      htmlFor="f4-popup-student"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Pilih Santri
                    </label>
                    <select
                      id="f4-popup-student"
                      value={selectedStudentId}
                      onChange={(e) => setSelectedStudentId(e.target.value)}
                      className="mt-1 min-h-[44px] w-full min-w-0 max-w-full truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    >
                      {sortedStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.noInduk} — {s.namaLengkap}
                          {s.statusAktif === 'tidak_aktif' ? ' (Tidak Aktif)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleCancelModal}
              className="min-h-[44px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => {
                setPrintOptionsOpen(false);
                setZoomScale(null);
                setHasEnteredPreview(true);
              }}
              aria-label={hasEnteredPreview ? 'Terapkan Pilihan Cetak' : 'Tampilkan Pratinjau Cetak'}
              title={hasEnteredPreview ? 'Terapkan Pilihan' : 'Tampilkan Pratinjau'}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <Printer className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (!hasEnteredPreview) {
    return <div className="min-h-screen bg-slate-200">{renderPrintOptionsModal()}</div>;
  }

  const screenScale = computeScreenScale();

  return (
    <div className="min-h-screen bg-slate-200 print:bg-white">
      <style>{`
        @media print {
          @page {
            size: ${sheetWidthMm}mm ${sheetHeightMm}mm;
            margin: ${isLedgerMode ? 10 : 12}mm;
          }
          .cal-zoom-outer {
            width: auto !important;
          }
          .cal-zoom-stage {
            transform: none !important;
            width: auto !important;
          }
        }
      `}</style>

      {/* Compact Icon-Only Header Controls (Hidden during Print) */}
      <div className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white px-3 sm:px-4 py-2 shadow-sm">
        <div className="mx-auto max-w-7xl space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label="Kembali"
                  title="Kembali"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setPrintOptionsOpen(true)}
                aria-label="Ubah pilihan cetak rapor"
                title="Pilihan Cetak Rapor"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-emerald-900 hover:bg-slate-100"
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
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-md text-emerald-900 hover:bg-white"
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
                disabled={sortedStudents.length === 0}
                aria-label="Cetak Sekarang (F4)"
                title="Cetak Sekarang (F4)"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Printer className="h-4 w-4" />
              </button>

              <HelpTooltipIcon
                title="Pratinjau & Cetak Massal F4"
                description="Pratinjau dokumen rapor F4 dan laporan akhir siap cetak. Nilai di bawah KKM otomatis ditandai merah, dan bonus Akhlaq telah ditambahkan."
                iconLegend={[
                  { label: 'Panah Kiri', desc: 'Kembali ke halaman input nilai.' },
                  { label: 'Pengaturan (Sliders)', desc: 'Ubah paket halaman cetak atau pilih santri.' },
                  { label: 'Layar Penuh / Zoom', desc: 'Paskan tampilan ke layar, perkecil, atau perbesar pratinjau.' },
                  { label: 'Printer', desc: 'Cetak dokumen ke printer atau simpan PDF ukuran F4.' },
                ]}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Printable Pages Container with Zoom */}
      <div className="print-container py-6 px-4 overflow-auto">
        {sortedStudents.length === 0 ? (
          <div className="no-print mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm font-semibold text-slate-800">
              Belum ada data santri di kelas {classInfo.name}.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Tambahkan data santri di Langkah 3 terlebih dahulu untuk melihat pratinjau cetak rapor.
            </p>
          </div>
        ) : (
          <div
            className="cal-zoom-outer mx-auto"
            style={{
              width: `${sheetWidthMm * screenScale}mm`,
            }}
          >
            <div
              className="cal-zoom-stage origin-top-left"
              style={{
                transform: screenScale !== 1 ? `scale(${screenScale})` : undefined,
                width: `${sheetWidthMm}mm`,
              }}
            >
              {pagePack === 'laporan_pengasuh' ? (
                renderLaporanPengasuh()
              ) : pagePack === 'laporan_rata_rata' ? (
                renderLaporanRataRata()
              ) : (
                targetStudents.map((student) => (
                  <React.Fragment key={student.id}>
                    {(pagePack === 'semua' || pagePack === 'muka') && (
                      <>
                        {renderBiodataPage(student)}
                        {renderKetentuanPage(student.id)}
                        {renderPelanggaranNasehatPage(student.id)}
                        {renderTataTertibPages(student.id)}
                      </>
                    )}
                    {(pagePack === 'semua' || pagePack === 'sem1') &&
                      renderSemesterPage(student, 1)}
                    {(pagePack === 'semua' || pagePack === 'sem2') &&
                      renderSemesterPage(student, 2)}
                  </React.Fragment>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {renderPrintOptionsModal()}
    </div>
  );
};
