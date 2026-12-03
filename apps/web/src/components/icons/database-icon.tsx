import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function DatabaseIcon(props: SvgProps) {
  return (
    <Icon size={16} strokeWidth={1.5} {...props}>
      <ellipse cx="8" cy="4" rx="5" ry="2" />
      <path d="M3 4v4c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8v4c0 1.1 2.2 2 5 2s5-.9 5-2V8" />
    </Icon>
  );
}
