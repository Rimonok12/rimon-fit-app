import { ArrowDown, ArrowUp, Calculator, Link2, Link2Off, Lock, NotebookPen, Repeat2, Trash2, TriangleAlert, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { Text } from "@/ui/text";
import { useCan } from "@/data/store";
import { common } from "@/i18n/dict/common";
import { workout } from "@/i18n/dict/workout";
import { muscleLabel } from "@/i18n/format";
import { useLang, useT } from "@/i18n/use";
import { swapOptions, type Exercise } from "@/shared/plan";
import { formatKg } from "@/shared/progression";
import { barWeight, platesFor } from "@/shared/warmup";
import { Field, Input, Sheet, Stepper } from "@/ui/controls";
import { Button, Press, Txt } from "@/ui/kit";
import { FONT } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";
import { ExerciseRow, PickerBody } from "../exercise-list";

export function SwapSheet({
  open,
  onClose,
  target,
  library,
  inSession,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  target: Exercise | null;
  library: Exercise[];
  inSession: Set<string>;
  onPick: (ex: Exercise) => void;
}) {
  const { c } = useTheme();
  const t = useT(workout);
  const { lang } = useLang();
  const [browse, setBrowse] = useState(false);
  const options = target ? swapOptions(target, library, inSession) : [];
  const close = () => {
    setBrowse(false);
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={close}
      title={target ? t("swap", { name: target.name }) : t("swap.bare")}
      description={target ? t("swap.body", { muscle: muscleLabel(target.muscle, lang) }) : undefined}
    >
      {browse ? (
        <PickerBody
          library={library}
          exclude={inSession}
          onPick={(ex) => {
            setBrowse(false);
            onPick(ex);
          }}
        />
      ) : (
        <View>
          {options.slice(0, 14).map((ex, i) => (
            <View key={ex.id} style={i ? { borderTopWidth: 1, borderTopColor: c.border } : undefined}>
              <ExerciseRow ex={ex} index={i} onPress={() => onPick(ex)} />
            </View>
          ))}
          {options.length === 0 ? (
            <Txt variant="small" tone="muted" style={{ textAlign: "center", paddingVertical: 24 }}>
              {t("swap.none")}
            </Txt>
          ) : null}
          <Button label={t("swap.browse")} variant="secondary" onPress={() => setBrowse(true)} style={{ marginTop: 12 }} />
        </View>
      )}
    </Sheet>
  );
}

export type MenuAction = "swap" | "plates" | "notes" | "superset" | "unsuperset" | "up" | "down" | "pain" | "clear-pain" | "remove";

export function ExerciseMenuSheet({
  open,
  onClose,
  ex,
  grouped,
  canUp,
  canDown,
  canSuperset,
  onAction,
}: {
  open: boolean;
  onClose: () => void;
  ex: Exercise | null;
  grouped: boolean;
  canUp: boolean;
  canDown: boolean;
  canSuperset: boolean;
  onAction: (a: MenuAction) => void;
}) {
  const { c } = useTheme();
  const t = useT(workout);
  const supersets = useCan("supersets");
  if (!ex) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const barLoaded = ["barbell", "smith", "trap_bar", "ez_bar"].includes(ex.equipment);
  const items: { a: MenuAction; label: string; icon: LucideIcon; show: boolean; danger?: boolean; hint?: string; locked?: boolean }[] = [
    { a: "swap", label: t("menu.swap"), icon: Repeat2, show: true, hint: t("menu.swapHint") },
    { a: "plates", label: t("menu.plates"), icon: Calculator, show: barLoaded },
    { a: "notes", label: t("menu.notes"), icon: NotebookPen, show: true, hint: ex.machineSetting ?? ex.note ?? t("menu.notesHint") },
    // supersets are Pro: free accounts see the item with a lock, which opens the upgrade sheet
    { a: "superset", label: t("menu.superset"), icon: Link2, show: !grouped && canSuperset, locked: !supersets },
    { a: "unsuperset", label: t("menu.unsuperset"), icon: Link2Off, show: grouped },
    { a: "up", label: t("menu.up"), icon: ArrowUp, show: canUp },
    { a: "down", label: t("menu.down"), icon: ArrowDown, show: canDown },
    ex.injured
      ? { a: "clear-pain", label: t("menu.clearPain"), icon: TriangleAlert, show: true, hint: t("menu.clearPainHint") }
      : { a: "pain", label: t("menu.pain"), icon: TriangleAlert, show: true, hint: t("menu.painHint") },
    { a: "remove", label: t("menu.remove"), icon: Trash2, show: true, danger: true },
  ];
  return (
    <Sheet open={open} onClose={onClose} title={ex.name}>
      <View style={{ gap: 2 }}>
        {items
          .filter((i) => i.show)
          .map((i) => (
            <Press
              key={i.a}
              onPress={() => onAction(i.a)}
              haptic="tick"
              scaleTo={0.98}
              accessibilityRole="button"
              accessibilityLabel={i.locked ? `${i.label} (Pro)` : i.label}
              testID={`menu-action-${i.a}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 9, minHeight: 60 }}
            >
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: i.danger ? c.dangerSoft : c.muted, alignItems: "center", justifyContent: "center" }}>
                <i.icon size={19} color={i.danger ? c.danger : c.foreground} strokeWidth={2.3} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="strong" style={i.danger ? { color: c.danger } : undefined}>
                  {i.label}
                </Txt>
                {i.hint ? (
                  <Txt variant="small" tone="muted" numberOfLines={1}>
                    {i.hint}
                  </Txt>
                ) : null}
              </View>
              {i.locked ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 26, borderRadius: 13, paddingHorizontal: 9, backgroundColor: c.primary }}>
                  <Lock size={12} color={c.primaryForeground} strokeWidth={2.8} />
                  <Text style={{ fontFamily: FONT.extrabold, fontSize: 11, color: c.primaryForeground }}>PRO</Text>
                </View>
              ) : null}
            </Press>
          ))}
      </View>
    </Sheet>
  );
}

export function PlateSheet({ open, onClose, ex, initialKg, barKg, plates }: { open: boolean; onClose: () => void; ex: Exercise | null; initialKg: number; barKg: number; plates: number[] }) {
  const { c } = useTheme();
  const t = useT(workout);
  const [kg, setKg] = useState(initialKg);
  const bar = ex?.equipment === "barbell" || !ex ? barKg : barWeight(ex.equipment) || barKg;
  const load = platesFor(kg, bar, plates);
  return (
    <Sheet open={open} onClose={onClose} title={t("plates.title")} description={t("plates.body", { bar: formatKg(bar) })}>
      <Stepper value={kg} onChange={setKg} step={2.5} min={bar} max={500} label={t("plates.target")} suffix={t("plates.targetKg")} />
      <View accessibilityLabel={t("plates.oneSide")} style={{ marginTop: 18, minHeight: 120, borderRadius: 22, backgroundColor: c.soft, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 16 }}>
        <View style={{ width: 44, height: 12, borderTopLeftRadius: 6, borderBottomLeftRadius: 6, backgroundColor: c.chart2 }} />
        {load.perSide.map((p, i) => (
          <View key={i} style={{ width: p >= 10 ? 24 : 17, height: 34 + Math.min(p, 25) * 2.6, borderRadius: 6, backgroundColor: c.foreground, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontFamily: FONT.bold, fontSize: 10, color: c.background, transform: [{ rotate: "-90deg" }], width: 40, textAlign: "center" }}>{p}</Text>
          </View>
        ))}
        {load.perSide.length === 0 ? (
          <Txt variant="small" tone="muted" style={{ marginLeft: 8 }}>
            {t("plates.empty")}
          </Txt>
        ) : null}
      </View>
      <Txt variant="h3" tabular style={{ textAlign: "center", marginTop: 14 }}>
        {load.perSide.length ? load.perSide.join(" + ") : t("plates.none")} <Txt tone="muted">{t("plates.perSide")}</Txt>
      </Txt>
      {load.shortKg !== 0 ? (
        <Txt variant="small" tone="warn" style={{ textAlign: "center", marginTop: 4 }}>
          {t(load.shortKg > 0 ? "plates.short" : "plates.over", { total: formatKg(load.totalKg), diff: formatKg(Math.abs(load.shortKg)) })}
        </Txt>
      ) : (
        <Txt variant="small" tone="muted" style={{ textAlign: "center", marginTop: 4 }}>
          {t("plates.total", { total: formatKg(load.totalKg) })}
        </Txt>
      )}
    </Sheet>
  );
}

export function NotesSheet({ open, onClose, ex, onSave }: { open: boolean; onClose: () => void; ex: Exercise | null; onSave: (v: { note: string | null; machineSetting: string | null }) => void }) {
  const t = useT(workout);
  const tc = useT(common);
  const [note, setNote] = useState(ex?.note ?? "");
  const [machine, setMachine] = useState(ex?.machineSetting ?? "");
  return (
    <Sheet open={open} onClose={onClose} title={t("notes.title")} description={ex ? t("notes.body", { name: ex.name }) : undefined}>
      <View style={{ gap: 18 }}>
        <Field label={t("notes.machine")} hint={t("notes.machineHint")}>
          <Input value={machine} onChangeText={setMachine} maxLength={120} accessibilityLabel={t("notes.machine")} />
        </Field>
        <Field label={t("notes.note")}>
          <Input value={note} onChangeText={setNote} maxLength={500} multiline accessibilityLabel={t("notes.note")} />
        </Field>
        <Button label={tc("act.save")} size="lg" onPress={() => onSave({ note: note.trim() || null, machineSetting: machine.trim() || null })} />
      </View>
    </Sheet>
  );
}

export function ConfirmSheet({
  open,
  onClose,
  title,
  description,
  confirm,
  danger,
  onConfirm,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  confirm: string;
  danger?: boolean;
  onConfirm: () => void;
  children?: React.ReactNode;
}) {
  const tc = useT(common);
  return (
    <Sheet open={open} onClose={onClose} title={title} description={description}>
      {children}
      <View style={{ gap: 10, marginTop: children ? 16 : 0 }}>
        <Button label={confirm} size="lg" variant={danger ? "danger" : "primary"} icon={danger ? Trash2 : undefined} onPress={onConfirm} testID="confirm-action" />
        <Button label={tc("act.cancel")} size="lg" variant="secondary" onPress={onClose} testID="confirm-cancel" />
      </View>
    </Sheet>
  );
}
