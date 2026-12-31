import type { Metadata } from "next";

import { AdminOverviewClient } from "./_components/admin-overview-client";

export const metadata: Metadata = {
  title: "Ikhtisar Operasional · Pusat Tim INTERNSYNC",
};

export default function AdminOverviewPage() {
  return <AdminOverviewClient />;
}
