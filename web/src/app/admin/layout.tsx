import { MeProvider } from "@/components/MeProvider";
import { AdminShell } from "@/components/admin/AdminShell";
import { ThemeSync } from "@/components/ThemeSync";

export const metadata = { title: "Administration", robots: { index: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <MeProvider><ThemeSync /><AdminShell>{children}</AdminShell></MeProvider>;
}
