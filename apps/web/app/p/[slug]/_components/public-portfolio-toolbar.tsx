"use client";

import { ArrowRight, Check, Copy, FileDown, Presentation } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";
import { useToast } from "@/components/ui/toast";
import {
  triggerPortfolioVectorPdfPrint,
  type PublicPortfolioView,
} from "@/lib/portfolio";
import { downloadPortfolioPptx } from "@/lib/portfolio/export-pptx";

type PublicPortfolioToolbarProps = {
  portfolio: PublicPortfolioView;
};

/**
 * Light branded INTERNSYNC utility bar atop `/p/[slug]` (hidden automatically
 * when exporting Vector PDF via `.pf-print-hide`).
 */
export function PublicPortfolioToolbar({
  portfolio,
}: PublicPortfolioToolbarProps) {
  const { show } = useToast();
  const [copied, setCopied] = useState(false);
  const [pptxBusy, setPptxBusy] = useState(false);

  async function handleCopyLink() {
    const origin =
      typeof window !== "undefined" && window.location.origin
        ? window.location.origin
        : "https://internsync.id";
    const url = `${origin}/p/${portfolio.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      show(`Tautan portofolio disalin: ${url}`);
    } catch {
      show(`Salin tautan manual: ${url}`);
    }
  }

  function handleExportPdf() {
    const ok = triggerPortfolioVectorPdfPrint(portfolio);
    if (!ok) {
      show("Browser tidak mendukung cetak PDF otomatis. Gunakan Ctrl+P atau Cmd+P.");
    }
  }

  async function handleExportPptx() {
    if (pptxBusy) return;
    setPptxBusy(true);
    try {
      const { fileName, slideCount } = await downloadPortfolioPptx(portfolio);
      show(`File presentasi ${fileName} (${slideCount} slide) berhasil diunduh secara lokal.`);
    } catch {
      show("Gagal menyusun file PPTX di browser. Coba ulangi sebentar ya.");
    } finally {
      setPptxBusy(false);
    }
  }

  return (
    <div
      data-testid="public-portfolio-toolbar"
      className="pf-print-hide sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            aria-label="Beranda INTERNSYNC"
            className="flex min-h-11 shrink-0 items-center"
          >
            <BrandLogo tone="light" size="sm" />
          </Link>
          <span className="hidden h-4 w-px bg-line sm:inline-block" aria-hidden="true" />
          <span className="hidden truncate rounded-pill bg-cloud px-2.5 py-1 font-mono text-xs text-navy sm:inline-block">
            /p/{portfolio.slug}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-line bg-white px-3.5 font-body text-xs font-semibold text-navy transition-colors hover:border-line-strong hover:bg-cloud"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-ok" aria-hidden="true" />
                <span>Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5 text-action" aria-hidden="true" />
                <span>Salin tautan</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-action px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-action-hover"
          >
            <FileDown className="size-3.5" aria-hidden="true" />
            <span>Unduh PDF</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportPptx()}
            disabled={pptxBusy}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-line bg-white px-3.5 font-body text-xs font-semibold text-navy transition-colors hover:border-line-strong hover:bg-cloud disabled:opacity-60"
          >
            <Presentation className="size-3.5 text-action" aria-hidden="true" />
            <span>{pptxBusy ? "Menyusun..." : "Unduh PPTX"}</span>
          </button>

          <Link
            href="/portofolio"
            className="hidden min-h-11 items-center gap-1 rounded-pill border border-line bg-cloud/50 px-3.5 font-body text-xs font-semibold text-navy transition-colors hover:border-action hover:bg-cloud md:inline-flex"
          >
            <span>Buat milikmu</span>
            <ArrowRight className="size-3.5 text-action" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
