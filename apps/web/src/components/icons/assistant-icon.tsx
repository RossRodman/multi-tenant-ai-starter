import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function AssistantIcon(props: SvgProps) {
  return (
    <Icon {...props}>
      <path d="M10 2.5l1.6 4.4 4.4 1.6-4.4 1.6L10 14.5l-1.6-4.4L4 8.5l4.4-1.6zM15.5 13.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" />
    </Icon>
  );
}
