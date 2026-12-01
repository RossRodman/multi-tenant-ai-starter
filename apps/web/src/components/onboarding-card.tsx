import type { ReactNode } from "react";

import { AuthCard, AuthCardHeader } from "@/components/auth-card";

export function OnboardingCard({
  title,
  description,
  children,
}: Readonly<{ title: string; description?: ReactNode; children: ReactNode }>) {
  return (
    <AuthCard>
      <AuthCardHeader title={title} description={description} />
      {children}
    </AuthCard>
  );
}
