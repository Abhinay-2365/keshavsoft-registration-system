// All reads and writes of appointments go through @keshavsoft/kschema.
// kschema stores the table in <DATA_DIR>/appointments.json and validates
// records against db/schema/appointments.json.
import fs from "node:fs";
import { kschema } from "@keshavsoft/kschema";
import { SCHEMA_DIR } from "../config.js";

export const STATUS = Object.freeze({
    WAITING: "Waiting",
    CALLED: "Called",
    COMPLETED: "Completed"
});

// Allowed status changes. Called -> Called is a "recall" (announce the same patient again).
const TRANSITIONS = {
    [STATUS.WAITING]: [STATUS.CALLED],
    [STATUS.CALLED]: [STATUS.CALLED, STATUS.COMPLETED],
    [STATUS.COMPLETED]: []
};

/** An error carrying the HTTP status code the API should answer with. */
export class AppError extends Error {
    constructor(httpStatus, message) {
        super(message);
        this.httpStatus = httpStatus;
    }
}

export const initStore = ({ dataDir }) => {
    // kschema writes with fs.writeFileSync, which needs the folder to exist.
    fs.mkdirSync(dataDir, { recursive: true });
    kschema.loadConfig({ DataPath: dataDir, SchemaPath: SCHEMA_DIR });
};

const table = () => kschema.table("appointments");
const now = () => new Date().toISOString();
const tokenFor = (pk) => `A-${String(pk).padStart(3, "0")}`;

// kschema reports validation failures as plain Errors, e.g.
// "Insert failed [appointments]: mobile format invalid". Turn them into 400s
// with a message a receptionist can act on.
const FRIENDLY_MESSAGES = {
    "name is required": "Patient name is required.",
    "name min length 2": "Patient name must be at least 2 characters.",
    "name max length 60": "Patient name must be at most 60 characters.",
    "mobile is required": "Mobile number is required.",
    "mobile format invalid": "Mobile number must be exactly 10 digits."
};
const toValidationError = (err) => {
    const message = err.message.replace(/^Insert failed \[\w+\]: /, "");
    return new AppError(400, FRIENDLY_MESSAGES[message] ?? message);
};

export const listAppointments = () =>
    [...table().query.findAll()].sort((a, b) => a.pk - b.pk);

/**
 * The appointment shown on the display: the patient currently Called (there is
 * at most one), otherwise the one called most recently (now Completed).
 * We do not rely on calledAt alone: two calls in the same millisecond tie.
 */
export const getCurrent = () => {
    const appointments = listAppointments();
    return appointments.find((a) => a.status === STATUS.CALLED)
        ?? appointments
            .filter((a) => a.calledAt)
            .sort((a, b) => b.calledAt.localeCompare(a.calledAt))[0]
        ?? null;
};

export const getState = () => ({ appointments: listAppointments(), current: getCurrent() });

export const registerPatient = ({ name, mobile } = {}) => {
    // We pick the pk ourselves (same rule kschema uses: max + 1) so the
    // appointment number can be stored in the same write.
    const pk = listAppointments().reduce((max, a) => Math.max(max, a.pk), 0) + 1;

    const record = {
        pk,
        token: tokenFor(pk),
        name: String(name ?? "").trim(),
        mobile: String(mobile ?? "").trim(),
        status: STATUS.WAITING,
        createdAt: now(),
        calledAt: null,
        completedAt: null
    };

    try {
        return table().mutate.insertWithChecks(record);
    } catch (err) {
        throw toValidationError(err);
    }
};

const findOrFail = (pk) => {
    const appointment = table().query.findByPk(Number(pk));
    if (!appointment) throw new AppError(404, `Appointment ${pk} not found.`);
    return appointment;
};

// kschema's updateWithChecks validates the record it is given against the whole
// schema, so we always pass the full row (not just the changed fields).
// Its pk match is strict (r.pk === pk), hence Number().
const save = (row) => {
    try {
        return table().mutate.updateWithChecks(Number(row.pk), row);
    } catch (err) {
        throw toValidationError(err);
    }
};

export const updateStatus = (pk, status) => {
    const existing = findOrFail(pk);

    if (!Object.values(STATUS).includes(status)) {
        throw new AppError(400, `Status must be one of: ${Object.values(STATUS).join(", ")}.`);
    }
    if (!TRANSITIONS[existing.status].includes(status)) {
        throw new AppError(409, `${existing.token} is ${existing.status} and cannot be changed to ${status}.`);
    }

    if (status === STATUS.CALLED) {
        // Only one patient is with the doctor at a time: finish whoever was called before.
        listAppointments()
            .filter((a) => a.status === STATUS.CALLED && a.pk !== existing.pk)
            .forEach((a) => save({ ...a, status: STATUS.COMPLETED, completedAt: now() }));

        return save({ ...existing, status, calledAt: now() });
    }

    return save({ ...existing, status, completedAt: now() });
};

export const callNext = () => {
    const next = listAppointments().find((a) => a.status === STATUS.WAITING);
    if (!next) throw new AppError(409, "No patients are waiting.");
    return updateStatus(next.pk, STATUS.CALLED);
};
