"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/universe", label: "Universe" },
  { href: "/canon", label: "26 Books" },
  { href: "/letters", label: "Letters" },
  { href: "/games", label: "Mini-Games" },
  { href: "/lore", label: "Lore Wiki" },
  { href: "/membership", label: "Membership" },
  { href: "/shop", label: "Shop" },
];

export function NavLinks({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  if (mobile) {
    return (
      <div className="flex items-center gap-3 overflow-x-auto border-t border-[#1B1E2A] bg-[#090A0E] px-5 py-2 text-[11px] font-medium text-[#CFCAC0] lg:hidden">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={`shrink-0 transition ${
              isActive(l.href) ? "font-bold text-[#E8C97A]" : "hover:text-[#E8C97A]"
            }`}
          >
            {l.label}
          </Link>
        ))}
      </div>
    );
  }

  return (
    <nav aria-label="Main navigation" className="hidden items-center gap-4 text-xs font-medium text-[#D6D1C6] lg:flex">
      {LINKS.map((l) => {
        const active = isActive(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`relative whitespace-nowrap py-1 transition ${
              active ? "font-bold text-[#E8C97A]" : "hover:text-[#E8C97A]"
            }`}
          >
            {l.label}
            {active && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#C8A253]" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
