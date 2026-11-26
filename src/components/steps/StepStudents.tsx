import React, { useMemo, useRef, useState } from 'react';
import { Download, Edit3, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import type { Student } from '../../types/rapor';
import { sortStudentsAktifFirst } from '../../utils/calculations';
import {
  downloadStudentTemplate,
  parseStudentExcel,
  type ParsedStudentRow,
} from '../../utils/excel';
import { ExcelPreviewModal } from '../ExcelPreviewModal';
import { HelpTooltipIcon } from '../HelpTooltipIcon';

interface StepStudentsProps {
  classId: string;
  className: string;
  students: Student[];
  onCreate: (student: Omit<Student, 'id' | 'classId'>) => Promise<void>;
  onUpdate: (studentId: string, student: Partial<Student>) => Promise<void>;
  onDelete: (studentId: string) => Promise<void>;
  onBulkImport: (rows: Omit<Student, 'id'>[]) => Promise<{ added: number; updated: number }>;
}

const emptyForm = (className: string): Omit<Student, 'id' | 'classId'> => ({
  noInduk: '',
  namaLengkap: '',
  statusAktif: 'aktif',
  jenisKelamin: 'Laki-laki',
  tempatLahir: '',
  tanggalLahir: '',
  agama: 'Islam',
  anakKe: '',
  statusKeluarga: 'Anak Kandung',
  alamatSantri: '',
  diterimaKelas: className,
  diterimaTanggal: '',
  sekolahAsalNama: '',
  sekolahAsalAlamat: '',
  noSttb: '',
  namaAyah: '',
  namaIbu: '',
  alamatOrtu: '',
  pekerjaanOrtu: '',
  namaWali: '',
  alamatWali: '',
  pekerjaanWali: '',
});

export const StepStudents: React.FC<StepStudentsProps> = ({
  classId,
  className,
  students,
  onCreate,
  onUpdate,
  onDelete,
  onBulkImport,
}) => {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Student, 'id' | 'classId'>>(() => emptyForm(className));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [pendingImport, setPendingImport] = useState<ParsedStudentRow[] | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sortedStudents = useMemo(() => sortStudentsAktifFirst(students), [students]);

  const filtered = sortedStudents.filter((s) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.namaLengkap.toLowerCase().includes(q) ||
      s.noInduk.toLowerCase().includes(q) ||
      s.namaAyah.toLowerCase().includes(q)
    );
  });

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm(className));
    setModalOpen(true);
  };

  const openEdit = (st: Student) => {
    setEditingId(st.id);
    const { id: _id, classId: _cid, ...rest } = st;
    setForm(rest);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.namaLengkap.trim()) {
      setMessage({ type: 'error', text: 'Nama Lengkap santri wajib diisi.' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      if (editingId) {
        await onUpdate(editingId, form);
        setMessage({ type: 'success', text: `Biodata ${form.namaLengkap} berhasil diperbarui.` });
      } else {
        await onCreate(form);
        setMessage({ type: 'success', text: `Santri ${form.namaLengkap} berhasil ditambahkan.` });
      }
      setModalOpen(false);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan biodata santri.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExcelSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMessage(null);
    try {
      const parsed = await parseStudentExcel(file, classId);
      if (parsed.length === 0) {
        setMessage({
          type: 'error',
          text: 'File Excel kosong atau kolom "Nama Lengkap" tidak ditemukan.',
        });
        return;
      }
      setPendingImport(parsed);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal membaca file Excel biodata.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const confirmExcelImport = async () => {
    if (!pendingImport) return;
    setImporting(true);
    try {
      const res = await onBulkImport(pendingImport);
      setMessage({
        type: 'success',
        text: `Impor Excel berhasil: ${res.added} santri baru ditambahkan, ${res.updated} data santri diperbarui.`,
      });
      setPendingImport(null);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengimpor data santri.',
      });
    } finally {
      setImporting(false);
    }
  };

  const handleDelete = async (studentId: string) => {
    try {
      await onDelete(studentId);
      setConfirmDeleteId(null);
      setMessage({ type: 'success', text: 'Data santri telah dihapus.' });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus santri.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Langkah 3: Data Biodata Santri &amp; Impor Excel
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Kelola biodata santri &amp; status keaktifan (santri Tidak Aktif otomatis ditempatkan di urutan paling bawah).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => downloadStudentTemplate(className, sortedStudents)}
            title="Download Template Excel Santri"
            aria-label="Download Template Excel Santri"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 shrink-0"
          >
            <Download className="h-4 w-4" />
          </button>

          <label
            title="Impor Excel (.xlsx/.csv)"
            aria-label="Impor Excel Santri"
            className="min-h-[44px] min-w-[44px] inline-flex cursor-pointer items-center justify-center rounded-lg border border-emerald-800 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 shrink-0"
          >
            <Upload className="h-4 w-4" />
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleExcelSelect}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={openCreate}
            title="Tambah Santri"
            aria-label="Tambah Santri"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 shrink-0"
          >
            <Plus className="h-4 w-4" />
          </button>
          <HelpTooltipIcon
            title="Data Biodata Santri"
            description="Kelola biodata lengkap santri untuk Halaman 1 Rapor serta status keaktifan (Santri Tidak Aktif ditempatkan di urutan bawah)."
            iconLegend={[
              { label: 'Unduh (Panah Bawah)', desc: 'Unduh template Excel biodata santri.' },
              { label: 'Unggah (Panah Atas)', desc: 'Impor biodata santri dari file Excel (.xlsx/.csv) dengan pratinjau.' },
              { label: 'Tambah (+)', desc: 'Tambah data santri baru secara manual.' },
              { label: 'Pensil / Sampah', desc: 'Edit biodata santri atau hapus dari kelas.' },
            ]}
          />
        </div>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            message.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-sm w-full">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama santri atau No. Induk..."
            aria-label="Cari nama santri atau nomor induk"
            className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
          />
        </div>
        <span className="text-xs font-medium text-slate-500 tabular-nums">
          Total: {students.length} Santri (
          {students.filter((s) => s.statusAktif !== 'tidak_aktif').length} Aktif)
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">
            {students.length === 0
              ? 'Belum ada data santri di kelas ini.'
              : 'Tidak ada santri yang cocok dengan pencarian.'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Klik &ldquo;Tambah Santri&rdquo; atau unduh template Excel untuk impor massal.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Vertical Card View (< md) */}
          <div className="md:hidden space-y-3">
            {filtered.map((st, idx) => {
              const isInactive = st.statusAktif === 'tidak_aktif';
              return (
                <div
                  key={st.id}
                  className={`rounded-xl border border-slate-200 p-4 space-y-2.5 ${
                    isInactive ? 'bg-slate-50 text-slate-500' : 'bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {idx + 1}. {st.namaLengkap}
                      </div>
                      <div className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                        No. Induk: {st.noInduk}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        isInactive ? 'text-red-600' : 'text-emerald-800'
                      }`}
                    >
                      {isInactive ? 'Tidak Aktif' : 'Aktif'}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 space-y-0.5">
                    <div>
                      TTL: {[st.tempatLahir, st.tanggalLahir].filter(Boolean).join(', ') || '-'}
                    </div>
                    <div>Ayah / Wali: {st.namaAyah || st.namaWali || '-'}</div>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-2">
                    {confirmDeleteId === st.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDelete(st.id)}
                          className="min-h-[44px] rounded-lg bg-red-600 px-3 text-xs font-semibold text-white"
                        >
                          Ya, Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[44px] rounded-lg border border-slate-200 px-3 text-xs text-slate-600"
                        >
                          Batal
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(st)}
                          title={`Edit biodata ${st.namaLengkap}`}
                          aria-label={`Edit biodata ${st.namaLengkap}`}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(st.id)}
                          aria-label={`Hapus ${st.namaLengkap}`}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-3 w-12 text-center">No</th>
                  <th className="px-3 py-3 w-28">No. Induk</th>
                  <th className="px-3 py-3">Nama Lengkap</th>
                  <th className="px-3 py-3 w-28">Status</th>
                  <th className="px-3 py-3">Tempat / Tgl Lahir</th>
                  <th className="px-3 py-3">Nama Ayah / Wali</th>
                  <th className="px-3 py-3 w-36 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((st, idx) => {
                  const isInactive = st.statusAktif === 'tidak_aktif';
                  return (
                    <tr
                      key={st.id}
                      className={isInactive ? 'bg-slate-50/80 text-slate-500' : 'hover:bg-slate-50/70'}
                    >
                      <td className="px-3 py-2.5 text-center text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5 font-mono-tabular text-xs">{st.noInduk}</td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">{st.namaLengkap}</td>
                      <td className="px-3 py-2.5 text-xs font-semibold">
                        {isInactive ? (
                          <span className="text-red-600">Tidak Aktif</span>
                        ) : (
                          <span className="text-emerald-800">Aktif</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {[st.tempatLahir, st.tanggalLahir].filter(Boolean).join(', ') || '-'}
                      </td>
                      <td className="px-3 py-2.5">{st.namaAyah || st.namaWali || '-'}</td>
                      <td className="px-3 py-2.5 text-right">
                        {confirmDeleteId === st.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDelete(st.id)}
                              className="min-h-[40px] rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[40px] rounded border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(st)}
                              aria-label={`Edit biodata ${st.namaLengkap}`}
                              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-emerald-800"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(st.id)}
                              aria-label={`Hapus ${st.namaLengkap}`}
                              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Excel Preview Modal before commit */}
      <ExcelPreviewModal
        open={Boolean(pendingImport)}
        title={`Pratinjau Impor Data Santri — ${className}`}
        subtitle="Periksa kesesuaian nama, nomor induk, status aktif, dan biodata santri sebelum disimpan ke database."
        columns={[
          { key: 'noInduk', label: 'No. Induk' },
          { key: 'namaLengkap', label: 'Nama Lengkap' },
          { key: 'statusLabel', label: 'Status' },
          { key: 'ttl', label: 'Tempat / Tgl Lahir' },
          { key: 'ayah', label: 'Nama Ayah' },
          { key: 'alamat', label: 'Alamat Santri' },
        ]}
        rows={(pendingImport || []).map((r) => ({
          noInduk: r.noInduk,
          namaLengkap: r.namaLengkap,
          statusLabel: r.statusAktif === 'tidak_aktif' ? 'Tidak Aktif' : 'Aktif',
          ttl: [r.tempatLahir, r.tanggalLahir].filter(Boolean).join(', ') || '-',
          ayah: r.namaAyah || '-',
          alamat: r.alamatSantri || '-',
        }))}
        loading={importing}
        onConfirm={confirmExcelImport}
        onCancel={() => setPendingImport(null)}
      />

      {/* Biodata Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 id="student-modal-title" className="text-lg font-bold text-slate-900">
                {editingId ? 'Edit Biodata Santri' : 'Tambah Biodata Santri Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup form biodata"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-6">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900 mb-3">
                  A. Keterangan Tentang Diri Santri
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      1. Nama Lengkap *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.namaLengkap}
                      onChange={(e) => setForm({ ...form, namaLengkap: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">2. No. Induk</label>
                    <input
                      type="text"
                      value={form.noInduk}
                      onChange={(e) => setForm({ ...form, noInduk: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Status Keaktifan Santri
                    </label>
                    <select
                      value={form.statusAktif}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          statusAktif: e.target.value as Student['statusAktif'],
                        })
                      }
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="aktif">Aktif</option>
                      <option value="tidak_aktif">Tidak Aktif (urutan paling bawah)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      3. Jenis Kelamin
                    </label>
                    <select
                      value={form.jenisKelamin}
                      onChange={(e) => setForm({ ...form, jenisKelamin: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="Laki-laki">Laki-laki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      4a. Tempat Lahir
                    </label>
                    <input
                      type="text"
                      value={form.tempatLahir}
                      onChange={(e) => setForm({ ...form, tempatLahir: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      4b. Tanggal Lahir
                    </label>
                    <input
                      type="text"
                      value={form.tanggalLahir}
                      onChange={(e) => setForm({ ...form, tanggalLahir: e.target.value })}
                      placeholder="Contoh: 12 Mei 2012"
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">5. Agama</label>
                    <input
                      type="text"
                      value={form.agama}
                      onChange={(e) => setForm({ ...form, agama: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">6. Anak Ke-</label>
                    <input
                      type="text"
                      value={form.anakKe}
                      onChange={(e) => setForm({ ...form, anakKe: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      7. Status dalam Keluarga
                    </label>
                    <input
                      type="text"
                      value={form.statusKeluarga}
                      onChange={(e) => setForm({ ...form, statusKeluarga: e.target.value })}
                      placeholder="Anak Kandung / Yatim / Piatu"
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      8. Alamat Santri
                    </label>
                    <input
                      type="text"
                      value={form.alamatSantri}
                      onChange={(e) => setForm({ ...form, alamatSantri: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      9a. Diterima di Pontren (Kelas)
                    </label>
                    <input
                      type="text"
                      value={form.diterimaKelas}
                      onChange={(e) => setForm({ ...form, diterimaKelas: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      9b. Diterima di Pontren (Tanggal)
                    </label>
                    <input
                      type="text"
                      value={form.diterimaTanggal}
                      onChange={(e) => setForm({ ...form, diterimaTanggal: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      10a. Nama Sekolah Asal
                    </label>
                    <input
                      type="text"
                      value={form.sekolahAsalNama}
                      onChange={(e) => setForm({ ...form, sekolahAsalNama: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      10b. Alamat Sekolah Asal
                    </label>
                    <input
                      type="text"
                      value={form.sekolahAsalAlamat}
                      onChange={(e) => setForm({ ...form, sekolahAsalAlamat: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">11. No. STTB</label>
                    <input
                      type="text"
                      value={form.noSttb}
                      onChange={(e) => setForm({ ...form, noSttb: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900 mb-3">
                  B. Orang Tua / Wali
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">1a. Nama Ayah</label>
                    <input
                      type="text"
                      value={form.namaAyah}
                      onChange={(e) => setForm({ ...form, namaAyah: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">1b. Nama Ibu</label>
                    <input
                      type="text"
                      value={form.namaIbu}
                      onChange={(e) => setForm({ ...form, namaIbu: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      2. Alamat Orang Tua
                    </label>
                    <input
                      type="text"
                      value={form.alamatOrtu}
                      onChange={(e) => setForm({ ...form, alamatOrtu: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      3. Pekerjaan Orang Tua
                    </label>
                    <input
                      type="text"
                      value={form.pekerjaanOrtu}
                      onChange={(e) => setForm({ ...form, pekerjaanOrtu: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">4. Nama Wali</label>
                    <input
                      type="text"
                      value={form.namaWali}
                      onChange={(e) => setForm({ ...form, namaWali: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      5. Alamat Wali
                    </label>
                    <input
                      type="text"
                      value={form.alamatWali}
                      onChange={(e) => setForm({ ...form, alamatWali: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700">
                      6. Pekerjaan Wali
                    </label>
                    <input
                      type="text"
                      value={form.pekerjaanWali}
                      onChange={(e) => setForm({ ...form, pekerjaanWali: e.target.value })}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] rounded-lg bg-emerald-900 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Biodata'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
