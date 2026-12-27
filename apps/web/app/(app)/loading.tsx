import { CenteredLoadingEmblem } from "@/components/layout/route-transition-loader";

export default function AppLoading() {
  return (
    <div className="flex min-h-[60dvh] w-full items-center justify-center py-16">
      <CenteredLoadingEmblem label="Menyiapkan halaman…" />
    </div>
  );
}
