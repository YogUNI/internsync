"use client";

import {
  ArrowLeft,
  Calendar,
  ChevronRight,
  Compass,
  Mic,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCog,
} from "lucide-react";
import Link from "next/link";

import { Mascot, type MascotPose } from "@/components/brand/mascot";
import { ApplicationStepper } from "@/components/domain/application-stepper";
import { CriterionRow } from "@/components/domain/criterion-row";
import { EligibilityBanner } from "@/components/domain/eligibility-banner";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Progress } from "@/components/ui/progress";
import type { EligibilityRun } from "@/lib/api/client";
import { formatIndonesianDate } from "@/lib/api/fields";
import {
  banner,
  criteriaView,
  matchPercent,
  skillRows,
  skillScorePercent,
} from "@/lib/eligibility/view";
import { cn } from "@/lib/utils";

const STATUS_LABEL = {
  pass: "Terpenuhi",
  fail: "Belum terpenuhi",
  unknown: "Perlu dilengkapi",
  not_applicable: "Tidak disyaratkan",
} as const;

export type PostingMeta = {
  title?: string | null;
  company?: string | null;
  deadline?: string | null;
  extractionId?: string | null;
};

export function EligibilityLedger({
  run,
  postingId,
  posting,
  onRecheck,
  rechecking = false,
  justRechecked = false,
}: {
  run: EligibilityRun;
  postingId: string;
  posting?: PostingMeta | null;
  onRecheck?: () => void;
  rechecking?: boolean;
  justRechecked?: boolean;
}) {
  const summary = banner(run);
  const criteria = criteriaView(run, postingId);
  const skills = skillRows(run);

  const evaluatedCriteria = criteria.filter((item) => !item.isUnstated);
  const unstatedCriteria = criteria.filter((item) => item.isUnstated);

  const passCount = evaluatedCriteria.filter(
    (item) => item.status === "pass",
  ).length;
  const failCount = evaluatedCriteria.filter(
    (item) => item.status === "fail",
  ).length;
  const unknownCount = evaluatedCriteria.filter(
    (item) => item.status === "unknown",
  ).length;
  const hasProfileBlocker = evaluatedCriteria.some(
    (item) => item.isProfileBlocker,
  );

  const evaluatedTotal = evaluatedCriteria.length;
  const passPct = evaluatedTotal
    ? Math.round((passCount / evaluatedTotal) * 100)
    : 100;
  const skillPct = skillScorePercent(run.skill_score);

  const isEligible = run.overall === "layak";
  const mascotPose: MascotPose = isEligible
    ? "confident"
    : failCount > 0
      ? "determined"
      : "curious";
  const mascotAlt = isEligible
    ? "Maskot INTERNSYNC berkacamata mengacungkan jempol karena syarat terpenuhi"
    : failCount > 0
      ? "Maskot INTERNSYNC mengepalkan tangan menyemangati untuk melengkapi syarat"
      : "Maskot INTERNSYNC menelaah syarat yang perlu dicek ulang";

  const headline = posting?.title?.trim() || "Hasil cek kelayakan";
  const companyName = posting?.company?.trim() || null;
  const formattedDeadline = posting?.deadline
    ? formatIndonesianDate(posting.deadline)
    : null;

  const nextStepCopy = isEligible
    ? "Semua syarat wajib yang tercantum sudah aman. Lanjut ke peta persiapan untuk mengatur jadwal kirim sebelum tenggat."
    : hasProfileBlocker
      ? "Ada syarat utama (seperti semester, jurusan, atau IPK) yang belum cocok untuk periode ini. Kamu bisa mencari lowongan lain yang langsung pas dengan profilmu, atau tetap menyusun peta persiapan sebagai referensi."
      : failCount > 0
        ? "Masih ada berkas atau syarat yang perlu disiapkan. Peta persiapan akan menyusun langkah konkret agar kamu cepat siap melamar."
        : "Beberapa data profilmu masih kosong untuk dicek. Lengkapi profilmu atau lanjut susun peta persiapan.";

  const primaryCta = hasProfileBlocker
    ? {
        href: "/lowongan",
        label: "Cari lowongan yang cocok",
        Icon: Compass,
      }
    : {
        href: `/peta/${postingId}`,
        label: "Lihat peta persiapan",
        Icon: ChevronRight,
      };

  return (
    <section
      className="flex flex-col gap-5"
      data-testid="eligibility-ledger"
    >
      {/* Compact single-row top navigation + clickable 3-step stepper */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link
            href="/papan"
            className="inline-flex min-h-11 items-center gap-1 rounded-pill px-2 font-body text-sm font-medium text-ink-muted transition-colors hover:bg-white hover:text-navy sm:gap-1.5 sm:px-2.5"
          >
            <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
            <span>Papan</span>
          </Link>

          {onRecheck ? (
            <button
              type="button"
              onClick={onRecheck}
              disabled={rechecking}
              aria-label="Periksa ulang kelayakan"
              title="Periksa ulang kecocokan setelah mengubah profil"
              className="inline-flex size-11 shrink-0 items-center justify-center gap-1.5 rounded-pill border border-line bg-white font-body text-xs font-semibold text-navy transition-colors hover:border-line-strong hover:bg-cloud disabled:opacity-60 sm:w-auto sm:px-3.5"
            >
              <RefreshCw
                className={cn(
                  "size-3.5 shrink-0 text-action",
                  rechecking && "motion-safe:animate-spin",
                )}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">
                {rechecking
                  ? "Memeriksa…"
                  : justRechecked
                    ? "Baru diperiksa"
                    : "Periksa ulang"}
              </span>
            </button>
          ) : null}
        </div>

        <ApplicationStepper
          current="kelayakan"
          postingId={postingId}
          extractionId={posting?.extractionId}
        />
      </div>

      {/* Hero summary */}
      <header className="relative overflow-hidden rounded-[28px] bg-navy p-5 text-white shadow-card sm:rounded-[32px] sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-sky/12 blur-3xl"
        />
        <div className="relative grid gap-5 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="flex min-w-0 flex-col gap-2">
            <p className="inline-flex w-fit items-center gap-1.5 rounded-pill border border-white/15 bg-navy-2/80 px-3 py-1 font-mono text-xs tracking-wide text-sky">
              <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
              Hasil pencocokan profil dengan syarat lowongan
            </p>
            <h1 className="font-head text-2xl font-bold leading-tight tracking-tight break-words text-white sm:text-3xl">
              {headline}
            </h1>
            {companyName ? (
              <p className="font-body text-base font-medium text-cloud">
                {companyName}
              </p>
            ) : null}

            {formattedDeadline ? (
              <div className="mt-1 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-pill bg-sky px-3 py-1 font-body text-xs font-semibold text-navy">
                  <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
                  Tenggat {formattedDeadline}
                </span>
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-white/15 bg-navy-2/90 p-4 sm:min-w-72">
            <Mascot
              pose={mascotPose}
              alt={mascotAlt}
              size={88}
              priority
              data-testid="kelayakan-mascot"
              className="w-16 shrink-0 sm:w-20"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span
                  data-testid="eligibility-score-ratio"
                  className="font-head text-lg tabular-nums text-white"
                >
                  {evaluatedTotal > 0
                    ? `${passCount} / ${evaluatedTotal}`
                    : "Aman"}
                </span>
                <span className="font-mono text-xs tabular-nums text-sky">
                  {passPct}%
                </span>
              </div>
              <p className="font-body text-xs text-cloud">
                {evaluatedTotal > 0
                  ? "syarat yang diminta terpenuhi"
                  : "tidak ada syarat mutlak khusus"}
              </p>
              <div
                className="h-1.5 w-full overflow-hidden rounded-pill bg-navy"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-pill bg-sky transition-all duration-300"
                  style={{ width: `${passPct}%` }}
                />
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 pt-0.5 font-mono text-xs text-cloud">
                {failCount > 0 ? <span>{failCount} belum cocok</span> : null}
                {unknownCount > 0 ? (
                  <span>{unknownCount} profil belum diisi</span>
                ) : null}
                {unstatedCriteria.length > 0 ? (
                  <span>{unstatedCriteria.length} tidak disyaratkan</span>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </header>

      <EligibilityBanner
        tone={summary.tone}
        title={summary.title}
        description={summary.description}
      />

      {/* Mobile quick primary CTA so phone users don't scroll 3,500px to continue */}
      <div className="flex flex-col gap-2 lg:hidden">
        <Link
          href={primaryCta.href}
          prefetch={false}
          className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
        >
          {primaryCta.label}
          <primaryCta.Icon className="size-4" aria-hidden="true" />
        </Link>
        {hasProfileBlocker ? (
          <Link
            href={`/peta/${postingId}`}
            prefetch={false}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-pill border border-line bg-white px-5 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
          >
            Tetap lihat peta persiapan
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
            <div className="mb-3 flex flex-col gap-2 border-b border-line pb-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-head text-base font-bold text-navy">
                  Rincian syarat wajib
                </h2>
                <p className="font-body text-sm font-medium text-ink-muted">
                  {evaluatedTotal > 0
                    ? `${passCount} dari ${evaluatedTotal} syarat terpenuhi`
                    : "Tidak ada syarat mutlak khusus"}
                </p>
              </div>
              <Progress
                value={passPct}
                aria-label="Syarat terpenuhi"
              />
            </div>

            {evaluatedCriteria.map((item) => (
              <div key={item.key} data-status={item.status}>
                <CriterionRow
                  tone={item.tone}
                  title={item.title}
                  statusLabel={STATUS_LABEL[item.status]}
                  reason={item.reason}
                  requirement={item.requirement || undefined}
                  profileValue={item.profileValue || undefined}
                  action={item.action ?? undefined}
                />
              </div>
            ))}

            {unstatedCriteria.length > 0 ? (
              <div className="mt-2 border-t border-dashed border-line pt-2">
                {unstatedCriteria.map((item) => (
                  <div key={item.key} data-status={item.status}>
                    <CriterionRow
                      tone="neutral"
                      title={item.title}
                      statusLabel="Tidak disyaratkan"
                      reason={item.reason}
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* Human-friendly explanation accordion (no engine version codes or horizontal scroll on mobile) */}
          <div className="rounded-[24px] border border-line bg-white px-5 py-1 shadow-card sm:px-6">
            <Accordion type="single" collapsible>
              <AccordionItem value="how" className="border-b-0">
                <AccordionTrigger>Bagaimana ini dihitung?</AccordionTrigger>
                <AccordionContent>
                  <div className="flex flex-col gap-4 pt-1">
                    <p className="max-w-prose font-body text-sm text-ink-muted">
                      Setiap syarat wajib dibandingkan langsung dengan profilmu.
                      Syarat yang tidak disebut lowongan tidak mengurangi
                      penilaianmu. Skor keterampilan di bawah hanya penunjuk
                      kedekatan, bukan penentu lolos mutlak.
                    </p>

                    <div className="flex flex-col gap-2">
                      <p className="font-mono text-xs uppercase tracking-wide text-ink-muted">
                        Ringkasan syarat yang dibaca
                      </p>
                      <ul className="flex flex-col gap-1.5">
                        {criteria.map((item) => (
                          <li
                            key={item.key}
                            className="font-body text-sm text-ink"
                          >
                            <span className="font-semibold">{item.title}</span>
                            {": "}
                            {item.isUnstated
                              ? "Tidak disyaratkan"
                              : STATUS_LABEL[item.status]}
                            {item.requirement ? ` · ${item.requirement}` : ""}
                            {item.profileValue
                              ? ` · profilmu ${item.profileValue}`
                              : ""}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {skills.length > 0 ? (
                      <div className="flex flex-col gap-2.5">
                        <p className="font-mono text-xs uppercase tracking-wide text-ink-muted">
                          Skor keterampilan · {skillPct}%
                        </p>

                        {/* Mobile stacked mini-cards (0 horizontal overflow on 390px) */}
                        <ul className="flex flex-col gap-2 sm:hidden">
                          {skills.map((item) => (
                            <li
                              key={item.skill}
                              className="flex flex-col gap-1.5 rounded-xl border border-line bg-cloud/35 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-body text-sm font-semibold text-navy">
                                  {item.skill}
                                </span>
                                <span className="font-mono text-xs font-semibold tabular-nums text-navy">
                                  {matchPercent(item.match)}%
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                                <span className="rounded-pill bg-white px-2.5 py-0.5 font-medium text-navy">
                                  {item.priorityLabel}
                                </span>
                                <span>{item.viaLabel || item.via}</span>
                              </div>
                            </li>
                          ))}
                        </ul>

                        {/* Desktop clean table */}
                        <div className="hidden sm:block">
                          <table className="w-full border-collapse font-body text-sm">
                            <caption className="sr-only">
                              Prioritas dan kecocokan tiap keterampilan
                            </caption>
                            <thead>
                              <tr className="text-left text-ink-muted">
                                <th
                                  scope="col"
                                  className="py-1.5 pr-3 font-medium"
                                >
                                  Yang diminta
                                </th>
                                <th
                                  scope="col"
                                  className="py-1.5 pr-3 font-medium"
                                >
                                  Prioritas
                                </th>
                                <th
                                  scope="col"
                                  className="py-1.5 pr-3 font-medium"
                                >
                                  Kecocokan
                                </th>
                                <th scope="col" className="py-1.5 font-medium">
                                  Keterangan
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {skills.map((item) => (
                                <tr
                                  key={item.skill}
                                  className="border-t border-line"
                                >
                                  <td className="py-2 pr-3 font-medium text-ink">
                                    {item.skill}
                                  </td>
                                  <td className="py-2 pr-3 text-xs font-medium text-navy">
                                    {item.priorityLabel}
                                  </td>
                                  <td className="py-2 pr-3 font-mono tabular-nums text-ink-muted">
                                    {matchPercent(item.match)}%
                                  </td>
                                  <td className="py-2 text-ink-muted">
                                    {item.viaLabel || item.via}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <p className="font-body text-xs text-ink-muted">
                          Skill utama memiliki porsi lebih besar dibanding skill
                          pendukung dalam perhitungan persentase ini.
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1">
                        <p className="font-mono text-xs uppercase tracking-wide text-ink-muted">
                          Skor keterampilan · Tidak disebutkan di lowongan
                        </p>
                        <p className="font-body text-sm text-ink-muted">
                          Lowongan ini tidak menyebut keterampilan khusus.
                        </p>
                      </div>
                    )}
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-8">
          <div
            data-testid="skill-readiness-card"
            className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-5 shadow-card"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles
                  className="size-4 shrink-0 text-blue"
                  aria-hidden="true"
                />
                <h2 className="font-head text-base font-bold text-navy">
                  Kecocokan keterampilan
                </h2>
              </div>
              {skills.length > 0 ? (
                <span className="font-head text-xl tabular-nums text-navy">
                  {skillPct}%
                </span>
              ) : (
                <span className="shrink-0 rounded-pill border border-line bg-cloud px-2.5 py-1 font-mono text-xs font-semibold text-ink-muted">
                  Tidak disebutkan
                </span>
              )}
            </div>

            {skills.length > 0 ? (
              <>
                <Progress
                  value={skillPct}
                  aria-label="Skor kecocokan keterampilan"
                />
                <p className="font-body text-xs leading-relaxed text-ink-muted">
                  Indikator kedekatan saja, bukan penentu kelayakan mutlak.
                </p>
                <ul className="flex flex-col gap-2 pt-1">
                  {skills.map((item) => {
                    const pct = matchPercent(item.match);
                    return (
                      <li
                        key={item.skill}
                        className="flex items-center justify-between gap-2 rounded-xl border border-line bg-cloud/50 px-3 py-2"
                      >
                        <span className="min-w-0 truncate font-body text-sm font-medium text-navy">
                          {item.skill}
                        </span>
                        <span
                          className={cn(
                            "shrink-0 rounded-pill px-2.5 py-0.5 font-mono text-xs font-semibold",
                            pct >= 80
                              ? "bg-ok-bg text-ok"
                              : pct > 0
                                ? "bg-warn-bg text-warn"
                                : "bg-white text-ink-muted",
                          )}
                        >
                          {pct > 0 ? `Cocok ${pct}%` : "Belum ada"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {skills.some((item) => item.match === 0) ? (
                  <Link
                    href="/akun#edit-profil"
                    className="inline-flex min-h-11 items-center justify-between rounded-xl border border-line bg-cloud/40 px-3.5 font-body text-xs font-semibold text-action transition-colors hover:border-action/40 hover:bg-cloud"
                  >
                    Sudah punya skill ini? Tambahkan di profil
                    <ChevronRight
                      className="size-4 shrink-0"
                      aria-hidden="true"
                    />
                  </Link>
                ) : null}
              </>
            ) : (
              <p className="font-body text-sm leading-relaxed text-ink-muted">
                Belum ada daftar keterampilan khusus di lowongan ini. Fokus pada
                syarat wajib dan dokumen di sebelah kiri.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-5 shadow-card">
            <h2 className="font-head text-base font-bold text-navy">
              Langkah berikutnya
            </h2>
            <p className="font-body text-sm leading-relaxed text-ink-muted">
              {nextStepCopy}
            </p>

            <div className="flex flex-col gap-2 pt-1">
              <Link
                href={primaryCta.href}
                prefetch={false}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-pill bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
              >
                {primaryCta.label}
                <primaryCta.Icon className="size-4" aria-hidden="true" />
              </Link>
              {hasProfileBlocker ? (
                <Link
                  href={`/peta/${postingId}`}
                  prefetch={false}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-pill border border-line bg-white px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
                >
                  Tetap lihat peta persiapan
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Link>
              ) : null}
              <Link
                href={`/latihan?posting=${postingId}`}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-pill border border-line bg-white px-4 font-body text-sm font-semibold text-navy transition-colors hover:border-action hover:text-action"
              >
                <Mic className="size-4 text-action" aria-hidden="true" />
                Latihan wawancara untuk posisi ini
              </Link>
              <Link
                href="/akun#edit-profil"
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-pill border border-line bg-white px-4 font-body text-sm font-semibold text-navy transition-colors hover:bg-cloud"
              >
                <UserCog className="size-4" aria-hidden="true" />
                Perbarui profilku
              </Link>
            </div>

            <p className="border-t border-line pt-3 font-body text-xs leading-relaxed text-ink-muted">
              Hasil ini alat bantu. Aturan resmi perusahaan dan kampusmu tetap
              yang berlaku.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
