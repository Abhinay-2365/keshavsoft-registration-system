import { Table, Form, bindEvents, control, runInstructions } from "../shared/libs.js";
import { api } from "../shared/api.js";
import { connectSocket } from "../shared/socket.js";
import { createActions } from "./actions.js";
import { renderPanel, setConnection } from "./view.js";

import tableColumns from "./config/table-columns.json" with { type: "json" };
import tableOptions from "./config/table-options.json" with { type: "json" };
import formColumns from "./config/form-columns.json" with { type: "json" };
import panelBindings from "./config/panel-bindings.json" with { type: "json" };
import formBindings from "./config/form-bindings.json" with { type: "json" };
import wsBindings from "./config/ws-bindings.json" with { type: "json" };
import instructions from "./config/instructions.json" with { type: "json" };

const state = { appointments: [], current: null, selectedPk: null };

// ---------- Appointments table (json-to-dom-table) ----------
// Each row must contain every column: the table prints "${rowValue}" for a missing field.
const toRow = ({ pk, token, name, mobile, status }) => ({ pk, token, name, mobile, status });

const table = new Table({
    data: [],
    columns: tableColumns,
    options: tableOptions,
    actions: {
        // The table's "show" button selects a patient for "Call selected".
        onShow: ({ record }) => {
            state.selectedPk = record.pk;
            render();
        }
    }
});
table.render({ targetContainerId: "table-container", type: "simple" });
document.getElementById("table-title").textContent = "Appointments";

// ---------- Registration form (json-to-dom-form) ----------
const form = new Form({
    columns: formColumns,
    actions: { onSubmit: () => actions.register() }
});
form.render({ targetContainerId: "form-container", type: "simple" });

const formElement = () => document.getElementById("form-simple-form-id");

// json-to-dom-form v13 renders its buttons outside the <form>, so its own value
// extraction (closest("form") from the button) returns {}. We run the same
// dom-primitive-engine instructions starting from the <form> itself instead.
const readForm = () => runInstructions(formElement(), instructions.readFormValues) ?? {};
const clearForm = () => formElement().reset();

document.getElementById("form-simple-title-id").textContent = "Register patient";
const mobileInput = formElement().querySelector("[name=mobile]");
mobileInput.inputMode = "numeric";
mobileInput.maxLength = 10;

// ---------- State ----------
const render = () => {
    const query = document.getElementById("tableSearch")?.value ?? "";
    table.repaintBody({ data: state.appointments.map(toRow), query });

    renderPanel({
        current: state.current,
        selected: state.appointments.find((a) => a.pk === state.selectedPk),
        waitingCount: state.appointments.filter((a) => a.status === "Waiting").length
    });
};

const applyState = ({ appointments, current }) => {
    state.appointments = appointments;
    state.current = current;
    render();
};

const refresh = async () => applyState(await api.getState());

const actions = createActions({ state, refresh, readForm, clearForm });

// ---------- DOM events (dom-primitive-bindings + dom-primitive-controller) ----------
bindEvents("panel", panelBindings, {
    onPanelClick: (event) => {
        const button = control(event, instructions.panelButton);
        if (button && !button.disabled) actions[button.dataset.action]();
    }
});

bindEvents("form-container", formBindings, {
    // The form's own Reset handler has the same closest("form") problem.
    onFormClick: (event) => {
        if (control(event, instructions.formResetButton)) clearForm();
    },
    onFormKeydown: (event) => {
        if (event.key === "Enter" && event.target.matches("input")) actions.register();
    }
});

// ---------- Live updates (ws-primitive-bindings) ----------
connectSocket(wsBindings, {
    onConnected: () => setConnection(true),
    onDisconnected: () => setConnection(false),
    onState: applyState
});

refresh();
