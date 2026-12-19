/** Sign out with a confirmation that says what happens to unsynced changes. */
import { LogOut } from "lucide-react-native";
import { useState } from "react";
import { signOut, useApp } from "@/data/store";
import { restTimer } from "@/device/rest-timer";
import { auth } from "@/i18n/dict/auth";
import { common } from "@/i18n/dict/common";
import { native } from "@/i18n/native";
import { useT } from "@/i18n/use";
import { Button } from "@/ui/kit";
import { ConfirmSheet } from "./workout/sheets";

export function SignOutButton() {
  const [open, setOpen] = useState(false);
  const pending = useApp((s) => s.sync.pending);
  const t = useT(auth);
  const tc = useT(common);
  const tn = useT(native);
  return (
    <>
      <Button label={tc("act.signOut")} icon={LogOut} variant="secondary" size="lg" onPress={() => setOpen(true)} testID="sign-out" />
      <ConfirmSheet
        open={open}
        onClose={() => setOpen(false)}
        title={tn("signOut.title")}
        description={pending > 0 ? t("signOutConfirm") : tn("signOut.body")}
        confirm={tc("act.signOut")}
        onConfirm={() => {
          setOpen(false);
          restTimer.stop();
          void signOut();
        }}
      />
    </>
  );
}
