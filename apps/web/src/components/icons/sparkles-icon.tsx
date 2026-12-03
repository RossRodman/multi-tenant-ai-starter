import { Icon } from "@/components/icons/icon";
import type { SvgProps } from "@/components/icons/icon";

export function SparklesIcon(props: SvgProps) {
  return (
    <Icon size={16} fill="currentColor" stroke="none" {...props}>
      <path d="M8 1.5l1.4 3.9 3.9 1.4-3.9 1.4L8 12.1 6.6 8.2 2.7 6.8l3.9-1.4L8 1.5z" />
      <path d="M12.5 10.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6.6-1.6z" />
    </Icon>
  );
}
