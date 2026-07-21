import { createWorstCaseLayout } from "./layout.js";
import { runManualSpikeMeasurement, runSpikeMeasurement } from "./measure.js";
import "./spike.css";

const root = document.querySelector<HTMLElement>("#spike-root");
if (!root) throw new Error("Missing spike root");

const parameters = new URLSearchParams(window.location.search);
const fontScale = parameters.get("fontScale") === "2" ? 2 : 1;
const manualMode = parameters.get("mode") === "manual";
document.documentElement.style.setProperty("--spike-font-scale", String(fontScale));

const heading = document.createElement("h1");
heading.textContent = "Renderer geometry spike";
const note = document.createElement("p");
note.textContent = manualMode
  ? "Physical-input mode: drag the top card, then release to record pointer-to-frame latency"
  : "18-card overlap, resize and pointer-driven edge auto-scroll harness";
const surface = document.createElement("section");
surface.className = "spike-surface";
surface.dataset.testid = "spike-surface";
surface.setAttribute("aria-label", "Renderer spike table");
const canvas = document.createElement("div");
canvas.className = "spike-canvas";

for (const layout of createWorstCaseLayout()) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "spike-card";
  card.dataset.cardId = layout.id;
  card.textContent = `${layout.id.replaceAll("_", " ")} — pseudolocalized worst-case label`;
  card.style.setProperty("--logical-x", String(layout.x));
  card.style.setProperty("--logical-y", String(layout.y));
  card.style.setProperty("--rotation", `${layout.rotation}deg`);
  card.style.zIndex = String(layout.z);
  canvas.append(card);
}
surface.append(canvas);
const run = document.createElement("button");
run.type = "button";
run.className = "spike-run";
run.textContent = manualMode ? "Arm physical-input trace" : "Run scripted trace";
run.dataset.testid = "run-spike";
const output = document.createElement("pre");
output.dataset.testid = "spike-results";
output.setAttribute("aria-live", "polite");
root.append(heading, note, surface, run, output);

async function measure(): Promise<void> {
  run.disabled = true;
  output.dataset.complete = "false";
  const card = canvas.querySelector<HTMLElement>('[data-card-id="spike_card_17"]');
  if (!card) throw new Error("Missing trace card");
  const metrics = manualMode
    ? await runManualSpikeMeasurement(surface, card)
    : await runSpikeMeasurement(surface, card);
  output.textContent = JSON.stringify(metrics, null, 2);
  output.dataset.complete = "true";
  run.disabled = false;
}

run.addEventListener("click", () => void measure());
if (!manualMode && parameters.get("autorun") === "1") void measure();
