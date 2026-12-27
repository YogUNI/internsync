import {
  ArrowRight,
  Calendar,
  LayoutGrid,
  UserCheck,
  UserPlus,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";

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
  skillsCount: number;
  documentsCount: number;
  experiencesCount?: number;
};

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
      <aside className="flex flex-col gap-4">
        <div className="flex flex-col items-start gap-4 rounded-lg border border-line bg-white p-5 shadow-card">
          <div className="flex items-center gap-3">
            <Image
              src="/images/mascot/owl-vault.jpg"
              alt="Maskot menjaga lamaran dan profil akunmu"
              width={64}
              height={64}
              className="size-16 shrink-0 rounded-md border border-line object-cover"
            />
            <div>
              <h2 className="font-head text-base text-navy">
                Simpan & pantau lamaranmu
              </h2>
              <p className="mt-1 font-body text-xs leading-relaxed text-ink-muted">
                Kamu sedang mode tamu. Kamu tetap bisa membedah lowongan di
                samping; masuk kalau mau menyimpan hasil ke papan dan menyalakan
                pengingat tenggat.
              </p>
            </div>
          </div>
          <Link
            href="/masuk"
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-sm bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
          >
            Masuk untuk menyimpan
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </aside>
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
    <aside className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-lg border border-line bg-white p-5 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <LayoutGrid
              className="size-4 shrink-0 text-action"
              aria-hidden="true"
            />
            <h2 className="font-head text-base text-navy">Lamaran terakhir</h2>
          </div>
          <Link
            href="/papan"
            className="inline-flex min-h-11 items-center gap-1 rounded-sm px-2 font-body text-xs font-semibold text-action hover:bg-cloud"
          >
            Buka papan ({activeCount})
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        {recent.length === 0 ? (
          <div className="flex items-center gap-3 rounded-md border border-dashed border-line-strong bg-cloud/40 p-4">
            <Image
              src="/images/mascot/owl-think.jpg"
              alt="Maskot menunggu lamaran pertama"
              width={56}
              height={56}
              className="size-14 shrink-0 rounded-sm border border-line object-cover"
            />
            <p className="font-body text-xs leading-relaxed text-ink-muted">
              Belum ada lamaran tersimpan. Tempel satu lowongan di kotak
              sebelah kiri lalu konfirmasi untuk mulai memantau.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {recent.map((item) => (
              <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                <Link
                  href={`/peta/${item.postingId}`}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-sm px-1.5 py-1 transition-colors hover:bg-cloud/60"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-head text-sm text-navy">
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
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-line bg-white p-5 shadow-card">
        <div className="flex items-start justify-between gap-2">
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
            <h2 className="font-head text-base text-navy">Profil kelayakan</h2>
          </div>
          <Link
            href={hasProfile ? "/akun" : "/mulai"}
            className="inline-flex min-h-11 items-center rounded-sm px-2 font-body text-xs font-semibold text-action hover:bg-cloud"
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
      </div>
    </aside>
  );
}
