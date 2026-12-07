"use client";

import { MotionConfig } from "motion/react";

/** Home page motion settings: visitors who asked their device to reduce motion get fades only, nothing moves. */
export function HomeMotion({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
