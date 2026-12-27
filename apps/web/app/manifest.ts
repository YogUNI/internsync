import type { MetadataRoute } from "next";

import tokens from "../../../design/tokens.json";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "INTERNSYNC — Pendamping Kesiapan Magang",
    short_name: "INTERNSYNC",
    description:
      "Baca lowongan, cek kelayakan dengan aturan transparan, susun peta persiapan, dan latihan wawancara.",
    start_url: "/beranda",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    lang: "id",
    background_color: tokens.color.cloud,
    theme_color: tokens.color.navy,
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
