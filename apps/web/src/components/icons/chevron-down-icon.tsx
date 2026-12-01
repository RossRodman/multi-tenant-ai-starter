import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function ChevronDownIcon(props: SvgProps) {
  return (
    <Icon size={16} strokeWidth={1.5} {...props}>
      <path d="m4 6 4 4 4-4" />
    </Icon>
  );
}
