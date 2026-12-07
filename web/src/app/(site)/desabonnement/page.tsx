import type { Metadata } from "next";
import { Suspense } from "react";
import { Unsubscribe } from "@/components/Unsubscribe";

export const metadata: Metadata = { title: "Rappels par courriel", robots: { index: false } };

/** Reached by the link at the bottom of a reminder email: stop them, without logging in. */
export default function UnsubscribePage() {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-[1240px] items-center justify-center px-5 py-14 sm:px-8 lg:py-20">
      <div className="slide-up w-full max-w-xl rounded-[28px] border border-line bg-surface px-6 py-10 text-center shadow-[0_30px_60px_-44px_rgba(18,55,42,.55)] sm:px-12">
        <Suspense fallback={null}><Unsubscribe /></Suspense>
      </div>
    </div>
  );
}
