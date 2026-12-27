import Image from "next/image";

import { cn } from "@/lib/utils";

/**
 * Official INTERNSYNC brand mark + two-tone wordmark (Navy + Blue/Sky).
 * Uses the trimmed transparent logo-mark.png from public/images/brand/.
 */
export function BrandLogo({
  tone = "light",
  size = "md",
  className,
}: {
  /** "light" = for white/cloud surfaces; "dark" = for deep navy surfaces */
  tone?: "light" | "dark";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const iconBox =
    size === "sm" ? "h-8 w-10" : size === "lg" ? "h-11 w-14" : "h-9 w-11";
  const textSize =
    size === "sm" ? "text-sm" : size === "lg" ? "text-xl" : "text-base";

  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span
        className={cn(
          "relative inline-flex shrink-0 items-center justify-center rounded-sm transition-colors",
          iconBox,
          tone === "dark" ? "bg-white px-1.5 py-1" : "bg-transparent",
        )}
      >
        <Image
          src="/images/brand/logo-mark.png"
          alt=""
          width={88}
          height={60}
          priority
          className="h-full w-full object-contain"
        />
      </span>
      <span
        className={cn(
          "font-head tracking-tight select-none",
          textSize,
          tone === "dark" ? "text-white" : "text-navy",
        )}
      >
        INTERN
        <span className={tone === "dark" ? "text-sky" : "text-action"}>SYNC</span>
      </span>
    </span>
  );
}
