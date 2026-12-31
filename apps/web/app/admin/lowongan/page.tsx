import type { Metadata } from "next";

import { OpportunitiesCuratorClient } from "./_components/opportunities-curator-client";

export const metadata: Metadata = {
  title: "Kurator Lowongan · Pusat Tim INTERNSYNC",
};

export default function AdminOpportunitiesPage() {
  return <OpportunitiesCuratorClient />;
}
