#!/usr/bin/env bash
# End-to-end run on the Android emulator against the local web backend.
#
# Needs: the emulator running (adb sees one device), the test build installed
# (EXPO_PUBLIC_API_URL=http://10.0.2.2:3140), `npm run dev` running in the web
# repo (../rimon-fit) on its local database rimon_fit_dev, and Maestro.
#
# The PIN is read from the web repo's gitignored .env.local and handed to
# Maestro through the environment. It is never printed or stored here.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
WEB="${WEB_REPO:-$HERE/../../rimon-fit}"
DB="${E2E_DB:-rimon_fit_dev}"
OUT="${E2E_OUT:-$HERE/../.maestro-output}"
PSQL="${PSQL:-psql}"
ADB="${ADB:-adb}"
APP=site.webchai.rimonfit
mkdir -p "$OUT"

PIN="$(grep -E '^APP_PIN=' "$WEB/.env.local" | head -1 | cut -d= -f2- | tr -d '"'"'"' \r')"
[ -n "$PIN" ] || { echo "No APP_PIN in $WEB/.env.local"; exit 1; }
export PIN

q() { "$PSQL" -d "$DB" -Atc "$1"; }
step() { printf '\n== %s\n' "$*"; }
ok() { printf '   PASS  %s\n' "$*"; }
fail() { printf '   FAIL  %s\n' "$*"; exit 1; }

flow() {
  local name="$1"
  shift
  if maestro --no-ansi test --debug-output "$OUT/debug" "$@" "$HERE/flows/$name.yaml" >"$OUT/$name.log" 2>&1; then
    ok "flow $name"
  else
    grep -vE 'key-[0-9]' "$OUT/$name.log" | tail -25
    fail "flow $name"
  fi
}

TODAY="$(TZ=Asia/Dhaka date +%F)"
ROT="$(q "select rotation_start from user_settings limit 1")"

# What the rotation says today should be (same rules as src/shared/rotation.ts):
# the day after the last finished one, and the other template of that day.
LAST_TYPE="$(q "select day_type from sessions where status='done' and date >= '$ROT' order by date desc, finished_at desc limit 1")"
case "$LAST_TYPE" in
  back_biceps) NEXT=chest_triceps ;;
  chest_triceps) NEXT=shoulders_legs ;;
  *) NEXT=back_biceps ;;
esac
LAST_VAR="$(q "select variant from sessions where status='done' and date >= '$ROT' and day_type='$NEXT' order by date desc, finished_at desc limit 1")"
if [ "$LAST_VAR" = "A" ]; then VAR=B; else VAR=A; fi
case "$NEXT" in
  back_biceps) LABEL="Back + Biceps"; NUM=1 ;;
  chest_triceps) LABEL="Chest + Triceps"; NUM=2 ;;
  *) LABEL="Shoulders + Legs"; NUM=3 ;;
esac
DOW="$(TZ=Asia/Dhaka date +%u)" # 5 = Friday
[ "$DOW" != 5 ] || { echo "Today is Friday (rest day); the logging steps expect a training day."; exit 1; }

EX="$(q "select ti.exercise_id from template_items ti join templates t on t.id = ti.template_id where t.day_type='$NEXT' and t.variant='$VAR' order by ti.position limit 3")"
FIRST_EX="$(echo "$EX" | sed -n 1p)"
SECOND_EX="$(echo "$EX" | sed -n 2p)"
THIRD_EX="$(echo "$EX" | sed -n 3p)"
FIRST_NAME="$(q "select name from exercises where id='$FIRST_EX'")"
THIRD_NAME="$(q "select name from exercises where id='$THIRD_EX'")"
CUSTOM_NAME="Landmine press $(date +%H%M%S)"
export EXPECT_DAY="$LABEL" EXPECT_PLAN="Up next · Day $NUM · Template $VAR" FIRST_EX SECOND_EX FIRST_NAME THIRD_NAME CUSTOM_NAME
ENVS=(-e PIN="$PIN" -e EXPECT_DAY="$EXPECT_DAY" -e EXPECT_PLAN="$EXPECT_PLAN" -e FIRST_EX="$FIRST_EX" -e SECOND_EX="$SECOND_EX" -e FIRST_NAME="$FIRST_NAME" -e THIRD_NAME="$THIRD_NAME" -e CUSTOM_NAME="$CUSTOM_NAME")
echo "Today $TODAY: expecting $LABEL ($VAR), first exercises $FIRST_EX, $SECOND_EX, $THIRD_EX"

session_id() { q "select id from sessions where date='$TODAY' order by started_at desc limit 1"; }
set_count() { local s; s="$(session_id)"; [ -n "$s" ] && q "select count(*) from sets st join session_exercises sx on sx.id = st.session_exercise_id where sx.session_id='$s'" || echo 0; }
wait_sets() { # wait until today's session has $1 sets in Postgres
  for _ in $(seq 1 60); do [ "$(set_count)" = "$1" ] && return 0; sleep 1; done
  return 1
}

"$ADB" shell cmd connectivity airplane-mode disable >/dev/null 2>&1 || true
"$ADB" shell cmd uimode night no >/dev/null 2>&1 || true
BEFORE_SESSIONS="$(q "select count(*) from sessions")"

step "1. Wrong PIN shows the tries left, then the right PIN signs in"
flow 01-sign-in "${ENVS[@]}"
"$ADB" shell pm grant "$APP" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true

step "2. Today shows the rotation's workout for $TODAY"
flow 02-today "${ENVS[@]}"

step "3. Log 3 sets, kill and relaunch: still there, and saved in Postgres"
flow 03-log-sets "${ENVS[@]}"
wait_sets 3 && ok "Postgres: today's session has $(set_count) sets" || fail "Postgres: expected 3 sets, found $(set_count)"
flow 03b-relaunch "${ENVS[@]}"

step "4. Airplane mode: log 2 more sets, restart, then reconnect"
"$ADB" shell cmd connectivity airplane-mode enable
sleep 4
flow 04-offline-log "${ENVS[@]}"
sleep 5
[ "$(set_count)" = 3 ] && ok "Postgres while offline: still 3 sets (nothing sent)" || fail "Postgres while offline: $(set_count) sets"
"$ADB" shell cmd connectivity airplane-mode disable
flow 04b-online "${ENVS[@]}"
wait_sets 5 && ok "Postgres after reconnect: $(set_count) sets" || fail "Postgres after reconnect: $(set_count) sets"
sleep 15
DUPES="$(q "select count(*) - count(distinct (session_exercise_id, position)) from sets st join session_exercises sx on sx.id = st.session_exercise_id where sx.session_id='$(session_id)'")"
[ "$(set_count)" = 5 ] && [ "$DUPES" = 0 ] && ok "Synced exactly once: 5 sets, 0 duplicates after 15 s" || fail "after reconnect: $(set_count) sets, $DUPES duplicates"

step "5. Rest timer notification while the app is in the background"
"$ADB" shell cmd notification allow_listener >/dev/null 2>&1 || true
flow 05-rest-timer "${ENVS[@]}"
FIRED=0
for _ in $(seq 1 40); do
  if "$ADB" shell dumpsys notification --noredact 2>/dev/null | grep -A40 "pkg=$APP" | grep -q "Rest over"; then FIRED=1; break; fi
  sleep 1
done
[ "$FIRED" = 1 ] && ok "notification 'Rest over' posted while the app was in the background" || fail "no rest notification"
"$ADB" shell cmd statusbar expand-notifications >/dev/null 2>&1 || true
sleep 2
"$ADB" exec-out screencap -p >"$OUT/rest-notification.png" || true
"$ADB" shell cmd statusbar collapse >/dev/null 2>&1 || true

step "6. Swap an exercise, finish; History and Records update"
flow 06-swap-finish "${ENVS[@]}"
SID="$(session_id)"
[ "$(q "select status from sessions where id='$SID'")" = done ] && ok "Postgres: session finished" || fail "session not finished"
SWAPS="$(q "select count(*) from session_exercises where session_id='$SID' and swapped_from is not null")"
[ "$SWAPS" -ge 1 ] && ok "Postgres: $SWAPS swapped exercise(s) saved" || fail "swap not saved"
PR="$(q "select max(st.weight_kg) from sets st join session_exercises sx on sx.id = st.session_exercise_id where sx.session_id='$SID' and sx.exercise_id='$FIRST_EX'")"
ok "Postgres: heaviest $FIRST_EX today ${PR} kg"

step "7. Weigh-in and calories"
flow 07-weigh-in-calories "${ENVS[@]}"
for _ in $(seq 1 30); do [ -n "$(q "select kcal from daily_logs where date='$TODAY' and kcal is not null")" ] && break; sleep 1; done
DAILY="$(q "select kcal || ' kcal, ' || protein_g || ' g protein' from daily_logs where date='$TODAY'")"
WEIGHT="$(q "select weight_kg from body_weights where date='$TODAY'")"
[ -n "$DAILY" ] && ok "Postgres daily_logs $TODAY: $DAILY" || fail "daily log not saved"
[ -n "$WEIGHT" ] && ok "Postgres body_weights $TODAY: $WEIGHT kg" || fail "weigh-in not saved"

step "8. Add a custom exercise"
flow 08-custom-exercise "${ENVS[@]}"
[ "$(q "select count(*) from exercises where user_id is not null and name='$CUSTOM_NAME'")" = 1 ] && ok "Postgres: custom exercise '$CUSTOM_NAME' saved" || fail "custom exercise missing"

step "9. Sign out returns to the PIN pad"
flow 09-sign-out "${ENVS[@]}"

AFTER_SESSIONS="$(q "select count(*) from sessions")"
printf '\nAll steps passed. Sessions in %s: %s before, %s after.\n' "$DB" "$BEFORE_SESSIONS" "$AFTER_SESSIONS"
