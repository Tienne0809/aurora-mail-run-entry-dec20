// Aurora Mail Run — flight model.
// A friendly energy model: throttle adds energy, climbing trades speed
// for height, diving trades it back, banked turns bleed a little speed,
// and flying too slowly with the nose up stalls with a buffet and a
// dropped wing. Wind drifts the aeroplane sideways. Landing is graded
// on sink rate, alignment and touchdown point on the grass strip.
import { terrainH, WATER_Y, RUNWAY } from "./world.js";

export const STALL_SPEED = 26;      // m/s indicated
export const MAX_SPEED = 118;

export function newPlane() {
  return {
    x: RUNWAY.x, y: RUNWAY.y + 2.2, z: RUNWAY.z - RUNWAY.length / 2 + 40,
    heading: RUNWAY.heading, pitch: 0, roll: 0,
    speed: 0, throttle: 0, vy: 0,
    gear: true, flaps: false, brake: false,
    airborne: false, stalled: false, crashed: false, landed: false,
    windX: 3.2, windZ: -1.4, buffet: 0,
  };
}

// Place the plane in the air for screenshot poses / ring practice.
export function placeAirborne(p, x, y, z, heading, speed) {
  p.x = x; p.y = y; p.z = z; p.heading = heading;
  p.speed = speed; p.throttle = 0.72; p.airborne = true;
  p.pitch = 0.02; p.roll = 0; p.gear = false; p.vy = 0;
  return p;
}

export function stepFlight(p, input, dt) {
  if (p.crashed || p.landed) return;
  dt = Math.min(dt, 0.05);

  // Throttle spools toward the lever.
  p.throttle += (input.throttle - p.throttle) * Math.min(1, dt * 1.6);

  // Controls: pitch and roll ease toward the stick, with authority
  // fading at low speed so the stall feels honest.
  const authority = Math.max(0.25, Math.min(1, p.speed / 55));
  const targetPitch = input.pitch * 0.42 * authority;
  const targetRoll = input.roll * 0.95 * authority;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 3.2);
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.6);
  p.heading += Math.sin(p.roll) * 0.85 * dt * authority + input.rudder * 0.35 * dt;

  // Energy: engine thrust vs drag, gravity along the flight path.
  const thrust = p.throttle * 15.5;
  const dragK = 0.0016 + (p.gear ? 0.00045 : 0) + (p.flaps ? 0.0009 : 0)
    + Math.abs(Math.sin(p.roll)) * 0.0011;
  const drag = dragK * p.speed * p.speed + (p.brake && !p.airborne ? 9 : 0);
  p.speed += (thrust - drag - Math.sin(p.pitch) * 9.81) * dt;
  p.speed = Math.max(0, Math.min(MAX_SPEED, p.speed));

  // Lift: enough speed flies; too little and the nose drops.
  const liftSpeed = STALL_SPEED - (p.flaps ? 5 : 0);
  p.stalled = p.airborne && p.speed < liftSpeed && p.pitch > 0.05;
  p.buffet = p.stalled ? Math.min(1, p.buffet + dt * 3) : Math.max(0, p.buffet - dt * 2);
  if (p.stalled) p.pitch -= dt * 0.55;

  const climb = Math.sin(p.pitch) * p.speed;
  const sink = p.airborne ? Math.max(0, (liftSpeed - p.speed)) * 0.22 : 0;
  p.vy = climb - sink;

  const fwd = Math.cos(p.pitch) * p.speed;
  p.x += (Math.sin(p.heading) * fwd + p.windX) * dt;
  p.z += (Math.cos(p.heading) * fwd + p.windZ) * dt;
  p.y += p.vy * dt;

  const ground = Math.max(terrainH(p.x, p.z), WATER_Y);
  const gearH = p.gear ? 2.2 : 1.1;

  if (!p.airborne) {
    p.y = ground + gearH;
    p.vy = 0;
    if (p.speed > liftSpeed + 6 && input.pitch > 0.12) {
      p.airborne = true;                       // rotate and lift off
      p.y = ground + gearH + 0.4;
    }
    if (p.speed > 4 && ground > RUNWAY.y + 26) p.crashed = true;  // ran into the hill
    return;
  }

  if (p.y <= ground + gearH) {
    // Touchdown: grade it where it happens.
    const onStrip = Math.abs(p.x - RUNWAY.x) < RUNWAY.width / 2
      && Math.abs(p.z - RUNWAY.z) < RUNWAY.length / 2;
    const aligned = Math.abs(Math.sin(p.heading - RUNWAY.heading)) < 0.16;
    const sinkRate = -p.vy;
    p.y = ground + gearH;
    if (onStrip && aligned && p.gear && sinkRate < 4.2 && Math.abs(p.roll) < 0.35) {
      p.landed = true;
      p.touchdown = { sink: sinkRate, offset: Math.abs(p.x - RUNWAY.x),
                      along: p.z - (RUNWAY.z - RUNWAY.length / 2) };
      p.airborne = false;
    } else if (sinkRate < 2.2 && Math.abs(p.roll) < 0.2 && ground < 240 && p.gear) {
      p.landed = true;                          // a rough meadow arrival
      p.touchdown = { sink: sinkRate, offset: 999, along: 0, rough: true };
      p.airborne = false;
    } else {
      p.crashed = true;
    }
  }
  if (p.y > 2400) { p.y = 2400; p.pitch = Math.min(p.pitch, 0); }
}

export function landingGrade(td) {
  if (!td) return { grade: "—", points: 0, note: "" };
  if (td.rough) return { grade: "Rough", points: 120, note: "Down in a meadow — the mail is damp but delivered." };
  let points = 900 - td.sink * 110 - td.offset * 9;
  points = Math.max(150, Math.round(points));
  const grade = td.sink < 1.1 ? "Butter-smooth" : td.sink < 2.2 ? "Gentle" : td.sink < 3.4 ? "Firm" : "Heavy";
  return { grade, points, note: `Sink ${td.sink.toFixed(1)} m/s, ${td.offset.toFixed(0)} m off the centreline.` };
}
