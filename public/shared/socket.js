import { bindWs } from "./libs.js";

/**
 * Opens the /ws socket and lets ws-primitive-bindings route each message
 * (by its `type`) to the matching action. Reconnects automatically if the
 * server restarts; the server re-sends the state on every new connection.
 */
export const connectSocket = (bindings, actions) => {
    const open = () => {
        const protocol = location.protocol === "https:" ? "wss:" : "ws:";
        const socket = new WebSocket(`${protocol}//${location.host}/ws`);
        bindWs(socket, bindings, actions);
        socket.addEventListener("close", () => setTimeout(open, 2000));
    };
    open();
};
