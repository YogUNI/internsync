import {
  ArrowRight,
  Calendar,
  FileSearch,
  LayoutGrid,
  UserCheck,
  UserPlus,
} from "lucide-react";
import Link from "next/link";

import { Mascot } from "@/components/brand/mascot";
import { Button } from "@/components/ui/button";
import { formatIndonesianDate } from "@/lib/api/fields";
import { statusLabel } from "@/lib/applications/status";

export type RecentApplication = {
  id: string;
  postingId: string;
  title: string;
  company: string | null;
  status: string;
  deadline: string | null;
};

export type ProfileSummary = {
  programName: string | null;
  semester: number | null;
  finalYear?: boolean;
  gpa?: number | null;
  skillsCount: number;
  documentsCount: number;
  experiencesCount?: number;
};

export function computeProfileCompletionPct(
  profile: ProfileSummary | null,
): number {
  if (!profile) return 0;
  let score = 0;
  if (profile.programName) score += 20;
  if (profile.semester) score += 15;
  if (typeof profile.gpa === "number" && !Number.isNaN(profile.gpa)) score += 15;
  if (profile.skillsCount > 0) score += 20;
  if (profile.documentsCount > 0) score += 15;
  if (profile.experiencesCount && profile.experiencesCount > 0) score += 15;
  return score;
}

export function BerandaSummary({
  email,
  profile,
  recent,
  activeCount,
}: {
  email: string | null;
  profile: ProfileSummary | null;
  recent: RecentApplication[];
  activeCount: number;
}) {
  if (!email) {
    return (
      <div className="flex flex-col items-start justify-between gap-4 rounded-[20px] border border-line bg-white p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <Mascot
            pose="kind"
            alt="Maskot INTERNSYNC menjaga lamaran dan profil akunmu"
            size={68}
            className="w-14 shrink-0"
          />
          <div>
            <h2 className="font-head text-base font-bold text-navy">
              Simpan progres dan pantau tenggatmu
            </h2>
            <p className="mt-1 max-w-xl font-body text-xs leading-relaxed text-ink-muted">
              Kamu sedang dalam mode tamu. Kamu tetap bisa membedah lowongan
              gratis, atau masuk dengan akun mahasiswa untuk menyimpan papan
              lamaran dan mengaktifkan pengingat tenggat.
            </p>
          </div>
        </div>
        <Button asChild variant="primary" className="shrink-0">
          <Link href="/masuk">
            Masuk untuk menyimpan
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    );
  }

  const hasProfile = Boolean(
    profile &&
      (profile.programName ||
        profile.semester ||
        profile.skillsCount > 0 ||
        profile.documentsCount > 0),
  );

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.25fr_0.75fr]">
      <section
        aria-label="Lamaran terakhir"
        className="flex flex-col gap-3 rounded-[20px] border border-line bg-white p-5 sm:p-6"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <LayoutGrid
              className="size-4 shrink-0 text-action"
              aria-hidden="true"
            />
            <h2 className="font-head text-base font-bold text-navy">
              Lamaran terakhir
            </h2>
          </div>
          <Link
            href="/papan"
            className="inline-flex min-h-11 items-center gap-1 rounded-pill px-3 font-body text-xs font-semibold text-action transition-colors hover:bg-cloud"
          >
            Buka papan ({activeCount})
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        {recent.length === 0 ? (
          <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-dashed border-line-strong bg-cloud/35 p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <Mascot
                pose="curious"
                alt="Maskot INTERNSYNC menunggu lamaran pertama"
                size={56}
                className="w-12 shrink-0"
              />
              <p className="font-body text-xs leading-relaxed text-ink-muted">
                Belum ada lamaran tersimpan. Mulai dengan membedah satu
                lowongan magang untuk menyusun peta persiapanmu.
              </p>
            </div>
            <Link
              href="/bedah"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-pill bg-action px-4 font-body text-xs font-semibold text-white transition-colors hover:bg-action-hover"
            >
              <FileSearch className="size-3.5" aria-hidden="true" />
              Bedah lowongan
            </Link>
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {recent.map((item) => (
              <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                <Link
                  href={`/peta/${item.postingId}`}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-cloud/55"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-head text-sm font-semibold text-navy">
                      {item.title}
                    </p>
                    <p className="truncate font-body text-xs text-ink-muted">
                      {item.company ?? "Organisasi tidak disebutkan"}
                      {item.deadline
                        ? ` · ${formatIndonesianDate(item.deadline)}`
                        : ""}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-pill bg-cloud px-2.5 py-1 font-body text-xs font-semibold text-navy">
                    {statusLabel(item.status)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-label="Ringkasan profil kelayakan"
        className="flex flex-col gap-3 rounded-[20px] border border-line bg-white p-5 sm:p-6"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {hasProfile ? (
              <UserCheck
                className="size-4 shrink-0 text-ok"
                aria-hidden="true"
              />
            ) : (
              <UserPlus
                className="size-4 shrink-0 text-warn"
                aria-hidden="true"
              />
            )}
            <h2 className="font-head text-base font-bold text-navy">
              Profil kelayakan
            </h2>
          </div>
          <Link
            href={hasProfile ? "/akun#edit-profil" : "/mulai"}
            className="inline-flex min-h-11 items-center rounded-pill px-3 font-body text-xs font-semibold text-action transition-colors hover:bg-cloud"
          >
            {hasProfile ? "Ubah profil" : "Lengkapi"}
          </Link>
        </div>

        {hasProfile && profile ? (
          <div className="flex flex-wrap gap-2">
            {profile.programName ? (
              <span className="rounded-pill border border-line bg-cloud px-3 py-1 font-body text-xs font-medium text-navy">
                {profile.programName}
              </span>
            ) : null}
            {profile.semester ? (
              <span className="inline-flex items-center gap-1 rounded-pill border border-line bg-white px-3 py-1 font-mono text-xs text-ink-muted">
                <Calendar className="size-3" aria-hidden="true" />
                Semester {profile.semester}
              </span>
            ) : null}
            {profile.finalYear ? (
              <span className="rounded-pill border border-line bg-white px-3 py-1 font-mono text-xs text-ink-muted">
                Tingkat akhir
              </span>
            ) : null}
            {typeof profile.gpa === "number" && !Number.isNaN(profile.gpa) ? (
              <span className="rounded-pill border border-line bg-white px-3 py-1 font-mono text-xs text-ink-muted">
                IPK {profile.gpa.toFixed(2).replace(".", ",")}
              </span>
            ) : null}
            <span className="rounded-pill border border-line bg-white px-3 py-1 font-mono text-xs text-ink-muted">
              {profile.skillsCount} keterampilan
            </span>
            <span className="rounded-pill border border-line bg-white px-3 py-1 font-mono text-xs text-ink-muted">
              {profile.documentsCount} dokumen
            </span>
            {profile.experiencesCount && profile.experiencesCount > 0 ? (
              <span className="rounded-pill border border-line bg-white px-3 py-1 font-mono text-xs text-ink-muted">
                {profile.experiencesCount} pengalaman
              </span>
            ) : null}
          </div>
        ) : (
          <p className="font-body text-xs leading-relaxed text-ink-muted">
            Profilmu masih kosong. Isi program studi, semester, keterampilan,
            dan dokumen agar pemeriksaan kelayakan berjalan tepat.
          </p>
        )}
      </section>
    </div>
  );
}
