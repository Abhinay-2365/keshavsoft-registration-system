import { api } from "../shared/api.js";
import { showMessage } from "./view.js";

/**
 * What each doctor-page button does. Each action calls the REST API, shows
 * the result, and reloads the state (other screens get it over WebSocket).
 */
export const createActions = ({ state, refresh, readForm, clearForm }) => {
    const run = async (task, describe) => {
        try {
            const appointment = await task();
            showMessage(describe(appointment));
            await refresh();
        } catch (err) {
            showMessage(err.message, "danger");
        }
    };

    const selected = () => {
        const appointment = state.appointments.find((a) => a.pk === state.selectedPk);
        if (!appointment) throw new Error("Select a waiting patient in the table first.");
        return appointment;
    };

    return {
        register: () => run(async () => {
            const appointment = await api.register(readForm());
            clearForm();
            return appointment;
        }, (a) => `Registered ${a.name}. Appointment number ${a.token}.`),

        callNext: () => run(api.callNext, (a) => `Called ${a.token} · ${a.name}.`),

        callSelected: () => run(() => api.setStatus(selected().pk, "Called"), (a) => `Called ${a.token} · ${a.name}.`),

        recall: () => run(() => api.setStatus(state.current.pk, "Called"), (a) => `Recalled ${a.token} · ${a.name}.`),

        complete: () => run(() => api.setStatus(state.current.pk, "Completed"), (a) => `Completed ${a.token} · ${a.name}.`)
    };
};
