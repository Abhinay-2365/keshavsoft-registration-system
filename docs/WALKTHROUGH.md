# Walkthrough: one appointment from registration to the display

This follows a single patient through the code. File links point to where each step happens.

## 1. Start-up

[`server.js`](../server.js) calls `createApp()` in [`src/app.js`](../src/app.js), which:

1. Calls `initStore()` ([`src/store/appointments.js`](../src/store/appointments.js)). This creates the data folder and runs `kschema.loadConfig({ DataPath, SchemaPath })`. From then on, `kschema.table("appointments")` reads and writes `db/data/appointments.json` and validates against `db/schema/appointments.json`.
2. Creates one `node:http` server. URLs starting with `/api/` go to [`src/http/api.js`](../src/http/api.js); everything else is a static file from `public/` ([`src/http/static.js`](../src/http/static.js)).
3. Attaches the WebSocket hub ([`src/realtime/hub.js`](../src/realtime/hub.js)) to the same server at `/ws`.

## 2. The doctor page loads

[`public/doctor/index.js`](../public/doctor/index.js):

- Imports the KeshavSoft libraries through [`public/shared/libs.js`](../public/shared/libs.js) (one place for all CDN URLs).
- Creates the **table** (`new Table({ columns, options, actions: { onShow } })`) and the **form** (`new Form({ columns, actions: { onSubmit } })`) from the JSON files in `public/doctor/config/`.
- Binds the action panel and the form with `bindEvents(containerId, bindings, actions)`. The bindings files only say "on click, run `onPanelClick`"; `onPanelClick` asks `dom-primitive-controller` which `button[data-action]` was clicked and runs the action with that name from [`actions.js`](../public/doctor/actions.js).
- Opens the WebSocket via [`public/shared/socket.js`](../public/shared/socket.js), which hands the socket to `bindWs(socket, bindings, actions)` from `ws-primitive-bindings`. The server immediately sends `{ type: "state", appointments, current }`, which `ws-primitive-bindings` routes to `onState` → `applyState()` → `render()`.

## 3. Registering "Sita Devi, 9123456789"

1. The user clicks **Submit**. `json-to-dom-form` detects the click and calls our `onSubmit`.
2. `onSubmit` → `actions.register()` → `readForm()`, which runs the `readFormValues` instructions with `dom-primitive-engine`: find all named inputs inside the `<form>`, map them to `{ name: "Sita Devi", mobile: "9123456789" }`.
3. `api.register()` ([`public/shared/api.js`](../public/shared/api.js)) sends `POST /api/appointments`.
4. On the server, `handleApi` reads the JSON body (max 10 KB, must be valid JSON) and calls `registerPatient()`:
   - picks the next `pk` (highest existing + 1) and builds the token `A-002`,
   - trims the name and mobile, sets `status: "Waiting"` and `createdAt`,
   - calls `kschema.table("appointments").mutate.insertWithChecks(record)`. kschema validates it against the schema (name required and 2–60 characters, mobile matches `^\d{10}$`, status in the enum) and appends it to the JSON file.
   - If kschema rejects it, the error is turned into a `400` with a readable message (`FRIENDLY_MESSAGES`).
5. `handleApi` calls `notify()`, which broadcasts a new `state` message to every connected screen, then responds `201` with the new appointment.
6. Back in the browser, `actions.register()` clears the form, shows "Registered Sita Devi. Appointment number A-002." and reloads the state. `render()` calls `table.repaintBody({ data, query })`. Passing the current search text keeps any filter the user typed.

## 4. Calling her

1. The doctor clicks **show** on Sita's row. The table calls `actions.onShow({ record })`; we store `state.selectedPk` and re-render the panel, which enables **Call selected**.
2. **Call selected** → `PATCH /api/appointments/2/status { "status": "Called" }`.
3. `updateStatus("2", "Called")` on the server:
   - finds the row with `findByPk` (404 if missing),
   - checks the status is valid (400) and that the change is allowed by `TRANSITIONS` (409 otherwise),
   - saves every *other* `Called` patient as `Completed` (only one patient is with the doctor at a time),
   - saves Sita as `Called` with a new `calledAt`, using `updateWithChecks(Number(pk), fullRow)`.
4. `notify({ called: true })` broadcasts **two** messages: `{ type: "called", appointment }`, then `{ type: "state", ... }`.

## 5. The display

[`public/display/index.js`](../public/display/index.js) binds the socket with [`config/ws-bindings.json`](../public/display/config/ws-bindings.json):

- `state` → `onState`: shows the current appointment (token, name, status, hint) and the next waiting tokens.
- `called` → `onCalled`: shows the called patient, flashes the card and calls `announce()` from [`sound.js`](../public/display/sound.js): a two-tone chime (Web Audio API), then "Token number 2. Sita Devi, please proceed to the doctor." (Speech Synthesis API).

Browsers block audio until the user interacts with the page, so the display shows an **Enable sound** button once per page load. The click creates the `AudioContext`.

### Why refreshing a display does not repeat the announcement

On connect the server sends only `state`, never `called`. A refreshed display therefore shows the right patient immediately, but only a new call from the doctor produces sound.

### Multiple displays and restarts

`hub.broadcast()` sends to every connected socket, so any number of displays stay in sync. If the server restarts, `socket.js` reconnects every 2 seconds. On reconnect the server sends `state` again, and because the data is in the JSON file, nothing is lost.

## Design decisions

| Decision | Reason |
|---|---|
| `node:http` instead of Express | Five routes and static files fit in two small files; one dependency fewer to explain. |
| kschema used directly (not generated Express code) | The generators produce a large project; using the library directly keeps every line explainable. |
| Server computes `pk` and `token` | The appointment number is stored in the same write as the record. kschema does the same `max + 1` rule when no pk is given. |
| `getCurrent()` prefers the patient with status `Called` | Two calls within the same millisecond get the same `calledAt`, so sorting by time alone can pick the wrong patient. A test caught this intermittently. |
| Separate `called` and `state` messages | Rendering (always) and announcing (only on a real call) are different events; this keeps refresh recovery silent. |
| Doctor page reloads state after its own actions *and* listens to WebSocket | The page stays correct even while the socket is reconnecting, and other doctor/registration tabs stay in sync. |

## Debugging notes

Problems found while integrating the libraries, and how they were confirmed:

1. **Form submit returned `{}`.** Reading `json-to-dom-form/src/v13/container/click/submit` showed `runInstructions(button, findControls)` starting with `closest("form")`. Dumping the rendered HTML showed the buttons are in `.card-footer`, outside `<form>`, so `closest` returns `null`. Fix: run the same instructions from the `<form>` element.
2. **Table printed `${rowValue}`.** This happened for a row without one of the configured columns. Fix: `toRow()` always produces every column.
3. **kschema updates.** `updateBase` compares `r.pk === pk`; an id from the URL is the string `"2"`, which never equals the number `2`. Fix: `Number(pk)`, covered by a test that passes the id as a string.
4. **Intermittent test failure** in "calling the next one completes the previous". Both calls happened in the same millisecond, so `calledAt` tied. Fix described above; the suite was then run 10 times in a row without failures.

## Tests

`npm test` runs:

- [`test/store.test.js`](../test/store.test.js): registration and the JSON file contents, schema validation messages, call / auto-complete / recall / complete rules, refused transitions, 404s.
- [`test/api.test.js`](../test/api.test.js): the real server on a random port with a temporary data folder. Covers the full REST flow with **two WebSocket screens** receiving `called` and `state`, a late-connecting screen recovering the current patient without an announcement, error status codes, invalid JSON, and that static serving cannot escape `public/`.
