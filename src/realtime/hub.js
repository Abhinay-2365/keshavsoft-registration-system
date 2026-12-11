import { WebSocketServer } from "ws";

/**
 * WebSocket endpoint at /ws. Messages are JSON objects with a `type`, which is
 * what ws-primitive-bindings routes on in the browser:
 *   { type: "state",  appointments, current }  - on connect and after every change
 *   { type: "called", appointment }            - only when a patient is (re)called
 */
export const createHub = (server, getState) => {
    const wss = new WebSocketServer({ server, path: "/ws" });

    const send = (socket, message) => {
        if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
    };
    const broadcast = (message) => wss.clients.forEach((socket) => send(socket, message));

    // A screen that connects (or reconnects after a refresh) gets the current state at once.
    wss.on("connection", (socket) => send(socket, { type: "state", ...getState() }));

    const close = () => {
        wss.clients.forEach((socket) => socket.terminate());
        wss.close();
    };

    return { broadcast, close };
};
