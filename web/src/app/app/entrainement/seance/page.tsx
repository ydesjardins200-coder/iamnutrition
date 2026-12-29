import type { Metadata } from "next";
import { GuidedSession } from "@/components/training/GuidedSession";

export const metadata: Metadata = { title: "Ma séance" };

/** The session of the day, one set at a time (Premium). */
export default function SessionPage() {
  return <GuidedSession />;
}
