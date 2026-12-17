"use client";

import { useState, type FormEvent } from "react";

import { PasteBox } from "@/components/domain/paste-box";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const MIN_LENGTH = 40;

export function S0Workbench() {
  const [text, setText] = useState("");
  const [reading, setReading] = useState(false);
  const { show } = useToast();

  const canSubmit = text.trim().length >= MIN_LENGTH;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit || reading) return;

    setReading(true);
    window.setTimeout(() => {
      setReading(false);
      show("Ekstraksi otomatis menyusul di Fase 3. Hasilnya nanti tampil di sini.");
    }, 900);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <PasteBox
        value={text}
        onChange={setText}
        maxLength={20000}
        label="Lowongan"
        placeholder="Tempel teks lowongan di sini. Sertakan syarat dan tenggatnya bila ada…"
      />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          type="submit"
          disabled={!canSubmit || reading}
          aria-busy={reading}
          className="min-w-40"
        >
          {reading ? "Membaca…" : "Baca lowongan"}
        </Button>

        <button
          type="button"
          onClick={() => show("Unggah poster segera hadir.")}
          className="min-h-11 font-body text-sm text-ink-muted underline underline-offset-4 hover:text-navy"
        >
          atau unggah poster
        </button>
      </div>

      <div aria-live="polite" className="min-h-5">
        {reading ? (
          <div className="h-1 w-full overflow-hidden rounded-pill bg-line">
            <div className="h-full w-1/2 animate-pulse rounded-pill bg-blue" />
          </div>
        ) : (
          <p className="font-body text-xs text-ink-muted">
            Minimal {MIN_LENGTH} karakter. Teks lowongan tidak disimpan tanpa
            izinmu.
          </p>
        )}
      </div>
    </form>
  );
}