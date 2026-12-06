import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { SpecimenTube } from "@/components/SpecimenTube";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import { currentUser } from "@/lib/users";

export const metadata: Metadata = {
  title: "Test Code Master",
  description: "Global test catalog - find, reuse and govern laboratory Test Codes",
};

const NAV = [
  { href: "/", label: "Ask the catalog" },
  { href: "/queue", label: "Work queue" },
  { href: "/catalog", label: "Browse catalog" },
  { href: "/requests", label: "Request log" },
  { href: "/assumptions", label: "Assumptions for SMEs" },
];

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await currentUser();
  return (
    <html lang="en">
      <body className="min-h-screen">
        <div className="flex min-h-screen">
          <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-line bg-panel px-5 py-6">
            <Link href="/" className="flex items-center gap-3">
              <div className="flex items-end gap-[3px]" aria-hidden>
                <SpecimenTube systemKey="SERPL" size={26} />
                <SpecimenTube systemKey="BLD" size={26} />
                <SpecimenTube systemKey="PPP" size={26} />
              </div>
              <div className="leading-tight">
                <div className="font-semibold text-[15px]">Test Code Master</div>
                <div className="text-xs text-muted">Global test catalog</div>
              </div>
            </Link>
            <nav className="mt-8 flex flex-col gap-1 text-[14px]">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className="rounded-md px-2.5 py-1.5 text-ink-2 hover:bg-line-2 hover:text-ink">
                  {n.label}
                </Link>
              ))}
            </nav>
            <div className="mt-8"><RoleSwitcher user={user} /></div>
            <div className="mt-auto pt-6 text-xs leading-relaxed text-muted">
              MVP build. All catalog data is synthetic; public LOINC / CDISC / UCUM codes are used for realism only.
            </div>
          </aside>
          <main className="flex-1 min-w-0">{children}</main>
        </div>
      </body>
    </html>
  );
}
