import { initials } from "@/lib/company";

export function CompanyAvatar({ name, color }: { name: string; color: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
      style={{ backgroundColor: color }}
    >
      {initials(name)}
    </span>
  );
}
