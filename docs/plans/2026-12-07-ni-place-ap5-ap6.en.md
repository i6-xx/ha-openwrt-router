[English](2026-12-07-ni-place-ap5-ap6.en.md) · [Deutsch](2026-12-07-ni-place-ap5-ap6.md)

# Plan: mount ap5 and ap6 in the Network Intelligence router tree

## Status

- **As of:** 2026-12-07 · **Phase:** PR open
- **Branch/PR:** `fix/ni-place-ap5-ap6` · PR #152 · Base: v1.59.6
- **Completed:** P1-P4, review (P1 mesh in breadth-first search, P2 cable backup and identity, P3 cache and FDB cross-check fixed, re-check without open P0/P1) · **Open:** Check on the real instance after the release
- **Blockers:** —
- **Next step:** Release PR; then check facts route and diagnosis on the real instance (ap5 under ap2, ap6 under ap4, `routers_without_place` = 0)

## Problem and target behavior

Since 1.59.6, NI gets the router addresses, but the tree on the real instance has two
Gaps: ap5 is derived directly under the gateway (correct: behind ap2 on its
`lan2`), ap6 has no space (`routers_without_place` = 1). Self-Healing reads `dependants`
therefore as a minimum value and requires checkmarks for ap4, ap5 and ap6 (docs/self-healing.md 18.12).
Afterwards, ap5 hangs under ap2 and ap6 hangs over an observed mesh edge under ap4.

**Non-targets:** no change to routers (no ACL deploy, no UCI), no frontend, none
Version, the writing path of Self-Healing remains blocked.

## Acceptance criteria

- [ ] AK1 model: ap5 hangs under ap2 (port `lan2`), observed (LLDP of ap5 on its way
      up + FDB from ap2 on a port off its own path up).
- [ ] AK2 model: ap6 hangs below ap4 with mesh edge observed, `routers_without_place` = 0.
- [ ] AK3 checkmark lists: ap5 is omitted from ap3; ap6 stays there as long as ap4 is just derived
      hangs (ap6 hangs behind ap4) – reason is in the test.
- [ ] AK4 A router without a mesh interface does not make a new call (call list unchanged);
      A router with a mesh interface reads exactly the new calls, at most every 600 s.
- [ ] AK5 Previous cases, snapshot tests of the unique_ids and the call stack remain green.

## Findings (verified)

- `api.py` `get_trunk_port_map`: Host → Port only from the **own** ARP table + FDB. ap2s
  FDB shows ap5's MAC `lan2`, ap2's ARP does not know ap5 → no entry (TODO.md).
- `net_engine._build_topology`: reads `trunk_port_map`, `lldp_neighbors`; `port_fdb_map`
  (MAC → Port) and `arp_table` (MAC → IP) are already in the coordinator data for each poll.
- Reading on ap4 and ap6 (profiles `ap4`, `ap6`): both have an interface in mode
  `mesh point` (UCI section and kernel name are different, name comes from the UCI option
  `ifname`); `ubus call iwinfo assoclist {"device": <mesh-if>}` shows the on both sides
  each other than `mesh plink: ESTAB`. The peer MAC is the MAC of the mesh interface
  Opposite side, it is not a BSSID and is not in `collect_own_macs`.
- `api.get_sta_interface_details`: with WiFi RF off (default) only UCI fallback, without its own
  MAC and with the section name as `ifname`; The poll doesn't read mesh peers today.
- ACL (`scripts/ha-openwrt-router.json`, `acl_provisioning.py`): `iwinfo assoclist`,
  `iwinfo devices` and `network.device status` are already allowed → **no ACL change**.

## Solution

**P1 - fleet-wide trunk maps (ap5), pure logic in `net_rules.py`.**
`fleet_trunk_maps(...)`: Each router keeps its trunk map; router addresses are added,
whose MAC is in its **own** bridge FDB. MAC → router comes from the ARP tables of the
entire fleet (only entries for one router address, only MACs with exactly one address
fleet-wide) and the routers' own MACs (`collect_own_macs`, only clearly claimed ones).
Own address and conflicting ports (two MACs of a router on two ports).
skipped. `net_engine` calls the one before `build_topology`.

**P2 - FDB as its own view in the LLDP migration.** The migrating router N sees the
other M not in LLDP, but M sees N via LLDP **on his own way up**, counts
N's (fleet-wide) trunk map as N's own view: Port ≠ N's way up is the
Directional receipt. This means that ap5's derived edge is observed under ap2. The previous ones
Blocks continue to apply (only deeper in the same chain, never sideways, neighbors on the same port).

**P3 – Mesh peers as a separate observed edge type (ap6).**
`api.get_mesh_peers(sta_interfaces)`: only for interfaces in mesh mode; Kernel name from the
UCI option `ifname` (new field `device` in the UCI fallback) or from iwinfo; he is missing, once
`iwinfo devices` and name of the form `…-meshN`. Each mesh interface `iwinfo assoclist` (Peers
with `mesh plink` = `ESTAB`) and `network.device status` (own MAC). Cached
600s like LLDP; an error leaves the poll untouched. Coordinator field `mesh_peers`.
NI: own mesh MACs go into identity, peers become neighbors like LLDP entries (port =
Mesh interface), the edge has `mesh=True`. Directional evidence only from the perspective of the hiker
Routers (mesh port ≠ its way up); the evidence “the other side sees me on their way
up” does not apply to mesh (all peers share an interface).
Poll costs: 0 calls without mesh interface; with Mesh 2 calls per Mesh interface every 600 s
(+1 `iwinfo devices` if kernel name is missing). Answer small (one line per peer).

**P4 – Documentation, TODO, CHANGELOG `[Unreleased]`, Review.**

## Tests

- Add FDB, ARP and mesh peers to model `tests/fleet_real_net_case.py`; expected tree
  new; Checkmark lists for each router with reasons.
- Cross-checks: ap5 without its own LLDP remains derived under ap2; conflicting ARP
  Entries add nothing; Mesh peer with path up via the mesh does not hang up;
  Mesh without router association is left with no space.
- API: Call stack unchanged without mesh interface; with Mesh exactly the new calls; Cache.

## Risks

- Deprecated FDB/ARP entries: only router addresses, only unique MACs, own port of the
  Routers suggests the addition; Edges from P1 remain “derived”, only P2/P3 lift.
- Mesh with multiple peers: only directional evidence from your own perspective, neighbors on the same port
  lock like with LLDP.
