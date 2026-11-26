import React, { useState } from 'react';
import { KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { api } from '../utils/api';
import type { AuthSession, PublicClassSummary } from '../types/rapor';

interface AuthModalProps {
  mode:
    | { type: 'admin'; needsSetup: boolean }
    | { type: 'class'; classSummary: PublicClassSummary }
    | null;
  onClose: () => void;
  onSuccess: (session: AuthSession) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ mode, onClose, onSuccess }) => {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!mode) return null;

  const isSetup =
    (mode.type === 'admin' && mode.needsSetup) ||
    (mode.type === 'class' && !mode.classSummary.pinConfigured);

  const title =
    mode.type === 'admin'
      ? isSetup
        ? 'Aktivasi Kode Akses Admin Utama'
        : 'Masuk Admin Utama'
      : isSetup
        ? `Buat Kode Akses ${mode.classSummary.name}`
        : `Masuk Wali Kelas — ${mode.classSummary.name}`;

  const subtitle =
    mode.type === 'admin'
      ? isSetup
        ? 'Belum ada kode akses Admin yang tersimpan. Buat PIN/Password Admin Utama untuk mengelola kelas dan tata tertib.'
        : 'Masukkan PIN/Password Admin Utama untuk membuka panel manajemen.'
      : isSetup
        ? `Kelas ${mode.classSummary.name} belum memiliki PIN. Buat kode akses baru (minimal 4 karakter) agar data kelas ini terlindungi.`
        : `Wali Kelas: ${mode.classSummary.waliKelas}. Masukkan kode akses kelas untuk mengisi data santri dan nilai.`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = pin.trim();
    if (trimmed.length < 4) {
      setError('Kode akses minimal 4 karakter.');
      return;
    }
    if (isSetup && trimmed !== confirmPin.trim()) {
      setError('Konfirmasi kode akses tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      if (mode.type === 'admin') {
        const res = mode.needsSetup
          ? await api.setupAdminPin(trimmed)
          : await api.loginAdmin(trimmed);
        onSuccess({ token: res.token, role: 'admin' });
      } else {
        const res = !mode.classSummary.pinConfigured
          ? await api.setupClassPin(mode.classSummary.id, trimmed)
          : await api.loginClass(mode.classSummary.id, trimmed);
        onSuccess({ token: res.token, role: 'wali_kelas', classId: res.classId });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memverifikasi kode akses.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-900/10 text-emerald-900">
              {mode.type === 'admin' ? (
                <ShieldCheck className="h-5 w-5" />
              ) : isSetup ? (
                <KeyRound className="h-5 w-5" />
              ) : (
                <Lock className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 id="auth-modal-title" className="text-lg font-bold text-slate-900">
                {title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog login"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-emerald-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-600">{subtitle}</p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="pin-input" className="block text-sm font-medium text-slate-700">
              {isSetup ? 'Kode Akses Baru (PIN / Password)' : 'Kode Akses (PIN / Password)'}
            </label>
            <input
              id="pin-input"
              type="password"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Minimal 4 karakter"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
            />
          </div>

          {isSetup && (
            <div>
              <label htmlFor="confirm-pin-input" className="block text-sm font-medium text-slate-700">
                Ulangi Kode Akses Baru
              </label>
              <input
                id="confirm-pin-input"
                type="password"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
                placeholder="Ketik ulang kode akses"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-emerald-900 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {loading ? 'Memproses...' : isSetup ? 'Simpan & Masuk' : 'Masuk'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
