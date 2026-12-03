import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function BillingIcon(props: SvgProps) {
  return (
    <Icon {...props}>
      <rect x="2.5" y="4.5" width="15" height="11" rx="2" />
      <path d="M2.5 8.5h15M5.5 12.5h3" />
    </Icon>
  );
}
