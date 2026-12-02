import type { ReactNode } from "react";

import { AuthCard, AuthCardHeader } from "@/components/auth-card";

export function OnboardingCard({
  title,
  description,
  icon,
  children,
}: Readonly<{
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
}>) {
  return (
    <AuthCard>
      {icon ? (
        <div className="flex flex-col gap-3">
          {icon}
          <AuthCardHeader title={title} description={description} />
        </div>
      ) : (
        <AuthCardHeader title={title} description={description} />
      )}
      {children}
    </AuthCard>
  );
}
