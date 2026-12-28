"use client";

import "./globals.css";
import { ErrorScreen } from "@/components/ErrorScreen";

/** Last resort: the frame of the site itself broke, so this page brings its own. */
export default function GlobalError({ error }: { error: Error }) {
  return (
    <html lang="fr-CA">
      <body className="min-h-dvh"><ErrorScreen error={error} home="/" homeLabel="Retour à l'accueil" /></body>
    </html>
  );
}
