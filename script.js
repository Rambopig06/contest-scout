// Contest Scout page. The page buttons and the assistant call the same App.page methods.
import { App } from "./contest-core.js";
export { App };

// ───────── Rendering (the page works without the assistant)
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
const money = (p) => p.currency === "USD" ? `$${p.amount.toLocaleString("en-US")}` : `₩${p.amount.toLocaleString("en-US")}`;

function filters() {
  return {
    query: $("#q").value,
    category: $("#cat").value || undefined,
    excludeAiBanned: $("#noBan").checked,
    openOnly: $("#open").checked,
    noOfflineEvents: $("#online").checked,
  };
}

function render() {
  const page = App.page;
  const res = page.searchContests(filters());
  $("#count").textContent = `${res.count} of ${page.getState().contestCount} contests`;
  $("#list").innerHTML = res.contests.map((c) => `
    <article class="card ${c.status}">
      <div class="row"><span class="tag ${c.category}">${c.category}</span><span class="due">${c.status === "closed" ? "Closed" : `D-${c.daysLeft}`}</span></div>
      <h3>${esc(c.name)}</h3><p class="ko">${esc(c.nameKo)}</p>
      <dl><dt>1st prize</dt><dd>${money(c.firstPrize)} cash</dd><dt>Deadline (KST)</dt><dd>${c.deadlineKST.slice(0, 16).replace("T", " ")}</dd>
      <dt>Who</dt><dd>${esc(c.eligibility)} · ${esc(c.team)}</dd><dt>AI</dt><dd class="ai ${c.aiPolicy}">${esc(c.aiPolicyLabel)}</dd></dl>
      <div class="row"><button data-id="${c.id}" class="detail">Details</button>
      ${c.shortlisted ? `<button data-id="${c.id}" class="remove">Remove from plan</button>` : `<button data-id="${c.id}" class="add" ${c.status === "closed" ? "disabled" : ""}>Add to plan</button>`}</div>
    </article>`).join("");
  const st = page.getState();
  $("#plan").innerHTML = st.shortlist.length ? st.shortlist.map((c) => `<li><b>${esc(c.name)}</b><span>${c.deadlineKST.slice(0, 10)} · ${c.status === "closed" ? "closed" : `D-${c.daysLeft}`}</span></li>`).join("") : `<li class="empty">Nothing yet. Add contests from the list.</li>`;
  renderConflicts();
}

function renderConflicts() {
  const busy = [...document.querySelectorAll(".wd:checked")].map((x) => Number(x.value));
  const r = App.page.findConflicts({ busyWeekdays: busy, busyUntil: $("#until").value || null });
  const out = [];
  r.eventClashes.forEach((x) => out.push(x.possible
    ? `<li class="warn">Possible clash — ${esc(x.name)}: ${esc(x.event)} (${x.window})</li>`
    : `<li class="bad">${esc(x.name)}: ${esc(x.event)} on ${x.weekday} ${x.date}</li>`));
  r.deadlineCrunches.forEach((g) => out.push(`<li class="warn">${g.ids.length} deadlines within 3 days from ${g.from}: ${g.names.map(esc).join(", ")}</li>`));
  $("#conflicts").innerHTML = out.join("") || `<li class="ok">${r.checked ? "No clashes found." : esc(r.note || "")}</li>`;
}

function showDetail(id) {
  const r = App.page.getContest(id);
  if (!r.ok) return;
  const c = r.contest;
  $("#detail").innerHTML = `<h3>${esc(c.name)}</h3><p class="ko">${esc(c.nameKo)} · ${esc(c.organizer)}</p><p>${esc(c.deliverable)}</p>
    <p><b>In-person events:</b> ${c.offlineEvents.length ? c.offlineEvents.map((e) => `${e.start}${e.end !== e.start ? `–${e.end}` : ""} ${esc(e.what)}`).join("; ") : "none (online only)"}</p>
    <p><a href="${esc(c.source)}" target="_blank" rel="noopener">Official notice ↗</a> · checked ${c.checkedOn}. Always confirm on the official page.</p>`;
  $("#detail").hidden = false;
}

function boot() {
  ["#q", "#cat", "#noBan", "#open", "#online"].forEach((s) => $(s).addEventListener("input", render));
  document.querySelectorAll(".wd, #until").forEach((el) => el.addEventListener("input", renderConflicts));
  $("#list").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.classList.contains("add")) App.page.addToShortlist(b.dataset.id);
    if (b.classList.contains("remove")) App.page.removeFromShortlist(b.dataset.id);
    if (b.classList.contains("detail")) showDetail(b.dataset.id);
  });
  $("#ics").addEventListener("click", () => {
    const r = App.page.calendarIcs();
    if (!r.events) { alert("Add contests to your plan first."); return; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([r.ics], { type: "text/calendar" }));
    a.download = "contest-plan.ics"; a.click(); URL.revokeObjectURL(a.href);
  });
  App.page.onChange(render);
  render();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
}
