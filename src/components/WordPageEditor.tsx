import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Eraser,
  Eye,
  Italic,
  List,
  ListOrdered,
  Minus,
  PenLine,
  Redo2,
  RotateCcw,
  Save,
  Strikethrough,
  Table as TableIcon,
  Underline,
  Undo2,
  Upload,
} from 'lucide-react';
import type {
  KopSuratConfig,
  NilaiTableLayout,
  PrintPageFormatting,
  PrintTemplateStyle,
  SchoolSettings,
  TataTertibContent,
} from '../types/rapor';
import { readImageFileAsDataUrl } from '../utils/favicon';
import { sanitizePrintHtml } from '../utils/sanitize';
import { EmblemLogo } from './EmblemLogo';
import { HelpTooltipIcon } from './HelpTooltipIcon';
import { NumericInput } from './NumericInput';

interface WordPageEditorProps {
  settings: SchoolSettings;
  tataTertib: TataTertibContent;
  onSaveAll: (
    nextSettings: Partial<SchoolSettings>,
    nextTataTertib: TataTertibContent
  ) => Promise<void>;
}

type EditorSection = 'kop_template' | 'hal2_ketentuan' | 'hal2_pelanggaran' | 'hal3_tatatertib';
type EditorViewMode = 'edit' | 'split' | 'preview';

function buildDefaultKetentuanHtml(tt: TataTertibContent): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return [
    `<p style="text-align: center"><b>${esc(tt.ketentuanTitle).replace(/\n/g, '<br />')}</b></p>`,
    `<p><b>${esc(tt.fakWajibHeading)}</b></p>`,
    `<ol>${tt.fakWajibList.map((i) => `<li>${esc(i)}</li>`).join('')}</ol>`,
    `<p><b>${esc(tt.izinKeluarHeading)}</b></p>`,
    `<ul>${tt.izinKeluarItems.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`,
    `<p><b>${esc(tt.izinPelajaranHeading)}</b></p>`,
    `<ul>${tt.izinPelajaranItems.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`,
    `<p style="text-align: center"><b><u>${esc(tt.tujuanTataTertibHeading)}</u></b></p>`,
    `<p style="text-align: justify">${esc(tt.tujuanTataTertibText)}</p>`,
  ].join('');
}

function buildDefaultPelanggaranHtml(tt: TataTertibContent): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return [
    `<p style="text-align: center"><b>${esc(tt.pelanggaranFatalHeading)}<br />${esc(tt.pelanggaranFatalSubheading)}</b></p>`,
    `<ol>${tt.pelanggaranFatalItems.map((i) => `<li>${esc(i)}</li>`).join('')}</ol>`,
    `<p style="text-align: center"><br /><b>${esc(tt.nasehatHeading).replace(/\n/g, '<br />')}</b></p>`,
    ...tt.nasehatItems.map((q) => `<p style="text-align: center"><i>${esc(q)}</i></p>`),
  ].join('');
}

function buildDefaultTataTertibHtml(tt: TataTertibContent): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return [
    `<p style="text-align: center"><b>${esc(tt.tataTertibTitle)}<br />${esc(tt.tataTertibSubtitle).replace(/\n/g, '<br />')}</b></p>`,
    `<ol>${tt.tataTertibItems.map((i) => `<li>${esc(i)}</li>`).join('')}</ol>`,
    `<p style="text-align: justify">${esc(tt.tataTertibClosing)}</p>`,
  ].join('');
}

export const WordPageEditor: React.FC<WordPageEditorProps> = ({
  settings,
  tataTertib,
  onSaveAll,
}) => {
  const [section, setSection] = useState<EditorSection>('kop_template');
  const [viewMode, setViewMode] = useState<EditorViewMode>('split');
  const [kop, setKop] = useState<KopSuratConfig>({
    ...settings.kopSurat,
    line1Pt: settings.kopSurat.line1Pt ?? 12,
    line2Pt: settings.kopSurat.line2Pt ?? 9.5,
    textColor: settings.kopSurat.textColor || '#000000',
  });
  const [kopLogoUrl, setKopLogoUrl] = useState<string>(settings.kopLogoUrl || '');
  const [printTemplate, setPrintTemplate] = useState<PrintTemplateStyle>(settings.printTemplate);
  const [formatting, setFormatting] = useState<PrintPageFormatting>({
    ...settings.printFormatting,
    tableHeaderBg: settings.printFormatting.tableHeaderBg || '#ecf5ee',
    tableHeaderText: settings.printFormatting.tableHeaderText || '#000000',
    tableCellPad: settings.printFormatting.tableCellPad || 'normal',
    tableBorderPx: settings.printFormatting.tableBorderPx ?? 1,
    tableZebra: settings.printFormatting.tableZebra ?? false,
    nilaiLayout: settings.printFormatting.nilaiLayout || 'standar',
  });

  const [ketentuanHtml, setKetentuanHtml] = useState<string>(
    tataTertib.customHal2KetentuanHtml || buildDefaultKetentuanHtml(tataTertib)
  );
  const [pelanggaranHtml, setPelanggaranHtml] = useState<string>(
    tataTertib.customHal2PelanggaranHtml || buildDefaultPelanggaranHtml(tataTertib)
  );
  const [tataTertibHtml, setTataTertibHtml] = useState<string>(
    tataTertib.customHal3TataTertibHtml || buildDefaultTataTertibHtml(tataTertib)
  );

  const [textColor, setTextColor] = useState<string>('#0f172a');
  const [highlightColor, setHighlightColor] = useState<string>('#fef08a');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);

  const currentHtml =
    section === 'hal2_ketentuan'
      ? ketentuanHtml
      : section === 'hal2_pelanggaran'
        ? pelanggaranHtml
        : tataTertibHtml;

  useEffect(() => {
    if (section !== 'kop_template' && editorRef.current) {
      editorRef.current.innerHTML = sanitizePrintHtml(currentHtml);
    }
    // Only reset innerHTML when switching sections or switching back to an editable mode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, viewMode]);

  const syncEditorToState = () => {
    if (!editorRef.current) return;
    const clean = sanitizePrintHtml(editorRef.current.innerHTML);
    if (section === 'hal2_ketentuan') setKetentuanHtml(clean);
    else if (section === 'hal2_pelanggaran') setPelanggaranHtml(clean);
    else if (section === 'hal3_tatatertib') setTataTertibHtml(clean);
  };

  const execFormat = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    syncEditorToState();
  };

  const insertHtmlSnippet = (html: string) => {
    editorRef.current?.focus();
    document.execCommand('insertHTML', false, html);
    syncEditorToState();
  };

  const handleInsertTable = () => {
    insertHtmlSnippet(
      `<table style="width: 100%; border-collapse: collapse; margin: 8px 0;">
        <thead>
          <tr>
            <th style="border: 1px solid #000; padding: 4px 8px;">Kolom 1</th>
            <th style="border: 1px solid #000; padding: 4px 8px;">Kolom 2</th>
            <th style="border: 1px solid #000; padding: 4px 8px;">Kolom 3</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="border: 1px solid #000; padding: 4px 8px;">Isi 1</td>
            <td style="border: 1px solid #000; padding: 4px 8px;">Isi 2</td>
            <td style="border: 1px solid #000; padding: 4px 8px;">Isi 3</td>
          </tr>
        </tbody>
      </table><p><br /></p>`
    );
  };

  const handleResetSection = () => {
    if (section === 'hal2_ketentuan') {
      const def = buildDefaultKetentuanHtml(tataTertib);
      setKetentuanHtml(def);
      if (editorRef.current) editorRef.current.innerHTML = def;
    } else if (section === 'hal2_pelanggaran') {
      const def = buildDefaultPelanggaranHtml(tataTertib);
      setPelanggaranHtml(def);
      if (editorRef.current) editorRef.current.innerHTML = def;
    } else if (section === 'hal3_tatatertib') {
      const def = buildDefaultTataTertibHtml(tataTertib);
      setTataTertibHtml(def);
      if (editorRef.current) editorRef.current.innerHTML = def;
    }
  };

  const handleSave = async () => {
    syncEditorToState();
    setSaving(true);
    setStatusMsg(null);
    try {
      const latestKetentuan =
        section === 'hal2_ketentuan' && editorRef.current
          ? sanitizePrintHtml(editorRef.current.innerHTML)
          : sanitizePrintHtml(ketentuanHtml);
      const latestPelanggaran =
        section === 'hal2_pelanggaran' && editorRef.current
          ? sanitizePrintHtml(editorRef.current.innerHTML)
          : sanitizePrintHtml(pelanggaranHtml);
      const latestTataTertib =
        section === 'hal3_tatatertib' && editorRef.current
          ? sanitizePrintHtml(editorRef.current.innerHTML)
          : sanitizePrintHtml(tataTertibHtml);

      await onSaveAll(
        {
          kopSurat: kop,
          kopLogoUrl,
          printTemplate,
          printFormatting: formatting,
        },
        {
          ...tataTertib,
          customHal2KetentuanHtml: latestKetentuan,
          customHal2PelanggaranHtml: latestPelanggaran,
          customHal3TataTertibHtml: latestTataTertib,
        }
      );
      setStatusMsg('Desain halaman cetak, Kop Surat, & template nilai berhasil disimpan.');
    } finally {
      setSaving(false);
    }
  };

  const docFontFamily =
    formatting.fontFamily === 'sans'
      ? '"Plus Jakarta Sans", sans-serif'
      : formatting.fontFamily === 'lora'
        ? '"Lora", Georgia, serif'
        : '"Times New Roman", Georgia, serif';

  const previewCellPad =
    formatting.tableCellPad === 'compact'
      ? 'py-0.5 px-1.5'
      : formatting.tableCellPad === 'relaxed'
        ? 'py-1.5 px-2.5'
        : 'py-1 px-2';
  const previewBorderWidth = `${formatting.tableBorderPx ?? 1}px`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            Editor Halaman Cetak (Word &amp; Excel) &amp; Kop Surat
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Atur Kop Surat rapor, tipografi dokumen, format tabel gaya Excel, tata kolom/baris S1 &amp; S2, dan sunting teks halaman muka F4.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            title={saving ? 'Menyimpan...' : 'Simpan Desain Cetak'}
            aria-label={saving ? 'Menyimpan desain cetak' : 'Simpan Desain Cetak'}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
          </button>
          <HelpTooltipIcon
            title="Editor Halaman Cetak & Kop Surat"
            description="Mengatur Kop Surat, tipografi (font, ukuran pt, spasi baris), gaya tabel Excel, serta tata letak kolom dan baris nilai S1 & S2. Perubahan langsung terlihat pada pratinjau."
            iconLegend={[
              { label: 'Simpan', desc: 'Simpan desain Kop Surat, tipografi, dan isi halaman ke server.' },
              { label: 'Ribbon Editor', desc: 'Format tebal, miring, warna teks, daftar bernomor, dan tabel.' },
              { label: 'Reset Bawaan', desc: 'Kembalikan teks halaman muka ke teks standar pondok.' },
            ]}
          />
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'kop_template' as const, label: 'Kop Surat & Template Nilai' },
          { id: 'hal2_ketentuan' as const, label: 'Hal. 2A (Ketentuan Nilai)' },
          { id: 'hal2_pelanggaran' as const, label: 'Hal. 2B (Pelanggaran & Nasehat)' },
          { id: 'hal3_tatatertib' as const, label: 'Hal. 3 (Tata Tertib 1–18)' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              syncEditorToState();
              setSection(t.id);
            }}
            className={`min-h-[44px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              section === t.id
                ? 'bg-emerald-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {statusMsg}
        </div>
      )}

      {section === 'kop_template' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Kop Surat Controls */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
              Pengaturan Kop Surat Rapor
            </h2>

            <div className="flex flex-wrap gap-5">
              <label className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={kop.enabled}
                  onChange={(e) => setKop({ ...kop, enabled: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-800"
                />
                <span>Tampilkan Kop Surat di atas judul Rapor</span>
              </label>

              <label className="min-h-[44px] inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={kop.showLogo}
                  onChange={(e) => setKop({ ...kop, showLogo: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-800"
                />
                <span>Tampilkan Logo Pondok</span>
              </label>
            </div>

            {/* Edit Logo Kop Surat */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-12 w-12 rounded-lg border border-slate-200 bg-white flex items-center justify-center p-1 shrink-0">
                  <EmblemLogo src={kopLogoUrl} className="w-10 h-10" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-800">Logo Kop Surat</div>
                  <div className="text-[11px] text-slate-500">
                    {kopLogoUrl ? 'Logo kustom aktif' : 'Menggunakan logo bawaan pondok'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <label
                  title="Unggah Logo Kop Surat"
                  aria-label="Unggah Logo Kop Surat"
                  className="min-h-[40px] min-w-[40px] px-3 cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-800 bg-emerald-50 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Ganti Logo Kop</span>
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
                        setKopLogoUrl(dataUrl);
                        setStatusMsg('Logo Kop Surat diperbarui. Klik Simpan untuk menyimpan ke server.');
                      } catch (err) {
                        setStatusMsg(err instanceof Error ? err.message : 'Gagal membaca file logo.');
                      }
                    }}
                  />
                </label>
                {kopLogoUrl && (
                  <button
                    type="button"
                    onClick={() => setKopLogoUrl('')}
                    title="Reset Logo Kop ke Bawaan"
                    aria-label="Reset Logo Kop ke Bawaan"
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Baris 1 (Nama Lembaga / Judul Utama Kop)
              </label>
              <input
                type="text"
                value={kop.line1}
                onChange={(e) => setKop({ ...kop, line1: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Baris 2 (Subjudul / Sekretariat Pendidikan)
              </label>
              <input
                type="text"
                value={kop.line2}
                onChange={(e) => setKop({ ...kop, line2: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Baris 3 (Alamat / Kontak / Keterangan)
              </label>
              <input
                type="text"
                value={kop.line3}
                onChange={(e) => setKop({ ...kop, line3: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-700">
                  Garis Pembatas Kop
                </label>
                <select
                  value={kop.borderStyle}
                  onChange={(e) =>
                    setKop({ ...kop, borderStyle: e.target.value as KopSuratConfig['borderStyle'] })
                  }
                  className="mt-1 min-h-[44px] min-w-0 w-full max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="double">Garis Ganda Klasik</option>
                  <option value="single">Garis Tunggal</option>
                  <option value="none">Tanpa Garis</option>
                </select>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-700">Perataan Teks</label>
                <select
                  value={kop.align}
                  onChange={(e) =>
                    setKop({ ...kop, align: e.target.value as KopSuratConfig['align'] })
                  }
                  className="mt-1 min-h-[44px] min-w-0 w-full max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="center">Rata Tengah</option>
                  <option value="left">Rata Kiri</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Ukuran Baris 1 (pt)
                </label>
                <NumericInput
                  min={9}
                  max={20}
                  emptyFallback={12}
                  value={kop.line1Pt ?? 12}
                  onChangeValue={(val) => setKop({ ...kop, line1Pt: val ?? 12 })}
                  ariaLabel="Ukuran baris 1 kop surat (pt)"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Ukuran Baris 2 (pt)
                </label>
                <NumericInput
                  allowDecimal={true}
                  min={8}
                  max={16}
                  emptyFallback={9.5}
                  value={kop.line2Pt ?? 9.5}
                  onChangeValue={(val) => setKop({ ...kop, line2Pt: val ?? 9.5 })}
                  ariaLabel="Ukuran baris 2 kop surat (pt)"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Warna Teks Kop
                </label>
                <input
                  type="color"
                  value={kop.textColor || '#000000'}
                  onChange={(e) => setKop({ ...kop, textColor: e.target.value })}
                  aria-label="Warna teks kop surat"
                  className="mt-1 h-[44px] w-full rounded-lg border border-slate-300 bg-white p-1 cursor-pointer"
                />
              </div>
            </div>

            {/* Template Penataan Halaman Nilai */}
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Template Penataan Halaman Nilai (Hal. 4 &amp; 5)
              </h3>
              <div className="grid grid-cols-1 gap-2.5">
                {[
                  {
                    id: 'executive' as const,
                    title: 'Elegan Modern (Direkomendasikan)',
                    desc: 'Header tabel bernuansa lembut, kotak informasi santri tertata, serta bingkai Catatan & Tanda Tangan rapi.',
                  },
                  {
                    id: 'classic' as const,
                    title: 'Klasik Pondok (Standar Word)',
                    desc: 'Format tabel hitam-putih polos persis seperti dokumen Rapor Ponpes asli.',
                  },
                  {
                    id: 'compact' as const,
                    title: 'Kompak Hemat Ruang',
                    desc: 'Jarak baris rapat dan proporsional untuk daftar mata pelajaran yang sangat banyak.',
                  },
                ].map((tpl) => (
                  <label
                    key={tpl.id}
                    className={`min-h-[44px] flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${
                      printTemplate === tpl.id
                        ? 'border-emerald-800 bg-emerald-50/70'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="print-template"
                      checked={printTemplate === tpl.id}
                      onChange={() => setPrintTemplate(tpl.id)}
                      className="mt-1 text-emerald-800"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">{tpl.title}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{tpl.desc}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Penataan Kolom & Baris S1 & S2 */}
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Penataan Kolom &amp; Baris Halaman Nilai (S1 &amp; S2)
              </h3>
              <div className="grid grid-cols-1 gap-2">
                {[
                  {
                    id: 'standar' as NilaiTableLayout,
                    title: 'Standar Rapor Ponpes',
                    desc: 'Lebar kolom Bidang Study dan Nilai Huruf proporsional untuk 15–18 mapel.',
                  },
                  {
                    id: 'huruf_lebar' as NilaiTableLayout,
                    title: 'Kolom Huruf Lebih Lebar',
                    desc: 'Memperlebar kolom Nilai Baca & Tulis (Huruf) agar angka koma panjang tidak turun baris.',
                  },
                  {
                    id: 'kompak' as NilaiTableLayout,
                    title: 'Baris Rapat Hemat Ruang',
                    desc: 'Memperkecil tinggi baris dan kolom angka agar daftar mapel banyak tetap muat 1 halaman F4.',
                  },
                ].map((ly) => (
                  <label
                    key={ly.id}
                    className={`min-h-[44px] flex cursor-pointer items-start gap-3 rounded-lg border p-2.5 ${
                      (formatting.nilaiLayout || 'standar') === ly.id
                        ? 'border-emerald-800 bg-emerald-50/70'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="nilai-layout"
                      checked={(formatting.nilaiLayout || 'standar') === ly.id}
                      onChange={() => setFormatting({ ...formatting, nilaiLayout: ly.id })}
                      className="mt-1 text-emerald-800"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900">{ly.title}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{ly.desc}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Live Kop Surat & Nilai Page Preview + Tipografi & Gaya Excel */}
          <div className="rounded-xl border border-slate-200 bg-slate-100 p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">
              Pratinjau Langsung Kop Surat &amp; Halaman Nilai F4
            </h2>
            <div
              style={{
                fontFamily: docFontFamily,
                fontSize: `${formatting.fontSizePt}pt`,
                lineHeight: formatting.lineHeight,
              }}
              className="rounded-lg bg-white p-5 sm:p-6 shadow-sm border border-slate-200 text-black"
            >
              {kop.enabled ? (
                <div
                  style={{ color: kop.textColor || '#000000' }}
                  className={`pb-3 mb-3 ${
                    kop.borderStyle === 'double'
                      ? 'border-b-4 border-double border-black'
                      : kop.borderStyle === 'single'
                        ? 'border-b border-black'
                        : ''
                  } flex items-center gap-4 ${
                    kop.align === 'center' ? 'justify-center text-center' : 'justify-start text-left'
                  }`}
                >
                  {kop.showLogo && <EmblemLogo src={kopLogoUrl} className="w-12 h-12 shrink-0" />}
                  <div>
                    <div
                      style={{ fontSize: `${kop.line1Pt ?? 12}pt` }}
                      className="font-bold uppercase leading-[inherit]"
                    >
                      {kop.line1}
                    </div>
                    {kop.line2 && (
                      <div
                        style={{ fontSize: `${kop.line2Pt ?? 9.5}pt` }}
                        className="font-semibold uppercase mt-0.5 leading-[inherit]"
                      >
                        {kop.line2}
                      </div>
                    )}
                    {kop.line3 && (
                      <div className="text-[0.82em] mt-0.5 leading-[inherit]">{kop.line3}</div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-center text-xs text-slate-400 italic pb-3">
                  (Kop Surat dinonaktifkan)
                </div>
              )}

              <div className="text-center font-bold text-[1.05em] uppercase mb-3 leading-[inherit]">
                HASIL EVALUASI BELAJAR SANTRI TAHUN AJARAN {settings.academicYear}
              </div>

              {/* Mini sample table reflecting selected template + Excel styles */}
              <div
                className={
                  printTemplate === 'executive'
                    ? 'border border-black/80 bg-[#f8faf8] px-2.5 py-1.5 mb-2.5 text-[0.85em] leading-[inherit]'
                    : 'mb-2 text-[0.85em] leading-[inherit]'
                }
              >
                <div>Nama Santri : Muhammad Sahal &nbsp;&nbsp;|&nbsp;&nbsp; Kelas : 1A</div>
              </div>
              <table
                style={{ borderColor: '#000000', borderWidth: previewBorderWidth }}
                className="w-full border-collapse border border-black text-[0.85em] leading-[inherit]"
              >
                <thead>
                  <tr
                    style={{
                      backgroundColor:
                        printTemplate === 'classic'
                          ? '#ffffff'
                          : formatting.tableHeaderBg || '#ecf5ee',
                      color:
                        printTemplate === 'classic'
                          ? '#000000'
                          : formatting.tableHeaderText || '#000000',
                    }}
                  >
                    <th
                      style={{ borderWidth: previewBorderWidth }}
                      className={`border border-black ${previewCellPad} text-center w-8`}
                    >
                      No
                    </th>
                    <th
                      style={{ borderWidth: previewBorderWidth }}
                      className={`border border-black ${previewCellPad} text-left`}
                    >
                      Bidang Study
                    </th>
                    <th
                      style={{ borderWidth: previewBorderWidth }}
                      className={`border border-black ${previewCellPad} text-center`}
                    >
                      Baca
                    </th>
                    <th
                      style={{ borderWidth: previewBorderWidth }}
                      className={`border border-black ${previewCellPad} text-center ${
                        formatting.nilaiLayout === 'huruf_lebar' ? 'w-32' : ''
                      }`}
                    >
                      Tulis
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td
                      style={{ borderWidth: previewBorderWidth }}
                      className={`border border-black ${previewCellPad} text-center`}
                    >
                      1
                    </td>
                    <td
                      style={{ borderWidth: previewBorderWidth }}
                      className={`border border-black ${previewCellPad}`}
                    >
                      Nahwu
                    </td>
                    <td
                      style={{ borderWidth: previewBorderWidth }}
                      className={`border border-black ${previewCellPad} text-center`}
                    >
                      8,5
                    </td>
                    <td
                      style={{ borderWidth: previewBorderWidth }}
                      className={`border border-black ${previewCellPad} text-center`}
                    >
                      8,0
                    </td>
                  </tr>
                  <tr className={formatting.tableZebra ? 'bg-slate-50' : ''}>
                    <td
                      style={{ borderWidth: previewBorderWidth }}
                      className={`border border-black ${previewCellPad} text-center`}
                    >
                      2
                    </td>
                    <td
                      style={{ borderWidth: previewBorderWidth }}
                      className={`border border-black ${previewCellPad}`}
                    >
                      Fiqh
                    </td>
                    <td
                      style={{ borderWidth: previewBorderWidth }}
                      className={`border border-black ${previewCellPad} text-center text-[#dc2626] bg-[#fee2e2] font-bold`}
                    >
                      5,5
                    </td>
                    <td
                      style={{ borderWidth: previewBorderWidth }}
                      className={`border border-black ${previewCellPad} text-center`}
                    >
                      7,5
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
              <div>
                <h3 className="text-xs font-bold text-slate-800 mb-2">
                  Tipografi Dokumen Cetak (Microsoft Word)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">Font</label>
                    <select
                      value={formatting.fontFamily}
                      onChange={(e) =>
                        setFormatting({
                          ...formatting,
                          fontFamily: e.target.value as PrintPageFormatting['fontFamily'],
                        })
                      }
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="times">Times New Roman</option>
                      <option value="lora">Lora Serif</option>
                      <option value="sans">Plus Jakarta Sans</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Ukuran (pt)
                    </label>
                    <NumericInput
                      min={9}
                      max={14}
                      emptyFallback={11}
                      value={formatting.fontSizePt}
                      onChangeValue={(val) =>
                        setFormatting({ ...formatting, fontSizePt: val ?? 11 })
                      }
                      ariaLabel="Ukuran font cetak (pt)"
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Spasi Baris
                    </label>
                    <NumericInput
                      allowDecimal={true}
                      min={1.1}
                      max={2}
                      emptyFallback={1.38}
                      value={formatting.lineHeight}
                      onChangeValue={(val) =>
                        setFormatting({ ...formatting, lineHeight: val ?? 1.38 })
                      }
                      ariaLabel="Spasi baris cetak"
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Format Tabel Gaya Microsoft Excel */}
              <div className="border-t border-slate-100 pt-3 space-y-3">
                <h3 className="text-xs font-bold text-slate-800">
                  Format Tabel Nilai (Gaya Microsoft Excel)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Warna Header Tabel
                    </label>
                    <input
                      type="color"
                      value={formatting.tableHeaderBg || '#ecf5ee'}
                      onChange={(e) =>
                        setFormatting({ ...formatting, tableHeaderBg: e.target.value })
                      }
                      aria-label="Warna latar header tabel"
                      className="mt-1 h-[40px] w-full rounded-lg border border-slate-300 bg-white p-1 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Teks Header Tabel
                    </label>
                    <input
                      type="color"
                      value={formatting.tableHeaderText || '#000000'}
                      onChange={(e) =>
                        setFormatting({ ...formatting, tableHeaderText: e.target.value })
                      }
                      aria-label="Warna teks header tabel"
                      className="mt-1 h-[40px] w-full rounded-lg border border-slate-300 bg-white p-1 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Padding Sel
                    </label>
                    <select
                      value={formatting.tableCellPad || 'normal'}
                      onChange={(e) =>
                        setFormatting({
                          ...formatting,
                          tableCellPad: e.target.value as PrintPageFormatting['tableCellPad'],
                        })
                      }
                      aria-label="Padding sel tabel"
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value="compact">Rapat</option>
                      <option value="normal">Normal</option>
                      <option value="relaxed">Lega</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Tebal Garis (px)
                    </label>
                    <select
                      value={formatting.tableBorderPx ?? 1}
                      onChange={(e) =>
                        setFormatting({
                          ...formatting,
                          tableBorderPx: Number(e.target.value),
                        })
                      }
                      aria-label="Tebal garis tabel"
                      className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                    >
                      <option value={1}>1 px (Tipis)</option>
                      <option value={1.5}>1.5 px (Sedang)</option>
                      <option value={2}>2 px (Tebal)</option>
                    </select>
                  </div>
                </div>

                <label className="min-h-[36px] inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(formatting.tableZebra)}
                    onChange={(e) =>
                      setFormatting({ ...formatting, tableZebra: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-emerald-800"
                  />
                  <span>Aktifkan warna belang baris (Zebra Striping Excel)</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Upgraded Microsoft Word-like Ribbon + Editor & Live F4 Preview */
        <div className="rounded-xl border border-slate-200 bg-slate-100 overflow-hidden">
          {/* Top Ribbon Bar: View Mode + Professional Formatting Controls */}
          <div className="border-b border-slate-200 bg-white px-3 sm:px-4 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => execFormat('undo')}
                  title="Undo"
                  aria-label="Undo"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <Undo2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => execFormat('redo')}
                  title="Redo"
                  aria-label="Redo"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <Redo2 className="h-4 w-4" />
                </button>

                <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

                <select
                  aria-label="Gaya Paragraf"
                  defaultValue="p"
                  onChange={(e) => execFormat('formatBlock', e.target.value)}
                  className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
                >
                  <option value="p">Paragraf Normal</option>
                  <option value="h1">Judul Besar (H1)</option>
                  <option value="h2">Subjudul (H2)</option>
                  <option value="h3">Judul Bagian (H3)</option>
                </select>

                <select
                  aria-label="Ukuran Teks"
                  defaultValue="3"
                  onChange={(e) => execFormat('fontSize', e.target.value)}
                  className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"
                >
                  <option value="2">Kecil (10pt)</option>
                  <option value="3">Standar (12pt)</option>
                  <option value="4">Sedang (14pt)</option>
                  <option value="5">Besar (18pt)</option>
                </select>

                <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => execFormat('bold')}
                  title="Tebal (Bold)"
                  aria-label="Tebal"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <Bold className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => execFormat('italic')}
                  title="Miring (Italic)"
                  aria-label="Miring"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <Italic className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => execFormat('underline')}
                  title="Garis Bawah (Underline)"
                  aria-label="Garis Bawah"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <Underline className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => execFormat('strikeThrough')}
                  title="Coret (Strikethrough)"
                  aria-label="Coret"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <Strikethrough className="h-4 w-4" />
                </button>

                <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

                {/* Text Color & Highlight */}
                <label
                  title="Warna Teks"
                  className="min-h-[44px] inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 text-xs text-slate-700 cursor-pointer hover:bg-slate-50"
                >
                  <span className="font-bold">A</span>
                  <input
                    type="color"
                    value={textColor}
                    aria-label="Pilih warna teks"
                    onChange={(e) => {
                      setTextColor(e.target.value);
                      execFormat('foreColor', e.target.value);
                    }}
                    className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>
                <label
                  title="Warna Stabilo (Sorotan)"
                  className="min-h-[44px] inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 text-xs text-slate-700 cursor-pointer hover:bg-slate-50"
                >
                  <span className="rounded bg-amber-200 px-1 font-semibold">ab</span>
                  <input
                    type="color"
                    value={highlightColor}
                    aria-label="Pilih warna sorotan"
                    onChange={(e) => {
                      setHighlightColor(e.target.value);
                      execFormat('hiliteColor', e.target.value);
                    }}
                    className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>

                <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => execFormat('justifyLeft')}
                  title="Rata Kiri"
                  aria-label="Rata Kiri"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <AlignLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => execFormat('justifyCenter')}
                  title="Rata Tengah"
                  aria-label="Rata Tengah"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <AlignCenter className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => execFormat('justifyRight')}
                  title="Rata Kanan"
                  aria-label="Rata Kanan"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <AlignRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => execFormat('justifyFull')}
                  title="Rata Kanan-Kiri"
                  aria-label="Rata Kanan-Kiri"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <AlignJustify className="h-4 w-4" />
                </button>

                <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => execFormat('insertUnorderedList')}
                  title="Daftar Poin"
                  aria-label="Daftar Poin"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <List className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => execFormat('insertOrderedList')}
                  title="Daftar Bernomor"
                  aria-label="Daftar Bernomor"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <ListOrdered className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleInsertTable}
                  title="Sisipkan Tabel 3x2"
                  aria-label="Sisipkan Tabel"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <TableIcon className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => execFormat('insertHorizontalRule')}
                  title="Garis Pemisah"
                  aria-label="Garis Pemisah"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => execFormat('removeFormat')}
                  title="Bersihkan Format"
                  aria-label="Bersihkan Format"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                >
                  <Eraser className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
              <div className="flex items-center rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    syncEditorToState();
                    setViewMode('edit');
                  }}
                  title="Mode Edit"
                  aria-label="Mode Edit"
                  className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-md px-2.5 text-xs font-semibold ${
                    viewMode === 'edit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  <PenLine className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    syncEditorToState();
                    setViewMode('split');
                  }}
                  className={`min-h-[40px] hidden xl:inline-flex items-center gap-1.5 rounded-md px-3 text-xs font-semibold ${
                    viewMode === 'split' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  <span>Edit + Pratinjau</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    syncEditorToState();
                    setViewMode('preview');
                  }}
                  title="Pratinjau Cetak F4"
                  aria-label="Pratinjau Cetak F4"
                  className={`min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-md px-2.5 text-xs font-semibold ${
                    viewMode === 'preview' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  <Eye className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleResetSection}
                title="Kembalikan Teks Bawaan"
                aria-label="Kembalikan Teks Bawaan"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Paper Canvas + Live F4 Preview */}
          <div
            className={`p-4 sm:p-6 grid gap-6 ${
              viewMode === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {viewMode !== 'preview' && (
              <div className="overflow-x-auto">
                <div className="mb-2 text-xs font-semibold text-slate-600">
                  Lembar Sunting Dokumen
                </div>
                <div
                  ref={editorRef}
                  contentEditable
                  suppressContentEditableWarning
                  onInput={syncEditorToState}
                  aria-label="Area sunting dokumen cetak"
                  style={{
                    fontFamily: docFontFamily,
                    fontSize: `${formatting.fontSizePt}pt`,
                    lineHeight: formatting.lineHeight,
                  }}
                  className="mx-auto w-full max-w-[215mm] min-h-[260mm] bg-white p-6 sm:p-[12mm] text-black shadow-md border border-slate-300 focus:outline-2 focus:outline-emerald-700 [&_ol]:list-decimal [&_ol]:pl-7 [&_ul]:list-disc [&_ul]:pl-7 [&_li]:my-1 [&_p]:my-1.5 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_table]:w-full [&_table]:border-collapse"
                />
              </div>
            )}

            {(viewMode === 'preview' || viewMode === 'split') && (
              <div className="overflow-x-auto">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-emerald-900">
                  <span>Pratinjau Kertas F4 (215mm × 330mm)</span>
                  <span className="text-[11px] font-normal text-slate-500">
                    Hasil akhir saat dicetak
                  </span>
                </div>
                <article
                  aria-label="Pratinjau cetak F4"
                  style={{
                    fontFamily: docFontFamily,
                    fontSize: `${formatting.fontSizePt}pt`,
                    lineHeight: formatting.lineHeight,
                  }}
                  className="mx-auto w-[215mm] min-h-[330mm] bg-white p-[12mm] text-black shadow-md border border-slate-300 [&_ol]:list-decimal [&_ol]:pl-7 [&_ul]:list-disc [&_ul]:pl-7 [&_li]:my-1 [&_p]:my-1.5 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_table]:w-full [&_table]:border-collapse"
                  dangerouslySetInnerHTML={{
                    __html: sanitizePrintHtml(currentHtml),
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
