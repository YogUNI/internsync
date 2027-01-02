import type { Metadata } from "next";

import { GrowthClient } from "./_components/growth-client";

export const metadata: Metadata = {
  title: "Pertumbuhan & Rapor Bulanan · Pusat Tim INTERNSYNC",
};

export default function AdminGrowthPage() {
  return <GrowthClient />;
}
