import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function MenuIcon(props: SvgProps) {
  return (
    <Icon size={16} strokeWidth={1.5} {...props}>
      <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />
    </Icon>
  );
}
