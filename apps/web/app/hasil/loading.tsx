import { CenteredLoadingEmblem } from "@/components/layout/route-transition-loader";

export default function HasilLoading() {
  return (
    <div className="flex min-h-[60dvh] w-full items-center justify-center py-16">
      <CenteredLoadingEmblem label="Menyiapkan lembar bedah…" />
    </div>
  );
}
