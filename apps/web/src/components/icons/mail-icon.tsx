import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function MailIcon(props: SvgProps) {
  return (
    <Icon {...props}>
      <rect x="2.5" y="4.5" width="15" height="11" rx="2" />
      <path d="m3.5 6.5 6.5 5 6.5-5" />
    </Icon>
  );
}
