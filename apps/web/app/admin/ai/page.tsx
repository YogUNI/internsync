import type { Metadata } from "next";

import { AiTelemetryClient } from "./_components/ai-telemetry-client";

export const metadata: Metadata = {
  title: "Telemetri AI · Pusat Tim INTERNSYNC",
};

export default function AdminAiTelemetryPage() {
  return <AiTelemetryClient />;
}
