# Aurora Mail Run — a dawn flight game

![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)
![rank](https://make.fun/badge/best-flight-game-20261220-1200/Tienne0809/aurora-mail-run-entry-dec20/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261220-1200/Tienne0809/aurora-mail-run-entry-dec20/reward.svg)

Built for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261220-1200).

Dawn over an alpine valley. You fly the mail in a little crimson
aeroplane: take off from the lakeside grass strip, thread eight glowing
sky-rings over the lake, three waking villages, a castle crag, high
pasture, the snow peak, the riverbend and the drifting balloons — then
bring her home and land gently on the strip. A software 3D renderer
draws the shaded heightfield valley, reflective lake, pine forests, lit
windows, clouds and the castle from pure functions: no images, no
libraries, no network.

## Play

Open `game/index.html` in a desktop browser (no network, no build step), or:

```sh
node serve.ts   # http://localhost:8080
```

- `W`/`S` (or Shift/Ctrl, mouse wheel) — throttle
- Arrow keys or mouse drag — pitch & bank (pull back to climb)
- `A`/`D` — bank · `Q`/`E` — rudder · `F` — flaps · `G` — gear · `B` — brake
- `C` — chase / cockpit camera · `P` — pause · `R` — restart · `M` — sound

The HUD always shows altitude, airspeed and heading, with a compass tape
(target marker included), a valley minimap with the route, ring pips, a
target arrow and a throttle bar. The cockpit view has lit gauges
(airspeed, altitude, attitude, heading, throttle), GEAR/FLAP/STALL/MAIL
annunciators and a yoke that moves with your bank. The flight model
trades height for speed, stalls with buffet if you get slow and greedy,
drifts with the wind, and grades your touchdown. Score rewards
dead-centre rings, combos, a fast route and a butter-smooth landing;
your best score is kept between sessions. Procedural WebAudio gives
engine putter, wind and ring chimes.

## Source layout

- `game/src/world.js` — valley terrain, lake, river, villages, castle, ring route
- `game/src/flight.js` — flight model: energy, stall, wind, landing grades
- `game/src/render.js` — software 3D renderer, plane, cockpit, HUD, minimap
- `game/src/audio.js` — procedural engine / wind / chime sound
- `game/src/main.js` — game loop, input, mission scoring, screenshot poses
- `main.ts` — hands the game in and writes the dossier

MIT licensed. All names, art and sounds are original.
