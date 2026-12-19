# Guided physical-device checks

Click **Device checks** above the Studio, enable the real webcam, and press Start for one step at a time. Keep your thumb away from fingertips when swiping to avoid a pinch. Move your whole hand in the direction shown in the mirrored preview; return slowly. A stationary open palm deselects after a short dwell.

A static gesture alone does not pass a manipulation test. The checker requires the requested gesture transition followed within 1.5 seconds by the matching SDK action: `select(null)` for palm release, or the correctly signed 45-degree rotation of `cube-1` for a swipe. It times out after 20 seconds and reports whether recognition or execution was missing. Missing results are explicitly **NOT RUN**. Retry a failed row to replace its current result; exported prior attempts remain separate evidence.

Three lighting rows sample eight seconds each in operator-reported typical/brighter/dimmer conditions. Passing requires at least 20 samples with a recognized hand pose on at least 80% of samples. This is a repeatable local smoke-test criterion, not a calibrated accuracy study or an illuminance measurement. A failed dim-light row is a reported limitation rather than a reason to lower the criterion.

Results stay in memory until exported. **Export device results** downloads JSON containing step IDs, pass/fail, elapsed time, counts and notes. It contains no camera images, raw landmarks or audio. Re-enabling a camera or reloading during a check interrupts it; change application code only between trials.

The first actual physical trial is preserved in [device-checks-initial.json](device-checks-initial.json). It recorded an open-palm release pass and a swipe-left failure after 292 camera frames. The other six rows were not run in that export. Investigation found repeated palm-release transitions and an aggressive swipe window. The classifier was revised to require a stationary palm dwell and recognize smaller directional trajectories while rejecting jitter/slow drift. Synthetic regression fixtures verify those rules, but only a subsequent actual trial can establish the new physical outcome.

Current classifier parameters: 400ms motion window, at least 100ms of trajectory, at least 14% frame displacement and 0.35 frame widths/heights per second, with a 1.15 dominant-axis ratio and 650ms cooldown. A palm moving more than 4% of a frame is not treated as a release; a stationary palm requires 250ms stability. Pinch hysteresis remains 0.30/0.48 palm lengths, and pinch release does not wait for the palm dwell.
