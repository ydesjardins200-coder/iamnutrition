import { MeProvider } from "@/components/MeProvider";
import { ProShell } from "@/components/pro/ProShell";
import { ThemeSync } from "@/components/ThemeSync";

export const metadata = { title: "Portail pro", robots: { index: false } };

export default function ProLayout({ children }: { children: React.ReactNode }) {
  return <MeProvider><ThemeSync /><ProShell>{children}</ProShell></MeProvider>;
}
