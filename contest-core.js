// Contest Scout data rules, with no page code. The page, the assistant and the bridge use them.
import { CONTESTS, CHECKED_ON } from "./data.js";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const CATEGORIES = ["plan", "video", "design", "code", "writing"];
const AI_LABEL = {
  "allowed": "AI allowed",
  "allowed-with-disclosure": "AI allowed, must disclose",
  "banned": "Generative AI banned",
  "not-stated": "AI rule not stated",
};

/** Page state and the operations the page and the assistant share. */
export class ContestPage {
  constructor() {
    this.shortlist = this.loadShortlist();
    this.version = 0;
    this.listeners = [];
  }

  loadShortlist() {
    try {
      const raw = JSON.parse(localStorage.getItem("contest-scout-shortlist") || "[]");
      return raw.filter((id) => CONTESTS.some((c) => c.id === id));
    } catch {
      return [];
    }
  }

  saveShortlist() {
    try { localStorage.setItem("contest-scout-shortlist", JSON.stringify(this.shortlist)); } catch { /* private mode */ }
  }

  onChange(fn) { this.listeners.push(fn); }
  changed() { this.version += 1; this.saveShortlist(); this.listeners.forEach((fn) => fn()); }

  /** Today, as a Date. Tests pin it; the page uses the real clock. */
  now() { return new Date(); }

  contestIds() { return CONTESTS.map((c) => c.id); }
  categories() { return CATEGORIES.slice(); }

  /** Days left until a deadline, from now (negative when closed). */
  daysLeft(c, now = this.now()) {
    return Math.ceil((new Date(c.deadline) - now) / 86400000);
  }

  summary(c, now = this.now()) {
    const left = this.daysLeft(c, now);
    return {
      id: c.id, name: c.name, nameKo: c.nameKo, organizer: c.organizer, category: c.category,
      deadlineKST: c.deadline, status: left < 0 ? "closed" : "open", daysLeft: left,
      firstPrize: c.firstPrize, aiPolicy: c.aiPolicy, aiPolicyLabel: AI_LABEL[c.aiPolicy],
      eligibility: c.eligibility, team: c.team, hasOfflineEvents: c.offline.length > 0,
      shortlisted: this.shortlist.includes(c.id),
    };
  }

  /** Read the page: data date, shortlist and version. */
  getState() {
    return {
      checkedOn: CHECKED_ON,
      today: new Date(this.now().getTime() + 9 * 3600000).toISOString().slice(0, 10),
      timezone: "Asia/Seoul (UTC+9)",
      contestCount: CONTESTS.length,
      shortlist: this.shortlist.map((id) => this.summary(CONTESTS.find((c) => c.id === id))),
      version: this.version,
    };
  }

  /** Filter contests. Every filter is optional. */
  searchContests(f = {}) {
    const q = (f.query || "").trim().toLowerCase();
    const now = this.now();
    const rows = CONTESTS.filter((c) => {
      if (q && !`${c.name} ${c.nameKo} ${c.organizer} ${c.deliverable}`.toLowerCase().includes(q)) return false;
      if (f.category && c.category !== f.category) return false;
      if (f.cashOnly && !c.firstPrize.cash) return false;
      if (f.excludeAiBanned && c.aiPolicy === "banned") return false;
      if (f.openOnly && this.daysLeft(c, now) < 0) return false;
      if (f.noOfflineEvents && c.offline.length > 0) return false;
      if (f.deadlineBefore && new Date(c.deadline) > new Date(`${f.deadlineBefore}T23:59:59+09:00`)) return false;
      return true;
    }).sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
    return { ok: true, count: rows.length, contests: rows.map((c) => this.summary(c, now)) };
  }

  /** Full detail for one contest. */
  getContest(id) {
    const c = CONTESTS.find((x) => x.id === id);
    if (!c) return { ok: false, reason: `No contest with id "${id}".`, field: "id" };
    return { ok: true, contest: { ...this.summary(c), deliverable: c.deliverable, offlineEvents: c.offline, source: c.source, checkedOn: CHECKED_ON } };
  }

  addToShortlist(id) {
    if (!CONTESTS.some((c) => c.id === id)) return { ok: false, reason: `No contest with id "${id}".`, field: "id" };
    if (this.shortlist.includes(id)) return { ok: false, reason: "It is already in the plan.", field: "id" };
    this.shortlist.push(id);
    this.changed();
    return { ok: true, added: id, state: this.getState() };
  }

  removeFromShortlist(id) {
    if (!this.shortlist.includes(id)) return { ok: false, reason: "It is not in the plan.", field: "id" };
    this.shortlist = this.shortlist.filter((x) => x !== id);
    this.changed();
    return { ok: true, removed: id, state: this.getState() };
  }

  /**
   * Find clashes for the visitor's real life.
   * busyWeekdays: 0=Sun … 6=Sat, days the visitor cannot attend in person, until busyUntil (YYYY-MM-DD, KST).
   * scope: "plan" checks the shortlist only, "all" checks every open contest.
   */
  findConflicts({ busyWeekdays = [], busyUntil = null, scope = "plan", windowDays = 3 } = {}) {
    if (busyWeekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return { ok: false, reason: "Weekdays must be numbers 0 (Sun) to 6 (Sat).", field: "busyWeekdays" };
    if (busyUntil && !/^\d{4}-\d{2}-\d{2}$/.test(busyUntil)) return { ok: false, reason: "busyUntil must look like 2026-12-10.", field: "busyUntil" };
    const now = this.now();
    const pool = (scope === "all" ? CONTESTS : CONTESTS.filter((c) => this.shortlist.includes(c.id))).filter((c) => this.daysLeft(c, now) >= 0);
    if (!pool.length) return { ok: true, scope, checked: 0, eventClashes: [], deadlineCrunches: [], note: scope === "plan" ? "The plan is empty." : "No open contests." };
    const limit = busyUntil ? new Date(`${busyUntil}T23:59:59+09:00`) : null;
    const eventClashes = [];
    for (const c of pool) {
      for (const ev of c.offline) {
        const hits = [];
        for (let d = new Date(`${ev.start}T12:00:00+09:00`); d <= new Date(`${ev.end}T12:00:00+09:00`); d = new Date(d.getTime() + 86400000)) {
          const wd = d.getUTCDay();
          if (busyWeekdays.includes(wd) && (!limit || d <= limit)) hits.push({ date: d.toISOString().slice(0, 10), weekday: DAY_NAMES[wd] });
        }
        if (!hits.length) continue;
        if (ev.flexible) {
          // The exact day is not announced: one "possible" clash for the whole window.
          eventClashes.push({ id: c.id, name: c.name, possible: true, window: `${ev.start} to ${ev.end}`, busyDaysInWindow: hits.length, event: ev.what });
        } else {
          hits.forEach((h) => eventClashes.push({ id: c.id, name: c.name, possible: false, date: h.date, weekday: h.weekday, event: ev.what }));
        }
      }
    }
    const sorted = pool.slice().sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
    const deadlineCrunches = [];
    for (let i = 0; i < sorted.length; i++) {
      const group = sorted.filter((c) => {
        const gap = (new Date(c.deadline) - new Date(sorted[i].deadline)) / 86400000;
        return gap >= 0 && gap <= windowDays;
      });
      if (group.length >= 2 && !deadlineCrunches.some((g) => g.ids.join() === group.map((c) => c.id).join())) {
        deadlineCrunches.push({ from: sorted[i].deadline.slice(0, 10), ids: group.map((c) => c.id), names: group.map((c) => c.name) });
      }
    }
    return { ok: true, scope, checked: pool.length, busyWeekdays: busyWeekdays.map((d) => DAY_NAMES[d]), busyUntil, eventClashes, deadlineCrunches: deadlineCrunches.filter((g, i, all) => !all.some((h, j) => j !== i && h.ids.length > g.ids.length && g.ids.every((id) => h.ids.includes(id)))) };
  }

  /** iCalendar text for the plan: deadlines plus in-person events. */
  calendarIcs() {
    const stamp = this.now().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Contest Scout//EN"];
    for (const id of this.shortlist) {
      const c = CONTESTS.find((x) => x.id === id);
      const due = new Date(c.deadline).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
      lines.push("BEGIN:VEVENT", `UID:${c.id}-deadline@contest-scout`, `DTSTAMP:${stamp}`, `DTSTART:${due}`, `DTEND:${due}`, `SUMMARY:Deadline: ${c.name}`, `URL:${c.source}`,
        "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "DESCRIPTION:Deadline tomorrow", "END:VALARM", "END:VEVENT");
      c.offline.forEach((ev, i) => {
        const end = new Date(`${ev.end}T00:00:00Z`); end.setUTCDate(end.getUTCDate() + 1);
        lines.push("BEGIN:VEVENT", `UID:${c.id}-event${i}@contest-scout`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ev.start.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${end.toISOString().slice(0, 10).replace(/-/g, "")}`, `SUMMARY:${c.name}: ${ev.what}`, "END:VEVENT");
      });
    }
    lines.push("END:VCALENDAR");
    return { ok: true, events: lines.filter((l) => l === "BEGIN:VEVENT").length, ics: lines.join("\r\n") };
  }
}

export class App {
  static page = new ContestPage();
}

