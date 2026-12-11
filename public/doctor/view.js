// Plain DOM updates for the parts of the doctor page that the KeshavSoft
// table and form do not render (status panel, messages, connection state).
const $ = (id) => document.getElementById(id);

let messageTimer;
export const showMessage = (text, kind = "success") => {
    const box = $("message");
    box.className = `alert alert-${kind}`;
    box.textContent = text;
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => box.classList.add("d-none"), 5000);
};

export const setConnection = (online) => {
    $("conn-dot").classList.toggle("online", online);
    $("conn-text").textContent = online ? "Live" : "Reconnecting…";
};

const setBadge = (el, status) => {
    el.className = `badge status-badge status-${status ?? ""}`;
    el.textContent = status ?? "";
};

export const renderPanel = ({ current, selected, waitingCount }) => {
    $("current-token").textContent = current?.token ?? "—";
    $("current-name").textContent = current?.name ?? "";
    setBadge($("current-status"), current?.status);

    $("selected").textContent = selected
        ? `${selected.token} · ${selected.name} · ${selected.status}`
        : "None (use “show” in the table)";

    $("waiting-count").textContent = `${waitingCount} patient(s) waiting`;

    const isCalled = current?.status === "Called";
    document.querySelector('[data-action="callNext"]').disabled = waitingCount === 0;
    document.querySelector('[data-action="callSelected"]').disabled = selected?.status !== "Waiting";
    document.querySelector('[data-action="recall"]').disabled = !isCalled;
    document.querySelector('[data-action="complete"]').disabled = !isCalled;
};
