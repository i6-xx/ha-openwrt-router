[English](SSH_SETUP.en.md) · [Deutsch](SSH_SETUP.md)

# SSH setup for ha-openwrt-router

## Quick connection

After SSH key installation:

```bash
ssh openwrt
```

That's all! No password required.

---

## What has been set up

1. **SSH Key generated**: `~/.ssh/openwrt_ed25519`
   - ED25519 key (modern, secure, fast)
   - Public key: `~/.ssh/openwrt_ed25519.pub`

2. **Public key copied to router**: `~/.ssh/authorized_keys`
   - Router accepts SSH login with key
   - No password required when registering

3. **SSH Config set up**: `~/.ssh/config`
   ```
   Host openwrt
       HostName 10.10.10.1
       Userroot
       IdentityFile ~/.ssh/openwrt_ed25519
       StrictHostKeyChecking no
       UserKnownHostsFile /dev/null
   ```

---

## Why SSH Key Auth is better

| aspect | Password | SSH Key |
|--------|----------|---------|
| Security | ⚠️ Text-based | ✅ Cryptographic |
| Automation | ✅ via asyncssh | ✅ Direct |
| Save password | ⚠️ in the HA Config Entry | ✅ Not necessary |
| Multiple devices | ⚠️ Copy-Paste | ✅ Spread easily |

---

## More SSH commands

```bash
# Direkt Kommando ausführen
ssh openwrt "uptime"
ssh openwrt "ls -la /root"

# Interactive Shell
ssh openwrt

# Mit Port-Weiterleitung (falls nötig)
ssh -L 8080:localhost:80 openwrt

# SCP (Datei kopieren)
scp openwrt:/root/ha-wifi-control.sh ./
scp ./config.yml openwrt:/tmp/
```

---

## If SSH key is lost

Restore with password:

```bash
ssh root@10.10.10.1   # Router-Passwort eingeben, wenn PasswordAuth aktiv ist
```

Or: Generate a new key and copy it again.

---

## Integration with ha-openwrt-router

The HA integration uses **SSH fallback** for:
- WiFi control (enable/disable SSID)
- System metrics (CPU, memory, uptime)
- WAN status (RX/TX bytes)
- Disk/tmpfs statistics

**Current (from v1.22.0):** Integration uses **pure-Python asyncssh** — no `sshpass`
or `ssh` binary required on the HA host. Auth automatically: Password (from the config entry)
first, if rejected, fallback to a stored SSH key. Requirement on the router:
`dropbear` with active `PasswordAuth` (on some devices also `RootPasswordAuth`).

---

**Established:** 2026-03-23
**Router:** 10.10.10.1 (Cudy WR3000 v1)
**Status:** ✅ SSH access is working
