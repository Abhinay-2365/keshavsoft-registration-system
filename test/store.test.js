import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
    initStore, registerPatient, listAppointments, updateStatus, callNext, getCurrent, STATUS
} from "../src/store/appointments.js";

let dataDir;

beforeEach(() => {
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "appointments-"));
    initStore({ dataDir });
});

const readFile = () => JSON.parse(fs.readFileSync(path.join(dataDir, "appointments.json"), "utf8"));

test("registering saves the patient to the JSON file with a generated appointment number", () => {
    const a = registerPatient({ name: " Ravi Kumar ", mobile: "9876543210" });
    const b = registerPatient({ name: "Sita", mobile: "9123456789" });

    assert.equal(a.token, "A-001");
    assert.equal(b.token, "A-002");
    assert.equal(a.name, "Ravi Kumar", "name is trimmed");
    assert.equal(a.status, STATUS.WAITING);
    assert.deepEqual(readFile().map((r) => r.token), ["A-001", "A-002"]);
});

test("invalid input is rejected by the kschema schema with a 400", () => {
    assert.throws(() => registerPatient({ name: "Ravi", mobile: "12345" }),
        { httpStatus: 400, message: "Mobile number must be exactly 10 digits." });
    assert.throws(() => registerPatient({ name: "", mobile: "9876543210" }),
        { httpStatus: 400, message: "Patient name is required." });
    assert.throws(() => registerPatient({ name: "R", mobile: "9876543210" }),
        { httpStatus: 400, message: "Patient name must be at least 2 characters." });
    assert.equal(listAppointments().length, 0, "nothing was written");
});

test("calling a patient sets Called, and calling the next one completes the previous", () => {
    const a = registerPatient({ name: "Ravi", mobile: "9876543210" });
    const b = registerPatient({ name: "Sita", mobile: "9123456789" });

    updateStatus(String(a.pk), STATUS.CALLED); // pk as a string, as it arrives from a URL
    assert.equal(getCurrent().pk, a.pk);

    callNext();
    const [ra, rb] = listAppointments();
    assert.equal(ra.status, STATUS.COMPLETED);
    assert.ok(ra.completedAt);
    assert.equal(rb.status, STATUS.CALLED);
    assert.equal(getCurrent().pk, b.pk);
});

test("completing keeps it as the current appointment so the display shows Completed", () => {
    const a = registerPatient({ name: "Ravi", mobile: "9876543210" });
    callNext();
    updateStatus(a.pk, STATUS.COMPLETED);
    assert.equal(getCurrent().status, STATUS.COMPLETED);
});

test("recall keeps the patient Called and refreshes calledAt", async () => {
    const a = registerPatient({ name: "Ravi", mobile: "9876543210" });
    const first = callNext().calledAt;
    await new Promise((r) => setTimeout(r, 5));
    const again = updateStatus(a.pk, STATUS.CALLED);
    assert.equal(again.status, STATUS.CALLED);
    assert.notEqual(again.calledAt, first);
});

test("invalid transitions and unknown records are refused", () => {
    const a = registerPatient({ name: "Ravi", mobile: "9876543210" });
    assert.throws(() => updateStatus(a.pk, STATUS.COMPLETED), { httpStatus: 409 }, "Waiting -> Completed");
    assert.throws(() => updateStatus(a.pk, "Done"), { httpStatus: 400 });
    assert.throws(() => updateStatus(999, STATUS.CALLED), { httpStatus: 404 });
    assert.throws(() => { callNext(); callNext(); }, { httpStatus: 409, message: "No patients are waiting." });
});
