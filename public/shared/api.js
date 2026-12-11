/** Small fetch wrapper: returns the JSON body, or throws an Error with the server's message. */
const request = async (method, url, body) => {
    const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
    return data;
};

export const api = {
    getState: () => request("GET", "/api/state"),
    register: (patient) => request("POST", "/api/appointments", patient),
    callNext: () => request("POST", "/api/appointments/call-next"),
    setStatus: (pk, status) => request("PATCH", `/api/appointments/${pk}/status`, { status })
};
