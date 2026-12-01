import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function ExternalIcon(props: SvgProps) {
  return (
    <Icon {...props}>
      <path d="M8 4H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-3M11 4h5v5M16 4l-7 7" />
    </Icon>
  );
}
