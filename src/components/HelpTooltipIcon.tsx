import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';

export interface HelpIconLegendItem {
  label: string;
  desc: string;
}

interface HelpTooltipIconProps {
  title: string;
  description: string;
  iconLegend?: HelpIconLegendItem[];
  align?: 'right' | 'left';
}

export const HelpTooltipIcon: React.FC<HelpTooltipIconProps> = ({
  title,
  description,
  iconLegend,
  align = 'right',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="no-print relative inline-flex shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={`Bantuan: ${title}`}
        title={`Penjelasan & keterangan tombol (${title})`}
        className="h-7 w-7 inline-flex items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-500 hover:border-emerald-700 hover:bg-emerald-50 hover:text-emerald-900 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-800"
      >
        <HelpCircle className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={`Panduan ${title}`}
          className={`absolute top-full mt-2 z-50 w-72 sm:w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-xl text-left ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="text-xs font-bold text-emerald-950">{title}</div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup bantuan"
              className="h-6 w-6 inline-flex items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">{description}</p>
          {iconLegend && iconLegend.length > 0 && (
            <div className="mt-3 border-t border-slate-100 pt-2.5 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Keterangan Tombol Ikon
              </div>
              <ul className="space-y-1 text-[11px] text-slate-700">
                {iconLegend.map((item) => (
                  <li key={item.label} className="leading-snug">
                    <strong className="text-slate-900">{item.label}:</strong> {item.desc}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
