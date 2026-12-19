/** Sign out with a confirmation that says what happens to unsynced changes. */
import { LogOut } from "lucide-react-native";
import { useState } from "react";
import { signOut, useApp } from "@/data/store";
import { restTimer } from "@/device/rest-timer";
import { Button } from "@/ui/kit";
import { ConfirmSheet } from "./workout/sheets";

export function SignOutButton() {
  const [open, setOpen] = useState(false);
  const pending = useApp((s) => s.sync.pending);
  return (
    <>
      <Button label="Sign out" icon={LogOut} variant="secondary" size="lg" onPress={() => setOpen(true)} testID="sign-out" />
      <ConfirmSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Sign out?"
        description={
          pending > 0
            ? `${pending} ${pending === 1 ? "change has" : "changes have"} not synced yet. They stay on this phone and sync after you sign in again.`
            : "Your data stays safe on the server. Sign in again with your mobile number and an SMS code."
        }
        confirm="Sign out"
        onConfirm={() => {
          setOpen(false);
          restTimer.stop();
          void signOut();
        }}
      />
    </>
  );
}

