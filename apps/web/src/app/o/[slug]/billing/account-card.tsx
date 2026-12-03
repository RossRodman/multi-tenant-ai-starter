import type { ReactNode } from "react";

import { Card } from "@/components/card";

export function AccountCard({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-3 p-6" aria-labelledby={id}>
      <h2 id={id} className="text-base font-bold">
        {title}
      </h2>
      {children}
    </Card>
  );
}
