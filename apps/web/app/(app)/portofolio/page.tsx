import { Suspense } from "react";
import { connection } from "next/server";

import { Skeleton } from "@/components/ui/skeleton";
import {
  buildPortfolioFromProfile,
  parsePortfolioRow,
  type PortfolioProfileSource,
} from "@/lib/portfolio";
import { parseExperiences } from "@/lib/profile/schema";
import { createClient } from "@/lib/supabase/server";

import { PortfolioStudioClient } from "./_components/portfolio-studio-client";

async function PortfolioStudioLoader() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let profileSource: PortfolioProfileSource | null = null;
  let hasExistingRecord = false;
  let initialDraft = buildPortfolioFromProfile({
    profile: null,
    userMeta: {
      displayName: null,
      email: null,
    },
  });

  const userDisplayName =
    typeof user?.user_metadata?.full_name === "string" &&
    user.user_metadata.full_name.trim()
      ? user.user_metadata.full_name.trim()
      : null;

  if (user) {
    const [profileRes, portfolioRes] = await Promise.all([
      supabase
        .from("profiles")
        .select(
          "display_name, university_name, program_name, semester, final_year, gpa, interests, skills, experiences",
        )
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("portfolios")
        .select(
          "slug, template_id, accent_theme, is_published, display_name, headline, bio, location, availability_label, avatar_data_url, education, skills, experiences, projects, public_contacts, privacy_flags, layout_config, custom_blocks",
        )
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    if (profileRes.data) {
      profileSource = {
        display_name: profileRes.data.display_name ?? userDisplayName,
        university_name: profileRes.data.university_name ?? null,
        program_name: profileRes.data.program_name ?? null,
        semester: profileRes.data.semester ?? null,
        final_year: Boolean(profileRes.data.final_year),
        gpa:
          typeof profileRes.data.gpa === "number"
            ? profileRes.data.gpa
            : profileRes.data.gpa !== null && profileRes.data.gpa !== undefined
              ? Number(profileRes.data.gpa)
              : null,
        interests: profileRes.data.interests ?? [],
        skills: profileRes.data.skills ?? [],
        experiences: parseExperiences(profileRes.data.experiences),
      };
    }

    if (portfolioRes.data) {
      hasExistingRecord = true;
      initialDraft = parsePortfolioRow(portfolioRes.data);
    } else {
      initialDraft = buildPortfolioFromProfile({
        profile: profileSource,
        userMeta: {
          displayName: userDisplayName,
          email: user.email ?? null,
        },
      });
    }
  }

  return (
    <PortfolioStudioClient
      initialDraft={initialDraft}
      profileSource={profileSource}
      userMeta={{
        userId: user?.id ?? null,
        displayName: userDisplayName,
        email: user?.email ?? null,
      }}
      hasExistingRecord={hasExistingRecord}
    />
  );
}

export default function PortofolioPage() {
  return (
    <Suspense
      fallback={
        <div
          className="flex flex-col gap-5"
          aria-busy="true"
          aria-label="Memuat Studio Auto-Portfolio"
        >
          <Skeleton className="h-36 w-full rounded-[22px]" />
          <div className="grid gap-6 xl:grid-cols-[440px_1fr]">
            <Skeleton className="h-[520px] w-full rounded-[22px]" />
            <Skeleton className="h-[520px] w-full rounded-[22px]" />
          </div>
        </div>
      }
    >
      <PortfolioStudioLoader />
    </Suspense>
  );
}
