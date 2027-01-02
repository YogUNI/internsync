"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Briefcase,
  Calendar,
  Compass,
  ExternalLink,
  FileSearch,
  Globe,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCog,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { ErrorState } from "@/components/domain/error-state";
import { triggerRouteTransition } from "@/components/layout/route-transition-loader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatIndonesianDate } from "@/lib/api/fields";
import {
  fetchOpportunities,
  type OpportunityItem,
} from "@/lib/api/opportunities";
import { problemMessage } from "@/lib/api/problem";
import { useAccessToken } from "@/lib/auth/use-access-token";
import {
  DOMAIN_OPTIONS,
  SOURCE_TYPE_OPTIONS,
  WORK_MODE_OPTIONS,
  domainLabel,
  matchBadgeMeta,
  safeOpportunityUrl,
  saveBedahPrefill,
  sourceTypeLabel,
  workModeLabel,
} from "@/lib/opportunities/format";
import { cn } from "@/lib/utils";

function OpportunityCard({
  item,
  onBedah,
}: {
  item: OpportunityItem;
  onBedah: (opp: OpportunityItem) => void;
}) {
  const safeUrl = safeOpportunityUrl(item.source_url);
  const badge = item.match ? matchBadgeMeta(item.match) : null;
  const matchedSet = new Set(
    (item.match?.matched_skills ?? []).map((s) => s.trim().toLowerCase()),
  );
  const skills = (item.skills ?? []).slice(0, 5);

  return (
    <article
      data-testid="opportunity-card"
      className="flex flex-col justify-between gap-4 rounded-[20px] border border-line bg-white p-5 transition-colors hover:border-line-strong"
    >
      <div className="flex flex-col gap-3">
        {/* Top metadata: company + platform + match badge */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-medium text-action">
                {domainLabel(item.domain)}
              </span>
              <span className="text-ink-muted" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-xs text-ink-muted">
                {item.source_platform}
              </span>
              {item.source_type !== "curated" ? (
                <span className="rounded-pill border border-line bg-cloud/60 px-2 py-0.5 font-mono text-xs text-ink-muted">
                  {sourceTypeLabel(item.source_type)}
                </span>
              ) : null}
            </div>
            <h2 className="mt-1 font-head text-base font-bold text-navy">
              {item.title}
            </h2>
            <p className="font-body text-sm font-medium text-ink-muted">
              {item.company}
            </p>
          </div>

          {badge ? (
            <span
              data-testid="opportunity-match-badge"
              className={cn(
                "shrink-0 rounded-pill px-3 py-1 font-mono text-xs font-semibold",
                badge.className,
              )}
            >
              {badge.label}
            </span>
          ) : null}
        </div>

        {/* Location, work mode, semester/IPK, deadline */}
        <div className="flex flex-wrap gap-x-3 gap-y-1.5 font-body text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5 shrink-0 text-action" aria-hidden="true" />
            {item.location}
          </span>
          <span className="inline-flex items-center gap-1">
            <Briefcase className="size-3.5 shrink-0 text-action" aria-hidden="true" />
            {workModeLabel(item.work_mode)}
          </span>
          {typeof item.min_semester === "number" ? (
            <span className="font-mono text-navy">Min. sem {item.min_semester}</span>
          ) : null}
          {typeof item.min_gpa === "number" ? (
            <span className="font-mono text-navy">
              IPK ≥ {item.min_gpa.toFixed(2).replace(".", ",")}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1">
            <Calendar className="size-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
            {item.deadline ? formatIndonesianDate(item.deadline) : "Dibuka berkala"}
          </span>
        </div>

        {/* Explainable match reasons */}
        {item.match && item.match.reasons && item.match.reasons.length > 0 ? (
          <p className="rounded-xl bg-cloud/55 px-3 py-2 font-body text-xs text-navy">
            {item.match.reasons.join(" · ")}
          </p>
        ) : null}

        {/* Concise description */}
        <p className="line-clamp-2 font-body text-xs leading-relaxed text-ink-muted">
          {item.description}
        </p>

        {/* Skills chips */}
        {skills.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {skills.map((skill) => {
              const matched = matchedSet.has(skill.trim().toLowerCase());
              return (
                <span
                  key={skill}
                  className={cn(
                    "rounded-pill border px-2.5 py-0.5 font-mono text-xs",
                    matched
                      ? "border-ok/30 bg-ok-bg text-ok"
                      : "border-line bg-white text-ink-muted",
                  )}
                >
                  {skill}
                </span>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
        <Button
          type="button"
          variant="primary"
          onClick={() => onBedah(item)}
          className="min-h-11 rounded-pill px-4 text-xs"
        >
          <FileSearch className="size-3.5" aria-hidden="true" />
          Bedah &amp; Cek Kelayakan
        </Button>

        {safeUrl ? (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-pill border border-line bg-white px-4 font-body text-xs font-semibold text-navy transition-colors hover:border-line-strong hover:bg-cloud"
          >
            Buka sumber
            <ExternalLink className="size-3.5 text-ink-muted" aria-hidden="true" />
          </a>
        ) : null}
      </div>
    </article>
  );
}

export function LowonganClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { token, ready } = useAccessToken();

  const initialQ = searchParams.get("q") ?? "";
  const initialDomain = searchParams.get("domain") ?? "all";
  const initialMode = searchParams.get("work_mode") ?? "all";
  const initialSource = searchParams.get("source_type") ?? "all";

  const [inputQuery, setInputQuery] = useState(initialQ);
  const [appliedQuery, setAppliedQuery] = useState(initialQ);
  const [domain, setDomain] = useState(initialDomain);
  const [workMode, setWorkMode] = useState(initialMode);
  const [sourceType, setSourceType] = useState(initialSource);

  // Sync active filters to URL so browser Back restores state (B-18)
  useEffect(() => {
    const next = new URLSearchParams();
    if (appliedQuery) next.set("q", appliedQuery);
    if (domain !== "all") next.set("domain", domain);
    if (workMode !== "all") next.set("work_mode", workMode);
    if (sourceType !== "all") next.set("source_type", sourceType);
    const nextStr = next.toString();
    if (nextStr !== searchParams.toString()) {
      router.replace(nextStr ? `/lowongan?${nextStr}` : "/lowongan", {
        scroll: false,
      });
    }
  }, [appliedQuery, domain, router, searchParams, sourceType, workMode]);

  const query = useQuery({
    queryKey: [
      "opportunities",
      appliedQuery,
      domain,
      workMode,
      sourceType,
      Boolean(token),
    ],
    queryFn: ({ signal }) =>
      fetchOpportunities(
        {
          q: appliedQuery,
          domain,
          work_mode: workMode,
          source_type: sourceType,
          include_live: true,
          limit: 36,
        },
        token,
        signal,
      ),
    enabled: ready,
    staleTime: 60_000,
    retry: 1,
  });

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    setAppliedQuery(inputQuery.trim());
  }

  function handleResetFilters() {
    setInputQuery("");
    setAppliedQuery("");
    setDomain("all");
    setWorkMode("all");
    setSourceType("all");
  }

  function handleBedahOpportunity(item: OpportunityItem) {
    saveBedahPrefill(item);
    triggerRouteTransition();
    router.push("/bedah");
  }

  const hasActiveFilters =
    Boolean(appliedQuery) ||
    domain !== "all" ||
    workMode !== "all" ||
    sourceType !== "all";

  const items = query.data?.items ?? [];
  const radarLinks = query.data?.radar_links ?? [];

  return (
    <section className="flex flex-col gap-6 pb-16">
      {/* Studio Deep Navy Search Header */}
      <header className="rounded-[24px] bg-navy p-6 text-white sm:p-7">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <h1 className="font-head text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Eksplor Magang Indonesia
            </h1>
            <p className="max-w-2xl font-body text-sm leading-relaxed text-cloud/85">
              Jelajahi katalog program magang resmi lintas jurusan dan komunitas.
              Jika kamu masuk, daftar langsung diurutkan sesuai profilmu tanpa
              mengirim data pribadimu ke pihak luar.
            </p>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            role="search"
            aria-label="Cari lowongan magang"
            className="flex flex-col gap-2.5 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                placeholder="Cari posisi, jurusan, perusahaan, atau skill (mis. UI/UX, Marketing, Remote)..."
                aria-label="Kata kunci pencarian lowongan magang"
                className="min-h-12 w-full rounded-pill border border-white/15 bg-white pr-11 pl-11 font-body text-sm text-navy placeholder:text-ink-muted focus:border-sky focus:outline-none"
              />
              {inputQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setInputQuery("");
                    setAppliedQuery("");
                  }}
                  aria-label="Hapus kata kunci pencarian"
                  className="absolute top-1/2 right-1.5 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-pill text-ink-muted hover:bg-cloud hover:text-navy"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <Button
              type="submit"
              variant="primary"
              className="min-h-12 shrink-0 rounded-pill bg-sky px-6 font-semibold text-navy hover:bg-cloud"
            >
              Cari lowongan
            </Button>
          </form>
        </div>
      </header>

      {/* Filter Controls */}
      <div className="flex flex-col gap-3 rounded-[20px] border border-line bg-white p-4 sm:p-5">
        <div
          role="group"
          aria-label="Filter bidang magang"
          className="flex flex-wrap gap-1.5"
        >
          {DOMAIN_OPTIONS.map((opt) => {
            const active = domain === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => setDomain(opt.value)}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-pill border px-3.5 font-body text-xs font-semibold transition-colors",
                  active
                    ? "border-navy bg-navy text-white"
                    : "border-line bg-white text-ink-muted hover:border-line-strong hover:text-navy",
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 font-body text-xs font-medium text-ink-muted">
              <span>Mode kerja</span>
              <select
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value)}
                aria-label="Filter mode kerja"
                className="min-h-11 rounded-xl border border-line bg-white px-3 font-body text-xs font-semibold text-navy focus:border-action focus:outline-none"
              >
                {WORK_MODE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 font-body text-xs font-medium text-ink-muted">
              <span>Sumber</span>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value)}
                aria-label="Filter sumber lowongan"
                className="min-h-11 rounded-xl border border-line bg-white px-3 font-body text-xs font-semibold text-navy focus:border-action focus:outline-none"
              >
                {SOURCE_TYPE_OPTIONS.map((opt) => {
                  const cseDisabled =
                    opt.value === "google_cse" &&
                    query.data !== undefined &&
                    !query.data.google_cse_active;
                  return (
                    <option
                      key={opt.value}
                      value={opt.value}
                      disabled={cseDisabled}
                    >
                      {cseDisabled
                        ? `${opt.label} (belum aktif)`
                        : opt.label}
                    </option>
                  );
                })}
              </select>
            </label>

            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3 font-body text-xs font-semibold text-action hover:bg-cloud"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Reset filter
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-2 font-body text-xs text-ink-muted">
            <ShieldCheck className="size-4 shrink-0 text-action" aria-hidden="true" />
            {query.data?.profile_applied ? (
              <span className="font-medium text-navy">
                Diurutkan otomatis sesuai profilmu
              </span>
            ) : token ? (
              <Link
                href="/akun#edit-profil"
                className="inline-flex items-center gap-1 font-semibold text-action underline"
              >
                <UserCog className="size-3.5" aria-hidden="true" />
                Lengkapi profil untuk skor kecocokan
              </Link>
            ) : (
              <Link
                href="/masuk?next=%2Flowongan"
                className="font-semibold text-action underline"
              >
                Masuk agar otomatis dicocokkan profil
              </Link>
            )}
          </div>
        </div>

        {sourceType === "google_cse" ? (
          <p
            role="status"
            className="rounded-xl border border-line bg-cloud/55 px-3.5 py-2 font-body text-xs text-navy"
          >
            {query.data && !query.data.google_cse_active
              ? "Pencarian langsung belum diaktifkan di server ini. Gunakan Katalog resmi, Komunitas, atau Radar Pencarian Langsung di bawah."
              : !appliedQuery
                ? "Ketik kata kunci pencarian lalu tekan Cari lowongan untuk memakai sumber Pencarian langsung."
                : `Menampilkan hasil Pencarian langsung untuk "${appliedQuery}".`}
          </p>
        ) : null}
      </div>

      {/* Results Area */}
      {!ready || query.isLoading ? (
        <div
          className="grid gap-4 md:grid-cols-2"
          aria-busy="true"
          aria-label="Memuat daftar peluang magang"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-60 w-full rounded-[20px]" />
          ))}
        </div>
      ) : query.error ? (
        <ErrorState
          title="Gagal memuat daftar lowongan"
          description={problemMessage(query.error)}
          action={
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="primary"
                onClick={() => query.refetch()}
              >
                Coba lagi
              </Button>
              <Button asChild variant="outline">
                <Link href="/bedah">Tempel loker manual di Bedah</Link>
              </Button>
            </div>
          }
        />
      ) : items.length === 0 ? (
        <div
          data-testid="lowongan-empty-state"
          className="flex flex-col items-start gap-4 rounded-[20px] border border-dashed border-line-strong bg-white p-6 sm:p-8"
        >
          <div className="flex flex-col gap-1.5">
            <h2 className="font-head text-lg font-bold text-navy">
              Belum ada lowongan yang cocok dengan filter ini
            </h2>
            <p className="max-w-xl font-body text-sm leading-relaxed text-ink-muted">
              Coba perluas kata kunci atau ganti filter bidang/mode kerja. Kamu
              juga bisa membuka pencarian langsung lewat Radar Sosmed di bawah
              atau menempel info loker dari luar di Bedah Lowongan.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="primary"
                onClick={handleResetFilters}
                className="rounded-pill"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Tampilkan semua lowongan
              </Button>
            ) : null}
            <Button asChild variant="outline" className="rounded-pill">
              <Link href="/bedah">
                <FileSearch className="size-4" aria-hidden="true" />
                Tempel teks/link di Bedah
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              data-testid="lowongan-count"
              className="font-body text-xs font-medium text-ink-muted"
            >
              Menampilkan{" "}
              <span className="font-mono font-semibold text-navy">
                {items.length}
              </span>{" "}
              dari{" "}
              <span className="font-mono font-semibold text-navy">
                {query.data?.total ?? items.length}
              </span>{" "}
              peluang magang
              {appliedQuery ? ` untuk "${appliedQuery}"` : ""}
            </p>
            <Link
              href="/bedah"
              className="font-body text-xs font-semibold text-action hover:underline"
            >
              Punya info loker lain? Bedah di sini →
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {items.map((item) => (
              <OpportunityCard
                key={item.id}
                item={item}
                onBedah={handleBedahOpportunity}
              />
            ))}
          </div>
        </div>
      )}

      {/* Smart Keyword Radar Links (Legal 1-Click Search Channels) */}
      {radarLinks.length > 0 ? (
        <section
          aria-label="Radar kata kunci media sosial dan portal magang"
          data-testid="smart-radar-panel"
          className="flex flex-col gap-4 rounded-[22px] border border-line bg-cloud/45 p-5 sm:p-6"
        >
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Compass className="size-4 shrink-0 text-action" aria-hidden="true" />
              <h2 className="font-head text-base font-bold text-navy">
                Radar Pencarian Langsung (Portal &amp; Media Sosial)
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 font-body text-xs text-ink-muted">
              <Globe className="size-3.5 shrink-0" aria-hidden="true" />
              Membuka pencarian publik di tab baru tanpa data pribadimu
            </span>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {radarLinks.map((link) => (
              <a
                key={link.platform}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 items-center justify-between gap-2 rounded-xl border border-line bg-white px-4 py-2.5 transition-colors hover:border-action/50 hover:bg-cloud/40"
              >
                <div className="min-w-0">
                  <p className="truncate font-head text-xs font-bold text-navy">
                    {link.label}
                  </p>
                  <p className="truncate font-mono text-xs text-ink-muted">
                    {link.query}
                  </p>
                </div>
                <ExternalLink
                  className="size-4 shrink-0 text-action"
                  aria-hidden="true"
                />
              </a>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}
