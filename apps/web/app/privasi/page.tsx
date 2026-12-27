import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";

import { privacyCopy } from "@/lib/copy/privacy";

export const metadata: Metadata = {
  title: "Kebijakan privasi · INTERNSYNC",
  description:
    "Data apa yang INTERNSYNC simpan, untuk apa, siapa yang memproses, berapa lama, dan apa hakmu.",
};

export default function PrivasiPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-12">
      <header className="flex flex-col gap-4">
        <Link
          href="/"
          className="flex min-h-11 w-fit items-center gap-2 font-body text-sm text-ink-muted hover:text-navy"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke beranda
        </Link>
        <div className="flex flex-col gap-2">
          <p className="font-mono text-xs tracking-wide text-ink-muted">
            {privacyCopy.eyebrow}
          </p>
          <h1 className="font-head text-3xl text-navy">{privacyCopy.title}</h1>
          <p className="font-body text-base leading-relaxed text-ink-muted">
            {privacyCopy.intro}
          </p>
          <p className="font-body text-xs text-ink-muted">{privacyCopy.updated}</p>
        </div>
      </header>

      <nav aria-label="Isi halaman" className="rounded-lg border border-line bg-cloud p-4">
        <p className="font-body text-sm font-semibold text-ink">Isi halaman</p>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-body text-sm">
          {privacyCopy.sections.map((section) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                className="inline-flex min-h-11 items-center text-action underline"
              >
                {section.title}
              </a>
            </li>
          ))}
          <li>
            <a
              href="#kontak"
              className="inline-flex min-h-11 items-center text-action underline"
            >
              {privacyCopy.contact.title}
            </a>
          </li>
        </ul>
      </nav>

      {privacyCopy.sections.map((section) => (
        <section
          key={section.id}
          id={section.id}
          aria-labelledby={`${section.id}-judul`}
          className="flex flex-col gap-3"
        >
          <h2 id={`${section.id}-judul`} className="font-head text-xl text-navy">
            {section.title}
          </h2>
          {section.intro ? (
            <p className="font-body text-base leading-relaxed text-ink">
              {section.intro}
            </p>
          ) : null}
          <dl className="flex flex-col divide-y divide-line rounded-lg border border-line">
            {section.items.map((item) => (
              <div key={item.term} className="flex flex-col gap-1 p-4">
                <dt className="font-body text-sm font-semibold text-ink">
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
        className="flex flex-col gap-3 rounded-lg bg-navy p-5 text-white"
      >
        <h2 id="kontak-judul" className="font-head text-xl">
          {privacyCopy.contact.title}
        </h2>
        <p className="font-body text-sm leading-relaxed text-white/90">
          {privacyCopy.contact.body}
        </p>
        <a
          href={privacyCopy.contact.linkHref}
          className="flex min-h-11 w-fit items-center gap-1 font-body text-sm font-semibold text-sky underline"
          target="_blank"
          rel="noreferrer noopener"
        >
          {privacyCopy.contact.linkLabel}
          <ExternalLink className="size-4" aria-hidden="true" />
        </a>
        <p className="font-body text-xs text-white/70">{privacyCopy.contact.extra}</p>
      </section>

      <footer className="flex flex-wrap gap-x-4 gap-y-2 border-t border-line pt-4 font-body text-sm">
        <Link href="/" className="inline-flex min-h-11 items-center text-action underline">
          Beranda
        </Link>
        <Link href="/akun" className="inline-flex min-h-11 items-center text-action underline">
          Akun dan persetujuan
        </Link>
      </footer>
    </main>
  );
}