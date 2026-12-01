import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function PanelIcon(props: SvgProps) {
  return (
    <Icon size={16} strokeWidth={1.5} {...props}>
      <rect x="2" y="3" width="12" height="10" rx="2" />
      <path d="M6 3v10" />
    </Icon>
  );
}
