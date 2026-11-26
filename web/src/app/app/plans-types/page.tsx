"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Spinner } from "@/components/app/ui";

/** The plan types now live on the Plans page (showcase). */
export default function TemplatesPage() {
  const router = useRouter();
  useEffect(() => { router.replace("/app/plans"); }, [router]);
  return <Spinner />;
}
