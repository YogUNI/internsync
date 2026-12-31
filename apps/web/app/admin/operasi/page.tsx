import type { Metadata } from "next";

import { OperationsClient } from "./_components/operations-client";

export const metadata: Metadata = {
  title: "Operasi & Jejak Audit · Pusat Tim INTERNSYNC",
};

export default function AdminOperationsPage() {
  return <OperationsClient />;
}
