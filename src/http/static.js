import fs from "node:fs";
import path from "node:path";
import { PUBLIC_DIR } from "../config.js";

const MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon"
};

/** Serves files from public/. "/doctor/" -> public/doctor/index.html. */
export const serveStatic = (pathname, res) => {
    let filePath = path.join(PUBLIC_DIR, decodeURIComponent(pathname));

    // Refuse anything that resolves outside public/ (e.g. "/../package.json").
    if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) return false;

    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
    }
    if (!fs.existsSync(filePath)) return false;

    res.writeHead(200, { "Content-Type": MIME[path.extname(filePath)] ?? "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
    return true;
};
