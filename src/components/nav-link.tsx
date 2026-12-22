"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, exact, children }: { href: string; exact?: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const active = path === href || (!exact && path.startsWith(`${href}/`));
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className="flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-[#c7cbd6] hover:bg-side-hover aria-[current=page]:bg-side-hover aria-[current=page]:font-semibold aria-[current=page]:text-white"
    >
      {children}
    </Link>
  );
}
