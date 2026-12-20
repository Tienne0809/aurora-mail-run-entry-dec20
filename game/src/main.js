// Aurora Mail Run — game loop, input and mission.
// Dawn mail delivery over an alpine valley: take off from the lakeside
// grass strip, thread eight glowing sky-rings (villages, castle, high
// pasture, the snow peak, the riverbend, the balloons, home), then land
// gently back on the strip. Keyboard and mouse, desktop browser, no
// network, no libraries. Best score is kept between sessions.
import { RINGS, RUNWAY } from "./world.js";
import { newPlane, placeAirborne, stepFlight, landingGrade } from "./flight.js";
import { drawScene } from "./render.js";
import { makeAudio } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const audio = makeAudio();
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

let W = 1280, H = 800;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = W + "px";
  canvas.style.height = H + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);
resize();

const state = {
  plane: newPlane(),
  camMode: "chase",
  ringIdx: 0,
  score: 0,
  combo: 0,
  elapsed: 0,
  time: 0,
  phase: "title",           // title | flying | paused | done | crashed
  message: "",
  messageUntil: 0,
  best: Number(localStorage.getItem("aurora-mail-run-best") || 0),
  finalNote: "",
};
const input = { pitch: 0, roll: 0, rudder: 0, throttle: 0 };
const keys = new Set();
let mouse = null;           // {x,y} normalised -1..1 while steering

function say(msg, seconds = 2.6) {
  state.message = msg;
  state.messageUntil = state.time + seconds;
}

function reset() {
  state.plane = newPlane();
  state.ringIdx = 0;
  state.score = 0;
  state.combo = 0;
  state.elapsed = 0;
  input.throttle = 0; input.pitch = 0; input.roll = 0;
  state.phase = "flying";
  say("Full throttle (W), rotate with ↓ / mouse — thread the gold rings!", 4);
}

function finishFlight() {
  const p = state.plane;
  if (p.crashed) {
    state.phase = "crashed";
    audio.thump();
    state.finalNote = "The mail plane is in a hedge. The letters survive; the ego does not.";
    return;
  }
  if (p.landed) {
    const g = landingGrade(p.touchdown);
    const ringBonus = state.ringIdx * 250;
    const timeBonus = Math.max(0, 900 - Math.floor(state.elapsed) * 2);
    state.score += g.points + timeBonus;
    state.phase = "done";
    audio.thump();
    state.finalNote = `${g.grade} landing. ${g.note} Rings ${state.ringIdx}/${RINGS.length} (+${ringBonus} counted in flight), time bonus +${timeBonus}.`;
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem("aurora-mail-run-best", String(state.best));
    }
  }
}

function checkRing() {
  const p = state.plane;
  if (state.ringIdx >= RINGS.length || !p.airborne) return;
  const ring = RINGS[state.ringIdx];
  const d = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
  if (d < ring.r * 0.92) {
    const centre = 1 - d / ring.r;
    state.combo += 1;
    const points = Math.round(300 + centre * 500 + state.combo * 60);
    state.score += points;
    state.ringIdx += 1;
    audio.chime(state.combo);
    if (state.ringIdx >= RINGS.length) say(`All rings threaded! +${points} — bring her home to the strip.`, 4);
    else say(`${ring.name} threaded! +${points}${centre > 0.72 ? " — dead centre!" : ""}`, 2.8);
  }
}

function readInput(dt) {
  const k = c => keys.has(c);
  if (k("KeyW") || k("ShiftLeft") || k("ShiftRight")) input.throttle = Math.min(1, input.throttle + dt * 0.55);
  if (k("KeyS") || k("ControlLeft") || k("ControlRight")) input.throttle = Math.max(0, input.throttle - dt * 0.7);
  let pitch = 0, roll = 0;
  if (k("ArrowDown")) pitch += 1;          // pull back to climb, like a stick
  if (k("ArrowUp")) pitch -= 1;
  if (k("ArrowLeft") || k("KeyA")) roll -= 1;
  if (k("ArrowRight") || k("KeyD")) roll += 1;
  if (mouse) { roll += mouse.x * 1.15; pitch += mouse.y * 1.1; }
  input.pitch = Math.max(-1, Math.min(1, pitch));
  input.roll = Math.max(-1, Math.min(1, roll));
  input.rudder = (k("KeyE") ? 1 : 0) - (k("KeyQ") ? 1 : 0);
  state.plane.brake = k("KeyB");
}

window.addEventListener("keydown", e => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  audio.ensure();
  if (e.repeat) return;
  keys.add(e.code);
  const p = state.plane;
  if (e.code === "KeyC") state.camMode = state.camMode === "chase" ? "cockpit" : "chase";
  if (e.code === "KeyG" && p.airborne) { p.gear = !p.gear; say(p.gear ? "Gear down" : "Gear up", 1.4); }
  if (e.code === "KeyF") { p.flaps = !p.flaps; say(p.flaps ? "Flaps down" : "Flaps up", 1.4); }
  if (e.code === "KeyM") say(audio.toggleMute() ? "Sound off" : "Sound on", 1.2);
  if (e.code === "KeyP" && (state.phase === "flying" || state.phase === "paused")) {
    state.phase = state.phase === "paused" ? "flying" : "paused";
  }
  if (e.code === "KeyR" || (e.code === "Enter" && state.phase !== "flying")) reset();
  if (e.code === "Space" && state.phase === "title") reset();
});
window.addEventListener("keyup", e => keys.delete(e.code));

let dragging = false;
canvas.addEventListener("pointerdown", e => {
  audio.ensure();
  if (state.phase === "title" || state.phase === "done" || state.phase === "crashed") { reset(); return; }
  dragging = true;
  mouse = { x: (e.clientX / W) * 2 - 1, y: (e.clientY / H) * 2 - 1 };
});
canvas.addEventListener("pointermove", e => {
  if (!dragging) return;
  mouse = { x: (e.clientX / W) * 2 - 1, y: (e.clientY / H) * 2 - 1 };
});
window.addEventListener("pointerup", () => { dragging = false; mouse = null; });
canvas.addEventListener("wheel", e => {
  input.throttle = Math.max(0, Math.min(1, input.throttle - Math.sign(e.deltaY) * 0.06));
}, { passive: true });

// --- Screenshot poses: the game's own renderer, deterministic frames ---
function applyShot(name) {
  const p = state.plane;
  state.phase = "flying";
  state.time = 12.4;
  if (name === "chase") {
    placeAirborne(p, 420, 238, -1280, 0.04, 63);
    p.roll = -0.14; state.ringIdx = 0; state.score = 0; state.elapsed = 38;
    say("Lakeside Ring ahead — thread the gold!", 99);
  } else if (name === "cockpit") {
    placeAirborne(p, RUNWAY.x, 192, RUNWAY.z + 950, Math.PI, 46);
    p.gear = true; p.flaps = true; p.throttle = 0.34; p.pitch = -0.06;
    state.camMode = "cockpit"; state.ringIdx = 8; state.score = 6840; state.elapsed = 402;
    say("Final approach — strip ahead, gear down", 99);
  } else if (name === "ring") {
    placeAirborne(p, -560, 578, 830, Math.atan2(-340, 250), 66);
    p.roll = 0.34; state.ringIdx = 2; state.score = 2140; state.elapsed = 151;
    say("Castle Ring — bank through the gold!", 99);
  } else if (name === "peaks") {
    placeAirborne(p, 1150, 1015, 350, Math.atan2(600, 550), 74);
    p.roll = -0.2; state.ringIdx = 4; state.score = 4390; state.elapsed = 264;
    say("Peak Ring over the snowline", 99);
  }
  input.throttle = p.throttle;
}

function overlayPanel(title, lines, footer) {
  ctx.fillStyle = "rgba(10,14,22,0.55)";
  ctx.fillRect(0, 0, W, H);
  const pw = Math.min(680, W * 0.86), ph = 150 + lines.length * 30;
  const x = W / 2 - pw / 2, y = H / 2 - ph / 2;
  ctx.fillStyle = "rgba(16,20,30,0.92)";
  ctx.beginPath(); ctx.roundRect(x, y, pw, ph, 20); ctx.fill();
  ctx.strokeStyle = "rgba(255,210,77,0.75)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffe9b0";
  ctx.font = "800 44px Georgia, serif";
  ctx.fillText(title, W / 2, y + 62);
  ctx.fillStyle = "#e8e2d2";
  ctx.font = "500 18px system-ui, sans-serif";
  lines.forEach((line, i) => ctx.fillText(line, W / 2, y + 106 + i * 30));
  ctx.fillStyle = "#ffd24d";
  ctx.font = "700 19px system-ui, sans-serif";
  ctx.fillText(footer, W / 2, y + ph - 26);
}

function drawOverlay() {
  if (state.phase === "title") {
    overlayPanel("Aurora Mail Run", [
      "Dawn over the valley. You fly the mail: eight gold rings over",
      "the lake, the villages, the castle and the snow peak — then",
      "land gently back on the lakeside grass strip.",
      "",
      "W/S throttle · arrows or mouse-drag to fly · A/D bank · Q/E rudder",
      "F flaps · G gear · B brake · C cockpit · P pause · R restart · M sound",
      state.best ? `Best score so far: ${state.best}` : "Watch the stall: slow + nose-up = buffet and a dropped wing.",
    ], "Press Enter or click to take off");
  } else if (state.phase === "paused") {
    overlayPanel("Paused", ["The valley waits. The mail can wait a moment too."], "Press P to keep flying");
  } else if (state.phase === "done" || state.phase === "crashed") {
    overlayPanel(state.phase === "done" ? "Mail delivered!" : "Into the hedge…", [
      state.finalNote,
      `Score ${state.score} · rings ${state.ringIdx}/${RINGS.length} · best ${state.best}`,
    ], "Press R or click to fly again");
  }
}

if (shot) applyShot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  if (state.phase === "flying" && !shot) {
    readInput(dt);
    state.elapsed += dt;
    stepFlight(state.plane, input, dt);
    checkRing();
    if (state.plane.landed || state.plane.crashed) finishFlight();
    audio.update(state.plane);
  }
  if (state.message && state.time > state.messageUntil && !shot) state.message = "";
  drawScene(ctx, W, H, state);
  if (!shot) drawOverlay();
  if (shot) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
