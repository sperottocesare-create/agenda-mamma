const services = [
  { name: "Taglio", color: "#0f766e", price: 25 },
  { name: "Piega", color: "#4f46e5", price: 20 },
  { name: "Colore", color: "#db2777", price: 45 },
  { name: "Meches", color: "#ea580c", price: 60 },
  { name: "Trattamento", color: "#16a34a", price: 30 },
  { name: "Altro", color: "#6b7280", price: 0 }
];

const storageKey = "agenda-mamma-web-v1";
const state = loadState();
let currentView = "day";

const selectedDate = document.querySelector("#selectedDate");
const agendaList = document.querySelector("#agendaList");
const clientsList = document.querySelector("#clientsList");
const clientSearch = document.querySelector("#clientSearch");
const appointmentDialog = document.querySelector("#appointmentDialog");
const appointmentForm = document.querySelector("#appointmentForm");

selectedDate.value = toDateInput(new Date());
document.querySelector("#appointmentDate").value = selectedDate.value;
document.querySelector("#appointmentTime").value = roundTime(new Date());

renderServiceChecks();
renderAll();
registerServiceWorker();

document.querySelector("#newAppointmentButton").addEventListener("click", () => {
  document.querySelector("#appointmentDate").value = selectedDate.value;
  document.querySelector("#appointmentTime").value = roundTime(new Date());
  appointmentDialog.showModal();
});

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    currentView = button.dataset.view;
    document.querySelectorAll("[data-view]").forEach((item) => item.classList.toggle("active", item === button));
    renderAgenda();
  });
});

document.querySelectorAll("[data-tab]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-tab]").forEach((item) => item.classList.toggle("active", item === button));
    document.querySelectorAll("main > section").forEach((section) => section.classList.add("hidden"));
    document.querySelector(`#${button.dataset.tab}`).classList.remove("hidden");
    renderAll();
  });
});

selectedDate.addEventListener("change", renderAgenda);
clientSearch.addEventListener("input", renderClients);

appointmentForm.addEventListener("submit", (event) => {
  event.preventDefault();
  saveAppointment();
});

document.querySelector("#exportButton").addEventListener("click", exportBackup);
document.querySelector("#importInput").addEventListener("change", importBackup);

function loadState() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) || { appointments: [], clients: [] };
  } catch {
    return { appointments: [], clients: [] };
  }
}

function persist() {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function renderAll() {
  renderAgenda();
  renderClients();
  renderStats();
}

function renderAgenda() {
  const visible = state.appointments
    .filter((appointment) => isInSelectedRange(new Date(appointment.start)))
    .sort((a, b) => new Date(a.start) - new Date(b.start));

  if (!visible.length) {
    agendaList.innerHTML = `<div class="empty">Nessun appuntamento in questa vista.</div>`;
    return;
  }

  agendaList.innerHTML = visible.map((appointment) => {
    const start = new Date(appointment.start);
    const end = new Date(start.getTime() + appointment.duration * 60000);
    const mainService = services.find((service) => service.name === appointment.services[0]) || services.at(-1);

    return `
      <article class="appointment">
        <div class="time">${formatTime(start)}<span>${formatTime(end)}</span></div>
        <div class="stripe" style="background:${mainService.color}"></div>
        <div>
          <h3>${escapeHtml(appointment.customerName)}</h3>
          <div class="service-list">${appointment.services.map(escapeHtml).join(" + ")}</div>
          ${appointment.phone ? `<div class="service-list">${escapeHtml(appointment.phone)}</div>` : ""}
          ${appointment.notes ? `<p class="notes">${escapeHtml(appointment.notes)}</p>` : ""}
        </div>
      </article>
    `;
  }).join("");
}

function renderClients() {
  const search = clientSearch.value.trim().toLowerCase();
  const clients = state.clients
    .filter((client) => `${client.name} ${client.phone}`.toLowerCase().includes(search))
    .sort((a, b) => a.name.localeCompare(b.name, "it"));

  document.querySelector("#clientCount").textContent = state.clients.length;

  if (!clients.length) {
    clientsList.innerHTML = `<div class="empty">Nessun cliente trovato.</div>`;
    return;
  }

  clientsList.innerHTML = clients.map((client) => {
    const count = state.appointments.filter((appointment) => appointment.customerName === client.name).length;
    return `
      <article class="client">
        <h3>${escapeHtml(client.name)}</h3>
        <small>${client.phone ? escapeHtml(client.phone) : "Telefono non inserito"} · ${count} appuntamenti</small>
      </article>
    `;
  }).join("");
}

function renderStats() {
  const today = new Date();
  const dayIncome = state.appointments
    .filter((appointment) => sameDay(new Date(appointment.start), today))
    .reduce((total, appointment) => total + appointmentIncome(appointment), 0);
  const monthIncome = state.appointments
    .filter((appointment) => sameMonth(new Date(appointment.start), today))
    .reduce((total, appointment) => total + appointmentIncome(appointment), 0);

  document.querySelector("#dayIncome").textContent = formatEuro(dayIncome);
  document.querySelector("#monthIncome").textContent = formatEuro(monthIncome);
  document.querySelector("#statsClients").textContent = state.clients.length;
  document.querySelector("#statsAppointments").textContent = state.appointments.length;
}

function renderServiceChecks() {
  document.querySelector("#servicesGrid").innerHTML = services.map((service, index) => `
    <label>
      <input type="checkbox" name="service" value="${service.name}" ${index === 1 ? "checked" : ""}>
      ${service.name}
    </label>
  `).join("");
}

function saveAppointment() {
  const customerName = document.querySelector("#customerName").value.trim();
  const phone = document.querySelector("#customerPhone").value.trim();
  const date = document.querySelector("#appointmentDate").value;
  const time = document.querySelector("#appointmentTime").value;
  const duration = Number(document.querySelector("#duration").value);
  const selectedServices = Array.from(document.querySelectorAll("input[name='service']:checked")).map((input) => input.value);
  const notes = document.querySelector("#notes").value.trim();

  if (!customerName || !date || !time || !selectedServices.length) return;

  const existingClient = state.clients.find((client) => client.name.toLowerCase() === customerName.toLowerCase());
  if (existingClient) {
    if (!existingClient.phone && phone) existingClient.phone = phone;
  } else {
    state.clients.push({ name: customerName, phone });
  }

  state.appointments.push({
    id: crypto.randomUUID(),
    customerName,
    phone,
    start: new Date(`${date}T${time}`).toISOString(),
    duration,
    services: selectedServices,
    notes
  });

  persist();
  appointmentForm.reset();
  document.querySelector("#appointmentDate").value = selectedDate.value;
  document.querySelector("#appointmentTime").value = roundTime(new Date());
  document.querySelector("input[name='service'][value='Piega']").checked = true;
  appointmentDialog.close();
  renderAll();
}

function exportBackup() {
  const file = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `agenda-mamma-backup-${toDateInput(new Date())}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function importBackup(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);
      state.appointments = Array.isArray(imported.appointments) ? imported.appointments : [];
      state.clients = Array.isArray(imported.clients) ? imported.clients : [];
      persist();
      renderAll();
    } catch {
      alert("Backup non valido.");
    }
  };
  reader.readAsText(file);
}

function isInSelectedRange(date) {
  const selected = new Date(`${selectedDate.value}T00:00:00`);
  if (currentView === "day") return sameDay(date, selected);
  if (currentView === "week") return sameWeek(date, selected);
  return sameMonth(date, selected);
}

function appointmentIncome(appointment) {
  return appointment.services.reduce((total, serviceName) => {
    const service = services.find((item) => item.name === serviceName);
    return total + (service?.price || 0);
  }, 0);
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function sameMonth(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

function sameWeek(a, b) {
  const startA = startOfWeek(a);
  const startB = startOfWeek(b);
  return sameDay(startA, startB);
}

function startOfWeek(date) {
  const copy = new Date(date);
  const day = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - day);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function toDateInput(date) {
  return date.toISOString().slice(0, 10);
}

function roundTime(date) {
  const copy = new Date(date);
  copy.setMinutes(Math.ceil(copy.getMinutes() / 15) * 15, 0, 0);
  return copy.toTimeString().slice(0, 5);
}

function formatTime(date) {
  return new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit" }).format(date);
}

function formatEuro(value) {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(value);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("service-worker.js");
  }
}
