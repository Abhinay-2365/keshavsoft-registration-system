import {
    AppError, getState, listAppointments, registerPatient, updateStatus, callNext, STATUS
} from "../store/appointments.js";

const MAX_BODY_BYTES = 10_000;

const readJson = async (req) => {
    let body = "";
    for await (const chunk of req) {
        body += chunk;
        if (body.length > MAX_BODY_BYTES) throw new AppError(413, "Request body too large.");
    }
    if (!body) return {};
    try {
        return JSON.parse(body);
    } catch {
        throw new AppError(400, "Request body must be valid JSON.");
    }
};

export const sendJson = (res, httpStatus, data) => {
    res.writeHead(httpStatus, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(data));
};

/**
 * REST routes. Every change calls notify(appointment) so the server can push
 * the new state to all connected screens over WebSocket.
 *
 *   GET   /api/state                       -> { appointments, current }
 *   GET   /api/appointments                -> [appointment]
 *   POST  /api/appointments                {name, mobile}  -> 201 appointment
 *   POST  /api/appointments/call-next      -> appointment
 *   PATCH /api/appointments/:pk/status     {status}        -> appointment
 */
export const handleApi = async (req, res, pathname, notify) => {
    const { method } = req;
    const statusRoute = pathname.match(/^\/api\/appointments\/(\d+)\/status$/);

    if (method === "GET" && pathname === "/api/state") return sendJson(res, 200, getState());
    if (method === "GET" && pathname === "/api/appointments") return sendJson(res, 200, listAppointments());

    if (method === "POST" && pathname === "/api/appointments") {
        const appointment = registerPatient(await readJson(req));
        notify({ appointment, called: false });
        return sendJson(res, 201, appointment);
    }

    if (method === "POST" && pathname === "/api/appointments/call-next") {
        const appointment = callNext();
        notify({ appointment, called: true });
        return sendJson(res, 200, appointment);
    }

    if (method === "PATCH" && statusRoute) {
        const { status } = await readJson(req);
        const appointment = updateStatus(statusRoute[1], status);
        notify({ appointment, called: status === STATUS.CALLED });
        return sendJson(res, 200, appointment);
    }

    throw new AppError(404, `No route for ${method} ${pathname}.`);
};
