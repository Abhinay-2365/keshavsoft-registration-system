# Appointment Registration & Notification System

A small clinic queue system with two screens:

- **Registration / Doctor** (`/doctor/`): register a patient (name + mobile), get an appointment number, see all appointments, call a patient and complete the appointment.
- **Display** (`/display/`): the waiting-room screen. Shows the patient being called, updates instantly over WebSocket and announces each call with a chime and a spoken message.

Backend: Node.js. Frontend: HTML, CSS and JavaScript (ES modules, no build step). Storage: a JSON file (`db/data/appointments.json`).

## Screenshots

| Registration / Doctor | Display |
|---|---|
| ![Doctor interface](docs/screenshots/doctor.png) | ![Display interface](docs/screenshots/display.png) |

The display asks once for permission to play sound (browsers block audio until the user clicks): [screenshot](docs/screenshots/display-sound-prompt.png).

## Installation and running

Requirements: **Node.js 22 or newer**, npm, and an internet connection (the KeshavSoft browser libraries and Bootstrap CSS load from their CDNs).

```bash
git clone https://github.com/Abhinay-2365/keshavsoft-registration-system.git
cd keshavsoft-registration-system
npm install
npm start
```

Then open:

- Registration / Doctor: <http://localhost:3000/doctor/>
- Display: <http://localhost:3000/display/> (open it in several windows or on another device to try multiple displays)

Options (environment variables): `PORT` (default `3000`) and `DATA_DIR` (default `db/data`).

Run the automated tests (Node's built-in test runner, no extra packages):

```bash
npm test
```

### How to use

1. On the doctor page, type a name and a 10-digit mobile number and press **Submit** (or Enter). The patient gets an appointment number such as `A-001` with status **Waiting**.
2. Press **Call next waiting**, or click **show** on a row and then **Call selected**. The display shows the patient, plays a chime and announces the token number and name.
3. Press **Complete** when the consultation ends. Calling the next patient also completes the previous one automatically.
4. **Recall** announces the current patient again.

## KeshavSoft libraries used

| Library | Source | Where it is used | Why |
|---|---|---|---|
| [`@keshavsoft/kschema`](https://www.npmjs.com/package/@keshavsoft/kschema) (npm, v1.18) | [keshavsoft/kschema](https://github.com/keshavsoft/kschema) | `src/store/appointments.js`, `db/schema/appointments.json` | All JSON-file CRUD: `query.findAll`, `query.findByPk`, `mutate.insertWithChecks`, `mutate.updateWithChecks`. Validation (required fields, 10-digit mobile `pattern`, name length, status `enum`) is declared in the kschema schema file. |
| [`json-to-dom-table`](https://www.npmjs.com/package/json-to-dom-table) (CDN build v21) | [keshavsoft/json-to-dom-table](https://github.com/keshavsoft/json-to-dom-table) | `public/doctor/index.js`, `public/doctor/config/table-*.json` | Renders the appointments table from JSON column/option configs, with search, serial numbers and a **show** button per row (`actions.onShow`) used to select a patient. `repaintBody()` refreshes rows on every update. |
| [`json-to-dom-form`](https://www.npmjs.com/package/json-to-dom-form) (CDN build v13) | [keshavsoft/json-to-dom-form](https://github.com/keshavsoft/json-to-dom-form) | `public/doctor/index.js`, `public/doctor/config/form-columns.json` | Renders the registration form and detects the Submit click (`actions.onSubmit`). |
| [`dom-primitive-bindings`](https://www.npmjs.com/package/dom-primitive-bindings) (CDN build v9) | [keshavsoft/dom-primitive-bindings](https://github.com/keshavsoft/dom-primitive-bindings) | Doctor action panel, form keyboard/reset events, display sound prompt | Declarative event wiring: one delegated listener per container, declared in `*-bindings.json`, handled by named actions. |
| [`dom-primitive-controller`](https://www.npmjs.com/package/dom-primitive-controller) (npm, via jsDelivr ESM) | [keshavsoft/dom-primitive-controller](https://github.com/keshavsoft/dom-primitive-controller) | Same places as above | Identifies which button raised an event, using `closest` instructions in `config/instructions.json`. |
| [`dom-primitive-engine`](https://www.npmjs.com/package/dom-primitive-engine) (CDN build v19) | [keshavsoft/dom-primitive-engine](https://github.com/keshavsoft/dom-primitive-engine) | `public/doctor/index.js` (`readForm`) | Reads the form values as `{ name, mobile }` by running declarative instructions (`querySelectorAll` + `mapNamedValues`). |
| [`ws-primitive-bindings`](https://github.com/keshavsoft/ws-primitive-bindings) (CDN build v1) | [keshavsoft/ws-primitive-bindings](https://github.com/keshavsoft/ws-primitive-bindings) | `public/shared/socket.js`, both pages' `config/ws-bindings.json` | Routes incoming WebSocket messages by their `type` (`state`, `called`) to named actions, declared in JSON. |

All browser library URLs are pinned in one file: [`public/shared/libs.js`](public/shared/libs.js).

KeshavSoft repositories also studied, but deliberately **not** used: `appointment-notifier*` and `appointment-booking` are complete appointment applications, which rule 4 of the assessment excludes. `express-todo` / `kschema-api-gen` generate full Express projects; kschema is used directly instead to keep the backend small and dependency-free.

## Other dependencies and why

| Dependency | Why it is needed |
|---|---|
| [`ws`](https://www.npmjs.com/package/ws) (npm) | Node.js has a WebSocket *client* built in but no WebSocket *server*. `ws` is the standard server implementation (the same one KeshavSoft's own notifier projects use). It is the only server dependency besides kschema. |
| Bootstrap 5 CSS (CDN) | The KeshavSoft table and form renderers output Bootstrap class names, so Bootstrap's stylesheet is needed for them to look right. CSS only, no Bootstrap JavaScript. |

Everything else uses built-in Node.js APIs (`node:http`, `node:fs`, `node:test`) and browser APIs (`fetch`, `WebSocket`, Web Audio, Speech Synthesis).

## Architecture

```
 Doctor page (browser)                       Node.js server                          Display page(s) (browser)
 ─────────────────────                       ──────────────                          ─────────────────────────
 json-to-dom-form ──Submit──┐
 dom-primitive-bindings ────┼── REST (fetch) ──► src/http/api.js
   (Call / Complete / …)    │                      │
 json-to-dom-table ◄────────┘                      ▼
   (repaintBody)                             src/store/appointments.js
                                               (status rules)
                                                   │  @keshavsoft/kschema
                                                   ▼
                                             db/data/appointments.json
                                                   │
                                             notify() after every change
                                                   │
                                             src/realtime/hub.js (ws) ──── WebSocket /ws ────► ws-primitive-bindings
 ws-primitive-bindings ◄─── {type:"state"} ───────┘   {type:"state"}, {type:"called"}            onState → render
   onState → repaint                                                                             onCalled → chime + speech
```

### Folder structure

```
server.js                      Entry point: starts the app and prints the URLs
src/
  config.js                    Paths, port, data folder
  app.js                       Creates the HTTP server, routes /api/* vs static files, wires notify() to the hub
  store/appointments.js        Data layer on kschema: register, list, call, complete, status rules
  http/api.js                  REST routes and JSON request/response handling
  http/static.js               Serves public/ (with path-traversal protection)
  realtime/hub.js              WebSocket server: sends state on connect, broadcasts changes
db/
  schema/appointments.json     kschema schema (fields + validation rules)
  data/appointments.json       The data file
public/
  index.html                   Links to both screens
  shared/                      libs.js (CDN imports), api.js (fetch wrapper), socket.js (WebSocket + reconnect), style.css
  doctor/                      index.html, index.js (wiring), actions.js (button logic), view.js (DOM updates), config/*.json
  display/                     index.html, index.js, sound.js, display.css, config/*.json
test/
  store.test.js                Data layer and status rules
  api.test.js                  REST API, WebSocket broadcasts to two screens, refresh recovery, static files
docs/
  WALKTHROUGH.md               How one appointment flows through the code, design decisions, debugging notes
  screenshots/
```

### Data model (`db/data/appointments.json`)

```json
{
  "pk": 2,
  "token": "A-002",
  "name": "Sita Devi",
  "mobile": "9123456789",
  "status": "Called",
  "createdAt": "2026-12-11T14:45:58.102Z",
  "calledAt": "2026-12-11T14:46:03.410Z",
  "completedAt": null
}
```

### Status rules

```
Waiting ──call──► Called ──complete──► Completed
                    │ ▲
                    └─┘ recall (announce again)
```

- Only one patient is **Called** at a time: calling someone completes the previously called patient.
- Other changes (e.g. Waiting → Completed, anything from Completed) are refused with HTTP 409.
- The display shows the **current** appointment: the patient who is Called, or if nobody is, the one called most recently (so it shows "Completed" after the doctor finishes).

### REST API

| Method and path | Body | Result |
|---|---|---|
| `GET /api/state` | | `{ appointments, current }` |
| `GET /api/appointments` | | List of appointments |
| `POST /api/appointments` | `{ name, mobile }` | `201` new appointment, `400` with a message if invalid |
| `POST /api/appointments/call-next` | | Calls the first Waiting patient; `409` if none |
| `PATCH /api/appointments/:pk/status` | `{ status }` | `Called` (call / recall) or `Completed`; `404` / `409` on errors |

Errors are always JSON: `{ "error": "Mobile number must be exactly 10 digits." }`.

### WebSocket messages (`/ws`)

| `type` | When | Used for |
|---|---|---|
| `state` | When a screen connects, and after every change | Rendering the table / display. Sending it on connect is what restores the screen after a refresh. |
| `called` | Only when a patient is called or recalled | Chime and spoken announcement. Because it is never sent on connect, refreshing a display does not repeat the announcement. |

## Bonus features

| Feature | How |
|---|---|
| WebSocket real-time updates | `ws` server + `ws-primitive-bindings` on both pages. The doctor page also updates live, so a separate registration desk and doctor can work in parallel. |
| Audio announcements | Two-tone chime (Web Audio API) followed by "Token number 3. Arjun Rao, please proceed to the doctor." (Speech Synthesis API). |
| Multiple display screens | Every connected screen receives every broadcast. Tested with two screens in `test/api.test.js`. |
| Recovery after a refresh | The server sends the full state to every new connection. The data lives in the JSON file, so it also survives a server restart, and pages reconnect automatically. |

## Notes on the KeshavSoft libraries (issues found and how they were handled)

- **`json-to-dom-form` v13: Submit returns an empty object.** Its submit handler looks for the `<form>` with `closest("form")` starting from the Submit button, but the `simple` layout renders the buttons in the card footer, outside the `<form>`, so `onSubmit` always receives `{}`. The **Reset** button has the same problem. Workaround: the form is still rendered and its Submit click still detected by the library. The values are read with `dom-primitive-engine`, running the same instructions starting from the `<form>` element (`public/doctor/config/instructions.json` → `readFormValues`). Reset is handled with a `dom-primitive-bindings` binding. The library also prints debug `console.log` lines on each click.
- **`json-to-dom-table` v21:** the row button labels (show/edit/delete), table title and form title are fixed in the templates, and a row missing any column prints `${rowValue}`. The app selects patients with **show**, sets the two titles after rendering, and always passes complete rows.
- **`@keshavsoft/kschema`:** the README describes an older API (`users.insert`, `users.get`). v1.18 uses `table(name).query.*` / `table(name).mutate.*`. `updateWithChecks` matches rows with `row.pk === pk`, so the primary key column must be named `pk` and the id must be a number (URL parameters are converted with `Number()`). It also validates the record it receives against the whole schema, so updates always pass the full row.
