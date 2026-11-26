import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import type { Subject } from '../../types/rapor';
import { validateSubjectWeights } from '../../utils/calculations';
import { HelpTooltipIcon } from '../HelpTooltipIcon';
import { NumericInput } from '../NumericInput';

interface StepSubjectsProps {
  initialSubjects: Subject[];
  isAdmin?: boolean;
  onSave: (subjects: Subject[]) => Promise<void>;
}

export const StepSubjects: React.FC<StepSubjectsProps> = ({
  initialSubjects,
  isAdmin = false,
  onSave,
}) => {
  const [subjects, setSubjects] = useState<Subject[]>(initialSubjects);
  const [batchBaca, setBatchBaca] = useState<number>(50);
  const [batchTulis, setBatchTulis] = useState<number>(50);
  const [batchAbsensi, setBatchAbsensi] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setSubjects(initialSubjects);
  }, [initialSubjects]);

  const updateSubject = (idx: number, patch: Partial<Subject>) => {
    setSubjects((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const addSubject = () => {
    setSubjects((prev) => [
      ...prev,
      {
        id: `sub-${Date.now()}`,
        name: '',
        order: prev.length + 1,
        bacaPercent: 50,
        tulisPercent: 50,
        absensiPercent: 0,
        componentWeights: {
          enabled: false,
          tugasPercent: 20,
          ulanganPercent: 30,
          ujianPercent: 50,
        },
      },
    ]);
  };

  const removeSubject = (idx: number) => {
    if (subjects.length <= 1) return;
    setSubjects((prev) => prev.filter((_, i) => i !== idx));
  };

  const moveSubject = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= subjects.length) return;
    setSubjects((prev) => {
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const applyBatchWeights = () => {
    const sum = Number(batchBaca) + Number(batchTulis) + Number(batchAbsensi);
    if (sum !== 100) {
      setMessage({
        type: 'error',
        text: `Bobot massal Baca (${batchBaca}%) + Tulis (${batchTulis}%) + Absensi (${batchAbsensi}%) harus tepat 100%.`,
      });
      return;
    }
    setSubjects((prev) =>
      prev.map((s) => ({
        ...s,
        bacaPercent: Number(batchBaca),
        tulisPercent: Number(batchTulis),
        absensiPercent: Number(batchAbsensi),
      }))
    );
    setMessage({
      type: 'success',
      text: `Bobot ${batchBaca}% Baca / ${batchTulis}% Tulis / ${batchAbsensi}% Absensi diterapkan ke semua mapel. Klik Simpan Pengaturan.`,
    });
  };

  const handleSave = async () => {
    setMessage(null);
    for (const s of subjects) {
      if (!s.name.trim()) {
        setMessage({ type: 'error', text: 'Semua nama mata pelajaran wajib diisi.' });
        return;
      }
      const check = validateSubjectWeights(s);
      if (!check.valid) {
        setMessage({ type: 'error', text: `${s.name}: ${check.error}` });
        return;
      }
    }
    setSaving(true);
    try {
      await onSave(subjects);
      setMessage({
        type: 'success',
        text: 'Mata pelajaran dan bobot nilai (termasuk proporsi absensi) berhasil disimpan.',
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan mata pelajaran.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Langkah 2: Pengaturan Mata Pelajaran &amp; Bobot Nilai
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Atur daftar bidang study serta proporsi Nilai Baca, Nilai Tulis, dan Absensi (total harus 100%).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={addSubject}
            title="Tambah Mapel"
            aria-label="Tambah Mapel"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 shrink-0"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            title={saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            aria-label={saving ? 'Menyimpan pengaturan' : 'Simpan Pengaturan'}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-emerald-900 text-white hover:bg-emerald-800 disabled:opacity-50 shrink-0"
          >
            <Save className="h-4 w-4" />
          </button>
          <HelpTooltipIcon
            title="Mata Pelajaran & Bobot"
            description="Atur daftar bidang study, urutan tampil di rapor, dan proporsi bobot Baca + Tulis + Absensi (total harus 100%). Status Mapel Wajib ditetapkan oleh Admin Utama."
            iconLegend={[
              { label: 'Tambah (+)', desc: 'Tambah mata pelajaran baru.' },
              { label: 'Simpan (Disket)', desc: 'Simpan daftar mapel & bobot nilai.' },
              { label: 'Panah Atas/Bawah & Sampah', desc: 'Ubah urutan atau hapus mata pelajaran.' },
            ]}
          />
        </div>
      </div>

      {/* Batch Weight Setter */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">
            Atur Porsi Bobot Serentak (Baca + Tulis + Absensi = 100%)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Masukkan proporsi absensi (misal 10% atau 0% jika tidak dihitung) lalu terapkan ke semua mapel.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="batch-baca" className="block text-xs font-medium text-slate-600">
              Baca (%)
            </label>
            <NumericInput
              id="batch-baca"
              min={0}
              max={100}
              emptyFallback={0}
              value={batchBaca}
              onChangeValue={(val) => setBatchBaca(val ?? 0)}
              className="mt-1 min-h-[44px] w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="batch-tulis" className="block text-xs font-medium text-slate-600">
              Tulis (%)
            </label>
            <NumericInput
              id="batch-tulis"
              min={0}
              max={100}
              emptyFallback={0}
              value={batchTulis}
              onChangeValue={(val) => setBatchTulis(val ?? 0)}
              className="mt-1 min-h-[44px] w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="batch-absensi" className="block text-xs font-medium text-slate-600">
              Absensi (%)
            </label>
            <NumericInput
              id="batch-absensi"
              min={0}
              max={100}
              emptyFallback={0}
              value={batchAbsensi}
              onChangeValue={(val) => setBatchAbsensi(val ?? 0)}
              className="mt-1 min-h-[44px] w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
            />
          </div>
          <button
            type="button"
            onClick={applyBatchWeights}
            className="min-h-[44px] rounded-lg border border-emerald-800 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap shrink-0"
          >
            Terapkan ke Semua
          </button>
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

      {/* Mobile Cards (< md) */}
      <div className="md:hidden space-y-3">
        {subjects.map((sub, idx) => {
          const abs = Number(sub.absensiPercent ?? 0);
          const total = Math.round((sub.bacaPercent + sub.tulisPercent + abs) * 100) / 100;
          const isValidTotal = total === 100;

          return (
            <div key={sub.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-500 tabular-nums">
                    Mapel #{idx + 1}
                  </span>
                  {sub.isWajib && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                      Wajib
                    </span>
                  )}
                </div>
                <span
                  className={`text-xs font-semibold tabular-nums ${
                    isValidTotal ? 'text-emerald-800' : 'text-red-600'
                  }`}
                >
                  Total: {total}% {isValidTotal ? '· Valid' : '· != 100%'}
                </span>
              </div>

              <input
                type="text"
                value={sub.name}
                onChange={(e) => updateSubject(idx, { name: e.target.value })}
                aria-label={`Nama mata pelajaran ${idx + 1}`}
                placeholder="Nama Mata Pelajaran"
                className="min-h-[44px] w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
              {isAdmin && (
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(sub.isWajib)}
                    onChange={(e) => updateSubject(idx, { isWajib: e.target.checked })}
                    className="rounded border-slate-300 text-emerald-800"
                  />
                  <span>Tandai sebagai Mapel Wajib / Penting (Admin)</span>
                </label>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-600">Baca %</label>
                  <NumericInput
                    min={0}
                    max={100}
                    emptyFallback={0}
                    value={sub.bacaPercent}
                    onChangeValue={(val) => updateSubject(idx, { bacaPercent: val ?? 0 })}
                    ariaLabel={`Mobile Bobot Baca ${sub.name}`}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600">Tulis %</label>
                  <NumericInput
                    min={0}
                    max={100}
                    emptyFallback={0}
                    value={sub.tulisPercent}
                    onChangeValue={(val) => updateSubject(idx, { tulisPercent: val ?? 0 })}
                    ariaLabel={`Mobile Bobot Tulis ${sub.name}`}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600">Absensi %</label>
                  <NumericInput
                    min={0}
                    max={100}
                    emptyFallback={0}
                    value={abs}
                    onChangeValue={(val) => updateSubject(idx, { absensiPercent: val ?? 0 })}
                    ariaLabel={`Mobile Bobot Absensi ${sub.name}`}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-1 border-t border-slate-100 pt-2">
                <button
                  type="button"
                  onClick={() => moveSubject(idx, -1)}
                  disabled={idx === 0}
                  aria-label={`Naikkan urutan ${sub.name}`}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => moveSubject(idx, 1)}
                  disabled={idx === subjects.length - 1}
                  aria-label={`Turunkan urutan ${sub.name}`}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => removeSubject(idx)}
                  disabled={subjects.length <= 1}
                  aria-label={`Hapus ${sub.name}`}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Subjects Table (>= md) */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-3 py-3 w-12 text-center">No</th>
              <th className="px-3 py-3">Nama Bidang Study / Mata Pelajaran</th>
              <th className="px-3 py-3 w-24">Baca (%)</th>
              <th className="px-3 py-3 w-24">Tulis (%)</th>
              <th className="px-3 py-3 w-24">Absensi (%)</th>
              <th className="px-3 py-3 w-28 text-center">Total</th>
              <th className="px-3 py-3">Komponen Tugas/Ulangan/Ujian</th>
              <th className="px-3 py-3 w-36 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {subjects.map((sub, idx) => {
              const abs = Number(sub.absensiPercent ?? 0);
              const total = Math.round((sub.bacaPercent + sub.tulisPercent + abs) * 100) / 100;
              const compTotal =
                sub.componentWeights.tugasPercent +
                sub.componentWeights.ulanganPercent +
                sub.componentWeights.ujianPercent;
              const isValidTotal = total === 100;

              return (
                <tr key={sub.id} className="hover:bg-slate-50/70">
                  <td className="px-3 py-2.5 text-center text-slate-500 tabular-nums">{idx + 1}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={sub.name}
                        onChange={(e) => updateSubject(idx, { name: e.target.value })}
                        aria-label={`Nama mata pelajaran ${idx + 1}`}
                        placeholder="Nama Mata Pelajaran"
                        className="min-h-[44px] w-full min-w-[160px] rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none"
                      />
                      {isAdmin ? (
                        <label
                          title="Mapel Wajib / Penting (Khusus Admin)"
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 whitespace-nowrap cursor-pointer shrink-0"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(sub.isWajib)}
                            onChange={(e) => updateSubject(idx, { isWajib: e.target.checked })}
                            className="rounded border-slate-300 text-emerald-800"
                          />
                          <span>Wajib</span>
                        </label>
                      ) : (
                        sub.isWajib && (
                          <span
                            title="Ditetapkan oleh Admin Utama"
                            className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 whitespace-nowrap shrink-0"
                          >
                            Wajib
                          </span>
                        )
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    <NumericInput
                      min={0}
                      max={100}
                      emptyFallback={0}
                      value={sub.bacaPercent}
                      onChangeValue={(val) => updateSubject(idx, { bacaPercent: val ?? 0 })}
                      ariaLabel={`Bobot Baca ${sub.name}`}
                      className="min-h-[44px] w-18 rounded-lg border border-slate-200 px-2 py-1.5 text-sm tabular-nums"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <NumericInput
                      min={0}
                      max={100}
                      emptyFallback={0}
                      value={sub.tulisPercent}
                      onChangeValue={(val) => updateSubject(idx, { tulisPercent: val ?? 0 })}
                      ariaLabel={`Bobot Tulis ${sub.name}`}
                      className="min-h-[44px] w-18 rounded-lg border border-slate-200 px-2 py-1.5 text-sm tabular-nums"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <NumericInput
                      min={0}
                      max={100}
                      emptyFallback={0}
                      value={abs}
                      onChangeValue={(val) => updateSubject(idx, { absensiPercent: val ?? 0 })}
                      ariaLabel={`Bobot Absensi ${sub.name}`}
                      className="min-h-[44px] w-18 rounded-lg border border-slate-200 px-2 py-1.5 text-sm tabular-nums"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-center tabular-nums">
                    <span
                      className={`text-xs font-semibold ${
                        isValidTotal ? 'text-emerald-800' : 'text-red-600'
                      }`}
                    >
                      {total}% {isValidTotal ? '· Valid' : '· != 100%'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-col gap-1.5">
                      <label className="min-h-[36px] inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sub.componentWeights.enabled}
                          onChange={(e) =>
                            updateSubject(idx, {
                              componentWeights: {
                                ...sub.componentWeights,
                                enabled: e.target.checked,
                              },
                            })
                          }
                          className="rounded border-slate-300 text-emerald-800"
                        />
                        <span>Tugas / Ulangan / Ujian</span>
                      </label>
                      {sub.componentWeights.enabled && (
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <NumericInput
                            min={0}
                            max={100}
                            emptyFallback={0}
                            value={sub.componentWeights.tugasPercent}
                            onChangeValue={(val) =>
                              updateSubject(idx, {
                                componentWeights: {
                                  ...sub.componentWeights,
                                  tugasPercent: val ?? 0,
                                },
                              })
                            }
                            ariaLabel={`Bobot Tugas ${sub.name}`}
                            className="w-12 rounded border border-slate-200 px-1.5 py-1 tabular-nums"
                          />
                          <span className="text-slate-400">+</span>
                          <NumericInput
                            min={0}
                            max={100}
                            emptyFallback={0}
                            value={sub.componentWeights.ulanganPercent}
                            onChangeValue={(val) =>
                              updateSubject(idx, {
                                componentWeights: {
                                  ...sub.componentWeights,
                                  ulanganPercent: val ?? 0,
                                },
                              })
                            }
                            ariaLabel={`Bobot Ulangan ${sub.name}`}
                            className="w-12 rounded border border-slate-200 px-1.5 py-1 tabular-nums"
                          />
                          <span className="text-slate-400">+</span>
                          <NumericInput
                            min={0}
                            max={100}
                            emptyFallback={0}
                            value={sub.componentWeights.ujianPercent}
                            onChangeValue={(val) =>
                              updateSubject(idx, {
                                componentWeights: {
                                  ...sub.componentWeights,
                                  ujianPercent: val ?? 0,
                                },
                              })
                            }
                            ariaLabel={`Bobot Ujian ${sub.name}`}
                            className="w-12 rounded border border-slate-200 px-1.5 py-1 tabular-nums"
                          />
                          <span
                            className={`font-semibold tabular-nums ${
                              compTotal === 100 ? 'text-emerald-800' : 'text-red-600'
                            }`}
                          >
                            = {compTotal}%
                          </span>
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveSubject(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Naikkan urutan ${sub.name}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSubject(idx, 1)}
                        disabled={idx === subjects.length - 1}
                        aria-label={`Turunkan urutan ${sub.name}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSubject(idx)}
                        disabled={subjects.length <= 1}
                        aria-label={`Hapus ${sub.name}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
