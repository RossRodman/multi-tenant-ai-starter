import { Icon } from "@/components/icons/icon";
import { APP_NAME } from "@/lib/brand";

export function Logo({ large = false }: { large?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <span
        aria-hidden
        className={`flex items-center justify-center rounded-md bg-primary text-primary-foreground ${large ? "size-7" : "size-6"}`}
      >
        <Icon size={16} strokeWidth={2} className="size-3.5">
          <path d="m3.5 11 4.5-6 4.5 6" />
        </Icon>
      </span>
      <span className={large ? "text-lg font-bold" : "text-sm font-semibold"}>{APP_NAME}</span>
    </span>
  );
}
