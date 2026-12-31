import type { Metadata } from "next";

import { FeedbackClient } from "./_components/feedback-client";

export const metadata: Metadata = {
  title: "Umpan Balik Anonim · Pusat Tim INTERNSYNC",
};

export default function AdminFeedbackPage() {
  return <FeedbackClient />;
}
