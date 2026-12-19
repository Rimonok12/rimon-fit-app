import { defineDict } from "../core";

export const history = defineDict({
  en: {
    title: "History",
    logged: "{n} workouts logged",
    empty: "No workouts yet. Your first one shows up here.",
    weekOf: "Week of {date}",
    weekTotals: "{sets} sets · {t} t",
    itemMeta: "{date} · {ex} exercises · {sets} sets",
    inProgress: "in progress",
    lockedOlder: "Older workouts",
    lockedOlderBody: "Free shows the last 30 days. Your older workouts are kept safe; Pro shows your full history.",
  },
  bn: {
    title: "ইতিহাস",
    logged: "মোট {n}টা ওয়ার্কআউট",
    empty: "এখনো কোনো ওয়ার্কআউট নেই। প্রথমটা শেষ করলেই এখানে দেখাবে।",
    weekOf: "{date}-এর সপ্তাহ",
    weekTotals: "{sets} সেট · {t} টন",
    itemMeta: "{date} · {ex}টা এক্সারসাইজ · {sets} সেট",
    inProgress: "চলছে",
    lockedOlder: "পুরোনো ওয়ার্কআউট",
    lockedOlderBody: "ফ্রি ভার্সনে শেষ ৩০ দিন দেখা যায়। পুরোনোগুলো নিরাপদে রাখা আছে; Pro নিলে পুরো ইতিহাস দেখবেন।",
  },
});
