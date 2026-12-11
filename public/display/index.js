import { bindEvents, control } from "../shared/libs.js";
import { connectSocket } from "../shared/socket.js";
import { enableSound, announce } from "./sound.js";
import wsBindings from "./config/ws-bindings.json" with { type: "json" };
import overlayBindings from "./config/overlay-bindings.json" with { type: "json" };
import instructions from "./config/instructions.json" with { type: "json" };

const $ = (id) => document.getElementById(id);

const HINTS = {
    Called: "Please proceed to the doctor",
    Completed: "Consultation completed"
};

const renderCurrent = (current) => {
    $("now-token").textContent = current?.token ?? "—";
    $("now-name").textContent = current?.name ?? "Please wait to be called";
    $("now-hint").textContent = HINTS[current?.status] ?? "";

    const badge = $("now-status");
    badge.className = `badge status-badge fs-5 px-4 py-2 status-${current?.status}`;
    badge.classList.toggle("d-none", !current);
    badge.textContent = current?.status ?? "";
};

const renderUpNext = (appointments) => {
    const waiting = appointments.filter((a) => a.status === "Waiting").slice(0, 6);
    $("up-next").replaceChildren(...waiting.map((a) => {
        const chip = document.createElement("div");
        chip.className = "next-chip";
        chip.textContent = a.token;
        return chip;
    }));
    if (waiting.length === 0) $("up-next").textContent = "No one waiting";
};

const flash = () => {
    const card = $("now-card");
    card.classList.remove("flash");
    void card.offsetWidth; // restart the CSS animation
    card.classList.add("flash");
};

const setConnection = (online) => {
    $("conn-dot").classList.toggle("online", online);
    $("conn-text").textContent = online ? "Live" : "Reconnecting…";
};

// ws-primitive-bindings calls these by name, as declared in config/ws-bindings.json.
const actions = {
    onConnected: () => setConnection(true),
    onDisconnected: () => setConnection(false),

    // Sent on connect (so a refreshed screen recovers at once) and after every change.
    onState: ({ appointments, current }) => {
        renderCurrent(current);
        renderUpNext(appointments);
    },

    // Sent only when the doctor calls or recalls someone: never on refresh.
    onCalled: ({ appointment }) => {
        renderCurrent(appointment);
        flash();
        announce(appointment);
    }
};

const overlayActions = {
    enableSound: async () => {
        await enableSound();
        $("sound-overlay").remove();
    },
    skipSound: () => $("sound-overlay").remove()
};

bindEvents("sound-overlay", overlayBindings, {
    onOverlayClick: (event) => {
        const button = control(event, instructions.overlayButton);
        if (button) overlayActions[button.dataset.action]();
    }
});

connectSocket(wsBindings, actions);
