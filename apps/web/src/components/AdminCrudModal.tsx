'use client';

import { useEffect, useState } from 'react';
import { Button } from './ui';

export interface CrudField {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'email' | 'password' | 'date' | 'select';
  options?: Array<{ value: string; label: string }>;
  required?: boolean;
  placeholder?: string;
}

export function AdminCrudModal({
  open,
  title,
  submitLabel = 'Save',
  fields,
  initialValues,
  error,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  submitLabel?: string;
  fields: CrudField[];
  initialValues: Record<string, string>;
  error: string | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (values: Record<string, string>) => Promise<void>;
}) {
  const [values, setValues] = useState<Record<string, string>>(initialValues);

  useEffect(() => {
    setValues(initialValues);
  }, [initialValues, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#286344]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] rounded-xl text-sm text-[#20352B]/60 hover:bg-[#F7FAF4]"
          >
            ✕
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onSubmit(values);
          }}
          className="space-y-3"
        >
          {fields.map((field) => (
            <label key={field.name} className="block space-y-1 text-xs font-semibold">
              <span>{field.label}</span>
              {field.type === 'select' ? (
                <select
                  value={values[field.name] ?? ''}
                  onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
                  required={field.required}
                  className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 bg-white px-3 text-sm outline-none focus:border-[#286344]"
                >
                  {(field.options ?? []).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={field.type ?? 'text'}
                  value={values[field.name] ?? ''}
                  onChange={(e) => setValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
                  placeholder={field.placeholder}
                  required={field.required}
                  className="min-h-[42px] w-full rounded-xl border border-[#286344]/20 px-3 text-sm outline-none focus:border-[#286344]"
                />
              )}
            </label>
          ))}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose} className="flex-1">
              Cancel
            </Button>
            <Button type="submit" disabled={busy} className="flex-1">
              {busy ? 'Saving...' : submitLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
