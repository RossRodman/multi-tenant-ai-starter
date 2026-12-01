import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function OverviewIcon(props: SvgProps) {
  return (
    <Icon {...props}>
      <path d="M3 9l7-6 7 6v8a1 1 0 01-1 1h-3v-5H7v5H4a1 1 0 01-1-1z" />
    </Icon>
  );
}
