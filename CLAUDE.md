# CLAUDE.md

## What we are building

A browser-based speaker placement calculator and simulator for audio crews
setting up conferences, concerts and festivals. You set the room size, place
main and delay speakers, and add listener positions. For each listener the
app shows how loud it is (SPL from each speaker and the total), whether they
are at risk of hearing an echo, and what delay time each delay speaker needs.
It also shows how much amplifier power each speaker needs. The app shows
its working, and it prints a worked sheet as a PDF that someone else can check
with a calculator.

## Commands (DONE)

- `npm run dev` starts the app locally.
- `npm test` runs the tests once. `npm run test:watch` re-runs on save.
- `npm run check` runs the type check, the linter and the tests. Run this
  before saying a task is finished.

## Tech choices (DONE)

- React and TypeScript, built with Vite. Tests use Vitest.
- No backend and no database. Everything runs in the browser.
- The room is drawn with SVG.
- The PDF comes from the browser's print dialog and a print stylesheet.
- Icons come from `lucide-react`. Do not add another icon library, and
  do not use emoji as icons.
- Ask before adding any new dependency.

## Where code goes

- **All acoustics maths lives in `src/acoustics/` as pure functions**:
  numbers in, numbers out, no React, no DOM, no state. A component must never
  contain a formula. Components call these functions and display the result.
  Why: maths inside components cannot be unit tested against the hand
  calculations, gets duplicated, and the screen and printed sheet end up
  disagreeing.
- Speaker library types and import validation: `src/speakers/` (also pure and
  tested).
- App state (room, placed speakers, selection): `src/state/`, as pure
  reducers with tests. Components dispatch actions; rules such as "speakers
  stay inside the room" live in the reducer, not in components.
- Screen components: `src/components/`. Print-only layout: `src/print/`.
- The worked sheet (`src/print/WorkedSheet.tsx`) is hidden on screen and is
  the only thing the print stylesheet shows, always in light colours on A4.
  Its step-by-step numbers come from `src/acoustics/working.ts`. Every
  answer shows formula, then numbers, then result, and the sheet lists the
  assumptions. Update that list whenever the model changes.
- Shapes, so the plan works in black and white: main speaker = square,
  delay speaker = diamond, listener = circle.
- Loudness map (`src/acoustics/heatmap.ts`): combined direct level at 1.7 m
  ear height, at most 60 cells on the long side, never smaller than 0.25 m.
  Colours are one blue ramp (light = quiet, flipped in dark mode) in seven
  3 dB bands centred on the room's median level, with the dB numbers in
  the legend and an exact readout under the pointer. Never use a rainbow.
- Browser audio (Web Audio API) lives in `src/audio/`. The precedence demo
  plays the main speaker in the left ear and the delay speaker in the
  right ear, at a low master volume, for headphones.
- The room drawing uses one scale (pixels per metre) for both axes, from
  `fitScale` in `geometry.ts`. Convert between metres and pixels only with
  `roomToSvg` / `svgToRoom`.
- A **Plan / 3D** switch above the room. The 3D view
  (`src/components/Room3dView.tsx`) is our own SVG, no 3D library: an
  orthographic view (no perspective) from `fitView3d` / `roomToSvg3d` in
  `geometry.ts`, turned by dragging or the arrow keys (tilt 5–90°). It
  shows the room box, speakers on poles at their height, listeners at ear
  height and the 3D sound paths with their distances. It only shows and
  selects; moving is done in the plan or the fields. View state (mode and
  angle) lives in `src/state/view.ts`. The loudness map and the printed
  sheet stay on the plan.
- **Body sizes** (`src/acoustics/bodies.ts`), for drawing only: every
  speaker is one 0.4 m wide × 0.6 m high × 0.4 m deep box centred on its
  point, front toward its aim; a listener is 0.5 m across the shoulders,
  shoulders 0.2 m below the ears, head at the ears. Distances in the sums
  still run from the speaker point to the ear.
- **Sound travel** (`src/acoustics/wavefront.ts`, clock in
  `src/state/playback.ts`): each sounding speaker's direct sound spreads as
  a sphere at c after its delay, drawn where it crosses the selected
  listener's ear height (else 1.7 m), in the plan and in 3D. Each part of
  the ring fades with the direct level there (rules 2 and 4, with trim),
  from the loudest 1 m on-axis level down 40 dB. Main rings are solid and
  delay rings dashed. Rings stop at the walls: no reflections. The
  front reaches each listener at exactly its arrival time.
- Speaker data files: `data/`. Test data: `src/acoustics/hand-calculations.json`.

## Units and conventions

- Distance in metres (m), time in milliseconds (ms), level in dB SPL, power in
  watts (W), temperature in °C, angles in degrees. Convert only at the edges
  (input/display). Never store seconds, feet or Fahrenheit.
- Name variables with their unit: `distanceM`, `delayMs`, `powerW`, `splDb`,
  `temperatureC`, `aimDeg`.
- Room origin (0, 0) is the **bottom-left** corner in the top-down view. x runs
  right (width), y runs up (length), z is height above the floor. SVG's y axis
  points down, so flip y only in the drawing code.
- There is no fixed stage. Main speakers can go anywhere.
- Speaker aim: 0° points toward +y, 90° toward +x (clockwise, like a compass).
- Display rounding: dB 1 dp, ms 1 dp, metres 2 dp, watts 0 dp. Round only for
  display. Calculations keep full precision.
- Interface text uses Australian spelling (metre, colour, centre).

## The acoustics rules

Use these formulas and no others. `log` means log10.

1. **Speed of sound**: `c = 331.3 + 0.606 × T` (m/s, T in °C). Default T = 20 °C.
2. **SPL from one speaker**: `SPL = sensitivity + 10·log(P) − 20·log(d) + offAxisDb`.
   This is the inverse square law: −6 dB per doubling of distance.
3. **Distance** is the 3D straight line from the speaker to the listener's ear.
   Each placed speaker has a height. Listener ear height defaults to 1.7 m
   (standing).
4. **Coverage (horizontal only)**: θ = the angle between the speaker's aim and
   the listener, and h = horizontal coverage ÷ 2.
   - |θ| ≤ h: `offAxisDb = −6 × (1 − cos(90° × θ / h))` (0 dB on axis, −6 dB at
     the edge).
   - |θ| > h: `offAxisDb = −6 − 6 × (|θ| − h) / (180 − h)` (reaches −12 dB
     directly behind).
   - Vertical coverage and tilt are not modelled.
   - Each placed speaker has a compass aim (`aimDeg`, default 0°, kept
     0–360). θ is measured on the floor plan; a listener straight below the
     speaker is on axis. "Aim at listener" sets the aim to that listener.
5. **Combining levels**: `total = 10·log(Σ 10^(Lᵢ/10))`. This is power
   summation, so two equal levels give +3 dB. Never add dB directly, and
   never use +6 dB coherent summing.
6. **Reverberation (Sabine, statistical)**: room volume `V = W × L × H`,
   surface `S = 2(WL + WH + LH)`, average absorption ᾱ (user setting,
   default 0.2).
   - `RT60 = 0.161 × V / (S × ᾱ)`. Display it in seconds to 2 dp.
   - Room constant `R = S·ᾱ / (1 − ᾱ)`.
   - Directivity `Q = 180 / asin(sin(H/2) × sin(V/2))`, using the speaker's
     horizontal and vertical coverage angles. Coverage above 180° counts as
     180° (the formula breaks past that), so Q is never below 2.
   - Room ceiling height defaults to 5 m (1–50 m), absorption to 0.2
     (0.01–0.99), and reverb is on by default with a switch to turn it off.
     With reverb off, levels are direct sound only.
   - Arrival times and the echo/image checks use the direct sound only;
     the reverberant field has no single arrival time.
   - Power level `Lw = sensitivity + 10·log(P) + 11 − 10·log(Q)`.
   - Reverberant level `Lrev = Lw + 10·log(4 / R)`, which is the same
     everywhere in the room.
   - A listener's level from one speaker = combine(direct SPL, Lrev). The
     total = combine over all speakers.
7. **Delay time**: `delay = (dMain − dDelay) / c × 1000 + offset` (ms). Both
   distances are to the same chosen listener. The default offset is
   **15 ms** (user adjustable). With several main speakers, use the nearest
   main speaker to that listener. A negative delay is shown as 0 with a
   warning. Each delay speaker picks its listener; when none is picked, use
   the listener nearest that speaker. Only mains with a model and power
   above 0 W count. Temperature (−30 to 55 °C) and offset (0 to 50 ms) are
   set once for the whole room. Arrival time at a listener = the speaker's
   delay + distance ÷ c × 1000.
8. **Amplifier power for a target SPL**: add **10 dB headroom**:
   `P = 10^((target + 10 − sensitivity + 20·log(d)) / 10)`. Show both the bare
   and the with-headroom figure. Warn when P exceeds the model's
   `powerContinuousW`.
9. **"Twice as loud" = +10 dB** (10× power).
   **Level trim**: each placed speaker has `trimDb` (default 0, −40 to
   +20 dB, kept to 0.1 dB), added to its direct and reverberant level. A
   trim of t dB equals power × 10^(t/10); the over-rating warning uses
   that trimmed power. **Link groups** A–F: any speakers, main or delay,
   can share a group, and changing one member's trim (or the group's
   −3/−1/+1/+3 buttons) moves every member by the same dB. If a member
   would pass a limit, the whole group stops at it together.
10. **Edge cases**: a distance under 1 m is treated as 1 m. A power of 0 W
    or less means "no output": that speaker is left out of sums and shown as
    "no output". Functions never return `NaN` or `Infinity`.
11. **Hearing checks** per listener:
    - Warn when the total is above 85 dB.
    - Echo risk: after delays are applied, flag the listener if any arrival
      within 10 dB of the loudest one comes more than 30 ms after the
      first arrival.
    - Image warning: flag it if a delay speaker's sound arrives before the
      main speaker's sound.

## Assumptions and what is out of scope

- **In scope**: horizontal coverage angles, 3D distances (heights), and
  statistical (Sabine) reverb.
- **Out of scope**: non-rectangular rooms (the room is always a rectangle);
  individual wall reflections or image sources; vertical coverage and
  tilt; frequency-dependent behaviour (everything is broadband); coherent
  interference or comb filtering; air absorption; audience absorption;
  speech intelligibility (STI) metrics; weather other than temperature.
- The printed sheet must list these assumptions.
- If asked to build something on this list, **stop and say it is out of
  scope**, and ask whether to update CLAUDE.md first. Never build it quietly.

## Speaker data

- **Model** (library entry, `data/*.json`): `id`, `manufacturer`, `model`,
  `description`, `sensitivityDb` (1 W/1 m), `powerContinuousW`, `maxSplDb`,
  `impedanceOhms`, `coverageHorizontalDeg`, `coverageVerticalDeg`. Keep the
  format in `data/speakers.example.json`.
- **Placed speaker** (in the room): its own `id`, `modelId`, `xM`, `yM`,
  `heightM` (default 2.5 m), `aimDeg`, `powerW`, `role` (`"main"` or
  `"delay"`, set by the user), `trimDb` and `linkGroup` (`"A"`–`"F"` or
  null). `aimDeg` and `role` arrive with coverage and
  delays.
- **Listener**: `id`, `name` (Listener A, B, ...), `xM`, `yM`, `earHeightM`
  (default 1.7 m). Speaker and ear heights must be 0–30 m.
- Import validation: required fields must be present and numeric, within
  these ranges: sensitivity 70–115 dB, power 1–20000 W, max SPL 80–160 dB,
  impedance 2–32 Ω, coverage 5–360°. **Reject only the bad speakers**, load
  the good ones, and list each problem as speaker + field + reason. A broken
  file (not valid JSON, no `speakers` list, empty, over 1 MB) shows a clear
  message and never crashes the app. `description` is optional.
- The app starts with `data/speakers.example.json`, labelled as made-up
  figures. An import **replaces** the library, unless nothing in it is
  usable. Then the current library stays.
- New speakers use the model picked in the library, at its rated
  continuous power. Power per speaker is 0–20000 W, and 0 W means "no
  output". Power above the model's rating is allowed but shown as a
  warning.
- A placed speaker whose model is not in the current library is kept and
  flagged "model missing" until the user picks a model.
- `data/speakers.broken.example.json` is a deliberately bad file for trying
  the error messages.

## How we work

- **Always plan first.** Show a short plan and wait for approval before
  editing files, unless it is a trivial typo fix.
- One milestone at a time (`docs/milestones.md`). Keep each change small and
  focused on the current milestone.
- **`src/acoustics/hand-calculations.json` is owned by people.** The AI may
  read it and must never edit it. Tests read their expected numbers from that
  file. Never type an expected number straight into a test.
- When a test fails, fix the code, not the data or the test's expectation.
- If you think one of our numbers is wrong, **stop**. Show your working step
  by step next to ours and let us decide. Do not change anything.
- If you want a new test case, propose its inputs and stop. We work it out on
  paper and add it to the JSON ourselves.
- If you are unsure about the physics, or a formula isn't written above, stop
  and ask. Do not pick one yourself.
- Also stop and ask before adding a dependency, or before going outside the
  current milestone or this file's scope.
- **Commit after each change.** Make one commit per finished change, once
  `npm run check` passes and, for anything visible, once I have checked it in
  the browser. Write a clear message: a short summary line, then what changed
  and why. Never commit `hand-calculations.json` changes made by the AI.
  Push to `origin` (our fork) straight after each commit.

## Definition of done

- [ ] It matches the current milestone, and nothing extra was added.
- [ ] The tests are written and read their numbers from
      `hand-calculations.json`, and the JSON is unchanged (`git diff` shows
      nothing).
- [ ] `npm run check` passes: types, lint and tests.
- [ ] No formula sits outside `src/acoustics/`.
- [ ] The AI has told me what to click and what I should see, and **I** have
      checked it working in the browser.
- [ ] It is committed with a clear message.
