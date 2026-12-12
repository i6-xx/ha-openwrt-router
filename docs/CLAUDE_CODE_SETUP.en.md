[English](CLAUDE_CODE_SETUP.en.md) · [Deutsch](CLAUDE_CODE_SETUP.md)

# Claude Code Setup — ha-openwrt-router

> Moved from previous `INSTALL.md` (2026-07) — developer documentation,
> no end user installation instructions.

## What's in here

```
CLAUDE.md                      ← Projekt-Kontext (Repo-Root)
.claude/agents/
  ├── coordinator.md           ← Koordiniert komplexe Multi-Domain Aufgaben
  ├── openwrt-api.md           ← Spezialist: api.py + coordinator.py
  ├── ha-entities.md           ← Spezialist: sensor/switch/tracker/button
  └── hacs-release.md          ← Spezialist: CI, Releases, HACS
```

---

## Installation (3 steps)

### Step 1 — Copy files to the repo

```bash
# Im Repo-Root von ha-openwrt-router:
cp CLAUDE.md .                    # Projekt-Kontext
cp -r .claude/ .                  # Agents-Ordner
```

### Step 2 — Start Claude Code

```bash
cd ha-openwrt-router
claude
```

Claude Code reads `CLAUDE.md` automatically at startup.

### Step 3 — Integrate skill (optional but recommended)

Store the `home-automation.skill` in Claude Code as a skill
so that Claude also has ESPHome + LVGL knowledge when you build a display.

---

## How the agents work

### Simple task → go straight to the specialist

```
Du:    "füge einen Memory Usage Sensor hinzu"
Claude: ruft ha-entities auf → schreibt sensor.py + translations
```

```
Du:    "der hassfest workflow schlägt fehl"
Claude: ruft hacs-release auf → analysiert + repariert
```

```
Du:    "implementiere async_get_bandwidth() für eth0"
Claude: ruft openwrt-api auf → schreibt api.py + Test
```

### Complex task → Coordinator coordinated

```
Du:    "baue den Bandwidth Sensor komplett von A bis Z"
Claude: ruft coordinator auf
        → koordiniert openwrt-api (api.py + coordinator.py)
        → koordiniert ha-entities (sensor.py + translations)
        → prüft Konsistenz zwischen beiden
```

### Agents don't commit anything

Agents write and modify files — but `git commit` and `git push`
you do it yourself. Claude shows you what has been changed.

---

## Sample prompts that work well

```
"bandwidth sensoren für eth0 und wlan0 hinzufügen"
"ci workflows für hassfest und hacs erstellen"
"device tracker zeigt keine ip-adressen an, debug das"
"release vorbereiten mit changelog"
"neuen switch für guest wifi hinzufügen"
"was fehlt noch für den hacs default store"
```
