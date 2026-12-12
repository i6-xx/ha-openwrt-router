[English](managed-switch.en.md) · [Deutsch](managed-switch.md)

# Managed Switch (SNMP v2c, read-only, from 1.54.0)

The integration can include a managed switch that supports SNMP v2c in addition to OpenWrt routers
answered. Designed and measured on **TP-Link TL-SG3424** (firmware from 2013); the code
only uses the standard MIBs (SNMPv2-MIB, IF-MIB, BRIDGE-MIB `dot1dBaseBridgeAddress`) and
does not contain a model-specific query path. Other switches with IF-MIB should work,
this has not been tested.

**The switch is never modified.** The integration only sends SNMP GET, GETNEXT and GETBULK,
never SET. All SNMP calls are in `custom_components/openwrt_router/snmp_api.py` (iron
Rule, see `CLAUDE.md`).

Contract and development decisions: [`docs/plans/2026-11-30-managed-switch.md`](plans/2026-11-30-managed-switch.en.md)
(Section 7 is binding).

## Setup

1. Switch on SNMP on the switch and create a reading community (read-only).
2. In Home Assistant **Settings → Devices & Services → Add Integration → OpenWrt
   Router**. The integration first asks what is added: **OpenWrt router** or
   **managed switch**.
3. For the switch: Enter host or IP address, UDP port (usually 161) and community. The
   Community is saved like a password, never displayed again and in the diagnosis
   blackened.
4. The integration reads the switch once and shows what it found (name, model,
   Description, number of interfaces, 64 or 32 bit traffic counter). Confirm.
5. Then enter which one in the switch options under **Port Assignment**
   Switch port each router is plugged into and which gateway port the switch is connected to (see below).

If the switch does not respond, SNMP v2c cannot distinguish between three causes: incorrect address
or wrong port, SNMP switched off, wrong community (a switch ignores an incorrect one
Community tacitly). The dialogue therefore mentions all three.

A switch that is already set up (same address or same bridge MAC under one
different address) will not be created a second time.

## Switch options

| Menu item | Content |
|---|---|
| **Polling Interval** | 15 to 300 seconds, standard 30. If the switch only has 32-bit counters, the integration polls every 25 seconds at the latest so that the rates remain verifiable. |
| **Change connection** | Host, UDP port or community. Only to the same device: if the new address reports a different system object ID or bridge MAC, the change is rejected. Leave community empty = keep saved ones. |
| **Port Assignment** | For each router, the switch port (for the gateway router, the port to the gateway) and the gateway port on which the switch is attached. “Unknown” means: no information. The dialog needs a loaded switch because it offers its ports. |

A switch does not have a reauth; a new community comes via “Change connection”.

## What is displayed

One device per switch (manufacturer and model from `sysObjectID`, no MAC link with
other devices).

| Entity | Je | Default |
|---|---|---|
| Reachable (binary sensor) | Switch | to |
| Operating time | Switch | to |
| Ports with Link | Switch | to |
| Counter width, query duration (diagnosis) | Switch | from |
| Link (binary sensor) | Port | to |
| Receive rate, send rate (bit/s, displayed in Mbit/s) | Port | to |
| Speed, receive/send errors, dropped packets (on/off), management status | Port | from |

As of 1.55.0, the warning entities are added (“Warnings” section):

| Entity | Je | Default |
|---|---|---|
| Broadcast Storm (Binary Sensor, Problem) | Switch | to |
| Loop detected (binary sensor, problem) ¹ | Switch | to |
| Loop protection (binary sensor, diagnostics) ¹ | Switch | to |
| Spanning tree (mode), spanning tree topology change (diagnosis) ¹ | Switch | from |
| Broadcast storm, loop ¹ (binary sensors, problem) | Port | from |
| Broadcast inbound, multicast inbound (packets/s) | Port | from |

¹ only for a switch whose private protection objects the integration knows (previously the
TL-SG3424).

For the TL-SG3424 (24 ports) there are 322 entities, 78 of them on (1.54.0: 221 and 75; the
previous unique_ids remain unchanged). Ports are the interfaces
of type Ethernet that do not report “no plug” (`ifType`, `ifConnectorPresent`); AUX,
Loopback and VLAN interfaces do not count.

**Truth or unknown:** A value that is not documented is "unknown", never 0. This applies
for the speed of a port without a link (the switch reports 0 there) and for rates if
the query gap was too long, the switch rebooted, or a 32-bit counter more than
could have once overflowed. If the switch is not reachable, “Achievable” is set to off
and everything else to “unavailable”.

**Repair note “Switch…: Ports report other names”:** reports an interface number
(ifIndex) has a different port name than the first time (e.g. after a firmware update).
the entities of these ports are not available. No data is moved; the note
disappears as soon as the names match again.

## Warnings (from 1.55.0)

Also the warnings only read; the integration doesn't turn anything on or off on the switch.

**Broadcast storm.** From the packet counters (`ifHCInBroadcastPkts`/`ifHCInMulticastPkts`, at
32-bit counters (the short ones), the integration calculates the incoming broadcast and per port
Multicast packets per second. A port is considered “in a storm” if it lasts at least 60 s

- Broadcast ≥ 1000/s or Multicast ≥ 5000/s, or
- a species reaches 20 times its usual value (usual value: floating
  Average over about an hour of quiet queries, only reliable after 10 queries; to this
  at least 200/s broadcast or 1000/s multicast).

The storm is only considered over when every species remains below its off threshold for 180 s (without
reliable usual value half of the fixed threshold; otherwise 5 times the usual
value, at least half of the lower limit and at most half of the fixed threshold).
The long pause bridges the pattern “Loopback detection blocks the port, gives it up
free for some time, the loop is back.” The thresholds are fixed in the code; there is
no options for that. If one rate is missing (restart, gap too long), state two remains
Queries stand for a long time and then becomes “unknown”.

At start and end, the integration fires event `openwrt_router_switch_storm_event`:

```json
{"entry_id": "…", "type": "started", "if_index": 2, "port": "2",
 "kinds": ["broadcast"], "rate_pps": {"broadcast": 2000.0, "multicast": 0.0},
 "thresholds": {"broadcast": 1000.0, "multicast": 5000.0}}
```

It contains no MAC, no address and no community. Example automation
“Storm notification” (`notify.notify` through your own notification service
replace):

```yaml
alias: "Switch: Broadcast-Sturm melden"
mode: queued
triggers:
  - trigger: event
    event_type: openwrt_router_switch_storm_event
    event_data:
      type: started
actions:
  - action: notify.notify
    data:
      title: "Broadcast-Sturm am Switch"
      message: >-
        Port {{ trigger.event.data.port }}:
        {{ trigger.event.data.kinds | join(', ') }},
        {{ trigger.event.data.rate_pps.broadcast | float(0) | round(0) }} Broadcasts/s
```

If you only need one state, use the switch’s “broadcast storm” binary sensor.

**Loop protection and loops (TL-SG3424).** Additionally, the integration reads from the
Private area of the switch (GET/GETBULK only):

- every 120 s the loop status of the ports (loopback detection: loop and block status),
  and immediately when a storm begins at a port (not more than once per minute);
- every 600 s the protection settings: Loopback detection (globally and per port, “alert” mode
  or “port based”), spanning tree (on/off, mode, topology change), storm control and
  DoS protection.

At most one of these queries runs per update, never the first one after the start.
This results in three repair instructions (cannot be repaired, disappears by themselves):

| Note | When |
|---|---|
| “Switch...has no loop protection” (R1) | Loopback detection globally off or on no port, **and** spanning tree off. Storm control does not count as loop protection. |
| “Switch…reports a loop” (R2) | A port reports a loop or block condition (everything except empty, `---`, `N/A`). The note names the ports and which of them the switch blocks. |
| “Protection settings query switched off” (R3) | The switch restarted immediately after a failed protection query; This query will no longer be asked until the entry is reloaded. |

An unknown condition does not change a clue. A switch answers the private ones
If objects are not protected, the integration no longer queries them until they are reloaded; the rest
Values move on. An empty loop table (e.g. with loopback switched off globally
Detection, not measured) means “no data”: “Loop detected” is then unknown, and
the table continues to be read every 120 s. A failed protection query is repeated with increasing intervals (up to 1 hour).
never tries and makes the switch “unreachable”.

**What is not included:** The integration switches on loopback detection, spanning tree or
Storm Control does not turn on and does not block any ports.

## Topology and panel

The switch is its own node of the topology with ports, link status and rates. Every line
to the switch and from the switch their origin is:

| Origin | Line in panel | Where |
|---|---|---|
| measured (`observed`) | solid | The gateway's address table clearly shows the switch MAC on a gateway port. |
| registered (`configured`) | solid with “registered” | Your information under “Port occupancy”. |
| suspected (`inferred`) | dashed with “?” | An AP is hanging behind the gateway port of the switch, but without a registered switch port. |
| derived (`inferred`, from 1.59.3) | dashed with “?” | Gateway → Switch only: The switch itself is not in the gateway's tables, but at least two devices that the switch learns on ports other than its uplink are all on the same port on the gateway. Nothing is changed behind it. |
| Contradiction (`conflict`) | “!” on the line | Port off, different speed, different gateway port or different uplink of the router. Your information remains and is only marked. |

Without a receipt there is no line, the connection remains “unknown”. With MAC table calls the
Switch card then the reason (gateway port unknown, unclear, there is a on the same gateway port
Router, or the switch is behind another switch) and that the port under
“Port occupancy” can be entered. The switch doesn't appear
more than a client of the gateway.

In the panel the switch is a card with name, model, address, “x/24 Link” (or “not
accessible") and a front panel: one LED per port in two rows as on the device (odd
above, just below). The LED says the status even without color: filled = link, hollow = none
Link, × = switched off, dashed with ? = unknown; ▲ marks the port to the gateway, ▼ one
registered or measured router, ! a contradiction. Tapping a port reveals its
Details. Blinking in traffic is pure CSS and off in Reduce Motion.

## Port assignment from the MAC table (from 1.57.0, only TL-SG3424)

Plan: `docs/plans/2026-12-04-switch-port-assignment.md`, contract 7.12 in
`docs/plans/2026-11-30-managed-switch.md`.

- **Query:** only the port column of the private MAC table, only GETBULK, maximum 32 rows
  per query, one query per update (by loop status and loop protection), one
  Round every 300 s, maximum 8 sides and 600 s per round. A round is valid until 600 seconds later
  their end. Errors and rounds that are too large or too slow will reset the query (double
  interval, up to 1 h); If the switch restarts after a failed query, it stays until
  to reload (repair instructions). Restarting in the middle of a round just discards it
  round; the last complete one remains valid until the end of its validity.
- **Uplink port:** entered (port of the gateway in the port assignment) before measured (the one
  Port on which the gateway's MACs are located). The port with the most MACs is never the uplink.
- **Router:** all MACs of a router are on exactly one port that is not the uplink
  it is drawn “measured behind port n”. Multiple routers behind one port: only the top one
  gets the line. A router that is measured on two switches remains unclear.
- **Entry has priority:** same → “measured, confirms entry”; other port →
  Contradiction `fdb_port_differs`; only seen on the uplink → contradiction `fdb_seen_at_uplink`;
  other uplink port → contradiction `uplink_port_differs`. A measured line never replaces one
  registered.
- **Devices:** known client nodes (now WLAN clients of the routers) behind a non-uplink port
  are available as a list on the port, not as a separate line; other MACs only as a number. Without acquaintances
  Uplink only on ports with exactly one MAC.
- **Data protection:** the table remains in the coordinator (`fdb_table()`), `data` and diagnosis
  only contain numbers per port and the status.
- **Disable:** Switch options → “Automatically assign ports”.

## Limits

- **Read only.** No port switches, no PoE, no VLAN writing.
- **SNMP v2c only.** No SNMP v3; the community passes over the network unencrypted.
- **No LLDP:** the TL-SG3424 does not answer the LLDP MIB. Which router on which port
  the switch cannot report.
- **No MAC table about the standard MIBs:** BRIDGE-MIB and Q-BRIDGE-MIB provide the
  TL-SG3424 no address table. Since 1.57.0, the switch's private table is used for the
  automatic port assignment read (top); other models still need them
  **Port assignment manually** in the options. Wired devices only from DHCP leases
  are known, have no client node and only appear as a number on the port.
- The gateway → switch connection is only “measured” if the address table of the gateway contains this
  Switch MAC shows on one port; this may rarely or never be the case. Then wear it
  manual specification.
- A router (except the gateway) that is registered on two switches is registered on both
  ignored; the dialogue does not check this.
- Tested against a simulated switch (`tests/snmp_switch_kit.py`, according to the measured values of the
  real TL-SG3424) and HA core in the test; the acceptance of the real switch in a real one
  Home Assistant instance is still pending (list “Real-world check” in plan, section 5).

## Later (not in 1.55.0)

- L1: Suggestion of port occupancy by comparing traffic counters.
- L2: optional BRIDGE/Q-BRIDGE/LLDP queries for switches that answer them.
- ~~L3: automatic port assignment from the switch's private MAC table~~ — from 1.57.0
  (Section “Port assignment from the MAC table”).
- L4: ARP/Ping from the gateway to the switch to populate the gateway's address table.
