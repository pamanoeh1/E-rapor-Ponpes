import React from 'react';
import { CheckCircle2, FileSpreadsheet, X } from 'lucide-react';

export interface PreviewColumn {
  key: string;
  label: string;
}

interface ExcelPreviewModalProps {
  open: boolean;
  title: string;
  subtitle: string;
  columns: PreviewColumn[];
  rows: Array<Record<string, string | number | boolean>>;
  warningText?: string;
  confirmLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ExcelPreviewModal: React.FC<ExcelPreviewModalProps> = ({
  open,
  title,
  subtitle,
  columns,
  rows,
  warningText,
  confirmLabel = 'Konfirmasi & Simpan ke Database',
  loading = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-preview-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-5xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-900/10 text-emerald-900">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h3 id="excel-preview-title" className="text-base font-bold text-slate-900">
                {title}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup pratinjau impor Excel"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Warning Banner if any */}
        {warningText && (
          <div className="mx-6 mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
            {warningText}
          </div>
        )}

        {/* Scrollable Table */}
        <div className="flex-1 overflow-auto px-6 py-4">
          <table className="w-full text-left text-xs border border-slate-200">
            <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200 sticky top-0">
              <tr>
                <th className="px-3 py-2.5 w-10 text-center">No</th>
                {columns.map((col) => (
                  <th key={col.key} className="px-3 py-2.5 whitespace-nowrap">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, idx) => (
                <tr
                  key={idx}
                  className={
                    row._invalid ? 'bg-red-50/70 text-red-800' : 'hover:bg-slate-50/80'
                  }
                >
                  <td className="px-3 py-2 text-center text-slate-500 tabular-nums">{idx + 1}</td>
                  {columns.map((col) => (
                    <td key={col.key} className="px-3 py-2 whitespace-nowrap max-w-[220px] truncate">
                      {String(row[col.key] ?? '-')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 rounded-b-xl">
          <span className="text-xs font-medium text-slate-600 tabular-nums">
            Total terbaca: {rows.length} baris data
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={loading || rows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{loading ? 'Menyimpan...' : confirmLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
