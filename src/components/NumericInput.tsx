import React, { useEffect, useRef, useState } from 'react';
import { sanitizeNumericDraft } from '../utils/calculations';

interface NumericInputProps {
  id?: string;
  value: number | null | undefined;
  onChangeValue: (val: number | null) => void;
  allowDecimal?: boolean;
  allowEmpty?: boolean;
  emptyFallback?: number;
  min?: number;
  max?: number;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

function clamp(n: number, min?: number, max?: number): number {
  let out = n;
  if (min !== undefined && out < min) out = min;
  if (max !== undefined && out > max) out = max;
  return out;
}

export const NumericInput: React.FC<NumericInputProps> = ({
  id,
  value,
  onChangeValue,
  allowDecimal = false,
  allowEmpty = false,
  emptyFallback = 0,
  min,
  max,
  placeholder,
  ariaLabel,
  disabled,
  className = '',
}) => {
  const [draft, setDraft] = useState<string>(() =>
    value === null || value === undefined || Number.isNaN(value) ? '' : String(value)
  );
  const focusedRef = useRef(false);

  useEffect(() => {
    if (focusedRef.current) return;
    const nextStr =
      value === null || value === undefined || Number.isNaN(value) ? '' : String(value);
    setDraft(nextStr);
  }, [value]);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    focusedRef.current = true;
    // Select single "0" on focus so typing "60" replaces it cleanly too
    if (e.currentTarget.value === '0') {
      e.currentTarget.select();
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sanitized = sanitizeNumericDraft(e.target.value, allowDecimal);
    setDraft(sanitized);

    if (sanitized === '') {
      onChangeValue(allowEmpty ? null : emptyFallback);
      return;
    }

    if (sanitized.endsWith('.')) {
      const partial = Number(sanitized.slice(0, -1));
      if (!Number.isNaN(partial)) {
        onChangeValue(partial);
      }
      return;
    }

    const parsed = Number(sanitized);
    if (!Number.isNaN(parsed)) {
      onChangeValue(parsed);
    }
  };

  const handleBlur = () => {
    focusedRef.current = false;
    if (draft === '' || draft === '.' || draft === '0.') {
      if (allowEmpty) {
        setDraft('');
        onChangeValue(null);
      } else {
        const clamped = clamp(emptyFallback, min, max);
        setDraft(String(clamped));
        onChangeValue(clamped);
      }
      return;
    }

    const parsed = Number(draft);
    if (Number.isNaN(parsed)) {
      if (allowEmpty) {
        setDraft('');
        onChangeValue(null);
      } else {
        const clamped = clamp(emptyFallback, min, max);
        setDraft(String(clamped));
        onChangeValue(clamped);
      }
      return;
    }

    const clamped = clamp(parsed, min, max);
    setDraft(String(clamped));
    onChangeValue(clamped);
  };

  return (
    <input
      id={id}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      value={draft}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      placeholder={placeholder}
      aria-label={ariaLabel}
      disabled={disabled}
      className={className}
    />
  );
};
