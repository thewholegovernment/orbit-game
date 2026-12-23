# ORBIT

[Play ORBIT](https://thewholegovernment.github.io/orbit-game/)

Hold the screen, mouse button or Space to orbit. Release when the dotted line points where you want to go. Hold again to capture the next field. You can hold early and catch it as soon as you enter its range.

Holding too long makes your orbit tighten. You gain speed as you spiral inward, but the solid core is lethal. Release before you hit it. An amber pulse marks the start of decay and the orbit turns red when time is short.

Watch for rotating red fragments. You can cross their thin tracks safely when the fragment is elsewhere, or aim for the other field. Dashed circles mark capture range. Red chevrons push you away, and a shrinking red arc shows time left before an unstable field collapses.

Chain upward transfers within 3.8 seconds to multiply the transfer award up to 5×. Skim a rim, build speed or skip fields for bonuses. Your best score stays in this browser.

Use **P** to pause, **M** for sound and **F** for fullscreen where supported.

## Development

Open `index.html` directly or run `python3 -m http.server 3000 --bind 127.0.0.1` from the repository root. No install or build step is required.

Run `node --test tests/orbit.test.js` with Node 20 or later. The simulation uses a fixed 120 Hz timestep and accepts a seeded random function for repeatable tests. Tune the constants in `C` at the top of `physics.js`. Rendering, input and procedural audio live in `game.js`.
