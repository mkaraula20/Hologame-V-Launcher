#!/bin/bash
# HologameV Hotspot Setup Script
# Run once on Raspberry Pi: sudo bash setup-hotspot.sh
# Creates a Wi-Fi hotspot with captive portal that auto-opens the game launcher

set -e

# Check for root
if [ "$EUID" -ne 0 ]; then
  echo "Please run as root: sudo bash setup-hotspot.sh"
  exit 1
fi

# Warn if not on Raspberry Pi
if [ -f /sys/firmware/devicetree/base/model ]; then
  MODEL=$(cat /sys/firmware/devicetree/base/model)
  echo "Detected: $MODEL"
else
  echo "WARNING: This does not appear to be a Raspberry Pi."
  echo "The hotspot setup requires a physical Wi-Fi adapter in AP mode."
  read -p "Continue anyway? (y/N) " -n 1 -r
  echo
  if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    exit 1
  fi
fi

# Detect wireless interface
WLAN=$(iw dev 2>/dev/null | awk '$1=="Interface"{print $2}' | head -1)
if [ -z "$WLAN" ]; then
  echo "ERROR: No wireless interface found."
  exit 1
fi
echo "Using wireless interface: $WLAN"

# Install dependencies
echo "Installing hostapd and dnsmasq..."
apt-get update -qq
apt-get install -y hostapd dnsmasq iptables-persistent

# Stop services while configuring
echo "Stopping services for configuration..."
systemctl stop hostapd 2>/dev/null || true
systemctl stop dnsmasq 2>/dev/null || true

# Configure static IP on wireless interface
echo "Configuring static IP on $WLAN..."
if grep -q "interface $WLAN" /etc/dhcpcd.conf 2>/dev/null; then
  echo "  Static IP already configured in /etc/dhcpcd.conf, skipping."
else
  cat >> /etc/dhcpcd.conf << EOF

# HologameV hotspot configuration
interface $WLAN
static ip_address=192.168.4.1/24
nohook wpa_supplicant
EOF
  echo "  Added static IP 192.168.4.1 to /etc/dhcpcd.conf"
fi

# Configure hostapd
echo "Configuring hostapd..."
cat > /etc/hostapd/hostapd.conf << EOF
interface=$WLAN
driver=nl80211
ssid=HologameV
hw_mode=g
channel=7
wmm_enabled=0
macaddr_acl=0
auth_algs=1
ignore_broadcast_ssid=0
wpa=0
EOF

# Point hostapd to config
sed -i 's|^#\?DAEMON_CONF=.*|DAEMON_CONF="/etc/hostapd/hostapd.conf"|' /etc/default/hostapd 2>/dev/null || \
  echo 'DAEMON_CONF="/etc/hostapd/hostapd.conf"' > /etc/default/hostapd

echo "  SSID: HologameV (open network)"

# Configure dnsmasq
echo "Configuring dnsmasq..."
if [ -f /etc/dnsmasq.conf ]; then
  cp /etc/dnsmasq.conf /etc/dnsmasq.conf.backup
  echo "  Backed up existing config to /etc/dnsmasq.conf.backup"
fi

cat > /etc/dnsmasq.conf << EOF
# HologameV captive portal DNS configuration
interface=$WLAN
dhcp-range=192.168.4.2,192.168.4.50,255.255.255.0,24h

# DNS hijack: resolve ALL domains to this device (captive portal)
address=/#/192.168.4.1
EOF

echo "  DHCP range: 192.168.4.2 - 192.168.4.50"
echo "  DNS hijack: all domains -> 192.168.4.1"

# Configure iptables: redirect port 80 to 3000
echo "Configuring iptables..."
# Remove existing rule if present (avoid duplicates)
iptables -t nat -D PREROUTING -i "$WLAN" -p tcp --dport 80 -j REDIRECT --to-port 3000 2>/dev/null || true
# Add the rule
iptables -t nat -A PREROUTING -i "$WLAN" -p tcp --dport 80 -j REDIRECT --to-port 3000
# Save for persistence
netfilter-persistent save
echo "  Port 80 -> 3000 redirect on $WLAN"

# Enable and start services
echo "Enabling services..."
systemctl unmask hostapd
systemctl enable hostapd
systemctl enable dnsmasq
systemctl start hostapd
systemctl start dnsmasq

echo ""
echo "=========================================="
echo "  HologameV Hotspot Setup Complete!"
echo "=========================================="
echo ""
echo "  SSID:     HologameV (no password)"
echo "  IP:       192.168.4.1"
echo "  Server:   http://192.168.4.1:3000"
echo ""
echo "  Next steps:"
echo "  1. Reboot: sudo reboot"
echo "  2. Start server: npm start"
echo "  3. Connect phone to 'HologameV' Wi-Fi"
echo "  4. Captive portal opens automatically!"
echo ""
echo "  Note: The Pi's ethernet (eth0) can still"
echo "  be used for internet/SSH access."
echo "=========================================="
