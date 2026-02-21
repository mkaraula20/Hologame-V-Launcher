# Raspberry Pi Game Console

A Raspberry Pi-based game console with mobile gamepad controls.

## Phase 4 - xdotool Integration (Current)

### Setup

```bash
npm install
npm start
```

Server runs on `http://localhost:3000`

### Testing

1. **Start server:** `npm start`
2. **From phone:** Connect to same Wi-Fi, navigate to `http://172.20.10.4:3000`
3. **Tap a game** on the landing page
4. **Phone redirects** to gamepad UI automatically
5. **Touch the buttons** and watch console.log output

To find your VM IP:
```bash
ip addr show | grep "inet.*brd"
```

### Current Features

- ✅ Express server serving landing page
- ✅ Game selection interface
- ✅ Test game that logs keyboard inputs
- ✅ `/launch/:game` endpoint opens games in browser
- ✅ Mobile gamepad UI with D-pad and action buttons
- ✅ Touch event handling (touchstart/touchend)
- ✅ Prevents zoom, scroll, pull-to-refresh
- ✅ Visual feedback on button press
- ✅ Console logging for debugging
- ✅ Works in landscape and portrait
- ✅ Optimistic navigation (phone → gamepad immediately)
- ✅ WebSocket server for real-time communication
- ✅ Phone sends button events to server via WebSocket
- ✅ Connection status indicator (green = connected)
- ✅ Auto-reconnect on disconnect
- ✅ Server logs all input events
- ✅ **xdotool integration for virtual keyboard input**
- ✅ **Key mapping (web keys → xdotool keys)**
- ✅ **Phone gamepad now controls games on VM!**

### Gamepad Controls

- **D-Pad:** Arrow keys (Up, Down, Left, Right)
- **Action Buttons:** Z (A button), X (B button)

Watch the **server terminal** to see button events being translated to xdotool commands, and the **test game** to see keyboard inputs appear in real-time!

### Project Structure

```
/project-root
  server.js              # Express server
  package.json
  /public
    /landing             # Game selection page
      index.html
    /gamepad             # Virtual gamepad ✨ NEW
      index.html
    /games
      /test-game         # Keyboard test game
        index.html
```

## Next: Phase 5

Implement full game launch flow with Chromium kiosk mode and "back to menu" functionality.
