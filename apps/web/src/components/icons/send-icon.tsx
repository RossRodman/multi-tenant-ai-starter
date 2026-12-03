import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function SendIcon(props: SvgProps) {
  return (
    <Icon {...props}>
      <path d="M17 3L9 11M17 3l-5 14-3-6-6-3 14-5z" />
    </Icon>
  );
}
