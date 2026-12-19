import { ArrowDown, ArrowUp, Calculator, Link2, Link2Off, NotebookPen, Repeat2, Trash2, TriangleAlert, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Text, View } from "react-native";
import { MUSCLE_LABELS } from "@/shared/muscles";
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
      title={target ? `Swap ${target.name}` : "Swap"}
      description={target ? `Same muscle group (${MUSCLE_LABELS[target.muscle]}), best matches first.` : undefined}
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
              No close match. Browse the full library.
            </Txt>
          ) : null}
          <Button label="Browse all exercises" variant="secondary" onPress={() => setBrowse(true)} style={{ marginTop: 12 }} />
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
  if (!ex) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const barLoaded = ["barbell", "smith", "trap_bar", "ez_bar"].includes(ex.equipment);
  const items: { a: MenuAction; label: string; icon: LucideIcon; show: boolean; danger?: boolean; hint?: string }[] = [
    { a: "swap", label: "Swap exercise", icon: Repeat2, show: true, hint: "Machine busy? Pick another for the same muscle." },
    { a: "plates", label: "Plate calculator", icon: Calculator, show: barLoaded },
    { a: "notes", label: "Notes and machine settings", icon: NotebookPen, show: true, hint: ex.machineSetting ?? ex.note ?? "Seat height, grip, anything to remember." },
    { a: "superset", label: "Superset with next exercise", icon: Link2, show: !grouped && canSuperset },
    { a: "unsuperset", label: "Remove from superset", icon: Link2Off, show: grouped },
    { a: "up", label: "Move up", icon: ArrowUp, show: canUp },
    { a: "down", label: "Move down", icon: ArrowDown, show: canDown },
    ex.injured
      ? { a: "clear-pain", label: "Clear pain flag", icon: TriangleAlert, show: true, hint: "It comes back into your plans." }
      : { a: "pain", label: "Flag pain", icon: TriangleAlert, show: true, hint: "Swapped out of future plans until you clear it." },
    { a: "remove", label: "Remove from this workout", icon: Trash2, show: true, danger: true },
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
              accessibilityLabel={i.label}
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
            </Press>
          ))}
      </View>
    </Sheet>
  );
}

export function PlateSheet({ open, onClose, ex, initialKg, barKg, plates }: { open: boolean; onClose: () => void; ex: Exercise | null; initialKg: number; barKg: number; plates: number[] }) {
  const { c } = useTheme();
  const [kg, setKg] = useState(initialKg);
  const bar = ex?.equipment === "barbell" || !ex ? barKg : barWeight(ex.equipment) || barKg;
  const load = platesFor(kg, bar, plates);
  return (
    <Sheet open={open} onClose={onClose} title="Plate calculator" description={`${formatKg(bar)} kg bar. Plates for one side, heaviest first.`}>
      <Stepper value={kg} onChange={setKg} step={2.5} min={bar} max={500} label="Target weight" suffix="target kg" />
      <View accessibilityLabel="Plates on one side" style={{ marginTop: 18, minHeight: 120, borderRadius: 22, backgroundColor: c.soft, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 16 }}>
        <View style={{ width: 44, height: 12, borderTopLeftRadius: 6, borderBottomLeftRadius: 6, backgroundColor: c.chart2 }} />
        {load.perSide.map((p, i) => (
          <View key={i} style={{ width: p >= 10 ? 24 : 17, height: 34 + Math.min(p, 25) * 2.6, borderRadius: 6, backgroundColor: c.foreground, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontFamily: FONT.bold, fontSize: 10, color: c.background, transform: [{ rotate: "-90deg" }], width: 40, textAlign: "center" }}>{p}</Text>
          </View>
        ))}
        {load.perSide.length === 0 ? (
          <Txt variant="small" tone="muted" style={{ marginLeft: 8 }}>
            Empty bar
          </Txt>
        ) : null}
      </View>
      <Txt variant="h3" tabular style={{ textAlign: "center", marginTop: 14 }}>
        {load.perSide.length ? load.perSide.join(" + ") : "No plates"} <Txt tone="muted">per side</Txt>
      </Txt>
      {load.shortKg !== 0 ? (
        <Txt variant="small" tone="warn" style={{ textAlign: "center", marginTop: 4 }}>
          Closest you can load: {formatKg(load.totalKg)} kg ({formatKg(Math.abs(load.shortKg))} kg {load.shortKg > 0 ? "short" : "over"}).
        </Txt>
      ) : (
        <Txt variant="small" tone="muted" style={{ textAlign: "center", marginTop: 4 }}>
          Total {formatKg(load.totalKg)} kg
        </Txt>
      )}
    </Sheet>
  );
}

export function NotesSheet({ open, onClose, ex, onSave }: { open: boolean; onClose: () => void; ex: Exercise | null; onSave: (v: { note: string | null; machineSetting: string | null }) => void }) {
  const [note, setNote] = useState(ex?.note ?? "");
  const [machine, setMachine] = useState(ex?.machineSetting ?? "");
  return (
    <Sheet open={open} onClose={onClose} title="Notes and settings" description={ex ? `Remembered for ${ex.name} next time.` : undefined}>
      <View style={{ gap: 18 }}>
        <Field label="Machine settings" hint='For example "seat 4, pad 6".'>
          <Input value={machine} onChangeText={setMachine} maxLength={120} accessibilityLabel="Machine settings" />
        </Field>
        <Field label="Note">
          <Input value={note} onChangeText={setNote} maxLength={500} multiline accessibilityLabel="Note" />
        </Field>
        <Button label="Save" size="lg" onPress={() => onSave({ note: note.trim() || null, machineSetting: machine.trim() || null })} />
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
  return (
    <Sheet open={open} onClose={onClose} title={title} description={description}>
      {children}
      <View style={{ gap: 10, marginTop: children ? 16 : 0 }}>
        <Button label={confirm} size="lg" variant={danger ? "danger" : "primary"} icon={danger ? Trash2 : undefined} onPress={onConfirm} testID="confirm-action" />
        <Button label="Cancel" size="lg" variant="secondary" onPress={onClose} />
      </View>
    </Sheet>
  );
}
