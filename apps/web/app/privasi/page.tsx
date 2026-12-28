import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ExternalLink, ShieldCheck } from "lucide-react";

import { privacyCopy } from "@/lib/copy/privacy";

export const metadata: Metadata = {
  title: "Kebijakan privasi · INTERNSYNC",
  description:
    "Data apa yang INTERNSYNC simpan, untuk apa, siapa yang memproses, berapa lama, dan apa hakmu.",
};

export default function PrivasiPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-7 px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex min-h-11 w-fit items-center gap-2 rounded-pill border border-line bg-white px-4 font-body text-sm font-medium text-ink-muted shadow-card transition-colors hover:border-line-strong hover:text-navy"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke beranda
        </Link>
      </div>

      <header className="relative overflow-hidden rounded-[32px] bg-navy p-6 text-white shadow-card sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-sky/12 blur-3xl"
        />
        <div className="relative flex flex-col gap-2.5">
          <p className="inline-flex w-fit items-center gap-1.5 rounded-pill border border-white/15 bg-navy-2/80 px-3 py-1 font-mono text-xs tracking-wide text-sky">
            <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
            {privacyCopy.eyebrow}
          </p>
          <h1 className="font-head text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
            {privacyCopy.title}
          </h1>
          <p className="max-w-2xl font-body text-sm leading-relaxed text-cloud/90 sm:text-base">
            {privacyCopy.intro}
          </p>
          <p className="font-mono text-xs text-cloud/75">
            {privacyCopy.updated}
          </p>
        </div>
      </header>

      <nav
        aria-label="Isi halaman"
        className="rounded-[24px] border border-line bg-white p-5 shadow-card"
      >
        <p className="font-head text-sm font-bold text-navy">Isi halaman</p>
        <ul className="mt-2.5 flex flex-wrap gap-2 font-body text-xs sm:text-sm">
          {privacyCopy.sections.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="inline-flex min-h-11 items-center rounded-pill border border-line bg-cloud/50 px-3.5 font-medium text-action transition-colors hover:border-action/40 hover:bg-cloud"
              >
                {section.title}
              </a>
            </li>
          ))}
          <li>
            <a
              href="#kontak"
              className="inline-flex min-h-11 items-center rounded-pill border border-line bg-cloud/50 px-3.5 font-medium text-action transition-colors hover:border-action/40 hover:bg-cloud"
            >
              {privacyCopy.contact.title}
            </a>
          </li>
        </ul>
      </nav>

      {privacyCopy.sections.map((section, idx) => (
        <section
          key={section.id}
          id={section.id}
          aria-labelledby={`${section.id}-judul`}
          className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6"
        >
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-xs font-semibold text-action">
              {String(idx + 1).padStart(2, "0")}
            </span>
            <h2
              id={`${section.id}-judul`}
              className="font-head text-xl font-bold text-navy"
            >
              {section.title}
            </h2>
          </div>
          {section.intro ? (
            <p className="font-body text-sm leading-relaxed text-ink sm:text-base">
              {section.intro}
            </p>
          ) : null}
          <dl className="flex flex-col divide-y divide-line rounded-2xl border border-line bg-cloud/20">
            {section.items.map((item) => (
              <div key={item.term} className="flex flex-col gap-1 p-4">
                <dt className="font-body text-sm font-semibold text-navy">
                  {item.term}
                </dt>
                <dd className="font-body text-sm leading-relaxed text-ink-muted">
                  {item.detail}
                </dd>
              </div>
            ))}
          </dl>
          {"note" in section && section.note ? (
            <p className="font-body text-xs text-ink-muted">{section.note}</p>
          ) : null}
        </section>
      ))}

      <section
        id="kontak"
        aria-labelledby="kontak-judul"
        className="relative overflow-hidden rounded-[32px] bg-navy p-6 text-white shadow-card sm:p-8"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -bottom-20 size-64 rounded-full bg-sky/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-3">
          <h2 id="kontak-judul" className="font-head text-xl font-bold">
            {privacyCopy.contact.title}
          </h2>
          <p className="font-body text-sm leading-relaxed text-cloud/90">
            {privacyCopy.contact.body}
          </p>
          <a
            href={privacyCopy.contact.linkHref}
            className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-pill bg-sky px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
            target="_blank"
            rel="noreferrer noopener"
          >
            {privacyCopy.contact.linkLabel}
            <ExternalLink className="size-4" aria-hidden="true" />
          </a>
          <p className="font-body text-xs text-cloud/75">
            {privacyCopy.contact.extra}
          </p>
        </div>
      </section>

      <footer className="flex flex-wrap gap-3 border-t border-line pt-4 font-body text-sm">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-pill px-3 font-medium text-action transition-colors hover:bg-cloud"
        >
          Beranda
        </Link>
        <Link
          href="/akun"
          className="inline-flex min-h-11 items-center rounded-pill px-3 font-medium text-action transition-colors hover:bg-cloud"
        >
          Akun dan persetujuan
        </Link>
      </footer>
    </main>
  );
}
