# HologameV - Complete Technical Documentation

## Table of Contents

1. [Overview](#1-overview)
2. [Architecture](#2-architecture)
3. [Project Structure](#3-project-structure)
4. [The Server (`server.js`)](#4-the-server-serverjs)
5. [The Landing Page (`public/landing/index.html`)](#5-the-landing-page)
6. [The Gamepad System (`public/gamepad/`)](#6-the-gamepad-system)
7. [The Games (`public/games/`)](#7-the-games)
8. [The Scoreboard System (`public/scoreboards/`)](#8-the-scoreboard-system)
9. [The Hotspot & Captive Portal (`setup-hotspot.sh`)](#9-the-hotspot--captive-portal)
10. [Data Flow Diagrams](#10-data-flow-diagrams)
11. [Color Palettes & Theming](#11-color-palettes--theming)

---

## 1. Overview

HologameV is a Raspberry Pi-based game console launcher. The Raspberry Pi is connected to a TV/monitor and runs web-based games (built in Godot and Unity) in fullscreen kiosk mode. Players use their phones as wireless gamepads to control the games.

### How it works at a high level

1. The Raspberry Pi runs a Node.js Express server on port 3000
2. It broadcasts a Wi-Fi hotspot called "HologameV" (configured via `setup-hotspot.sh`)
3. When a phone connects to this Wi-Fi, a captive portal automatically opens the landing page
4. The landing page shows the available games - the phone acts as both a game selector and a gamepad
5. When a game is selected on the phone, the server launches that game in Firefox kiosk mode on the TV
6. The phone's screen transforms into a game-specific virtual gamepad (d-pad, analog stick, buttons)
7. Touch inputs on the phone are sent via WebSocket to the server, which translates them into keyboard events using `xdotool`, feeding them into the game running on the TV

### Two-device model

The system always involves two screens:

- **TV/Monitor (kiosk)**: Displays the games, running in Firefox `--kiosk` mode. The user never directly touches this screen. It shows the landing page, games, and scoreboards.
- **Phone (controller)**: The user's phone. Shows the landing page (for game selection), virtual gamepads (during gameplay), and scoreboards. Communicates with the server via HTTP REST endpoints and WebSocket.

### Dual-layout design

Every HTML page in the system has two separate layouts hidden behind a CSS media query:

- **Desktop layout** (`min-width > 768px`): Designed for the TV. Features a large circular design with game thumbnails in a diamond/triangle arrangement. Used by Firefox kiosk on the Pi's display.
- **Phone layout** (`max-width: 768px`): Designed for mobile phones. Vertical scrollable list with larger touch targets. Displayed when the phone loads the same URL.

Both layouts are in the same HTML file - CSS `@media (max-width: 768px)` hides the desktop layout and shows the phone layout.

---

## 2. Architecture

### Technology Stack

| Component | Technology |
|-----------|-----------|
| Server | Node.js + Express.js |
| Real-time communication | WebSocket (`ws` library) |
| Virtual keyboard input | `xdotool` (Linux X11 utility) |
| Game display | Firefox `--kiosk` mode |
| Game engines | Godot (WebGL), Unity (WebGL) |
| Hotspot | `hostapd` + `dnsmasq` |
| Captive portal | DNS hijacking + Express middleware |
| Frontend | Vanilla HTML/CSS/JS (no frameworks) |
| Font | Google Fonts "Jersey 10" (retro pixel font) |

### Communication Flow

```
Phone (browser)                Server (Node.js)              TV (Firefox kiosk)
     |                              |                              |
     |--- HTTP POST /launch/game -->|                              |
     |                              |--- spawn firefox --kiosk --->|
     |--- WS: {key, action} ------>|                              |
     |                              |--- exec xdotool keydown --->|
     |                              |                              | (game receives key)
     |--- HTTP POST /navigate ----->|                              |
     |                              |--- spawn firefox --kiosk --->|
     |                              |                              | (navigates to new page)
```

### Server-side Concepts

1. **Kiosk Process Management**: The server maintains a single `kioskProcess` variable. When a new page needs to be shown on the TV (game launch, navigation, menu return), the existing Firefox process is killed and a new one is spawned. There is always at most one kiosk window.

2. **Template System**: Gamepad and scoreboard pages use a simple server-side template system. HTML files contain `<!--GAME_TITLE-->` and `<!--GAME_SLUG-->` placeholders that get replaced with the actual game name/slug via `.replaceAll()` before being sent to the client.

3. **Template Fallback**: For both gamepads and scoreboards, the server first checks for a game-specific template file (e.g., `breakout.html`), and falls back to a default template (`index.html` for gamepads, `game.html` for scoreboards) if none exists.

---

## 3. Project Structure

```
/Launcher
  server.js                         # Main Express server - all backend logic
  setup-hotspot.sh                  # One-time Raspberry Pi hotspot setup script
  package.json                      # npm config (express, ws dependencies)
  README.md                         # Legacy readme from development phases

  /public                           # Static files served by Express
    /landing
      index.html                    # Main game selection page (shown on both TV and phone)
      /images
        breakout.png                # Game thumbnail
        pacman.png                  # Game thumbnail
        pong.png                    # Game thumbnail
        survive.jpg                 # Game thumbnail

    /gamepad                        # Virtual gamepad pages (phone only)
      index.html                    # Default gamepad template (analog stick + d-pad + OK + menu)
      breakout.html                 # Breakout-specific gamepad (cyan/blue-purple theme)
      pacman.html                   # Pac-Man-specific gamepad (full-screen d-pad, yellow/blue)
      pong.html                     # Circular Pong two-player gamepad (blue P1 / red P2)
      survive.html                  # Survive-specific gamepad (4-dir analog stick, green/amber)

    /scoreboards                    # Scoreboard pages (TV and phone)
      index.html                    # Scoreboard selection page (lists all games)
      game.html                     # Default per-game scoreboard template
      breakout.html                 # Breakout scoreboard (cyan/blue-purple theme)
      pacman.html                   # Pac-Man scoreboard (yellow/blue theme)
      survive.html                  # Survive scoreboard (green/amber, time-based sorting)

    /games                          # The actual games
      /breakout
        index.html                  # Godot WebGL game
        Hologame V Breakout.js      # Godot engine runtime
        Hologame V Breakout.pck     # Godot game data
        Hologame V Breakout.wasm    # Godot WebAssembly binary
        (+ icon, splash image)
      /pong
        index.html                  # Godot WebGL game
        Hologame V Pong.js          # Godot engine runtime
        Hologame V Pong.pck         # Godot game data
        Hologame V Pong.wasm        # Godot WebAssembly binary
        (+ icon, splash image)
      /survive
        index.html                  # Godot WebGL game (1000x1000 fixed canvas)
        Hologame V Roguelike.js     # Godot engine runtime
        Hologame V Roguelike.pck    # Godot game data
        Hologame V Roguelike.wasm   # Godot WebAssembly binary
        (+ icon, splash image)
      /pacman
        index.html                  # Unity WebGL game (1000x1000 fixed canvas)
        /Build
          Pacman.loader.js          # Unity WebGL loader
          Pacman.data.br            # Unity game data (Brotli-compressed)
          Pacman.framework.js.br    # Unity framework (Brotli-compressed)
          Pacman.wasm.br            # Unity WebAssembly (Brotli-compressed)
      /test-game
        index.html                  # Keyboard input debug/test page
```

---

## 4. The Server (`server.js`)

The server is a single 370-line file that handles everything: HTTP routing, WebSocket communication, kiosk window management, virtual keyboard input, and captive portal detection.

### 4.1 Imports and Initialization (lines 1-12)

```js
const express = require('express');
const path = require('path');
const fs = require('fs');
const { exec, spawn } = require('child_process');
const WebSocket = require('ws');
const http = require('http');
const os = require('os');

const app = express();
const PORT = 3000;
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
```

The Express app and WebSocket server share the same HTTP server. This means both HTTP and WebSocket connections come in on port 3000. The `ws` library attaches to the HTTP server's `upgrade` event to handle WebSocket handshakes.

### 4.2 Kiosk Process Management (lines 14-50)

```js
let kioskProcess = null;

function launchKiosk(url) { ... }
```

`kioskProcess` holds a reference to the currently running Firefox kiosk process. There is only ever one at a time.

`launchKiosk(url)`:
1. If a kiosk process already exists, kills it
2. Spawns a new Firefox process with `--kiosk` flag and the given URL
3. Sets environment variables: `DISPLAY=:0` (target the Pi's physical display), `MOZ_WEBRENDER=1` and `MOZ_ACCELERATED=1` (GPU acceleration)
4. Tracks the process in `kioskProcess` and cleans up on exit

This function is called from multiple places:
- On server startup (auto-launches the landing page)
- `POST /launch/:game` (launches a game)
- `POST /navigate` (navigates kiosk to scoreboards, etc.)
- WebSocket `menu` action (returns to landing page)
- `POST /quit` (kills all Firefox)

### 4.3 Brotli Compression Headers (lines 52-67)

```js
app.get('*.js.br', (req, res, next) => {
  res.set('Content-Encoding', 'br');
  res.set('Content-Type', 'application/javascript');
  next();
});
// Same for *.wasm.br and *.data.br
```

Unity WebGL builds compress their files with Brotli (`.br` extension). Browsers need the `Content-Encoding: br` header to know to decompress them. Without these headers, the Unity game would fail to load. Each handler sets the correct `Content-Type` (`application/javascript`, `application/wasm`, `application/octet-stream`) and then calls `next()` to let Express's static file middleware serve the actual file.

These handlers are placed **before** `express.static` so they run first in the middleware chain.

### 4.4 Captive Portal Detection (lines 69-112)

```js
const HOTSPOT_IP = '192.168.4.1';
const LANDING_URL = `http://${HOTSPOT_IP}:${PORT}/`;

const CAPTIVE_PORTAL_PATHS = new Set(['/generate_204', '/gen_204', ...]);
const CAPTIVE_PORTAL_HOSTS = new Set(['connectivitycheck.gstatic.com', 'captive.apple.com', ...]);

app.use((req, res, next) => { ... });
```

This middleware intercepts captive portal detection probes from phones. When a phone connects to the "HologameV" Wi-Fi hotspot:

1. The phone tries to check internet connectivity by fetching a known URL
2. `dnsmasq` (configured by `setup-hotspot.sh`) resolves ALL domain names to `192.168.4.1`
3. `iptables` redirects port 80 traffic to port 3000
4. The probe request arrives at this Express middleware

**iOS handling** (lines 98-103): Apple devices fetch `captive.apple.com/hotspot-detect.html` and expect the literal string "Success". Instead, we return an HTML page with a JavaScript redirect to the landing page. This triggers iOS to open its captive portal sheet, which renders our page and redirects to the game launcher.

**Android/others handling** (lines 106-108): Android fetches `/generate_204` and expects HTTP 204. We return a 302 redirect to the landing page instead. Android detects the non-204 response and shows a "Sign in to network" notification. Tapping it opens the landing page.

**Failsafe**: When the hotspot is not active (e.g., development in a VM), this middleware never triggers because no DNS hijacking happens - regular DNS resolves `connectivitycheck.gstatic.com` to Google's servers, not to this server. The middleware is completely inert.

### 4.5 Static Files and JSON Parsing (lines 114-116)

```js
app.use(express.static('public'));
app.use(express.json());
```

`express.static('public')` serves all files in the `public/` directory at the root URL path. For example, `public/landing/images/pong.png` is served at `/landing/images/pong.png`.

`express.json()` parses JSON request bodies for the REST API endpoints.

### 4.6 Routes

#### `GET /` - Landing Page (lines 118-121)

Serves `public/landing/index.html`. This is the main game selection screen shown on both the TV and the phone.

#### `GET /gamepad/:game` - Game-Specific Gamepad (lines 131-150)

Template-based route. For a request to `/gamepad/breakout`:
1. Looks up "Breakout" in `gameDisplayNames` map
2. Checks if `public/gamepad/breakout.html` exists - if yes, uses it
3. If not, falls back to `public/gamepad/index.html`
4. Replaces `<!--GAME_TITLE-->` with "Breakout" and `<!--GAME_SLUG-->` with "breakout"
5. Sends the processed HTML

This is how each game gets its own themed gamepad while sharing the same URL pattern.

#### `GET /scoreboards` - Scoreboard Selection (lines 152-155)

Serves the static `public/scoreboards/index.html` page, which lists all games with scoreboard support (Breakout, Pac-Man, Survive - not Circular Pong).

#### `GET /scoreboards/:game` - Per-Game Scoreboard (lines 157-175)

Same template fallback pattern as gamepads. Checks for `public/scoreboards/breakout.html`, falls back to `public/scoreboards/game.html`.

#### Score Cache API (lines 177-194)

```js
const scoreCache = {};

app.post('/api/scores/:game', ...);  // Kiosk pushes CSV scores to server memory
app.get('/api/scores/:game', ...);   // Phone fetches scores from server memory
```

Scores are stored in the games' localStorage on the kiosk browser as CSV strings (e.g., `"Name,Score\nYCY,1\nAZB,3"`). The phone browser has its own separate localStorage, so it can't see these scores directly.

Solution: when the kiosk opens a scoreboard page, it reads localStorage and POSTs the CSV to the server. When the phone opens the same scoreboard, it finds localStorage empty, so it GETs the CSV from the server. The `scoreCache` is an in-memory JavaScript object (not persisted to disk) - it resets when the server restarts but gets repopulated the next time someone views a scoreboard on the kiosk.

#### `POST /navigate` - Kiosk Navigation Sync (lines 196-206)

```js
app.post('/navigate', (req, res) => {
  const pagePath = req.body.path;    // e.g., "/scoreboards/breakout"
  const url = `http://localhost:${PORT}${pagePath}`;
  launchKiosk(url);
});
```

When the phone navigates to a page (like scoreboards), it first POSTs to this endpoint so the TV follows along. This ensures the kiosk shows the scoreboard (where localStorage is available) while the phone acts as a remote control.

#### `POST /launch/:game` - Game Launcher (lines 208-219)

Launches a game by spawning Firefox kiosk pointed at `/games/:game/index.html`. Called when the user taps a game on the landing page.

#### `POST /quit` - Kill Kiosk (lines 221-249)

Aggressively terminates Firefox:
1. Kills the tracked `kioskProcess` and its process group (`process.kill(-pid, 'SIGKILL')`)
2. As a failsafe, runs `killall -9 firefox firefox-bin` to ensure no orphaned processes remain

### 4.7 Key Mapping (lines 251-269)

```js
function mapWebKeyToXdotool(webKey) {
  const keyMap = {
    'ArrowUp': 'Up',
    'ArrowDown': 'Down',
    'ArrowLeft': 'Left',
    'ArrowRight': 'Right',
    'KeyZ': 'z',
    'KeyX': 'x',
    ...
  };
  return keyMap[webKey] || webKey.toLowerCase();
}
```

Translates browser key codes (sent by the phone gamepad) into `xdotool` key names. The browser uses codes like `'ArrowUp'` while `xdotool` expects `'Up'`. The fallback `webKey.toLowerCase()` handles any unmapped keys.

### 4.8 WebSocket Handler (lines 271-337)

The WebSocket server handles real-time gamepad input. When a phone connects:

1. Sends a welcome message: `{ type: 'welcome', message: 'Connected to game server' }`
2. Listens for messages in two formats:
   - **Menu action**: `{ action: 'menu' }` - kills current game, launches landing page
   - **Key input**: `{ key: 'ArrowUp', action: 'down' }` or `{ key: 'ArrowUp', action: 'up' }` - translates to xdotool command

For key input, the server runs:
```bash
xdotool keydown Up    # or keyup
```
This sends the keystroke to whatever window is currently focused on DISPLAY :0 (the Firefox kiosk window). The game, running in that Firefox window, receives the keystroke as a regular keyboard event.

### 4.9 Server Startup (lines 339-370)

```js
server.listen(PORT, '0.0.0.0', () => { ... });
```

Listens on all network interfaces (`0.0.0.0`), so the server is reachable from:
- `localhost:3000` (the Pi itself, used by the kiosk)
- `192.168.4.1:3000` (phones connected to the hotspot)
- Any LAN IP (fallback mode, when on shared Wi-Fi)

On startup, after a 500ms delay, it auto-launches the landing page in kiosk mode.

---

## 5. The Landing Page

**File**: `public/landing/index.html`

This is the entry point for the entire system. It shows on both the TV and the phone when the system starts.

### Desktop Layout (TV)

A large circular design with:
- **Outer ring**: Red/orange `conic-gradient` border (like a physical console bezel)
- **Inner circle**: Dark radial gradient background
- **Title**: "Hologame V" in cyan (#00e5ff) with red text-shadow
- **Game thumbnails**: Arranged in a diamond pattern (top, left, right, bottom)
  - Top: Circular Pong
  - Left: Breakout
  - Right: Pac-Man
  - Bottom: Survive
- **Scoreboards link**: At the bottom, plain text link

Each game card is a circular thumbnail with the game name below it.

### Phone Layout

A vertical scrollable list with:
- Title and subtitle
- Each game as a full-width card (thumbnail + name) in a column
- Scoreboards button at the bottom

### JavaScript Behavior (lines 332-366)

When a game card is clicked (on either layout):

```js
card.addEventListener('click', async () => {
  const game = card.dataset.game;

  // Tell the server to launch the game on the TV
  fetch(`/launch/${game}`, { method: 'POST', ... });

  // Navigate the phone to the gamepad page
  setTimeout(() => {
    window.location.href = `/gamepad/${encodeURIComponent(game)}`;
  }, 300);
});
```

Two things happen simultaneously:
1. `POST /launch/${game}` tells the server to open the game in kiosk mode on the TV
2. The phone navigates to `/gamepad/${game}` to show the game-specific virtual gamepad

The 300ms delay gives the server time to process the launch request before the page navigates away.

For the scoreboards link on phone, `navigateKiosk('/scoreboards')` POSTs to `/navigate` so the TV follows along to the scoreboards page, then the phone navigates there too.

---

## 6. The Gamepad System

**Directory**: `public/gamepad/`

Each game has a dedicated gamepad page optimized for its controls. The gamepad pages are phone-only (they fill the full viewport and lock scroll/zoom). The server serves them via the `/gamepad/:game` route with template substitution.

### 6.1 Shared Concepts Across All Gamepads

All gamepad templates share these patterns:

**Mobile lockdown CSS** (prevents zoom, scroll, pull-to-refresh):
```css
* { -webkit-tap-highlight-color: transparent; user-select: none; }
html, body { overflow: hidden; touch-action: none; }
body { position: fixed; }
```

**WebSocket connection** with auto-reconnect:
```js
function connectWebSocket() {
  const wsUrl = `${protocol}//${window.location.host}`;
  ws = new WebSocket(wsUrl);
  ws.onclose = () => {
    reconnectTimeout = setTimeout(() => connectWebSocket(), 2000);
  };
}
```

Uses `window.location.host` for the WebSocket URL, which means it automatically works with any IP/port the phone used to reach the server (hotspot IP, LAN IP, localhost).

**Connection status indicator**: A small colored dot next to the title. Red and pulsing when disconnected, green (or theme-colored) when connected.

**`sendKeyEvent(key, action)`**: Sends `{ key, action }` as JSON over WebSocket. Called by touch/mouse handlers whenever a button state changes.

**Menu button**: Fixed-position button in the top-right corner. Sends `{ action: 'menu' }` via WebSocket to return to the landing page on both TV and phone.

**Prevent default handlers**: Block pinch-zoom (multi-touch), double-tap zoom, and scroll on the gamepad pages.

**CRT scanline overlay** (on themed gamepads): A CSS `::after` pseudo-element on `body` with a repeating transparent/dark linear gradient creates a retro CRT scanline effect.

### 6.2 Default Gamepad (`index.html`)

**Layout**: Analog stick (left) + D-pad with OK button (right)

**Color palette**: Cyan (#00e5ff) primary, red (#ff2222) secondary, black background

**Controls**:
- **Analog stick**: A circular touch area with a draggable knob. Horizontal-only axis (ArrowLeft/ArrowRight). Uses a 15% dead zone. The knob visually follows the touch point, clamped to the circular boundary.
- **D-pad**: Four arrow buttons arranged in a cross pattern. Each button has a `data-key` attribute mapping to a keyboard key (ArrowUp, ArrowDown, ArrowLeft, ArrowRight).
- **OK button**: Circular button below the d-pad, maps to Enter key.

**Analog stick math** (`getAnalogPosition`):
```js
// Calculate offset from center of the analog base
let dx = touch.clientX - centerX;
let dy = touch.clientY - centerY;

// Clamp to circle radius
const dist = Math.sqrt(dx * dx + dy * dy);
if (dist > maxDist) {
  dx = (dx / dist) * maxDist;
  dy = (dy / dist) * maxDist;
}

// Normalize to -1..1 range
return { dx, dy, normalX: dx / maxDist, normalY: dy / maxDist };
```

The stick only sends key events on state change (entering/leaving dead zone or switching directions), not continuously during movement.

### 6.3 Breakout Gamepad (`breakout.html`)

**Same layout as default** (analog stick + d-pad + OK + menu)

**Color palette**: Cyan (#00e5ff) primary, blue-purple (#6b6bff) secondary, dark navy (#080816) background. Matches the Breakout game's visual style.

**Differences from default**: CRT scanlines, squared-off 4px border-radius (vs 8px), blue-purple labels and accents instead of red.

**Analog stick**: Horizontal-only (left/right), because Breakout only needs paddle movement.

### 6.4 Pac-Man Gamepad (`pacman.html`)

**Unique layout**: Full-screen touch D-pad

**Color palette**: Yellow (#ffff00) primary, blue (#2121de) secondary. Classic Pac-Man colors.

Instead of an analog stick and small d-pad, the entire screen is one large touch area divided into four quadrants by a cross-shaped divider line. The player touches anywhere to move in that direction.

**Direction detection** (`getDirection`):
```js
const normDx = dx / rect.width;   // Normalize by aspect ratio
const normDy = dy / rect.height;

if (Math.abs(normDx) > Math.abs(normDy)) {
  return normDx > 0 ? 'ArrowRight' : 'ArrowLeft';
} else {
  return normDy > 0 ? 'ArrowDown' : 'ArrowUp';
}
```

The dominant axis determines the direction, normalized by the screen's aspect ratio so zones feel even on non-square screens.

**Visual feedback**: Arrow indicators at each edge light up when active. Background gradient highlights flow from the active edge.

**OK button**: Small circle fixed at bottom-right (for menu confirmation in-game). Maps to Enter.

### 6.5 Circular Pong Gamepad (`pong.html`)

**Unique layout**: Two-player split screen

**Color palette**: Blue (#3333ff) for P1 (left side), red (#ff3366) for P2 (right side). A center divider line with gradient title (blue-white-red).

This gamepad supports two players on the same phone. The screen is split vertically:
- **Left half**: Player 1 controls (W/S keys for the game)
- **Right half**: Player 2 controls (ArrowUp/ArrowDown keys for the game)

Each side has a vertical track with up/down arrows. Touching the top half of a side = up, bottom half = down.

**Multi-touch support**: Uses `touch.identifier` tracking to distinguish P1 and P2 touches simultaneously:

```js
const players = {
  p1: { area: p1Area, upKey: 'KeyW', downKey: 'KeyS', touchId: null, ... },
  p2: { area: p2Area, upKey: 'ArrowUp', downKey: 'ArrowDown', touchId: null, ... }
};
```

On `touchstart`, the code checks which player area the touch is in and assigns the touch identifier to that player. On `touchmove`, it looks up the player by touch identifier. On `touchend`, it clears the player's state. This allows both players to independently move up/down at the same time.

**OK button**: Centered at the bottom of the screen.

### 6.6 Survive Gamepad (`survive.html`)

**Same layout as Breakout** (analog stick + d-pad + OK + menu)

**Color palette**: Green (#44cc44) primary, amber (#cc8833) secondary, dark earthy (#0a100a) background. Matches the Survive game's forest/survival aesthetic.

**Key difference from Breakout/default**: The analog stick supports **all four directions** (not just horizontal). The Survive game is a roguelike that needs movement in all directions.

The analog stick tracks X and Y axes independently:

```js
let analogCurrentKeyX = null;  // 'ArrowLeft' or 'ArrowRight' or null
let analogCurrentKeyY = null;  // 'ArrowUp' or 'ArrowDown' or null

function updateAnalogStick(pos) {
  // Horizontal axis
  let newKeyX = null;
  if (pos.normalX < -DEAD_ZONE) newKeyX = 'ArrowLeft';
  else if (pos.normalX > DEAD_ZONE) newKeyX = 'ArrowRight';

  if (newKeyX !== analogCurrentKeyX) {
    if (analogCurrentKeyX) sendKeyEvent(analogCurrentKeyX, 'up');
    if (newKeyX) sendKeyEvent(newKeyX, 'down');
    analogCurrentKeyX = newKeyX;
  }

  // Vertical axis (same pattern)
  let newKeyY = null;
  if (pos.normalY < -DEAD_ZONE) newKeyY = 'ArrowUp';
  else if (pos.normalY > DEAD_ZONE) newKeyY = 'ArrowDown';

  if (newKeyY !== analogCurrentKeyY) {
    if (analogCurrentKeyY) sendKeyEvent(analogCurrentKeyY, 'up');
    if (newKeyY) sendKeyEvent(newKeyY, 'down');
    analogCurrentKeyY = newKeyY;
  }
}
```

This means diagonal movement is possible - moving the stick to the upper-right sends both `ArrowUp` (down) and `ArrowRight` (down) simultaneously.

---

## 7. The Games

**Directory**: `public/games/`

Each subdirectory contains a complete WebGL game build. The server launches them by opening `http://localhost:3000/games/{name}/index.html` in Firefox kiosk mode. The games run entirely in the browser and receive keyboard input from `xdotool`.

### 7.1 Godot Games (Breakout, Pong, Survive)

Godot exports WebGL games as:
- `index.html` - The HTML shell with canvas element and engine loader
- `Hologame V {Name}.js` - The Godot engine JavaScript runtime
- `Hologame V {Name}.pck` - The game's packed resources (sprites, scenes, scripts)
- `Hologame V {Name}.wasm` - The Godot engine WebAssembly binary

The HTML shell includes Godot's loading UI (splash screen with progress bar) and the game canvas. Key configuration in the JS config:

```js
const GODOT_CONFIG = {
  "canvasResizePolicy": 0,   // Fixed canvas size (don't auto-resize)
  "focusCanvas": true,        // Auto-focus canvas for keyboard input
  ...
};
```

### 7.2 Survive Game Specifics

The Survive game (`public/games/survive/index.html`) is forced to render at exactly 1000x1000 pixels:

```html
<canvas id="canvas" width="1000" height="1000">
```

```css
body {
  display: flex;
  justify-content: center;
  align-items: center;
  width: 100vw;
  height: 100vh;
}
#canvas { width: 1000px; height: 1000px; }
```

- The `width`/`height` HTML attributes set the **rendering resolution** (the actual pixel grid the game draws to)
- The CSS `width`/`height` set the **display size** on screen
- `canvasResizePolicy: 0` tells Godot not to override these dimensions
- Flexbox on the body centers the canvas on whatever screen size the Pi uses

### 7.3 Unity Game (Pac-Man)

Unity WebGL games have a different structure:
- `index.html` - HTML shell with Unity loader
- `Build/Pacman.loader.js` - Unity's WebGL loader (plain JS, not compressed)
- `Build/Pacman.data.br` - Game assets (Brotli-compressed)
- `Build/Pacman.framework.js.br` - Unity runtime framework (Brotli-compressed)
- `Build/Pacman.wasm.br` - WebAssembly binary (Brotli-compressed)

The `.br` files require the Brotli header middleware in `server.js`. Without `Content-Encoding: br`, the browser treats them as raw binary data and the game fails to load.

Unity's loader initializes the game:
```js
createUnityInstance(document.querySelector("#unity-canvas"), {
  dataUrl: "Build/Pacman.data.br",
  frameworkUrl: "Build/Pacman.framework.js.br",
  codeUrl: "Build/Pacman.wasm.br",
  ...
});
```

The Pac-Man game also uses a fixed 1000x1000 canvas with flexbox centering, and has `background: #000` on both `<html>` and `<body>` to ensure the area around the game is black.

### 7.4 Test Game

`public/games/test-game/index.html` is a development/debug tool. It's a simple page that:
- Listens for `keydown`/`keyup` events
- Displays them in a scrolling log with timestamps
- Shows currently-held keys as badges
- Useful for verifying that `xdotool` keystrokes are reaching the browser correctly

---

## 8. The Scoreboard System

**Directory**: `public/scoreboards/`

Scoreboards display high scores for each game. Only 3 games have scoreboards (not Circular Pong). Scores are stored in the kiosk browser's `localStorage` by the games themselves as CSV-formatted strings.

### 8.1 Scoreboard Selection Page (`index.html`)

Layout mirrors the landing page but with a triangle arrangement (3 games instead of 4). Clicking a game navigates to its individual scoreboard page.

**Phone navigation sync**: On the phone layout, clicking a game card calls `navigateTo(path)`:

```js
function navigateTo(path) {
  // Tell the kiosk TV to navigate here too
  fetch('/navigate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path })
  }).catch(err => console.error('Failed to navigate kiosk:', err));

  // Navigate the phone after a short delay
  setTimeout(() => { window.location.href = path; }, 300);
}
```

This ensures the TV shows the scoreboard page (where the actual scores live in localStorage) while the phone shows the same page (getting scores from the server API).

### 8.2 Per-Game Scoreboard Templates

Each scoreboard template (breakout.html, pacman.html, survive.html, game.html) shares the same structure:

**Desktop layout**: Circular design with game-colored outer ring, title, scrollable score table, and back link.

**Phone layout**: Full-width card with table, styled for the specific game's colors.

**Score Loading Logic** (shared across all templates):

```js
const storageKeys = {
  breakout: 'breakoutScoreboard',
  pacman: 'pacmanScoreboard',
  survive: 'surviveRoguelikeScoreboard',
};

const key = storageKeys[gameSlug] || `${gameSlug}Scoreboard`;
const raw = localStorage.getItem(key);

if (raw) {
  // We're on the kiosk - we have localStorage data
  display(raw);
  // Push it to the server so the phone can access it
  fetch(`/api/scores/${gameSlug}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ csv: raw })
  }).catch(() => {});
} else {
  // We're on the phone (or no scores yet) - fetch from server
  fetch(`/api/scores/${gameSlug}`)
    .then(r => r.json())
    .then(data => display(data.csv))
    .catch(() => display(''));
}
```

This creates a bridge between the kiosk's localStorage and the phone:
1. **Kiosk opens scoreboard**: Reads localStorage, displays scores, pushes CSV to server
2. **Phone opens scoreboard**: localStorage is empty, fetches CSV from server, displays it

### 8.3 CSV Parsing

Games store scores as CSV strings in localStorage:
```
Name,Score
YCY,1
AZB,3
```

The `parseCsv()` function splits by newline, extracts headers from the first line, and maps each row to an object:

```js
function parseCsv(csv) {
  const lines = csv.trim().split('\n');
  if (lines.length < 2) return [];
  const header = lines[0].split(',').map(h => h.trim());
  return lines.slice(1).map(line => {
    const cols = line.split(',');
    const obj = {};
    header.forEach((h, i) => { obj[h] = cols[i] ? cols[i].trim() : ''; });
    return obj;
  });
}
```

### 8.4 Score Sorting

- **Breakout and Pac-Man**: Sorted by `Number(b.Score) - Number(a.Score)` (highest number first)
- **Survive**: Scores are in `min:sec` format (e.g., "0:33"). Sorted by `timeToSeconds()`:
  ```js
  function timeToSeconds(t) {
    const parts = String(t).split(':');
    if (parts.length === 2) return Number(parts[0]) * 60 + Number(parts[1]);
    return Number(t) || 0;
  }
  ```
  Longest survival time ranks first (descending).

All scoreboards show only the **top 10** scores.

### 8.5 Table Rendering

`renderTable(scores)` generates an HTML `<table>` with:
- Header row with column names from the CSV (capitalized)
- Rank column (#) auto-numbered 1-10
- Top 3 entries have a highlighted cyan rank
- Score column right-aligned with game-themed color
- Empty state message if no scores exist

---

## 9. The Hotspot & Captive Portal

**File**: `setup-hotspot.sh`

A one-time setup script that configures the Raspberry Pi as a Wi-Fi access point with automatic captive portal redirection. Run once with `sudo bash setup-hotspot.sh`, then reboot.

### 9.1 What It Configures

**hostapd** - Creates the Wi-Fi access point:
- SSID: `HologameV`
- Open network (no password) for frictionless connection
- 2.4GHz band, channel 7 (best range and universal phone compatibility)
- Uses `nl80211` driver (standard Linux wireless driver)

**dnsmasq** - DHCP server + DNS hijacker:
- Assigns IP addresses 192.168.4.2 through 192.168.4.50 to connecting devices
- `address=/#/192.168.4.1` - Resolves **every** domain name to the Pi's IP
- This is the core of the captive portal: when a phone tries to reach `google.com`, DNS returns `192.168.4.1`

**Static IP** on `wlan0`:
- Pi's Wi-Fi interface gets `192.168.4.1/24`
- `nohook wpa_supplicant` prevents the Pi from trying to connect to Wi-Fi as a client on this interface

**iptables** - Port redirection:
- `PREROUTING -i wlan0 -p tcp --dport 80 -j REDIRECT --to-port 3000`
- Redirects all HTTP traffic (port 80) on the Wi-Fi interface to port 3000 (our Express server)
- Captive portal probes always use port 80, so this is essential
- Persisted with `iptables-persistent` to survive reboots

### 9.2 Captive Portal Flow (Complete)

```
1. Phone connects to "HologameV" Wi-Fi
2. dnsmasq assigns IP (e.g., 192.168.4.15) via DHCP
3. Phone's OS checks connectivity:

   Android:
   3a. DNS lookup: connectivitycheck.gstatic.com → 192.168.4.1 (dnsmasq)
   3b. HTTP GET http://connectivitycheck.gstatic.com/generate_204 → port 80
   3c. iptables redirects port 80 → 3000
   3d. Express middleware matches /generate_204 → 302 redirect to http://192.168.4.1:3000/
   3e. Android detects non-204 response → shows "Sign in to network" notification
   3f. User taps notification → mini-browser opens landing page

   iOS:
   3a. DNS lookup: captive.apple.com → 192.168.4.1 (dnsmasq)
   3b. HTTP GET http://captive.apple.com/hotspot-detect.html → port 80
   3c. iptables redirects port 80 → 3000
   3d. Express middleware matches captive.apple.com → returns HTML with JS redirect
   3e. iOS detects non-"Success" response → opens captive portal sheet
   3f. Sheet renders HTML → JavaScript redirects to http://192.168.4.1:3000/
   3g. Landing page loads in sheet → user can also open Safari for full experience
```

### 9.3 Safety Checks

The script includes several safety measures:
- **Root check**: Exits if not run as root
- **Pi detection**: Warns if not on a Raspberry Pi (checks `/sys/firmware/devicetree/base/model`)
- **Wireless interface detection**: Auto-detects `wlan0` (or whatever the wireless interface is called)
- **Existing config check**: Skips static IP configuration if already present in `dhcpcd.conf`
- **Backup**: Saves existing `dnsmasq.conf` as `dnsmasq.conf.backup`
- **Duplicate iptables rule prevention**: Deletes existing rule before adding new one

### 9.4 Networking Note

After setup, the Pi has two network interfaces:
- `wlan0`: The hotspot (192.168.4.1). Used by phones to connect and play games.
- `eth0`: Ethernet. Can be used for internet access, SSH, development. Not affected by the hotspot setup.

---

## 10. Data Flow Diagrams

### Game Launch Flow

```
Phone                          Server                         TV
  |                              |                              |
  |  tap "Breakout"              |                              |
  |--POST /launch/breakout------>|                              |
  |                              |  kill existing Firefox       |
  |                              |  spawn firefox --kiosk       |
  |                              |  /games/breakout/index.html  |
  |                              |------------------------------>|
  |  navigate to                 |                              | Breakout game
  |  /gamepad/breakout           |                              | loads and runs
  |--GET /gamepad/breakout------>|                              |
  |<---breakout.html (themed)----|                              |
  |                              |                              |
  |  [Breakout gamepad           |                              |
  |   appears on phone]          |                              |
  |                              |                              |
  |  touch analog stick right    |                              |
  |--WS: {key:ArrowRight,       |                              |
  |       action:down}---------->|                              |
  |                              | xdotool keydown Right        |
  |                              |------------------------------>|
  |                              |                              | paddle moves right
```

### Scoreboard Flow

```
Phone                          Server                         TV
  |                              |                              |
  |  tap "Scoreboards"           |                              |
  |--POST /navigate              |                              |
  |  {path:"/scoreboards"}------>|                              |
  |                              |  launch kiosk: /scoreboards  |
  |                              |------------------------------>|
  |--GET /scoreboards----------->|                              | scoreboards index
  |<---scoreboards/index.html----|                              | appears on TV
  |                              |                              |
  |  tap "Breakout"              |                              |
  |--POST /navigate              |                              |
  |  {path:"/scoreboards/       |                              |
  |   breakout"}---------------->|                              |
  |                              |  launch kiosk:               |
  |                              |  /scoreboards/breakout       |
  |                              |------------------------------>|
  |                              |                              | reads localStorage
  |                              |                              | "Name,Score\nYCY,1"
  |                              |<--POST /api/scores/breakout--|
  |                              |  {csv:"Name,Score\nYCY,1"}   |
  |                              |  (scores cached in memory)   |
  |                              |                              |
  |--GET /scoreboards/breakout-->|                              |
  |<---breakout scoreboard HTML--|                              |
  |                              |                              |
  |  [phone has no localStorage] |                              |
  |--GET /api/scores/breakout--->|                              |
  |<---{csv:"Name,Score\n..."}---|                              |
  |  [phone displays scores]     |                              |
```

---

## 11. Color Palettes & Theming

Each game has a consistent visual theme applied across its gamepad and scoreboard pages:

### Breakout
| Element | Color |
|---------|-------|
| Primary | Cyan `#00e5ff` |
| Secondary | Blue-purple `#6b6bff` |
| Background | Dark navy `#080816` |
| Title shadow | Blue-purple |
| Border radius | 4px (squared-off, retro) |

### Pac-Man
| Element | Color |
|---------|-------|
| Primary | Yellow `#ffff00` |
| Secondary | Blue `#2121de` |
| Background | Dark `#0a0a0a` |
| Title shadow | Blue |
| Border radius | 4px |

### Circular Pong
| Element | Color |
|---------|-------|
| P1 | Blue `#3333ff` |
| P2 | Red `#ff3366` |
| Background | Dark `#0a0a0a` |
| Title | Gradient blue → white → red |
| Neutral | White `rgba(255,255,255,...)` |

### Survive
| Element | Color |
|---------|-------|
| Primary | Green `#44cc44` |
| Secondary | Amber `#cc8833` |
| Background | Dark earthy `#0a100a` |
| Title shadow | Dark brown `#553a1a` |
| Border radius | 4px |

### Landing Page / Default
| Element | Color |
|---------|-------|
| Primary | Cyan `#00e5ff` |
| Secondary | Red `#ff2222` / `#cc0000` |
| Background | Black `#000` |
| Outer ring | Red/orange conic gradient |
| Scoreboard ring | Same red/orange gradient |

All game-specific pages include a CRT scanline overlay effect using a CSS `::after` pseudo-element with a repeating gradient of transparent and semi-transparent dark stripes.
