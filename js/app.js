import {
  watchAuth,
  login,
  logout,
  resetPassword,
  listenTemplates,
  addTemplate,
  updateTemplate,
  deleteTemplate,
  listenExtrasRange,
  addExtra,
  updateExtra,
  deleteExtra,
  listenEntriesRange,
  setEntry,
  listenAppointmentsRange,
  addAppointment,
  updateAppointment,
  deleteAppointment,
} from "./db.js";
import { ALLOWED_EMAIL } from "./firebase-config.js";
import {
  WEEKDAY_NAMES,
  isoWeekday,
  toDateKey,
  fromDateKey,
  addDays,
  startOfWeek,
  formatHuman,
  formatShort,
  isSameDate,
} from "./date-utils.js";

const COLORS = { red: "#e2615b", blue: "#4a90d9", green: "#3fcf8e", yellow: "#e0c341" };
const RANGE_BACK_DAYS = 120;
const RANGE_FWD_DAYS = 240;

const el = (id) => document.getElementById(id);

const loginScreen = el("login-screen");
const appScreen = el("app-screen");
const loginEmail = el("login-email");
const loginPassword = el("login-password");
const loginBtn = el("login-btn");
const resetBtn = el("reset-btn");
const loginError = el("login-error");
const logoutBtn = el("logout-btn");

const dayLabel = el("day-label");
const dayList = el("day-list");
const dayPrevBtn = el("day-prev");
const dayNextBtn = el("day-next");
const addExtraBtn = el("add-extra-btn");
const addTerminBtn = el("add-termin-btn");

const weekLabel = el("week-label");
const weekGrid = el("week-grid");
const weekPrevBtn = el("week-prev");
const weekNextBtn = el("week-next");

const templateList = el("template-list");
const addTemplateBtn = el("add-template-btn");

const reviewLabel = el("review-label");
const reviewSummary = el("review-summary");
const reviewList = el("review-list");
const reviewPrevBtn = el("review-prev");
const reviewNextBtn = el("review-next");

const modalOverlay = el("modal-overlay");
const modalBox = el("modal-box");
const tabBtns = document.querySelectorAll(".tab-btn");

const state = {
  templates: [],
  extras: [],
  entries: [],
  appointments: [],
  selectedDate: new Date(),
  weekStart: startOfWeek(new Date()),
  reviewWeekStart: startOfWeek(new Date()),
  currentView: "heute",
};

let unsubTemplates = null;
let unsubExtras = null;
let unsubEntries = null;
let unsubAppointments = null;
let loadedRange = null;

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

function formatMinutes(min) {
  if (min === null || min === undefined || min === "") return "";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h && m) return `${h}h ${m}min`;
  if (h) return `${h}h`;
  return `${m}min`;
}

function entryKey(dateKey, sourceType, sourceId) {
  return `${dateKey}_${sourceType}_${sourceId}`;
}

function findEntry(dateKey, sourceType, sourceId) {
  return state.entries.find(
    (e) => e.date === dateKey && e.sourceType === sourceType && e.sourceId === sourceId
  );
}

function buildDayItems(dateKey) {
  const wd = isoWeekday(fromDateKey(dateKey));
  const fromTemplates = state.templates
    .filter((t) => t.weekday === wd)
    .map((t) => ({
      sourceType: "template",
      sourceId: t.id,
      time: t.time || "",
      title: t.title,
      trackMinutes: !!t.trackMinutes,
      plannedMinutes: t.plannedMinutes ?? null,
    }));
  const fromExtras = state.extras
    .filter((e) => e.date === dateKey)
    .map((e) => ({
      sourceType: "extra",
      sourceId: e.id,
      time: e.time || "",
      title: e.title,
      trackMinutes: !!e.trackMinutes,
      plannedMinutes: e.plannedMinutes ?? null,
    }));
  const items = [...fromTemplates, ...fromExtras];
  items.sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
  return items;
}

// ---------------- Data range management ----------------

function computeRange(centerDate) {
  return {
    from: toDateKey(addDays(centerDate, -RANGE_BACK_DAYS)),
    to: toDateKey(addDays(centerDate, RANGE_FWD_DAYS)),
  };
}

function ensureRange(centerDate) {
  const key = toDateKey(centerDate);
  if (loadedRange && key >= loadedRange.from && key <= loadedRange.to) return;
  const range = computeRange(centerDate);
  loadedRange = range;
  if (unsubExtras) unsubExtras();
  if (unsubEntries) unsubEntries();
  if (unsubAppointments) unsubAppointments();
  unsubExtras = listenExtrasRange(range.from, range.to, (data) => {
    state.extras = data;
    renderCurrentView();
  });
  unsubEntries = listenEntriesRange(range.from, range.to, (data) => {
    state.entries = data;
    renderCurrentView();
  });
  unsubAppointments = listenAppointmentsRange(range.from, range.to, (data) => {
    state.appointments = data;
    renderCurrentView();
  });
}

// ---------------- View switching ----------------

function switchView(name) {
  state.currentView = name;
  document.querySelectorAll(".view").forEach((v) => (v.hidden = v.id !== "view-" + name));
  tabBtns.forEach((b) => b.classList.toggle("active", b.dataset.view === name));
  renderCurrentView();
}

function renderCurrentView() {
  if (state.currentView === "heute") renderHeute();
  else if (state.currentView === "woche") renderWoche();
  else if (state.currentView === "vorlagen") renderVorlagen();
  else if (state.currentView === "rueckblick") renderRueckblick();
}

tabBtns.forEach((btn) => (btn.onclick = () => switchView(btn.dataset.view)));

// ---------------- Cards ----------------

function toggleDone(entry, item, dateKey) {
  const next = entry?.status === "done" ? null : "done";
  setEntry(entryKey(dateKey, item.sourceType, item.sourceId), {
    date: dateKey,
    sourceType: item.sourceType,
    sourceId: item.sourceId,
    status: next,
  });
}

function toggleSkip(entry, item, dateKey) {
  const next = entry?.status === "skipped" ? null : "skipped";
  setEntry(entryKey(dateKey, item.sourceType, item.sourceId), {
    date: dateKey,
    sourceType: item.sourceType,
    sourceId: item.sourceId,
    status: next,
  });
}

function setActual(item, dateKey, minutes) {
  setEntry(entryKey(dateKey, item.sourceType, item.sourceId), {
    date: dateKey,
    sourceType: item.sourceType,
    sourceId: item.sourceId,
    actualMinutes: minutes,
  });
}

function createTaskCard(item, dateKey) {
  const entry = findEntry(dateKey, item.sourceType, item.sourceId);
  const status = entry?.status;
  const card = document.createElement("div");
  card.className = "card" + (status === "done" ? " done" : "") + (status === "skipped" ? " skipped" : "");
  const planLabel = item.trackMinutes
    ? item.plannedMinutes
      ? `<span class="tag">Geplant: ${formatMinutes(item.plannedMinutes)}</span>`
      : `<span class="tag">Zeit tracken</span>`
    : "";
  card.innerHTML = `
    <div class="card-row">
      <div class="card-time">${esc(item.time)}</div>
      <div class="card-title">${esc(item.title)}${planLabel}</div>
      <div class="card-actions">
        <button class="toggle-btn btn-done ${status === "done" ? "on-done" : ""}">✓</button>
        <button class="toggle-btn btn-skip ${status === "skipped" ? "on-skip" : ""}">✗</button>
        ${item.sourceType === "extra" ? '<button class="toggle-btn btn-del">🗑</button>' : ""}
      </div>
    </div>
    ${
      item.trackMinutes
        ? `<div class="minutes-row"><span>Ist:</span><input type="number" min="0" step="5" class="actual-input" value="${
            entry?.actualMinutes ?? ""
          }" placeholder="Min."/><span>Minuten</span></div>`
        : ""
    }
  `;
  card.querySelector(".btn-done").onclick = () => toggleDone(entry, item, dateKey);
  card.querySelector(".btn-skip").onclick = () => toggleSkip(entry, item, dateKey);
  const delBtn = card.querySelector(".btn-del");
  if (delBtn) {
    delBtn.onclick = async (e) => {
      e.stopPropagation();
      if (confirm("Diese Aufgabe für diesen Tag löschen?")) await deleteExtra(item.sourceId);
    };
  }
  const minInput = card.querySelector(".actual-input");
  if (minInput) {
    minInput.onchange = () => setActual(item, dateKey, minInput.value ? Number(minInput.value) : null);
  }
  if (item.sourceType === "extra") {
    card.querySelector(".card-title").onclick = () =>
      openExtraModal(dateKey, state.extras.find((x) => x.id === item.sourceId));
  }
  return card;
}

function createAppointmentCard(appt) {
  const card = document.createElement("div");
  card.className = "card" + (appt.done ? " done" : "");
  card.innerHTML = `
    <div class="card-row">
      <div class="card-time">${esc(appt.time)}</div>
      <div class="card-title"><span class="color-dot" style="background:${
        COLORS[appt.color] || COLORS.blue
      }"></span> ${esc(appt.title)}</div>
      <div class="card-actions">
        <button class="toggle-btn btn-done ${appt.done ? "on-done" : ""}">✓</button>
        <button class="toggle-btn btn-del">🗑</button>
      </div>
    </div>
  `;
  card.querySelector(".btn-done").onclick = () => updateAppointment(appt.id, { done: !appt.done });
  card.querySelector(".btn-del").onclick = async (e) => {
    e.stopPropagation();
    if (confirm("Termin löschen?")) await deleteAppointment(appt.id);
  };
  card.querySelector(".card-title").onclick = () => openTerminModal(appt.date, appt);
  return card;
}

// ---------------- Heute ----------------

function renderHeute() {
  const dateKey = toDateKey(state.selectedDate);
  dayLabel.textContent =
    formatHuman(state.selectedDate) + (isSameDate(state.selectedDate, new Date()) ? " · Heute" : "");
  dayList.innerHTML = "";
  const items = buildDayItems(dateKey);
  const appts = state.appointments.filter((a) => a.date === dateKey);
  if (!items.length && !appts.length) {
    dayList.innerHTML = '<div class="empty-hint">Nichts geplant für diesen Tag.</div>';
    return;
  }
  const combined = [
    ...items.map((item) => ({ type: "task", item })),
    ...appts.map((item) => ({ type: "appt", item })),
  ];
  combined.sort((a, b) => (a.item.time || "99:99").localeCompare(b.item.time || "99:99"));
  combined.forEach((c) => {
    dayList.appendChild(c.type === "task" ? createTaskCard(c.item, dateKey) : createAppointmentCard(c.item));
  });
}

dayPrevBtn.onclick = () => {
  state.selectedDate = addDays(state.selectedDate, -1);
  ensureRange(state.selectedDate);
  renderHeute();
};
dayNextBtn.onclick = () => {
  state.selectedDate = addDays(state.selectedDate, 1);
  ensureRange(state.selectedDate);
  renderHeute();
};
addExtraBtn.onclick = () => openExtraModal(toDateKey(state.selectedDate), null);
addTerminBtn.onclick = () => openTerminModal(toDateKey(state.selectedDate), null);

// ---------------- Woche ----------------

function renderWoche() {
  weekLabel.textContent = `${formatShort(state.weekStart)} – ${formatShort(addDays(state.weekStart, 6))}`;
  weekGrid.innerHTML = "";
  for (let i = 0; i < 7; i++) {
    const d = addDays(state.weekStart, i);
    const dateKey = toDateKey(d);
    const items = buildDayItems(dateKey);
    const appts = state.appointments.filter((a) => a.date === dateKey);
    const total = items.length + appts.length;
    const doneCount =
      items.filter((it) => findEntry(dateKey, it.sourceType, it.sourceId)?.status === "done").length +
      appts.filter((a) => a.done).length;
    const row = document.createElement("div");
    row.className = "week-day-row" + (isSameDate(d, new Date()) ? " is-today" : "");
    row.innerHTML = `
      <div><div class="week-day-name">${WEEKDAY_NAMES[i]}</div><div class="week-day-date">${formatShort(d)}</div></div>
      <div class="week-day-stats">${total ? doneCount + "/" + total + " erledigt" : "—"}</div>
    `;
    row.onclick = () => {
      state.selectedDate = d;
      switchView("heute");
    };
    weekGrid.appendChild(row);
  }
}

weekPrevBtn.onclick = () => {
  state.weekStart = addDays(state.weekStart, -7);
  ensureRange(state.weekStart);
  renderWoche();
};
weekNextBtn.onclick = () => {
  state.weekStart = addDays(state.weekStart, 7);
  ensureRange(state.weekStart);
  renderWoche();
};

// ---------------- Vorlagen ----------------

function renderVorlagen() {
  templateList.innerHTML = "";
  const byWeekday = {};
  state.templates.forEach((t) => {
    (byWeekday[t.weekday] = byWeekday[t.weekday] || []).push(t);
  });
  let any = false;
  for (let wd = 0; wd < 7; wd++) {
    const list = (byWeekday[wd] || []).slice().sort((a, b) => (a.time || "").localeCompare(b.time || ""));
    if (!list.length) continue;
    any = true;
    const title = document.createElement("div");
    title.className = "template-group-title";
    title.textContent = WEEKDAY_NAMES[wd];
    templateList.appendChild(title);
    list.forEach((t) => {
      const card = document.createElement("div");
      card.className = "card";
      card.innerHTML = `
        <div class="card-row">
          <div class="card-time">${esc(t.time)}</div>
          <div class="card-title">${esc(t.title)}${
        t.trackMinutes && t.plannedMinutes
          ? `<span class="tag">${formatMinutes(t.plannedMinutes)}</span>`
          : ""
      }</div>
        </div>
      `;
      card.onclick = () => openTemplateModal(t);
      templateList.appendChild(card);
    });
  }
  if (!any) {
    templateList.innerHTML = '<div class="empty-hint">Noch keine Vorlagen. Leg deine Standard-Woche an!</div>';
  }
}

addTemplateBtn.onclick = () => openTemplateModal(null);

// ---------------- Rückblick ----------------

function renderRueckblick() {
  reviewLabel.textContent = `${formatShort(state.reviewWeekStart)} – ${formatShort(
    addDays(state.reviewWeekStart, 6)
  )}`;
  reviewList.innerHTML = "";
  let total = 0,
    done = 0,
    skipped = 0,
    plannedSum = 0,
    actualSum = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(state.reviewWeekStart, i);
    const dateKey = toDateKey(d);
    const items = buildDayItems(dateKey);
    const appts = state.appointments.filter((a) => a.date === dateKey);
    if (!items.length && !appts.length) continue;
    const header = document.createElement("div");
    header.className = "template-group-title";
    header.textContent = `${WEEKDAY_NAMES[i]}, ${formatShort(d)}`;
    reviewList.appendChild(header);
    const combined = [
      ...items.map((item) => ({ type: "task", item })),
      ...appts.map((item) => ({ type: "appt", item })),
    ];
    combined.sort((a, b) => (a.item.time || "99:99").localeCompare(b.item.time || "99:99"));
    combined.forEach((c) => {
      total++;
      if (c.type === "task") {
        const entry = findEntry(dateKey, c.item.sourceType, c.item.sourceId);
        if (entry?.status === "done") done++;
        if (entry?.status === "skipped") skipped++;
        if (c.item.trackMinutes && c.item.plannedMinutes) plannedSum += c.item.plannedMinutes;
        if (c.item.trackMinutes && entry?.actualMinutes) actualSum += entry.actualMinutes;
        reviewList.appendChild(createTaskCard(c.item, dateKey));
      } else {
        if (c.item.done) done++;
        reviewList.appendChild(createAppointmentCard(c.item));
      }
    });
  }
  if (!reviewList.children.length) {
    reviewList.innerHTML = '<div class="empty-hint">Nichts in dieser Woche geplant.</div>';
  }
  reviewSummary.innerHTML = `
    <div><div class="stat-num">${done}/${total}</div><div class="stat-label">Erledigt</div></div>
    <div><div class="stat-num">${skipped}</div><div class="stat-label">Verpasst</div></div>
    <div><div class="stat-num">${formatMinutes(actualSum) || "0min"} / ${
    formatMinutes(plannedSum) || "0min"
  }</div><div class="stat-label">Ist / Plan Zeit</div></div>
  `;
}

reviewPrevBtn.onclick = () => {
  state.reviewWeekStart = addDays(state.reviewWeekStart, -7);
  ensureRange(state.reviewWeekStart);
  renderRueckblick();
};
reviewNextBtn.onclick = () => {
  state.reviewWeekStart = addDays(state.reviewWeekStart, 7);
  ensureRange(state.reviewWeekStart);
  renderRueckblick();
};

// ---------------- Modals ----------------

function showModal(renderFn) {
  modalBox.innerHTML = "";
  renderFn(modalBox);
  modalOverlay.hidden = false;
}
function closeModal() {
  modalOverlay.hidden = true;
  modalBox.innerHTML = "";
}
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) closeModal();
});

function openTemplateModal(existing) {
  const isEdit = !!existing;
  showModal((box) => {
    box.innerHTML = `
      <h3>${isEdit ? "Vorlage bearbeiten" : "Neue Vorlage"}</h3>
      <label class="field-label">Wochentag</label>
      <select id="m-weekday">${WEEKDAY_NAMES.map(
        (n, i) => `<option value="${i}" ${existing && existing.weekday === i ? "selected" : ""}>${n}</option>`
      ).join("")}</select>
      <label class="field-label">Uhrzeit</label>
      <input id="m-time" type="time" value="${existing?.time || ""}" />
      <label class="field-label">Titel</label>
      <input id="m-title" type="text" placeholder="z.B. Sport" value="${esc(existing?.title || "")}" />
      <div class="checkbox-row"><input id="m-track" type="checkbox" ${
        existing?.trackMinutes ? "checked" : ""
      }/> <label for="m-track">Zeit tracken (geplante Dauer)</label></div>
      <label class="field-label">Geplante Minuten (optional, z.B. 180 = 3 Std.)</label>
      <input id="m-minutes" type="number" min="0" step="5" value="${existing?.plannedMinutes ?? ""}" />
      <div class="modal-actions">
        ${isEdit ? '<button id="m-delete" class="btn danger">Löschen</button>' : ""}
        <button id="m-cancel" class="btn small">Abbrechen</button>
        <button id="m-save" class="btn primary">Speichern</button>
      </div>
    `;
    box.querySelector("#m-cancel").onclick = closeModal;
    if (isEdit) {
      box.querySelector("#m-delete").onclick = async () => {
        if (confirm("Vorlage wirklich löschen?")) {
          await deleteTemplate(existing.id);
          closeModal();
        }
      };
    }
    box.querySelector("#m-save").onclick = async () => {
      const weekday = Number(box.querySelector("#m-weekday").value);
      const time = box.querySelector("#m-time").value;
      const title = box.querySelector("#m-title").value.trim();
      const trackMinutes = box.querySelector("#m-track").checked;
      const minutesVal = box.querySelector("#m-minutes").value;
      const plannedMinutes = minutesVal ? Number(minutesVal) : null;
      if (!title) {
        alert("Bitte Titel eingeben");
        return;
      }
      const data = { weekday, time, title, trackMinutes, plannedMinutes };
      if (isEdit) await updateTemplate(existing.id, data);
      else await addTemplate(data);
      closeModal();
    };
  });
}

function openExtraModal(dateKey, existing) {
  const isEdit = !!existing;
  showModal((box) => {
    box.innerHTML = `
      <h3>${isEdit ? "Aufgabe bearbeiten" : "Zusätzliche Aufgabe"}</h3>
      <label class="field-label">Datum</label>
      <input id="m-date" type="date" value="${existing?.date || dateKey}" />
      <label class="field-label">Uhrzeit</label>
      <input id="m-time" type="time" value="${existing?.time || ""}" />
      <label class="field-label">Titel</label>
      <input id="m-title" type="text" placeholder="z.B. Auto tanken" value="${esc(existing?.title || "")}" />
      <div class="checkbox-row"><input id="m-track" type="checkbox" ${
        existing?.trackMinutes ? "checked" : ""
      }/> <label for="m-track">Zeit tracken</label></div>
      <label class="field-label">Geplante Minuten (optional)</label>
      <input id="m-minutes" type="number" min="0" step="5" value="${existing?.plannedMinutes ?? ""}" />
      <div class="modal-actions">
        ${isEdit ? '<button id="m-delete" class="btn danger">Löschen</button>' : ""}
        <button id="m-cancel" class="btn small">Abbrechen</button>
        <button id="m-save" class="btn primary">Speichern</button>
      </div>
    `;
    box.querySelector("#m-cancel").onclick = closeModal;
    if (isEdit) {
      box.querySelector("#m-delete").onclick = async () => {
        if (confirm("Löschen?")) {
          await deleteExtra(existing.id);
          closeModal();
        }
      };
    }
    box.querySelector("#m-save").onclick = async () => {
      const date = box.querySelector("#m-date").value;
      const time = box.querySelector("#m-time").value;
      const title = box.querySelector("#m-title").value.trim();
      const trackMinutes = box.querySelector("#m-track").checked;
      const minutesVal = box.querySelector("#m-minutes").value;
      if (!title || !date) {
        alert("Bitte Datum und Titel angeben");
        return;
      }
      const data = { date, time, title, trackMinutes, plannedMinutes: minutesVal ? Number(minutesVal) : null };
      ensureRange(fromDateKey(date));
      if (isEdit) await updateExtra(existing.id, data);
      else await addExtra(data);
      closeModal();
    };
  });
}

function openTerminModal(dateKey, existing) {
  const isEdit = !!existing;
  let selectedColor = existing?.color || "blue";
  showModal((box) => {
    box.innerHTML = `
      <h3>${isEdit ? "Termin bearbeiten" : "Neuer Termin"}</h3>
      <label class="field-label">Datum</label>
      <input id="m-date" type="date" value="${existing?.date || dateKey}" />
      <label class="field-label">Uhrzeit</label>
      <input id="m-time" type="time" value="${existing?.time || ""}" />
      <label class="field-label">Titel</label>
      <input id="m-title" type="text" placeholder="z.B. Zahnarzt" value="${esc(existing?.title || "")}" />
      <label class="field-label">Markierung</label>
      <div class="color-picker" id="m-colors">
        ${Object.entries(COLORS)
          .map(
            ([k, v]) =>
              `<div class="color-option ${k === selectedColor ? "selected" : ""}" data-color="${k}" style="background:${v}"></div>`
          )
          .join("")}
      </div>
      <div class="modal-actions">
        ${isEdit ? '<button id="m-delete" class="btn danger">Löschen</button>' : ""}
        <button id="m-cancel" class="btn small">Abbrechen</button>
        <button id="m-save" class="btn primary">Speichern</button>
      </div>
    `;
    box.querySelectorAll(".color-option").forEach((optEl) => {
      optEl.onclick = () => {
        selectedColor = optEl.dataset.color;
        box.querySelectorAll(".color-option").forEach((x) => x.classList.remove("selected"));
        optEl.classList.add("selected");
      };
    });
    box.querySelector("#m-cancel").onclick = closeModal;
    if (isEdit) {
      box.querySelector("#m-delete").onclick = async () => {
        if (confirm("Termin löschen?")) {
          await deleteAppointment(existing.id);
          closeModal();
        }
      };
    }
    box.querySelector("#m-save").onclick = async () => {
      const date = box.querySelector("#m-date").value;
      const time = box.querySelector("#m-time").value;
      const title = box.querySelector("#m-title").value.trim();
      if (!title || !date) {
        alert("Bitte Datum und Titel angeben");
        return;
      }
      const data = { date, time, title, color: selectedColor, done: existing?.done || false };
      ensureRange(fromDateKey(date));
      if (isEdit) await updateAppointment(existing.id, data);
      else await addAppointment(data);
      closeModal();
    };
  });
}

// ---------------- Auth ----------------

function mapAuthError(e) {
  switch (e?.code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/invalid-email":
      return "Email oder Passwort falsch.";
    case "auth/user-not-found":
      return "Kein Konto mit dieser Email.";
    case "auth/too-many-requests":
      return "Zu viele Versuche, bitte später erneut versuchen.";
    default:
      return e?.message || "Unbekannter Fehler.";
  }
}

loginBtn.onclick = async () => {
  loginError.style.color = "";
  loginError.textContent = "";
  try {
    await login(loginEmail.value.trim(), loginPassword.value);
  } catch (e) {
    loginError.textContent = mapAuthError(e);
  }
};

resetBtn.onclick = async () => {
  const email = loginEmail.value.trim() || ALLOWED_EMAIL;
  loginError.style.color = "";
  try {
    await resetPassword(email);
    loginError.style.color = "var(--ok)";
    loginError.textContent = "Email zum Zurücksetzen wurde gesendet.";
  } catch (e) {
    loginError.textContent = mapAuthError(e);
  }
};

logoutBtn.onclick = () => logout();

function startListeners() {
  if (unsubTemplates) unsubTemplates();
  unsubTemplates = listenTemplates((data) => {
    state.templates = data;
    renderCurrentView();
  });
  loadedRange = null;
  state.selectedDate = new Date();
  state.weekStart = startOfWeek(new Date());
  state.reviewWeekStart = startOfWeek(new Date());
  ensureRange(state.selectedDate);
  switchView("heute");
}

function stopListeners() {
  if (unsubTemplates) unsubTemplates();
  if (unsubExtras) unsubExtras();
  if (unsubEntries) unsubEntries();
  if (unsubAppointments) unsubAppointments();
  unsubTemplates = unsubExtras = unsubEntries = unsubAppointments = null;
  loadedRange = null;
  state.templates = [];
  state.extras = [];
  state.entries = [];
  state.appointments = [];
}

watchAuth((user) => {
  if (user) {
    loginScreen.hidden = true;
    appScreen.hidden = false;
    startListeners();
  } else {
    appScreen.hidden = true;
    loginScreen.hidden = false;
    stopListeners();
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
