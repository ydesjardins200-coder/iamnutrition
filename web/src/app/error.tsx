"use client";

import { ErrorScreen } from "@/components/ErrorScreen";

export default function PageError({ error }: { error: Error }) {
  return <ErrorScreen error={error} home="/" homeLabel="Retour à l'accueil" />;
}
