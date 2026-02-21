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

// Track the current kiosk browser process
let kioskProcess = null;

// Function to launch URL in Chromium kiosk mode
function launchKiosk(url) {
  // Kill existing kiosk process if running
  if (kioskProcess) {
    console.log('🔄 Closing existing kiosk window...');
    kioskProcess.kill();
    kioskProcess = null;
  }

  console.log(`🚀 Launching kiosk mode: ${url}`);

  // Launch Firefox in kiosk mode (fullscreen)
  kioskProcess = spawn('firefox', [
    '--kiosk',
    url
  ], {
    env: {
      ...process.env,
      DISPLAY: ':0',
      MOZ_WEBRENDER: '1', // Enable WebRender for better performance
      MOZ_ACCELERATED: '1'
    },
    detached: false
  });

  kioskProcess.on('error', (error) => {
    console.error(`❌ Failed to launch kiosk: ${error.message}`);
  });

  kioskProcess.on('exit', (code) => {
    console.log(`🔴 Kiosk window closed (exit code: ${code})`);
    kioskProcess = null;
  });
}

// Serve Brotli-compressed Unity WebGL files with correct headers
app.get('*.js.br', (req, res, next) => {
  res.set('Content-Encoding', 'br');
  res.set('Content-Type', 'application/javascript');
  next();
});
app.get('*.wasm.br', (req, res, next) => {
  res.set('Content-Encoding', 'br');
  res.set('Content-Type', 'application/wasm');
  next();
});
app.get('*.data.br', (req, res, next) => {
  res.set('Content-Encoding', 'br');
  res.set('Content-Type', 'application/octet-stream');
  next();
});

// =================== Captive Portal Detection ===================
const HOTSPOT_IP = '192.168.4.1';
const LANDING_URL = `http://${HOTSPOT_IP}:${PORT}/`;

const CAPTIVE_PORTAL_PATHS = new Set([
  '/generate_204',
  '/gen_204',
  '/connecttest.txt',
  '/ncsi.txt',
  '/redirect',
  '/canonical.html',
  '/success.txt',
]);

const CAPTIVE_PORTAL_HOSTS = new Set([
  'connectivitycheck.gstatic.com',
  'clients3.google.com',
  'captive.apple.com',
  'www.apple.com',
  'detectportal.firefox.com',
  'www.msftconnecttest.com',
  'nmcheck.gnome.org',
]);

app.use((req, res, next) => {
  const host = req.hostname;

  // iOS/macOS: expects literal "Success" from captive.apple.com
  // Return HTML with redirect instead to trigger captive portal sheet
  if (host === 'captive.apple.com' || req.path === '/hotspot-detect.html') {
    console.log(`[Captive Portal] iOS probe: ${host}${req.path}`);
    return res.send(`<!DOCTYPE html><html><head><title>HologameV</title></head>
<body><h1>Welcome to HologameV</h1><p>Redirecting...</p>
<script>window.location.href='${LANDING_URL}';</script></body></html>`);
  }

  // Android/Windows/Firefox/GNOME: redirect probe requests to landing page
  if (CAPTIVE_PORTAL_PATHS.has(req.path) || CAPTIVE_PORTAL_HOSTS.has(host)) {
    console.log(`[Captive Portal] Probe: ${host}${req.path}`);
    return res.redirect(302, LANDING_URL);
  }

  next();
});

// Serve static files
app.use(express.static('public'));
app.use(express.json());

// Landing page - game selection
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'landing', 'index.html'));
});

// Game display names
const gameDisplayNames = {
  'pong': 'Circular Pong',
  'breakout': 'Breakout',
  'pacman': 'Pac-Man',
  'survive': 'Survive',
  'test-game': 'Keyboard Test',
};

// Per-game gamepad pages
app.get('/gamepad/:game', (req, res) => {
  const game = req.params.game;
  const displayName = gameDisplayNames[game];
  if (!displayName) {
    return res.status(404).send('Unknown game');
  }

  // Check for game-specific template first, fall back to default
  const gameTemplatePath = path.join(__dirname, 'public', 'gamepad', `${game}.html`);
  const defaultTemplatePath = path.join(__dirname, 'public', 'gamepad', 'index.html');
  const templatePath = fs.existsSync(gameTemplatePath) ? gameTemplatePath : defaultTemplatePath;
  fs.readFile(templatePath, 'utf8', (err, html) => {
    if (err) return res.status(500).send('Error loading gamepad');
    const page = html
      .replaceAll('<!--GAME_TITLE-->', displayName)
      .replaceAll('<!--GAME_SLUG-->', game);
    res.send(page);
  });
});

// Scoreboards selection page
app.get('/scoreboards', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'scoreboards', 'index.html'));
});

// Per-game scoreboard page
app.get('/scoreboards/:game', (req, res) => {
  const game = req.params.game;
  const displayName = gameDisplayNames[game];
  if (!displayName) {
    return res.status(404).send('Unknown game');
  }

  const gameTemplatePath = path.join(__dirname, 'public', 'scoreboards', `${game}.html`);
  const defaultTemplatePath = path.join(__dirname, 'public', 'scoreboards', 'game.html');
  const templatePath = fs.existsSync(gameTemplatePath) ? gameTemplatePath : defaultTemplatePath;
  fs.readFile(templatePath, 'utf8', (err, html) => {
    if (err) return res.status(500).send('Error loading scoreboard');
    const page = html
      .replaceAll('<!--GAME_TITLE-->', displayName)
      .replaceAll('<!--GAME_SLUG-->', game);
    res.send(page);
  });
});

// In-memory score cache (populated by kiosk, read by phone)
const scoreCache = {};

// Push scores from kiosk localStorage to server
app.post('/api/scores/:game', (req, res) => {
  const game = req.params.game;
  const { csv } = req.body;
  if (typeof csv === 'string') {
    scoreCache[game] = csv;
  }
  res.json({ success: true });
});

// Get scores (for phone)
app.get('/api/scores/:game', (req, res) => {
  const game = req.params.game;
  res.json({ csv: scoreCache[game] || '' });
});

// Navigate kiosk to any internal page
app.post('/navigate', (req, res) => {
  const pagePath = req.body.path;
  if (!pagePath || !pagePath.startsWith('/')) {
    return res.status(400).json({ error: 'Invalid path' });
  }
  const url = `http://localhost:${PORT}${pagePath}`;
  console.log(`📺 Navigating kiosk to: ${pagePath}`);
  launchKiosk(url);
  res.json({ success: true, path: pagePath });
});

// Launch game in browser
app.post('/launch/:game', (req, res) => {
  const gameName = req.params.game;
  const gameUrl = `http://localhost:${PORT}/games/${gameName}/index.html`;

  console.log(`🎮 Launching game: ${gameName}`);

  // Launch game in kiosk mode (Phase 5)
  launchKiosk(gameUrl);

  res.json({ success: true, game: gameName });
});

// Quit/close kiosk mode
app.post('/quit', (req, res) => {
  console.log('🛑 Quit requested - closing kiosk...');

  if (kioskProcess) {
    const pid = kioskProcess.pid;
    console.log(`Killing Firefox process ${pid}`);

    // Kill process and all children
    try {
      process.kill(-pid, 'SIGKILL');
    } catch (e) {
      console.log('Error killing process group:', e.message);
    }

    kioskProcess.kill('SIGKILL');
    kioskProcess = null;
  }

  // Also kill all Firefox processes to be absolutely sure
  exec('killall -9 firefox firefox-bin', (error, stdout, stderr) => {
    if (error) {
      console.log('No Firefox processes found');
    } else {
      console.log('✅ All Firefox processes terminated');
    }
    res.json({ success: true, message: 'Kiosk closed' });
  });
});

// Map web key codes to xdotool key names
function mapWebKeyToXdotool(webKey) {
  const keyMap = {
    'ArrowUp': 'Up',
    'ArrowDown': 'Down',
    'ArrowLeft': 'Left',
    'ArrowRight': 'Right',
    'KeyZ': 'z',
    'KeyX': 'x',
    'KeyA': 'a',
    'KeyS': 's',
    'KeyW': 'w',
    'KeyD': 'd',
    'Space': 'space',
    'Enter': 'Return',
    'Escape': 'Escape'
  };
  return keyMap[webKey] || webKey.toLowerCase();
}

// WebSocket connection handling
wss.on('connection', (ws, req) => {
  const clientIp = req.socket.remoteAddress;
  console.log(`📱 Gamepad connected from ${clientIp}`);

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);

      // Handle "Back to Menu" action
      if (data.action === 'menu') {
        console.log('🏠 Returning to menu...');

        // Kill the current game kiosk
        if (kioskProcess) {
          kioskProcess.kill();
          kioskProcess = null;
        }

        // Launch landing page in kiosk mode
        const landingUrl = `http://localhost:${PORT}/`;
        launchKiosk(landingUrl);

        ws.send(JSON.stringify({ status: 'ok', action: 'menu' }));
        return;
      }

      // Handle keyboard input
      const { key, action } = data;

      // Map web key to xdotool key
      const xdotoolKey = mapWebKeyToXdotool(key);

      console.log(`🎮 ${action.toUpperCase()}: ${key} → ${xdotoolKey}`);

      // Execute xdotool command with DISPLAY environment variable
      // Send to currently focused window
      const command = action === 'down'
        ? `xdotool keydown ${xdotoolKey}`
        : `xdotool keyup ${xdotoolKey}`;

      exec(command, { env: { ...process.env, DISPLAY: ':0' } }, (error, stdout, stderr) => {
        if (error) {
          console.error(`xdotool error: ${error.message}`);
          if (stderr) console.error(`stderr: ${stderr}`);
        }
      });

      // Send acknowledgment back to client
      ws.send(JSON.stringify({ status: 'ok', key, action }));

    } catch (error) {
      console.error('Error parsing WebSocket message:', error);
    }
  });

  ws.on('close', () => {
    console.log(`📱 Gamepad disconnected from ${clientIp}`);
  });

  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
  });

  // Send welcome message
  ws.send(JSON.stringify({ type: 'welcome', message: 'Connected to game server' }));
});

// Helper function to get local IP address
function getLocalIpAddress() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // Skip internal (loopback) and non-IPv4 addresses
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

// Start server
server.listen(PORT, '0.0.0.0', () => {
  const localIp = getLocalIpAddress();

  console.log(`\n🎮 Game Console Server Started!\n`);
  console.log(`Local:    http://localhost:${PORT}`);
  console.log(`Network:  http://${localIp}:${PORT}`);
  console.log(`Hotspot:  http://192.168.4.1:${PORT}  (if hotspot is active)`);
  console.log(`\n📡 Hotspot: Connect to "HologameV" Wi-Fi — portal opens automatically`);
  console.log(`📱 Fallback: Connect to same Wi-Fi, go to http://${localIp}:${PORT}`);
  console.log(`🔌 WebSocket server ready\n`);

  // Auto-launch landing page in kiosk mode
  setTimeout(() => {
    const landingUrl = `http://localhost:${PORT}/`;
    launchKiosk(landingUrl);
  }, 500);
});
