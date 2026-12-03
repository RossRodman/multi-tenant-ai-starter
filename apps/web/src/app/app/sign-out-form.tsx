import { Button } from "@/components/ui/button";

import { signOutAction } from "../(auth)/actions";

export function SignOutForm() {
  return (
    <form action={signOutAction}>
      <Button
        type="submit"
        variant="outline"
        className="h-9 w-auto shrink-0 px-3 text-sm whitespace-nowrap"
      >
        Sign out
      </Button>
    </form>
  );
}
