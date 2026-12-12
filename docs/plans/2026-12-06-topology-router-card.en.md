[English](2026-12-06-topology-router-card.en.md) · [Deutsch](2026-12-06-topology-router-card.md)

# Plan: Router card according to picture, female to female cable, draggable router

## Status

- **Status:** 2026-12-06 · **Phase:** completed, merged (#126), release 1.59.0; Rework
  #130 (only real sockets via `jack`, activity LED with real counters, VLAN line shortened,
  Bundle `20261206-routerports2`), Release 1.59.1; #136 (one uplink per router, empty sockets
  dark, AP uptime, German texts, keyboard), release 1.59.2
- **Branch/PR:** `feature/topology-router-card` (#126) · Base: v1.58.2
- **Done:** P1, P2, P3, P4 (bundle `20261206-routercard1`, since #128 `20261206-shtexts1`; npm test 665 in PR, browser 375/430/976/1280)
- **Blockers:** —
- **Open (later, `TODO.md`):** Traffic per port as rate from the backend, RAM history in
  Backend, positions per installation instead of per browser
- **Next step:** check on the real instance and on the mobile phone after the update (checklist
  in release PR 1.59.0)

Release: User decision from 2026-12-06 (quoted via the master): “A with cable from B That
The gateway image should then also apply to the other routers and please also use the same image
not modified, the switch can remain as before.” Prototypes are below
`docs/prototypes/topology-router-card/`.

## Problem and target behavior

Gateway and AP cards in the topology panel look different and show none
Back. Cables run from the middle of the card to the middle of the card, routers cannot be used
pull apart. After that, each router (gateway and AP) has the same card as the template
of the user with drawn back and live LEDs, cables run as curves from socket
to the socket, router can be dragged and the arrangement is remembered in the browser.

**Non-targets:** new ubus/SSH calls, new backend fields (traffic per port as rate,
RAM history, positions per installation), changes to the switch card, to `api.py`,
`heal_*.py`, self-healing frontend, manifest version, CHANGELOG.

## Acceptance criteria

- [x] AK1 Gateway and each AP use the same map: head (symbol, name, model, status pill),
  LAN | WAN | Uptime, CPU + History | RAM + History, VLAN Pills, Port Tiles (Link, Speed,
  VLAN), back with ventilation slots, RJ45 sockets (link LED green, activity yellow),
  POWER, RESET, foot with clients and “Topology” button.
- [x] AK2 Real data only; missing value = “–”, port without data missing, port without link dark.
  The number of ports adapts (grid and row of sockets grow with it).
- [x] AK3 activity LED only flashes if bytes have flown between two polls; otherwise quiet.
- [x] AK4 cable ends at the socket of the port (router back or switch port), curve with
  tracer; without a known port as before on the edge of the map. Tapping highlights, rest occurs
  back.
- [x] AK5 router can be dragged on the head (mouse, finger), follow the cable, position remains after reloading,
  “Reset Arrangement” only appears for cards that have been moved.
- [x] AK6 Switch card visually unchanged.
- [x] AK7 animations only CSS, off with `prefers-reduced-motion` and with the motion switch;
  Mobile phone 375/430 px operable, fixes from PR #121 remain.

## Findings in the code (verified)

- `frontend/topology/src/layout.ts` – `computeEdgesFromBounds` expands all edges
  Map centers (path format `M x y C …` reading `ConnectionLayer` via regex).
- `frontend/topology/src/TopologyView.tsx` – measures card frame relative to zoom wrapper,
  recalculates edges in `useLayoutEffect`/ResizeObserver; Pan does not start on `.node-card`.
- `GatewayNode.tsx` / `APNode.tsx` – two separate cards, AP without uptime/WAN/VLAN list.
- `types.ts` – `PortStat` has `up`, `speed_mbps`, `vlanIds`, `rxBytes`/`txBytes` (counter,
  no rate); AP has `portStats`, `cpuHistoryBackend`, `memUsage`, no `uptime`.

## Components and data flow

Snapshot (unchanged) → `routercard/routerCardModel.ts` (pure derivation: header, lines,
Ports, LEDs) → `RouterCard.tsx` (Gateway and AP) → Sockets with `data-port-anchor` →
`layout.ts` places cable ends on these anchors → `ConnectionLayer` draws curve + tracer.
Drag: `routercard/nodeOffsets.ts` + `TopologyView` (localStorage) → `transform` on the node anchor →
Re-measure edges.

Poll costs: no new views. ACL change: no.

## Alternatives

| option | Advantages | Disadvantages |
|---|---|---|
| A Free Coordinates (Prototype Engine) | full freedom | Replaces Flex Layout, mobile fixes from PR #121 required |
| B Offset to the existing layout | Layout, pan/zoom, stay mobile | Cards always start at their home position |

**Recommendation:** B – smallest intervention, resetting means deleting offset.

## Risks and Compatibility

- Bundle grows a bit; `_PANEL_VERSION` new, otherwise old browser cache.
- Saved offsets are per browser; If a node is missing, its entry is ignored.
- Multiple Router/Config Entries: Offset key is the node ID.

## Work packages

- **P1** Common router card (model, component, CSS), switch gateway + AP, tests.
- **P2** port anchor, female to female cable, tracer, highlighting.
- **P3** Drag, Remember, Reset.
- **P4** Bundle, `_PANEL_VERSION`, Browser Exam 375/430/976/1280, Review, PR.

## Open points (for later)

- Traffic per port as a rate from the backend (today derived from two polls in the browser).
- RAM history in the backend (today only current value, history only from `cpuHistoryBackend.mem`).
- Positions per installation instead of per browser.
