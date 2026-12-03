import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function CheckIcon(props: SvgProps) {
  return (
    <Icon size={16} strokeWidth={1.75} {...props}>
      <path d="m3.5 8.5 3 3 6-6.5" />
    </Icon>
  );
}
