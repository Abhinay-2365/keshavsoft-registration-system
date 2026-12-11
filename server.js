import { createApp } from "./src/app.js";
import { DATA_DIR, PORT } from "./src/config.js";

const app = createApp({ dataDir: DATA_DIR });
const port = await app.listen(PORT);

console.log(`Appointment system running:
  Doctor / registration : http://localhost:${port}/doctor/
  Display screen        : http://localhost:${port}/display/
  Data file             : ${DATA_DIR}/appointments.json`);
