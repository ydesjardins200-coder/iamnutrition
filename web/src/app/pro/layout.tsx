import { MeProvider } from "@/components/MeProvider";
import { ProShell } from "@/components/pro/ProShell";

export const metadata = { title: "Portail pro", robots: { index: false } };

export default function ProLayout({ children }: { children: React.ReactNode }) {
  return <MeProvider><ProShell>{children}</ProShell></MeProvider>;
}
