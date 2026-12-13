"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/universe", label: "Atlas & Ages" },
  { href: "/languages", label: "Languages" },
  { href: "/canon", label: "26 Books" },
  { href: "/letters", label: "Letters" },
  { href: "/games", label: "Trials" },
  { href: "/giveaway", label: "Giveaway" },
  { href: "/shop", label: "Treasury" },
];

export function NavLinks({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  if (mobile) {
    return (
      <div className="flex items-center gap-4 overflow-x-auto border-t border-[#1D1914] bg-[#060605] px-5 py-2.5 font-serif-display text-[10px] uppercase tracking-[0.16em] text-[#B6AC9A] min-[1150px]:hidden">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={isActive(l.href) ? "page" : undefined}
            className={`shrink-0 transition ${
              isActive(l.href) ? "font-bold text-[#E7CA88]" : "hover:text-[#E7CA88]"
            }`}
          >
            {l.label}
          </Link>
        ))}
      </div>
    );
  }

  return (
    <nav
      aria-label="Main navigation"
      className="hidden items-center gap-5 font-serif-display text-[11px] font-semibold uppercase tracking-[0.1em] text-[#dbd2c3] min-[1150px]:flex xl:gap-7 2xl:text-xs"
    >
      {LINKS.map((l) => {
        const active = isActive(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={isActive(l.href) ? "page" : undefined}
            className={`relative whitespace-nowrap py-2 transition ${
              active ? "font-semibold text-[#E7CA88]" : "hover:text-[#F1E9DA]"
            }`}
          >
            {l.label}
            {active && (
              <span className="absolute -bottom-0.5 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#E7CA88] to-transparent" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
