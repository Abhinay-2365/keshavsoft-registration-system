import http from "node:http";
import { initStore, getState } from "./store/appointments.js";
import { handleApi, sendJson } from "./http/api.js";
import { serveStatic } from "./http/static.js";
import { createHub } from "./realtime/hub.js";

export const createApp = ({ dataDir }) => {
    initStore({ dataDir });

    let hub;

    // Called by the API after every change.
    const notify = ({ appointment, called }) => {
        if (called) hub.broadcast({ type: "called", appointment });
        hub.broadcast({ type: "state", ...getState() });
    };

    const server = http.createServer(async (req, res) => {
        const { pathname } = new URL(req.url, "http://localhost");
        try {
            if (pathname.startsWith("/api/")) return await handleApi(req, res, pathname, notify);
            if (req.method === "GET" && serveStatic(pathname, res)) return;
            sendJson(res, 404, { error: "Not found." });
        } catch (err) {
            const httpStatus = err.httpStatus ?? 500;
            if (httpStatus === 500) console.error(err);
            sendJson(res, httpStatus, { error: httpStatus === 500 ? "Internal server error." : err.message });
        }
    });

    hub = createHub(server, getState);

    const listen = (port) => new Promise((resolve) => server.listen(port, () => resolve(server.address().port)));
    const close = () => new Promise((resolve) => { hub.close(); server.close(resolve); });

    return { listen, close };
};
