/** Body: measurements and private progress photos (shown only through the signed-in API). */
import { File } from "expo-file-system";
import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { CalendarDays, Camera, Check, ImagePlus, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { Text } from "@/ui/text";
import { haptics } from "@/device/haptics";
import { api, photoSource } from "@/data/api";
import { refresh, useData, usePlan } from "@/data/store";
import { body as bodyDict } from "@/i18n/dict/body";
import { common } from "@/i18n/dict/common";
import { fmtDay, weekdayLabel } from "@/i18n/format";
import { native } from "@/i18n/native";
import { useLang, useT } from "@/i18n/use";
import { waistToHeight } from "@/shared/calories";
import { todayIn } from "@/shared/dates";
import type { MeasureKey, PhotoMeta } from "@/logic/snapshot";
import { ProLock } from "@/features/pro";
import { pickDate } from "@/features/workout/logger";
import { ConfirmSheet } from "@/features/workout/sheets";
import { LoadingScreen } from "@/features/loading";
import { Field, Stepper } from "@/ui/controls";
import { Button, Card, Chip, IconButton, Press, SectionTitle, Segmented, Stagger, Txt } from "@/ui/kit";
import { Screen } from "@/ui/screen";
import { FONT, RADIUS } from "@/ui/theme";
import { useTheme } from "@/ui/theme-context";

const FIELDS: { k: MeasureKey; d: number }[] = [
  { k: "waistCm", d: 90 },
  { k: "chestCm", d: 100 },
  { k: "armsCm", d: 35 },
  { k: "thighsCm", d: 58 },
  { k: "neckCm", d: 39 },
  { k: "hipsCm", d: 100 },
];

const MAX_BYTES = 200 * 1024;

/** Resize on the phone and encode WebP under ~200 KB (server limit 300 KB). */
async function toWebp(uri: string, w0: number, h0: number): Promise<{ uri: string; width: number; height: number; bytes: number }> {
  let max = 1280;
  for (let attempt = 0; attempt < 8; attempt++) {
    const scale = Math.min(1, max / Math.max(w0, h0));
    const ctx = ImageManipulator.manipulate(uri);
    if (scale < 1) ctx.resize({ width: Math.round(w0 * scale), height: Math.round(h0 * scale) });
    const img = await ctx.renderAsync();
    for (const q of [0.82, 0.72, 0.62, 0.52]) {
      const out = await img.saveAsync({ format: SaveFormat.WEBP, compress: q });
      const bytes = new File(out.uri).size ?? Number.MAX_SAFE_INTEGER;
      if (bytes <= MAX_BYTES) return { uri: out.uri, width: out.width, height: out.height, bytes };
    }
    max = Math.round(max * 0.8);
  }
  throw new Error("Could not compress this photo");
}

export default function Body() {
  const data = useData();
  const plan = usePlan();
  const t = useT(bodyDict);
  if (!data) return <LoadingScreen />;
  if (!plan.entitlements.measurements && !plan.entitlements.photos) {
    return (
      <Screen title={t("title")} subtitle={t("subtitle")} back tabs={false}>
        <Stagger index={0}>
          <ProLock title={t("lockAll")} body={t("lockAllBody")} feature="measurements" />
        </Stagger>
      </Screen>
    );
  }
  return <BodyScreen />;
}

function BodyScreen() {
  const { c } = useTheme();
  const t = useT(bodyDict);
  const tc = useT(common);
  const tn = useT(native);
  const { lang } = useLang();
  const plan = usePlan();
  const data = useData()!;
  const settings = data.snapshot.settings;
  const today = todayIn(settings.timezone);
  const measurements = data.snapshot.measurements;
  const photos = data.snapshot.photos;
  const last = measurements.at(-1);
  const [date, setDate] = useState(today);
  const [vals, setVals] = useState<Record<MeasureKey, number>>(() => Object.fromEntries(FIELDS.map((f) => [f.k, last?.[f.k] ?? f.d])) as Record<MeasureKey, number>);
  const [status, setStatus] = useState("");
  const [photoStatus, setPhotoStatus] = useState("");
  const [pose, setPose] = useState<"front" | "side" | "back">("front");
  const [uploading, setUploading] = useState(false);
  const [compare, setCompare] = useState<[string | null, string | null]>([photos.at(-1)?.id ?? null, photos[0]?.id ?? null]);
  const [removing, setRemoving] = useState<PhotoMeta | null>(null);
  const byId = new Map(photos.map((p) => [p.id, p]));

  const saveM = async () => {
    const r = await api("/measurements", { method: "PUT", body: { date, ...vals } });
    if (r.ok) {
      haptics.success();
      setStatus("saved");
      void refresh();
    } else if (r.status !== 402) setStatus(r.error === "offline" ? t("offline") : t("failed"));
  };

  const addPhoto = async (source: "camera" | "library") => {
    setPhotoStatus("");
    const perm = source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : { granted: true };
    if (!perm.granted) {
      setPhotoStatus(tn("body.cameraOff"));
      return;
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1, allowsEditing: false, exif: false };
    const res = source === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    setUploading(true);
    try {
      const webp = await toWebp(asset.uri, asset.width, asset.height);
      const form = new FormData();
      // expo-file-system's File is a Blob, which the built-in FormData accepts
      form.append("file", new File(webp.uri), "photo.webp");
      form.append("date", date);
      form.append("pose", pose);
      form.append("width", String(webp.width));
      form.append("height", String(webp.height));
      const r = await api("/photos", { form, timeoutMs: 60000 });
      if (!r.ok) {
        if (r.status === 402) return;
        throw new Error(r.error);
      }
      haptics.success();
      setPhotoStatus("saved");
      void refresh();
    } catch (err) {
      console.warn("photo upload failed", err instanceof Error ? err.message : String(err));
      setPhotoStatus(t("uploadFailed"));
    } finally {
      setUploading(false);
    }
  };

  let i = 0;
  return (
    <Screen title={t("title")} subtitle={t("subtitle")} back tabs={false}>
      <View style={{ gap: 14 }}>
        <Stagger index={i++}>
          {!plan.entitlements.measurements ? <ProLock title={t("lockM")} body={t("lockMBody")} feature="measurements" /> : (
          <Card>
            <SectionTitle
              right={
                <Press onPress={() => pickDate(date, today, setDate)} accessibilityRole="button" accessibilityLabel={tn("body.dateA11y", { date: fmtDay(date, lang, true) })} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 40, borderRadius: RADIUS.pill, paddingHorizontal: 12, backgroundColor: c.muted }}>
                  <CalendarDays size={15} color={c.foreground} />
                  <Text style={{ fontFamily: FONT.semibold, fontSize: 13.5, color: c.foreground }}>
                    {weekdayLabel(date, lang, true)} {fmtDay(date, lang)}
                  </Text>
                </Press>
              }
            >
              {t("measurements")}
            </SectionTitle>
            <View style={{ gap: 16, marginTop: 16 }}>
              {FIELDS.map((f) => (
                <Field key={f.k} label={t("withUnit", { label: t(`f.${f.k}`), unit: tc("unit.cm") })}>
                  <Stepper value={vals[f.k]} onChange={(x) => setVals((v) => ({ ...v, [f.k]: x }))} step={0.5} min={10} max={300} decimals={1} label={t(`f.${f.k}`)} />
                </Field>
              ))}
            </View>
            <View style={{ backgroundColor: c.soft, borderRadius: RADIUS.lg, padding: 14, marginTop: 16 }}>
              <Txt variant="small">
                {t("whtr")} <Txt variant="smallStrong">{waistToHeight(vals.waistCm, settings.heightCm).toFixed(2)}</Txt>
                <Txt variant="small" tone="muted"> {t("whtrGuide")}</Txt>
              </Txt>
            </View>
            {status ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 }}>
                {status === "saved" ? <Check size={16} color={c.ink} strokeWidth={3} /> : null}
                <Txt variant="smallStrong" tone={status === "saved" ? "ink" : "danger"}>
                  {status === "saved" ? tc("act.saved") : status}
                </Txt>
              </View>
            ) : null}
            <Button label={t("saveM")} size="lg" style={{ marginTop: 14 }} onPress={() => void saveM()} />
            {measurements.length ? (
              <View style={{ marginTop: 16 }}>
                {[...measurements].reverse().slice(0, 8).map((m) => (
                  <View key={m.date} style={{ flexDirection: "row", paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.border, gap: 6 }}>
                    <Txt variant="caption" style={{ width: 84 }}>
                      {fmtDay(m.date, lang, true)}
                    </Txt>
                    <Txt variant="caption" tone="muted" tabular style={{ flex: 1 }} numberOfLines={2}>
                      {FIELDS.map((f) => `${t(`s.${f.k}`)} ${m[f.k] ?? "-"}`).join(" · ")}
                    </Txt>
                  </View>
                ))}
              </View>
            ) : null}
          </Card>
          )}
        </Stagger>

        <Stagger index={i++}>
          {!plan.entitlements.photos ? <ProLock title={t("lockP")} body={t("lockPBody")} feature="photos" /> : (
          <Card>
            <SectionTitle>{t("photos")}</SectionTitle>
            <Txt variant="small" tone="muted" style={{ marginTop: 4 }}>
              {t("photosNote")}
            </Txt>
            <Segmented
              label={t("pose")}
              size="sm"
              style={{ marginTop: 14 }}
              value={pose}
              onChange={setPose}
              options={[
                { value: "front", label: t("pose.front") },
                { value: "side", label: t("pose.side") },
                { value: "back", label: t("pose.back") },
              ]}
            />
            <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
              <Button label={uploading ? t("uploading") : tn("body.camera")} icon={Camera} busy={uploading} style={{ flex: 1 }} disabled={uploading} onPress={() => void addPhoto("camera")} />
              <Button label={tn("body.gallery")} icon={ImagePlus} variant="secondary" style={{ flex: 1 }} disabled={uploading} onPress={() => void addPhoto("library")} />
            </View>
            {photoStatus ? (
              <Txt variant="smallStrong" tone={photoStatus === "saved" ? "ink" : "danger"} style={{ marginTop: 10 }}>
                {photoStatus === "saved" ? tn("body.photoSaved") : photoStatus}
              </Txt>
            ) : null}

            {photos.length >= 2 ? (
              <View style={{ marginTop: 18 }}>
                <Txt variant="h3">{t("compare")}</Txt>
                <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
                  {[0, 1].map((side) => {
                    const p = compare[side] ? byId.get(compare[side]!) : null;
                    return (
                      <View key={side} style={{ flex: 1, gap: 8 }}>
                        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                          {photos.slice(0, 6).map((ph) => (
                            <Chip
                              key={ph.id}
                              label={fmtDay(ph.date, lang)}
                              active={compare[side] === ph.id}
                              onPress={() => setCompare((cur) => (side === 0 ? [ph.id, cur[1]] : [cur[0], ph.id]))}
                              accessibilityLabel={`${side === 0 ? t("before") : t("after")}: ${fmtDay(ph.date, lang, true)}`}
                              style={{ height: 34, paddingHorizontal: 10 }}
                            />
                          ))}
                        </View>
                        {p ? <Image source={photoSource(p.id)} cachePolicy="memory" contentFit="cover" style={{ width: "100%", aspectRatio: 3 / 4, borderRadius: 16, backgroundColor: c.muted }} accessibilityLabel={t("photoAlt", { pose: t(`poseL.${(p.pose as "front") ?? "front"}`), date: fmtDay(p.date, lang, true) })} /> : null}
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
              {photos.map((p) => (
                <View key={p.id} style={{ width: "31.5%" }}>
                  <Image source={photoSource(p.id)} cachePolicy="memory" contentFit="cover" transition={200} style={{ width: "100%", aspectRatio: 3 / 4, borderRadius: 14, backgroundColor: c.muted }} accessibilityLabel={t("photoAlt", { pose: t(`poseL.${(p.pose as "front") ?? "front"}`), date: fmtDay(p.date, lang, true) })} />
                  <View style={{ position: "absolute", left: 6, bottom: 6, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.55)", paddingHorizontal: 8, paddingVertical: 2 }}>
                    <Text style={{ fontFamily: FONT.semibold, fontSize: 10.5, color: "#fff" }}>{fmtDay(p.date, lang)}</Text>
                  </View>
                  <IconButton icon={Trash2} label={`${t("deletePhoto")}: ${fmtDay(p.date, lang, true)}`} size={34} iconSize={15} color="#fff" style={{ position: "absolute", right: 4, top: 4, backgroundColor: "rgba(0,0,0,0.5)" }} onPress={() => setRemoving(p)} />
                </View>
              ))}
            </View>
            {photos.length === 0 ? (
              <Txt variant="small" tone="muted" style={{ marginTop: 6 }}>
                {tn("body.noPhotos")}
              </Txt>
            ) : null}
          </Card>
          )}
        </Stagger>
      </View>
      <ConfirmSheet
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t("confirmDelete")}
        description={tn("body.deleteBody")}
        confirm={t("deletePhoto")}
        danger
        onConfirm={async () => {
          const p = removing;
          setRemoving(null);
          if (!p) return;
          const r = await api(`/photos/${p.id}`, { method: "DELETE" });
          if (r.ok) void refresh();
        }}
      />
    </Screen>
  );
}
