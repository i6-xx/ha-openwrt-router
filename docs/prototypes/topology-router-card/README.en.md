[English](README.en.md) · [Deutsch](README.md)

# Prototype: Router card and draggable topology (2026-12-06)

Two variants as a basis for decision-making, **not** built into the panel (no bundle,
`_PANEL_VERSION` unchanged). Only mock data (`shared/mock.js`), nothing from the internet;
Fonts and tokens come from the IoT OWL copy of the panel
(`custom_components/openwrt_router/frontend/owl-brand/`).

## Open

```bash
python3 -m http.server 5180 --bind 127.0.0.1
```

start in the repo root, then

- Variant A: http://127.0.0.1:5180/docs/prototypes/topology-router-card/variante-a/
- Variant B: http://127.0.0.1:5180/docs/prototypes/topology-router-card/variante-b/

Both should also run directly as a file (`file://`) (not checked), the fonts will then fall
probably due to system fonts.

## Operation (both variants)

- Drag the card by the head (mouse, pen, finger); Arrow keys on focused head
  move by 10 px, with shift by 40 px. The cables follow.
- Position is remembered in the browser (`localStorage`); “Reset arrangement” appears,
  as soon as something was postponed.
- Moving over or tapping a cable, socket or port tile highlights the cable and the rest
  resigns; the bar below lists both ends with port, speed, VLANs, traffic and
  Origin (measured/derived). Escape or ✕ cancels.
- “Motion” switches off all animations (including automatically
  `prefers-reduced-motion`), “Design” removes glow and gradients.
- Zoom −/+/Fit; The background scrolls normally on the cell phone.

## Variants

| | A – close to design | B – braver |
|---|---|---|
| router card | Structure as the design: Head, LAN/WAN/Uptime, CPU/RAM with history, VLAN pills, port tiles, flat back with RJ45, POWER, RESET, clients, button | more compact: status orb, CPU/RAM as rings, WAN traffic live, VLAN band, port notes, device with top and front |
| LEDs | green = link (orange at 100 Mbit/s), yellow flashes after traffic, dark without link | Link acid, activity teal, status LEDs on the top |
| Cable | right-angled, behind the cards, plug is visible in the socket, color = VLAN (Trunk teal) | Curves from socket to socket over the cards, tracer, thickness according to load, pulses in both directions (white downwards, pink upwards) |
| movement | discreet: small dots on the cable, quiet fading in | stronger: fade in with suspension, cables “stand out”, rotating status ring, ping waves on the Internet |

## With real data

Available immediately (Snapshot/`types.ts`): Name, Model, Status, IPs, Uptime, CPU (+History
`cpuHistoryBackend`), RAM (current value only), clients, VLANs, per port `up`,
`speed_mbps`, `vlanIds`, `rxBytes`/`txBytes`; Cable ends via `gatewayPort`/`apPort`,
LLDP `fromPort`/`toPort` and `switchPort`; Traffic for WAN and LLDP uplinks
(Traffic module).

Newly necessary: traffic per port as a rate (today only counters; derived from two polls in
Frontend would be possible, then 30 s rough), RAM history, saved positions per user
or installation (today only in the browser), port assignment for cables without LLDP/switch.
