import { AppShell } from "@/components/AppShell";
import { MeProvider } from "@/components/MeProvider";

export const metadata = { title: "Mon espace" };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <MeProvider remembered>
      <AppShell>{children}</AppShell>
    </MeProvider>
  );
}
