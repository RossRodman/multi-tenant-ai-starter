import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function PlusIcon({ size = 16, ...props }: SvgProps & { size?: 16 | 20 }) {
  return (
    <Icon size={size} strokeWidth={size === 16 ? 1.5 : 1.6} {...props}>
      <path d={size === 16 ? "M8 3.5v9M3.5 8h9" : "M10 4v12M4 10h12"} />
    </Icon>
  );
}
