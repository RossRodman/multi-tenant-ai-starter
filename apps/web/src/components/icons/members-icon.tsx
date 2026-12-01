import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function MembersIcon(props: SvgProps) {
  return (
    <Icon {...props}>
      <circle cx="8" cy="7" r="3" />
      <path d="M2.5 17c0-3 2.5-5 5.5-5s5.5 2 5.5 5M13 4.5a3 3 0 010 5.5M15 12.3c1.6.7 2.6 2.3 2.6 4.7" />
    </Icon>
  );
}
