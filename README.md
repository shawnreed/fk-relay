# FK Relay

A small Giraffe iframe app. It passes SDK calls from a script in the Giraffe page to Giraffe's iframe SDK
(`@gi-nx/iframe-sdk`) and returns the results, so one script can run a whole task in the browser.

It holds no project data and no credentials, and stores nothing. It answers only the Giraffe page it is open in.

## Use

1. In a Giraffe project, add the **Iframe** app and set its address to `https://shawnreed.github.io/fk-relay/`
2. Keep the panel open. It shows "Connected to this project".
3. In the page, load `https://shawnreed.github.io/fk-relay/fk-relay-parent.js`, then `const gi = await loadGiJs()`.

Extras: `fkRelay.ping()`, `fkRelay.run(code)`, `fkRelay.state()`, `fkRelay.readCamera()`.

`gi.map` covers the camera only (`getCenter`, `getZoom`, `getBearing`, `getPitch`, `jumpTo`, `flyTo`, `easeTo`).

## Offline copy

`Start FK Relay.command` serves the same files at `http://localhost:5177/`.

## Build

`npm install && npm run build` writes `docs/`, which GitHub Pages serves. A push to `main` goes live for every
project that uses the app, so test a change on localhost first.
