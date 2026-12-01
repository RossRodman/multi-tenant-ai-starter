import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function DotsIcon(props: SvgProps) {
  return (
    <Icon {...props}>
      <circle cx="4.5" cy="10" r="1" />
      <circle cx="10" cy="10" r="1" />
      <circle cx="15.5" cy="10" r="1" />
    </Icon>
  );
}
