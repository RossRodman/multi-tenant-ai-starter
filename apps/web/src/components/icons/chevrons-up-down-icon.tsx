import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function ChevronsUpDownIcon(props: SvgProps) {
  return (
    <Icon {...props}>
      <path d="m6 8 4-4 4 4M6 12l4 4 4-4" />
    </Icon>
  );
}
