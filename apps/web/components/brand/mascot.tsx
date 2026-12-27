import Image from "next/image";

import { cn } from "@/lib/utils";

export type MascotPose =
  | "cheerful"
  | "confident"
  | "curious"
  | "determined"
  | "excited"
  | "grateful"
  | "happy"
  | "holding-document"
  | "kind"
  | "laptop"
  | "pointing"
  | "sad";

const POSE_SRC: Record<MascotPose, string> = {
  cheerful: "/images/mascot/cheerful.webp",
  confident: "/images/mascot/confident.webp",
  curious: "/images/mascot/curious.webp",
  determined: "/images/mascot/determined.webp",
  excited: "/images/mascot/excited.webp",
  grateful: "/images/mascot/grateful.webp",
  happy: "/images/mascot/happy.webp",
  "holding-document": "/images/mascot/holding-document.webp",
  kind: "/images/mascot/kind.webp",
  laptop: "/images/mascot/laptop.webp",
  pointing: "/images/mascot/pointing.webp",
  sad: "/images/mascot/sad.webp",
};

/**
 * Transparent robot mascot of INTERNSYNC — floats freely without stiff frames.
 */
export function Mascot({
  pose,
  alt,
  size = 160,
  priority = false,
  className,
  ...rest
}: {
  pose: MascotPose;
  alt: string;
  size?: number;
  priority?: boolean;
  className?: string;
  "data-testid"?: string;
}) {
  return (
    <Image
      src={POSE_SRC[pose]}
      alt={alt}
      width={size}
      height={size}
      priority={priority}
      loading={priority ? "eager" : "eager"}
      className={cn(
        "h-auto w-auto select-none object-contain drop-shadow-[0_12px_20px_rgba(16,42,86,0.16)]",
        className,
      )}
      {...rest}
    />
  );
}
