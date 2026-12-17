"use client";

import { Textarea } from "@/components/ui/textarea";

export function PasteBox({
  value,
  onChange,
  maxLength = 20000,
  placeholder = "Tempel teks lowongan di sini…",
  error,
  id = "paste-box",
  label = "Teks lowongan",
}: {
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  placeholder?: string;
  error?: string | null;
  id?: string;
  label?: string;
}) {
  const overLimit = value.length > maxLength;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-body text-sm font-medium text-ink">
        {label}
      </label>
      <Textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-invalid={overLimit || Boolean(error) ? true : undefined}
        aria-describedby={`${id}-count`}
        className="min-h-40"
      />
      <div className="flex items-center justify-between gap-2">
        <p
          id={`${id}-count`}
          className={
            overLimit
              ? "font-mono text-xs text-danger"
              : "font-mono text-xs text-ink-muted"
          }
        >
          {value.length.toLocaleString("id-ID")} /{" "}
          {maxLength.toLocaleString("id-ID")} karakter
        </p>
        {overLimit ? (
          <p role="alert" className="font-body text-xs text-danger">
            Teks terlalu panjang. Pendekkan dulu, ya.
          </p>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="font-body text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
