import { cn } from "@/lib/utils";
import { initials, personInitials } from "@/lib/format";

const TINTS = [
  "bg-accent-strong text-accent-foreground",
  "bg-success-muted text-success-muted-foreground",
  "bg-avatar-amber text-avatar-amber-foreground",
  "bg-avatar-pink text-avatar-pink-foreground",
  "bg-avatar-orange text-avatar-orange-foreground",
];

const tintFor = (seed: string) =>
  TINTS[Array.from(seed).reduce((sum, char) => sum + (char.codePointAt(0) ?? 0), 0) % TINTS.length];

export function OrganizationAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-[10px] text-sm font-semibold",
        tintFor(name),
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

export function UserAvatar({
  email,
  name,
  className,
}: {
  email: string;
  name: string | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        tintFor(email),
        className,
      )}
    >
      {personInitials(name, email)}
    </span>
  );
}
