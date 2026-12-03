"use strict";

const STORAGE_KEY = "todoList";
const RULES = { min: 3, max: 50 };
const TOAST_DURATION = 2200;
const FIELD_LABELS = {
  title: "Title",
  description: "Description",
  date: "Date",
};

/* ---------- DOM ---------- */
const form = document.querySelector("#todo-form");
const fields = {
  title: form.elements.title,
  description: form.elements.description,
  date: form.elements.date,
};
const errorEls = {
  title: document.querySelector("#title-error"),
  description: document.querySelector("#description-error"),
  date: document.querySelector("#date-error"),
};
const submitBtn = document.querySelector("#submit-btn");
const cancelBtn = document.querySelector("#cancel-btn");
const clearAllBtn = document.querySelector("#clear-all-btn");
const listEl = document.querySelector("#todo-list");
const emptyEl = document.querySelector("#empty-state");
const statsEl = document.querySelector("#stats");
const progressBar = document.querySelector("#progress-bar");
const toastEl = document.querySelector("#toast");
const template = document.querySelector("#todo-template");

function createId() {
  if (globalThis.crypto && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function normalizeItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const title = String(raw.title ?? "").trim();
  if (!title) return null;
  return {
    id: String(raw.id ?? createId()),
    title,
    description: String(raw.description ?? ""),
    date: String(raw.date ?? ""),
    checked: Boolean(raw.checked),
  };
}

const todo = {
  items: [],
  editingId: null,

  load() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      this.items = Array.isArray(saved)
        ? saved.map(normalizeItem).filter(Boolean)
        : [];
    } catch (error) {
      console.error("Could not read saved todos:", error);
      this.items = [];
    }
  },

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items));
    } catch (error) {
      console.error("Could not save todos:", error);
    }
  },

  find(id) {
    return this.items.find((item) => item.id === id);
  },

  add(values) {
    const item = { id: createId(), ...values, checked: false };
    this.items.unshift(item);
    this.save();
    return item;
  },

  update(id, changes) {
    const item = this.find(id);
    if (!item) return null;
    Object.assign(item, changes);
    this.save();
    return item;
  },

  toggle(id, checked) {
    return this.update(id, { checked });
  },

  remove(id) {
    this.items = this.items.filter((item) => item.id !== id);
    this.save();
  },

  clear() {
    this.items = [];
    this.save();
  },
};

function todayISO() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

function formatDate(iso) {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function findCardEl(id) {
  return [...listEl.children].find((card) => card.dataset.id === id);
}

let toastTimer;
function showToast(message, type = "success") {
  clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.className = `toast toast--${type} is-visible`;
  toastTimer = setTimeout(
    () => toastEl.classList.remove("is-visible"),
    TOAST_DURATION,
  );
}

function createCard(item) {
  const card = template.content.firstElementChild.cloneNode(true);
  card.dataset.id = item.id;
  card.classList.toggle("is-done", item.checked);
  card.classList.toggle("is-editing", item.id === todo.editingId);

  card.querySelector(".todo-title").textContent = item.title;

  const desc = card.querySelector(".todo-desc");
  desc.textContent = item.description;
  desc.hidden = !item.description;

  const meta = card.querySelector(".todo-meta");
  meta.hidden = !item.date;
  if (item.date) {
    const time = card.querySelector(".todo-date");
    time.textContent = formatDate(item.date);
    time.dateTime = item.date;
    card.querySelector(".badge").hidden =
      item.checked || item.date >= todayISO();
  }

  const check = card.querySelector(".todo-check");
  check.checked = item.checked;
  check.setAttribute("aria-label", `Mark "${item.title}" as done`);
  card
    .querySelector('[data-action="edit"]')
    .setAttribute("aria-label", `Edit "${item.title}"`);
  card
    .querySelector('[data-action="delete"]')
    .setAttribute("aria-label", `Delete "${item.title}"`);

  return card;
}

function renderList() {
  const fragment = document.createDocumentFragment();
  for (const item of todo.items) fragment.append(createCard(item));
  listEl.replaceChildren(fragment);
}

function syncUI() {
  const total = todo.items.length;
  const done = todo.items.filter((item) => item.checked).length;

  emptyEl.hidden = total > 0;
  clearAllBtn.disabled = total === 0;
  statsEl.textContent = total ? `${done} of ${total} done` : "No todos yet";
  progressBar.style.width = total ? `${(done / total) * 100}%` : "0%";
}

function validate(name, rawValue) {
  const value = rawValue.trim();
  const label = FIELD_LABELS[name];

  if (!value) return `${label} is required`;
  if (name === "date") {
    return Number.isNaN(new Date(`${value}T00:00:00`).getTime())
      ? "Please enter a valid date"
      : "";
  }
  if (value.length < RULES.min)
    return `${label} must be at least ${RULES.min} characters`;
  if (value.length > RULES.max)
    return `${label} must be at most ${RULES.max} characters`;
  return "";
}

function setError(name, message) {
  errorEls[name].textContent = message;
  errorEls[name].hidden = !message;
  fields[name].setAttribute("aria-invalid", message ? "true" : "false");
}

for (const name of Object.keys(fields)) {
  fields[name].addEventListener("input", () => {
    if (!errorEls[name].hidden)
      setError(name, validate(name, fields[name].value));
  });
}

function startEdit(id) {
  const item = todo.find(id);
  if (!item) return;

  if (todo.editingId !== null)
    findCardEl(todo.editingId)?.classList.remove("is-editing");
  todo.editingId = id;
  findCardEl(id)?.classList.add("is-editing");

  for (const name of Object.keys(fields)) {
    fields[name].value = item[name];
    setError(name, "");
  }
  form.classList.add("is-editing");
  submitBtn.textContent = "Save changes";
  cancelBtn.hidden = false;

  form.closest(".panel").scrollIntoView({ block: "start" });
  fields.title.focus({ preventScroll: true });
}

function stopEdit() {
  const id = todo.editingId;
  todo.editingId = null;

  form.reset();
  for (const name of Object.keys(fields)) setError(name, "");
  form.classList.remove("is-editing");
  submitBtn.textContent = "Add todo";
  cancelBtn.hidden = true;

  if (id !== null) findCardEl(id)?.classList.remove("is-editing");
}

cancelBtn.addEventListener("click", stopEdit);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && todo.editingId !== null) stopEdit();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const values = {};
  let firstInvalid = null;

  for (const name of Object.keys(fields)) {
    const message = validate(name, fields[name].value);
    setError(name, message);
    values[name] = fields[name].value.trim();
    if (message && !firstInvalid) firstInvalid = fields[name];
  }

  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }

  const editingId = todo.editingId;
  const updated = editingId !== null ? todo.update(editingId, values) : null;

  stopEdit();

  if (updated) {
    findCardEl(updated.id)?.replaceWith(createCard(updated));
    showToast("Todo updated", "info");
  } else {
    listEl.prepend(createCard(todo.add(values)));
    showToast("Todo added");
  }

  syncUI();
  fields.title.focus();
});

listEl.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  const card = button.closest(".todo-item");
  const id = card.dataset.id;

  if (button.dataset.action === "edit") {
    startEdit(id);
  } else if (button.dataset.action === "delete") {
    const neighbour = card.nextElementSibling ?? card.previousElementSibling;

    if (todo.editingId === id) stopEdit();
    todo.remove(id);
    card.remove();
    syncUI();
    showToast("Todo removed", "danger");

    (neighbour?.querySelector('[data-action="delete"]') ?? fields.title).focus({
      preventScroll: true,
    });
  }
});

listEl.addEventListener("change", (event) => {
  if (!event.target.matches(".todo-check")) return;

  const card = event.target.closest(".todo-item");
  const item = todo.toggle(card.dataset.id, event.target.checked);
  if (!item) return;

  const newCard = createCard(item);
  card.replaceWith(newCard);
  newCard.querySelector(".todo-check").focus({ preventScroll: true });
  syncUI();
});

clearAllBtn.addEventListener("click", () => {
  if (!todo.items.length) return;
  if (!confirm(`Delete all ${todo.items.length} todos? This cannot be undone.`))
    return;

  stopEdit();
  todo.clear();
  listEl.replaceChildren();
  syncUI();
  showToast("All todos deleted", "danger");
});

window.addEventListener("storage", (event) => {
  if (event.key !== STORAGE_KEY) return;
  stopEdit();
  todo.load();
  renderList();
  syncUI();
});

todo.load();
renderList();
syncUI();
