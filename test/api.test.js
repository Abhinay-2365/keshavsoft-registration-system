import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp } from "../src/app.js";

let app, base, wsUrl;

before(async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "appointments-api-"));
    app = createApp({ dataDir });
    const port = await app.listen(0);
    base = `http://localhost:${port}`;
    wsUrl = `ws://localhost:${port}/ws`;
});

after(() => app.close());

const api = async (method, url, body) => {
    const res = await fetch(base + url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: res.status, body: await res.json() };
};

/** Opens a socket and records every message it receives. */
const openSocket = () => new Promise((resolve, reject) => {
    const socket = new WebSocket(wsUrl);
    const messages = [];
    socket.addEventListener("message", (e) => messages.push(JSON.parse(e.data)));
    socket.addEventListener("open", () => resolve({ socket, messages }));
    socket.addEventListener("error", reject);
});

const waitFor = async (check, ms = 2000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
        const value = check();
        if (value) return value;
        await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error("timed out waiting for condition");
};

test("full flow over REST, with live WebSocket updates on two screens", async () => {
    const screen1 = await openSocket();
    const screen2 = await openSocket();

    // Each screen receives the state as soon as it connects.
    await waitFor(() => screen1.messages.find((m) => m.type === "state"));

    const reg = await api("POST", "/api/appointments", { name: "Ravi", mobile: "9876543210" });
    assert.equal(reg.status, 201);
    assert.equal(reg.body.token, "A-001");
    await api("POST", "/api/appointments", { name: "Sita", mobile: "9123456789" });

    const call = await api("POST", "/api/appointments/call-next");
    assert.equal(call.status, 200);
    assert.equal(call.body.status, "Called");

    for (const screen of [screen1, screen2]) {
        const called = await waitFor(() => screen.messages.find((m) => m.type === "called"));
        assert.equal(called.appointment.name, "Ravi");
        const state = await waitFor(() => screen.messages.findLast((m) => m.type === "state" && m.current));
        assert.equal(state.current.token, "A-001");
    }

    // Calling Sita completes Ravi automatically.
    const callSita = await api("PATCH", `/api/appointments/${reg.body.pk + 1}/status`, { status: "Called" });
    assert.equal(callSita.status, 200);
    const state = (await api("GET", "/api/state")).body;
    assert.deepEqual(state.appointments.map((a) => a.status), ["Completed", "Called"]);
    assert.equal(state.current.name, "Sita");

    // A screen that connects later (e.g. after a refresh) recovers the current appointment.
    const late = await openSocket();
    const recovered = await waitFor(() => late.messages.find((m) => m.type === "state"));
    assert.equal(recovered.current.name, "Sita");
    assert.equal(late.messages.some((m) => m.type === "called"), false, "no re-announcement on reconnect");

    [screen1, screen2, late].forEach((s) => s.socket.close());
});

test("errors come back as JSON with the right status codes", async () => {
    assert.deepEqual(await api("POST", "/api/appointments", { name: "Ravi", mobile: "abc" }),
        { status: 400, body: { error: "Mobile number must be exactly 10 digits." } });
    assert.equal((await api("PATCH", "/api/appointments/999/status", { status: "Called" })).status, 404);
    assert.equal((await api("GET", "/api/nope")).status, 404);

    const bad = await fetch(base + "/api/appointments", { method: "POST", body: "{not json" });
    assert.equal(bad.status, 400);
});

test("static files are served, but nothing outside public/", async () => {
    const page = await fetch(base + "/");
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type"), /text\/html/);

    const escape = await fetch(base + "/..%2fpackage.json");
    assert.equal(escape.status, 404);
});
