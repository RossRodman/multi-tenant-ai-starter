import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function TrashIcon(props: SvgProps) {
  return (
    <Icon size={16} strokeWidth={1.5} {...props}>
      <path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.6 8h6.8l.6-8" />
    </Icon>
  );
}
