[English](2026-12-04-switch-port-assignment.en.md) · [Deutsch](2026-12-04-switch-port-assignment.md)

# Plan: Automatic port allocation of the TL-SG3424 from its private MAC table

<!-- Keine IPs, MACs, Hostnamen echter Geräte, keine Community. Nur Formen und Anzahlen. -->

## Status

- **As of:** 2026-12-04 · **Phase:** delivered in 1.57.0 (P0–P7); Hardware acceptance V1–V4 on the real switch is still open
- **Branch/PR:** `feature/switch-port-assignment` (a PR with all packages) · Base: `origin/main` @ df865a5 (v1.56.0). All line information refers to this status.
- **Done:** Measurement (Section 3); F1–F6 decided (F1 pages ≤ 32 lines, F2 switch on, F3 only info, F4 no new entities, F5 “measured, confirmed entry”); P0-P7 with tests
- **Open:** Hardware acceptance V1–V4 (Section 12), release 1.57.0 delivered
- **1.57.1 (Bugfix, Branch `fix/fdb-unordered-walk`):** Acceptance on the real switch 2026-12-05 resulted in `fdb` permanently `failed` because the switch does not deliver the column in OID order (addendum in 3.2). Progress = OID not yet read this round; new diagnostic field `last_failure` (contract in section 8 and in 7.12 of `docs/plans/2026-11-30-managed-switch.md`). Limits from 5.2 unchanged. Renewed acceptance on the real switch open.
- **Deviations:** see PR text (known devices = existing client nodes, i.e. WLAN clients); 5.2 now states the actual limit at the end of the column (up to 10 objects, ≤ 32 per page)

Marking: **verified** = seen in the code of main, in a measurement or in the raw data; **Assumption** = not yet proven; **Proposal** = draft for decision; **decided (planner)** = small decision of this plan, can be changed in the review.

Predecessor: `docs/plans/2026-11-30-managed-switch.md` (Contract 7.2-7.11) and `docs/plans/2026-12-01-switch-warnungen.md` Section 7 (Sketch “Part C”). This plan replaces the sketch; where it differs, it applies.

---

## 1. Problem and target behavior

Today, the owner manually enters in the switch options (“port occupancy”, `README.md:136–139`) which router is connected to which switch port and which gateway port the switch is connected to. The TL-SG3424 does not know LLDP and does not provide a MAC table via the standard MIBs. However, it has a private MAC table that can be read via SNMP (Section 3).

After this project:

- The integration reads the private MAC table in small chunks, read-only and according to private query rules.
- It detects the **uplink port** of the switch (direction gateway). There are many MACs on it, and the owner now has all six routers. The uplink **never** counts as a router port.
- A router whose MACs are only on **one** other port is drawn “measured behind port n” (`provenance: "observed"`).
- A known end device (MAC from DHCP leases or WLAN client list) on a non-uplink port appears as information on this port.
- The owner's entry has **priority**. If the measurement contradicts it, the registered edge remains standing and gets a conflict (`attributes.conflict`, like today).
- If the measurement is missing or unclear, everything remains as it is today (truth or unknown).

Error Case: A failed table query **does not** make the switch “unreachable,” does not change the link or rates, and is reset like the other private queries. If the switch restarts after a failed table query, this type of query is switched off until it is reloaded (existing crash protection).

**Non-targets:**
- No SNMP SET, ever. `tpl2BridgeManageDynStatus` is writable according to the MIB (a SET would probably delete the entry); The client can only encode GET/GETBULK anyway (`snmp_api.py:260`).
- The integration **never** writes the options itself. A measured occupancy is displayed, not adopted in `switch_port_map`. **decided (planner)**
- No evaluation of the table for other switch models (BRIDGE/Q-BRIDGE-MIB remains “Later L2”).
- No new client nodes and no moved client edges in the topology (F3).
- No multiple switch cascades (switch behind switch) with measured occupancy; see rule 6.6.

## 2. Acceptance criteria

- [ ] **AK1** For a switch with profile `tplink_sg3424` (`switch_model.py:149`), the integration only reads the `.2.3.2.2.1.3` (Port) column of the MAC table, with GETBULK, one column per request, max-repetitions ≤ 10, 0.1 s pause before each request and **≤ 32 rows per request**. A query lasts ≤ 10 s. A test counts queries, repetitions and lines on the simulator.
- [ ] **AK2** A table round (generation) consists of pages with ≤ 32 lines each and is only considered complete if the last page has reached the end of the column, a maximum of 8 pages (256 lines) were needed and the round was finished after ≤ 600 s. Otherwise there is **no** measured association.
- [ ] **AK3** Uplink port: entered (`switch_port_map[<Gateway-Eintrag>]`) before measured (port on which the gateway's MACs are located, exactly one across all VLANs). Entered ≠ measured → conflict `uplink_port_differs`, the entry is valid. Neither nor → no measured router mapping.
- [ ] **AK4** A router only gets a measured switch → router edge if all table entries of its MACs are on exactly one port n and n is not the uplink. With the owner's measured data (all routers on the uplink) there is **no** measured router edge.
- [ ] **AK5** The merger with the entry follows the table in 6.5. The entry is never rejected; every contradiction is in `attributes.conflict`.
- [ ] **AK6** A known end device on a non-uplink port is in the port attribute `clients` (node ​​IDs `client:<mac>`, which already exist in the topology); unknown MACs only as a number. End devices of a router that is measured on the same port do not count as end devices of the port.
- [ ] **AK7** No client MAC ends up in `coordinator.data`, in the diagnostics, in the log or in an event. The diagnostics only shows numbers per port, level and status. A test verifies that the diagnosis does not contain a MAC pattern.
- [ ] **AK8** No new unique_id (F4). `tests/test_unique_ids_snapshot_v1494.py` (130) and `tests/test_unique_ids_snapshot_switch_v1540.py` (322) remain unchanged and green.
- [ ] **AK9** Without switch entry, the mesh snapshot is byte equal to `tests/fixtures/mesh_no_switch_golden_v1540.json`. Without a readable MAC table, the topology output with switch is the same as today (test against the existing scenarios of `tests/test_switch_panel_fixture_v1540.py`).
- [ ] **AK10** The panel shows a measured edge solid with "measured", a confirmed entry as "measured, confirmed entry", the uplink port marked and conflicts with "!". `_PANEL_VERSION` has a value that was never delivered.
- [ ] **AK11** Load: on average ≤ 0.05 additional requests/s; the existing schedule (`loop_state` before `protection`, maximum one private query per update, at least 15 s remaining time) also applies to the table.

## 3. Measurement on the real switch (2026-12-04, read only, verified)

Process: own script in Scratchpad, not in the repo. Community read from file into a variable, never output. Only GET, GETNEXT, GETBULK (other PDU types cannot be encoded in the script). One column per GETBULK, max-repetitions ≤ 10, 0.1 s pause before each request, ≤ 32 rows per query, each query < 1 s. Kein Walk über den privaten Zweig. Ausgegeben wurden nur Formen und Anzahlen.

### 3.1 Gerät

- `sysObjectID` = `1.3.6.1.4.1.11863.1.1.3`, Firmware (`.1.1.1.6.0`) = `1.10.3 Build 20130609 Rel.39550`.
- Aging-Zeit `1.3.6.1.4.1.11863.1.1.3.2.3.2.1.0` = **300** (INTEGER, Sekunden).

### 3.2 Tabelle (Basis `1.3.6.1.4.1.11863.1.1.3.2.3.2.2.1`)

Index: **7 Teile** = 6 MAC-Bytes + VLAN-ID. Die Spaltennamen stammen aus `TPLINK-L2BRIDGE-MIB` (`tpl2BridgeManageDynAddrCtrlEntry`, dort im neueren Produktbaum `1.3.6.1.4.1.11863.6.10.1.2.2.1` mit denselben Unternummern; laut Observium-MIB-Browser). Dass die alte Firmware dieselbe Bedeutung hat, ist **Annahme**, gestützt durch die Werte unten.

| OID (relativ zur Basis) | Name (MIB) | gemessener Typ und Form |
|---|---|---|
| `.1.<mac6>.<vlan>` | `DynMac` | OCTET STRING, 6 Byte, binär; gleich den 6 MAC-Teilen des Index (78/78 Zeilen, geprüft an den Rohdaten vom 2026-12-01) |
| `.2.<mac6>.<vlan>` | `DynVlanId` | INTEGER; gleich dem 7. Index-Teil (78/78) |
| `.3.<mac6>.<vlan>` | `DynPort` | OCTET STRING, Text der Form `PORTn` (78/78; keine andere Form gesehen, kein LAG) |
| `.4.<mac6>.<vlan>` | `DynAgeStatus` | INTEGER, überall 1 |
| `.5.<mac6>.<vlan>` | `DynStatus` | INTEGER, überall 1; in der MIB **schreibbar**, wird nie geschrieben |

- **Reihenfolge (Nachtrag 1.57.1, verifiziert am echten Switch 2026-12-05):** Der Switch gibt die Zeilen der Spalte `.3` **nicht** in lexikografisch aufsteigender OID-Reihenfolge aus. Ein echter Walk vom 2026-12-01 hat 78 Zeilen, keine doppelt, und erreicht das Spaltenende, springt aber rund 40-mal zurück, das erste Mal schon zwischen Zeile 2 und 3. GETNEXT/GETBULK ab der zuletzt gelieferten OID liefert die nächste Zeile in der internen Reihenfolge des Switches. 1.57.0 hat jeden Rücksprung als „kommt nicht voran“ gewertet, deshalb stand der Block `fdb` dauerhaft auf `failed`. Seit 1.57.1 zählt eine Zeile als Fortschritt, wenn ihre OID in dieser Runde noch nicht gelesen wurde; eine schon gelesene OID beendet die Runde ohne Ergebnis (`last_failure: "not_advancing"`); das Spaltenende ist die erste OID außerhalb der Spalte oder `endOfMibView`, egal an welcher Stelle der OID-Ordnung. Simulator: Varianten `unordered` und `unordered_loop`.
- Keine Spalte `.6`: GETNEXT auf `<Basis>.6` liefert `1.3.6.1.4.1.11863.1.1.3.3.1.1.1.1.1.1`, also den nächsten Zweig.
- Unter `.2.3` gibt es laut Rohdaten vom 2026-12-01 nur Aging und diese Tabelle (keine statische Tabelle mit Einträgen).
- Gebraucht wird **nur Spalte `.3`**: MAC und VLAN stehen im Index. **entschieden (Planer)**

### 3.3 Größe, Verteilung, Dauer

Zwei vollständige Runden über Spalte `.3`, 60 s auseinander, jeweils in Seiten zu ≤ 32 Zeilen mit 5 s Pause zwischen den Seiten:

| Messwert | Runde 1 | Runde 2 |
|---|---|---|
| Zeilen | 78 | 78 |
| verschiedene MACs | 75 | 75 |
| MACs in zwei VLANs (gleicher Port) | 3 | 3 |
| MACs an zwei Ports | 0 | 0 |
| lokal administrierte MACs (z. B. zufällige Client-MACs) | 5 | 5 |
| Zeilen je Port | Port 2: 66 · Port 11: 4 · Port 10: 3 · Ports 4, 8, 9, 13, 14: je 1 | gleich |
| Zeilen je VLAN | 1: 1 · 10: 72 · 20: 1 · 30: 3 · 40: 1 | gleich |
| Seiten / Anfragen | 3 Seiten (32 + 32 + 14), 10 GETBULK | gleich |
| Dauer je Seite | 0,41 s (32 Zeilen, 4 Anfragen, davon 0,4 s Pausen) · 0,21 s (14 Zeilen, 2 Anfragen) | gleich |

- Antwortzeit des Switches ≈ 3 ms je Anfrage (Seite minus Pausen). Eine volle Runde kostet ≈ 1 s reine Abfragezeit.
- Gesamt 28 Anfragen, 0 Zeitüberschreitungen. `sysUpTime` stieg in 82,8 s Wanduhr um 82,8 s: **kein Neustart**.
- Rohdaten vom 2026-12-01 (ganzer privater Baum): ebenfalls 78 Zeilen, damals Port 2: 67. Die Größe schwankt also wenig.
- Port 2 ist der Uplink zum Gateway (Konsole 2026-12-01, Notiz des Besitzers). Dass alle sechs Router-MACs dort stehen, habe ich **nicht** selbst gegen die Router-MACs abgeglichen (Router und HA nicht angefasst); belegt ist es durch die Konsolen-Lesung vom 2026-12-01.

## 4. Befunde im Code (verifiziert, main @ df865a5)

- `snmp_api.py:186–260`: private Abfragen. Feste Spaltenliste je Art (`PRIVATE_COLUMNS`), `PRIVATE_MAX_REPETITIONS = 10`, `PRIVATE_PAUSE_S = 0.1`, Zeilenkappe je Spalte = gemessene Tabellengröße (`PRIVATE_PORT_ROWS = 24`, `PRIVATE_DOS_ROWS = 8`). Nur GET/GETBULK kodierbar (`_ENCODABLE_PDUS`, `:260`).
- `snmp_api.py:904` `async_poll_private(kind)`: walkt jede Spalte **vom Spaltenanfang** (`_async_walk_columns`, `:1047`). Es gibt keinen Weg, an einem Cursor weiterzulesen. `_rows_by_index` (`:1343`) nimmt nur einen **einteiligen** Index an; die 7-teiligen Zeilen der MAC-Tabelle würden still verworfen.
- `switch_coordinator.py:139–147`: `PRIVATE_ORDER = (loop_state, protection)`, Intervalle 120/600 s, `PRIVATE_DEADLINE_S = 10`, `PRIVATE_MIN_REMAINING_S = 15`, Rückzug bis 3600 s. `:333` `_async_private_step` führt höchstens eine fällige Art je Aktualisierung aus, nicht in der ersten. `:416` Absturzschutz (verdächtig nach Fehler, abgeschaltet bei Neustart).
- `switch_model.py:149` `PRIVATE_PROFILES` (nur der TL-SG3424). `:836` `_port_numbers()` bildet Portnummer → ifIndex über den Portnamen (`switch_protection.port_number`, `:110`; `port_map`, `:118`, mehrdeutige Nummern fallen weg). Genau das braucht `PORTn` → ifIndex.
- `topology_switch.py:42–52`: Methoden `fdb`, `arp_port`, `manual`, `gateway_port_shared`, `lldp_via_switch`; Konfliktgründe `port_down_router_online`, `speed_mismatch`, `gateway_port_differs`, `router_has_other_uplink`, `replaces_observed_uplink`. `:463` `build_switch_topology`: Schritt 2 (eingetragene Router, `:594–653`) ersetzt Gateway-/vermutete Kanten und sammelt Konflikte; Schritt 3 (vermutete Router hinter dem Anker, `:655–675`). Eine gemessene Router-Kante passt als neuer Schritt zwischen 2 und 3.
- `topology_switch.py:257` `_parse_port_map` und `:308` `_parse_switches`: ein Router auf zwei Switches eingetragen → auf beiden ignoriert (außer Gateway).
- `topology_mesh.py:357` `_build_known_router_index`: je Router alle MACs (LAN-MAC, Schnittstellen-MACs, BSSIDs, STA-MACs) → Quelle der Router-MACs. `:1366` `_switch_inputs` baut die Switch-Eingaben aus `coordinator.data`; `:1788` ruft `build_switch_topology` auf, mit dem ersten Gateway aus `_ordered_gateways`.
- `topology_diagnostic.py:517`: Client-Knoten heißen `client:<mac>` (aus DHCP-Leases und WLAN-Clients der Router); Kanten `has_client` (`topology_mesh.py:1852`).
- `diagnostics.py:792` `_SWITCH_REDACT_KEYS`; die Switch-Diagnose gibt `coordinator.data` geschwärzt aus (`:808`). Was nicht in `data` steht, landet nicht in der Diagnose.
- `config_flow.py:846` Switch-Optionsmenü `switch`, `connection`, `ports`; `:849` `async_step_ports`.
- Frontend `frontend/topology/src/switch/switchModel.ts:43` kennt `observed` schon; `:185` `uplinkRank` bevorzugt nur `configured`-Kanten eines verwalteten Switches. `:261` Text „gemessen“ existiert.
- `topology_panel.py:73` `_PANEL_VERSION = "20261201-devsvg1"`.
- `README.md:139` und `docs/managed-switch.md:201/218` sagen „private Tabelle wird noch nicht ausgewertet“ bzw. „L3 später“.

## 5. Abfrage: Seiten über mehrere Aktualisierungen (Empfehlung zu F1)

### 5.1 Alternativen

| Option | Vorteile | Nachteile |
|---|---|---|
| **A. Seiten zu ≤ 32 Zeilen, eine Seite je Aktualisierung (alle 30 s), Cursor dazwischen** | Regeln für private Abfragen bleiben **unverändert** (≤ 32 Zeilen, ≤ 10 s); jede Abfrage ≈ 0,4 s; genau so gemessen (3.3) | Eine Runde braucht bei 78 Zeilen 3 Aktualisierungen (≈ 60–90 s); Einträge, die sich während der Runde ändern, können fehlen oder doppelt sein (Regel 6.2 fängt das ab); Cursor-Zustand im Coordinator |
| B. Ganze Tabelle in einer Abfrage, Kappe 256 Zeilen | Einfacher, Runde in sich stimmig, ≈ 1 s | **Ausnahme** von „≤ 32 Zeilen je Spalte“; braucht ausdrückliche Freigabe |
| C. Nur die ersten 32 Zeilen lesen | Kein neuer Zustand | Unbrauchbar: bei 78 Zeilen fehlen die meisten Ports |

**Empfehlung: A.** Sie hält die bestehenden Regeln ein, die Last ist gemessen klein, und die Ungenauigkeit durch Seiten ist bei 300 s Aging-Zeit unerheblich.

### 5.2 Regeln der Abfrageart `fdb` (Option A)

- Neue Abfrageart `fdb` neben `loop_state` und `protection`, nur mit Profil `tplink_sg3424`.
- Eine Seite = eine Abfrage: GETBULK nur auf Spalte `.3`, max-repetitions 10, 10, 10, 2 (≤ 32 Objekte), 0,1 s Pause vor jeder Anfrage, Frist 10 s (`PRIVATE_DEADLINE_S`). Eine Seite liest bis zu 10 Objekte hinter dem Spaltenende (eine ganze Anfrage, wenn die Spalte genau an einer Anfragegrenze endet), insgesamt ≤ 32 je Seite; diese Objekte beenden die Seite und werden nicht übernommen. (Die anderen privaten Walks lesen höchstens ein Objekt hinter dem Spaltenende, weil ihre Zeilenzahl bekannt ist; die Größe der MAC-Tabelle ist es nicht.)
- Cursor: die OID der letzten gelesenen Zeile. Der Client prüft, dass der Cursor in Spalte `.3` liegt (sonst `ValueError`): ein Fehler im Aufrufer kann keinen Walk woanders starten. **entschieden (Planer)**
- Runde: beginnt alle **300 s** (= Aging-Zeit) mit Cursor = Spaltenanfang. Die Folgeseiten laufen in den nächsten Aktualisierungen; die Reihenfolge der Arten wird `loop_state` → `protection` → `fdb`, höchstens eine je Aktualisierung (bestehende Regel).
- Grenzen einer Runde: höchstens **8 Seiten (256 Zeilen)** und **600 s** vom Beginn bis zum Ende. Darüber: Runde verworfen, Status `too_large` bzw. `too_slow`, keine gemessene Zuordnung. **entschieden (Planer)**: 256 = mehr als das Dreifache der gemessenen 78; die Kapazität des Switches ist größer, aber ein Heimnetz mit > 256 learned MACs is not the case of this owner.
- Error on one side (no answer, broken answer, deadline): the current round is discarded, the last complete round remains (holding time 6.4), retreat and crash protection as with the other types.
- Empty column (first page does not read any object of the column): full round with 0 rows, status `ok`. This results in no assignment (no uplink). `unsupported` does not exist for `fdb`. **decided (planner)**
- Load: 10 requests each 300 s ≈ 0.033 additional requests/s (today ≈ 0.37/s).

## 6. Evaluation (pure, without I/O)

### 6.1 Read lines

- Index: exactly 7 parts, MAC bytes 0-255, VLAN 1-4094; otherwise line discarded.
- Value: only OCTET STRING of the form `^PORT(\d{1,2})$` (case sensitive, spaces in the margin removed) → port number → ifIndex via `_port_numbers()`. Other form (LAG, empty, unknown) or a number without ifIndex → ​​line ignored and counted as `unmapped`.
- MAC normalized like everywhere (`aa:bb:cc:dd:ee:ff`).

### 6.2 Assemble the round

- Result per round: `{mac: if_index}` plus numbers per port and `unmapped`.
- A MAC on **two ports** in the same round (e.g. while switching between two sides): this MAC is omitted for this round (number `ambiguous`).
- A MAC in several VLANs on the same port counts as one MAC (measured: 3 such).

### 6.3 Detect uplink port

Ranking:

1. **Entered:** `switch_port_map[<Gateway-Eintrag>]` (Contract 7.2: the gateway names the switch port towards the gateway there).
2. **Measured:** the ports on which a MAC of the gateway is located (MACs from `_build_known_router_index`). Exactly one port → uplink. Multiple ports → no measured uplink, note `uplink_ambiguous`.
3. Otherwise: Uplink unknown → **no** measured router assignment; End devices only limited (rule at the end of 6.5).

"Port with most MACs" (measured 66/78 on port 2) is shown **only as a diagnostic note** (`busiest_if_index`), never used as an uplink: an unmanaged switch or an AP with many WiFi clients on another port may have more MACs. **decided (planner)**

Registered ≠ measured → Conflict `uplink_port_differs` {`observed`, `configured`} on the edge Gateway → Switch; the entry is valid. If nothing is entered and the uplink is measured, the edge gets gateway → switch `switch_port` = measured uplink (today `None`). This does not change the origin of this edge (anchor on the gateway, `fdb`/`arp_port`/`manual`); The attribute `switch_port_provenance: "observed" | "configured" | None` is new. **decided (planner)**

### 6.4 Hold time

The last complete round is valid until **600 s** after it ends (two round intervals). After that, the measurement is unknown and the topology falls back to its current status (entered/assumed). Quiet routers don't fall out after one round. **decided (planner)**

### 6.5 Assign routers and end devices

**Router R** (all MACs from `_build_known_router_index`):

| Where are R's MACs in the round? | Result |
|---|---|
| nowhere | nothing measured |
| only on the uplink | “behind the gateway” — no switch edge (measured owner case for all six routers) |
| only on port n ≠ uplink | R measured behind port n |
| on n and on the uplink, or on two non-uplink ports | unclear → nothing measured, note `router_ambiguous` |
| Uplink unknown | nothing measured |

**Multiple routers on one port** (AP behind AP, or unmanaged switch in between): Only the router that does not have an uplink from another router on this port in the topology gets the port edge (the “top”). The others keep their edge to the top one. If there is no unique top → no edge, note `shared_port`. Wording in the panel: “behind port 8”, never “at port 8” (contract 7.4).

**End device** = client node `client:<mac>` of the topology (from DHCP leases and WLAN clients of the routers), whose MAC is on port n ≠ uplink:
- is in the port attribute `clients` (sorted node IDs);
- **not** if the client is connected via `has_client` to a router that is measured or registered on the same port (it belongs to this router);
- MACs on port n that are neither routers nor known clients: only number `unknown_mac_count`.
- Without a known uplink, end devices are only reported to ports with exactly one MAC (the typical case “one device on the port”, measured 5 ports with 1 MAC each). **decided (planner)**

### 6.6 Multiple switches

If a router (not the gateway) is measured on non-uplink ports of **two** managed switches, it is considered unclear on both (like the entry rule in `_parse_switches`). **decided (planner)**

### 6.7 Merge with the entry

| Entry (5b) | Measurement | Result |
|---|---|---|
| Port n | Port n | Edge `observed`, method `switch_fdb`, attribute `configured_matches: true` |
| Port n | Port m ≠ n | Edge remains `configured` (entry wins), conflict `fdb_port_differs` {`observed`: m, `configured`: n} |
| Port n | only on the uplink | Edge remains `configured`, conflict `fdb_seen_at_uplink` {`uplink`: if_index} (R is proven to be behind the gateway, not on port n) |
| Port n | not seen / unclear / unknown | like today (`configured`) |
| — | Port m | new edge `observed`, `switch_port: m`; replaces gateway and suspected edges as an entry (step 2 of `build_switch_topology`), with the same conflicts `replaces_observed_uplink` / `router_has_other_uplink` / `port_down_router_online` / `speed_mismatch` |
| — | — | like today |

New method `switch_fdb`; new reasons for conflict `fdb_port_differs`, `fdb_seen_at_uplink`, `uplink_port_differs`. Notes (no conflict, only diagnostic/port attribute): `uplink_ambiguous`, `router_ambiguous`, `shared_port`. A measured edge **never** replaces a registered one.

### 6.8 Data protection

- The MAC table remains in the coordinator **outside** of `coordinator.data` (accessed `coordinator.fdb_table()`) so that diagnostics, entities and fixtures do not see it. **decided (planner)**
- `data` only gets the block `fdb` with numbers (7.12).
- Topology output: only router IDs (which are already MACs of the router nodes) and client node IDs that already exist in the topology. Not a new MAC.
- Logs: only numbers, pages, duration, status.

## 7. Components and data flow

```mermaid
flowchart LR
  S["TL-SG3424: Spalte .2.3.2.2.1.3"] --> A["snmp_api.async_read_fdb_page(cursor)"]
  A --> C["switch_coordinator: Art fdb, Cursor, Runde"]
  C --> F["switch_fdb.FdbAssembler (rein)"]
  F -->|"fdb_table(): {mac: ifIndex}"| M["topology_mesh._switch_inputs"]
  F -->|"data['fdb']: nur Anzahlen"| D["Diagnose / Panel-Portinfo"]
  R["Router-MACs (_build_known_router_index)"] --> M
  K["Client-Knoten client:<mac>"] --> M
  M --> T["topology_switch.build_switch_topology (rein)"]
  T --> P["Panel: switchModel.ts, SwitchNodeCard"]
```

Affected files: `snmp_api.py`, new `switch_fdb.py`, `switch_model.py`, `switch_coordinator.py`, `topology_switch.py`, `topology_mesh.py`, `config_flow.py` (only with F2 = switch), `const.py`, `diagnostics.py`, `strings.json`, `translations/en.json`, `translations/de.json`, front end `switch/*`, `api.ts`, `topology_panel.py`, documentation.
Poll costs: Switch ≈ 10 GETBULK per 300 s (measured ≈ 1 s polling time per round). Router: **no** new calls. ACL change: no.

## 8. Contract 7.12 (package P0 writes it to `docs/plans/2026-11-30-managed-switch.md`)

All additive; no field from 7.3–7.11 changes its meaning.

```python
# coordinator.data (7.3) zusätzlich
"fdb": {
    "supported": bool,            # private_profile is not None
    "status": "pending" | "ok" | "failed" | "too_large" | "too_slow" | "suspended" | "off",
    "polled_at": str | None,      # ISO-Ende der letzten vollständigen Runde
    "valid": bool,                # Runde vorhanden und jünger als 600 s
    "rows": int | None,           # Zeilen der Runde
    "macs": int | None,           # verschiedene MACs
    "unmapped": int | None,       # Zeilen ohne gültigen Port
    "ambiguous": int | None,      # MACs an zwei Ports (6.2)
    "pages": int | None,
    "per_port": {str(if_index): int} | None,  # MACs je Port (Schlüssel als Text, JSON)
    "busiest_if_index": int | None,           # nur Hinweis, nie Uplink
    # 1.57.1, additiv: Grund des letzten Fehlschlags, Text ohne MAC; None bis zum ersten Fehlschlag,
    # bleibt nach einer späteren gültigen Runde stehen (es ist der *letzte* Fehlschlag)
    "last_failure": "not_advancing" | "timeout" | "snmp_error" | "bad_page" | "unexpected"
                    | "too_large" | "too_slow" | None,
}
# coordinator.fdb_table() -> Mapping[str, int] | None   (mac -> ifIndex; None = keine gültige Runde)
```

`topology_switch.build_switch_topology` (7.6) also gets `"fdb": Mapping[str, int] | None` for each switch and at the top level `router_macs: Mapping[str, frozenset[str]]` (router node ID → MACs) and `client_parents: Mapping[str, str | None]` (client node ID → router node ID from `has_client`). If `fdb` is missing or it is `None`, the output is the same as today.

Output (7.4) additionally:
- Switch nodes `attributes.uplink_if_index: int | None`, `attributes.uplink_provenance: "observed" | "configured" | None`, `attributes.fdb_status` (from `data["fdb"]["status"]`), `attributes.hints: list[{"reason", ...}]` (sorted, without MAC).
- Port `uplink: bool`, `clients: list[str]`, `unknown_mac_count: int | None`, `routers_observed: list[str]`.
- Edge Gateway → Switch `switch_port_provenance`; Edge Switch → Router with method `switch_fdb`, provenance `observed`, optional `configured_matches: true`.

## 9. Alternatives to Uplink Detection (why not different)

| option | Verdict |
|---|---|
| **Gateway MACs in the table (selected)** | The gateway routes, answers DHCP/DNS/ARP; his LAN MAC is practically always in the table. Occupied: all routers behind port 2. |
| Port with most MACs | Deprecated as a rule (see 6.3), note only. |
| Switch MAC in the FDB of the gateway (today's anchor) | Provides the **Gateway** port, not the switch port. Remains for the Gateway → Switch edge. |
| Speed ​​comparison | Only plausibility (today `speed_mismatch`), no proof. |

## 10. Risks and Compatibility

- **Crash of the old firmware:** private walks are considered risky. Cushioned: only one column, ≤ 32 lines per query, breaks, existing crash protection. Measured: two rounds plus the full tree on 2026-12-01 without a restart. Residual risk named (V2).
- **Topology regression:** new edges replace gateway/suspected edges. Cushioned: without a valid round, identical output (AK9), existing golden and panel fixtures.
- **Incorrect assignment due to sides:** a MAC switched during the round is no longer applicable (6.2); a missed one will be seen in the next round.
- **Router with multiple paths** (WLAN uplink plus cable): MACs on two ports → unclear, nothing measured.
- **Randomized client MACs** (measured 5 locally administered): only number `unknown_mac_count`, if not known in DHCP/WLAN.
- **unique_id/Registry:** no new entities (F4); both snapshot tests unchanged.
- **Options:** at F2 = switch a new key `switch_fdb_enabled` (default on), without migration; an older class ignores him. Way back: switch off or downgrade.
- **HA floor, router versions:** untouched (no router calls, no new HA API).

## 11. Work packages

Each package a PR, stacked on `origin/main`, testing first. Review mandatory according to P1, P3 and P4 (risk trigger: new network calls in the poll path, logic across multiple routers, diagnostics).

| ID | role | Content | Files | Tests (new) | Depends on | effort | Definition of Done |
|---|---|---|---|---|---|---|---|
| **P0** | Planner/Test | Contract 7.12; MAC table simulator data | `docs/plans/2026-11-30-managed-switch.md` (7.12), `tests/snmp_switch_kit.py` (variant `tl_sg3424_measured` answers `.2.3.2.1.0` and `.2.3.2.2.1.1–5` with 7-part index), `tests/fixtures/tl_sg3424_fdb_v1570.json` (78 lines, distribution from 3.3, only locally administered replacement MACs `02:…`, Gateway replacement MAC on port 2) | `tests/test_switch_fdb_fixture_v1570.py`: Rows/Port/VLAN Distribution = 3.3; each MAC has the local bit; no community, no IP | — | S | Kit delivers the table correctly via GETBULK across page boundaries; Fixture test green |
| **P1** | HA/SNMP | Client: `async_read_fdb_page(cursor)` | `snmp_api.py` (constants `FDB_PORT_COLUMN`, `PRIVATE_FDB_PAGE_ROWS = 32`, dataclass `SnmpFdbPage(rows, next_cursor, done, stop, requests, varbinds, duration)`, index parser for 7 parts, cursor check) | `tests/test_snmp_api_fdb_v1570.py`: `test_page_reads_at_most_32_rows`, `test_max_repetitions_le_10_one_column`, `test_pause_before_every_request` (fake watch), `test_cursor_outside_column_rejected`, `test_resume_from_cursor`, `test_end_of_column_done`, `test_bad_index_dropped`, `test_timeout_raises`, `test_only_get_getbulk_encodable` | P0 | M | All tests green; `async_poll_private` and its budgets unchanged (`test_snmp_api_private_v1550.py` green) |
| **P2** | HA (pure) | Round Logic and Port Mapping | new `switch_fdb.py` (`FdbAssembler`: pages → round, 8 pages / 600 s, hold time 600 s, `PORTn` → ifIndex via `switch_protection.port_map`, MAC out on two ports, numbers) · `switch_model.py` (Block `data["fdb"]`) | `tests/test_switch_fdb.py`: round of 3 pages, abort after error, > 8 pages → `too_large`, > 600 s → `too_slow`, hold time, `PORTn` forms (LAG, empty, lowercase, unknown number), MAC on two ports, MAC in two VLANs; `test_switch_model.py` extended: `fdb` block without MAC | P0 (P1 only for types; possible in parallel) | M | No MAC in `snapshot()` (test with MAC pattern); existing model tests green |
| **P3** | HA | Coordinator: Type `fdb`, Cursor, Schedule, Retreat, Crash Protection, `fdb_table()` | `switch_coordinator.py` | `tests/test_switch_coordinator_fdb_v1570.py`: Order `loop_state` → `protection` → `fdb`; never more than one private query per update; Round over 3 updates; Page fault discards round, `reachable` remains; Retreat; Restart after failed page → `suspended`; 45-s deadline never exceeded; without profile no `fdb` query | P1, P2 | M | tests green; `test_switch_coordinator_private_v1550.py` unchanged green |
| **P4** | HA (pure) + Mesh | Uplink, router and device mapping, merging, conflicts | `topology_switch.py` (step “measured” between 2 and 3, method `switch_fdb`, three reasons for conflict, notes, port fields), `topology_mesh.py` (`_switch_inputs` passes on `fdb` from `fdb_table()`; outputs `router_macs` `_build_known_router_index`; `client_parents` from `has_client`) | `tests/test_topology_switch_fdb_v1570.py`: `test_all_routers_at_uplink_no_router_edge` (Owner's case), `test_router_direct_on_port_observed`, `test_endpoint_on_port_listed`, `test_wifi_clients_of_router_on_same_port_not_endpoints`, `test_uplink_configured_wins_conflict`, `test_uplink_ambiguous_no_assignment`, `test_busiest_port_never_uplink`, `test_configured_equals_observed_matches`, `test_configured_differs_conflict`, `test_configured_seen_at_uplink_conflict`, `test_shared_port_topmost_only`, `test_router_on_two_switches_ignored`, `test_stale_round_ignored`, `test_no_fdb_output_identical`; `test_topology_mesh.py`: Golden without switch byte equal | P0, P2 (parallel to P3, other files) | L | All tests green; `tests/test_switch_panel_fixture_v1540.py` without `fdb` unchanged |
| **P5** | HA | Diagnosis, options (only with F2 = switch), texts | `diagnostics.py` (block `fdb` with numbers; test that no MAC pattern occurs), `config_flow.py` + `const.py` (`switch_fdb_enabled` in step `switch`), `strings.json`, `translations/en.json`, `translations/de.json` | `tests/test_diagnostics.py` extended (`test_switch_diagnostics_no_mac_in_fdb_block`); `tests/test_config_flow_switch.py` extended (`test_fdb_toggle_saved`, `test_fdb_toggle_default_on`) | P3, P4 | S | hate-proof green; both unique_id snapshots unchanged |
| **P6** | Frontend | Panel: measured edges, uplink markers, port infos, notes | `frontend/topology/src/switch/switchModel.ts` (`uplinkRank`: `configured` ahead `observed` above all, edges of a managed switch; `uplink`, `clients`, `unknownMacCount`), `switch/SwitchNodeCard.tsx` (uplink port marked, port detail “measured: router X”, “devices: N”), `ConnectionLayer.tsx` (text "measured, confirmed" entry), `switch/switchFixture.json` (New scenarios) `fdb_direct`, `fdb_uplink_only`, `fdb_conflict`, produced by `tests/test_switch_panel_fixture_v1540.py`), `frontend/dist/topology-bundle.js`, `topology_panel.py` `_PANEL_VERSION` | `switch.test.mjs` extended (rank, text, contrast ≥ 3:1 of new markers); `tests/test_panel_brand_bundle.py` (new version pinned) | P4 | M | `tsc` clean; mock shows the three scenarios; `prefers-reduced-motion` noted (no new animation); brand IoT OWL (tokens made from `owl-brand`) |
| **P7** | Docu | README, Switch-Docu, CHANGELOG, Plan-Status | `README.md` (en, Switch section: “Port occupation automatic, manually takes precedence”), `docs/managed-switch.md` (`:201`, `:218`), `CHANGELOG.md` (Unreleased), this plan | — | P5, P6 | S | Document vs code tested; version number and release only via `release/<x.y.z>` with release |

**Order:** P0 → (P1 ∥ P2) → (P3 ∥ P4) → P5 → P6 → P7. P3 and P4 touch separate files; P5 needs both.

## 12. Validation plan

- **Local:** `python ~/.claude/skills/project/scripts/checks.py` (ruff check, ruff format, pytest) and `--frontend` from P6.
- **CI:** tests (Py 3.13/3.14), hatsfest, hacs.
**Hardware, only reading and with owner’s approval:**
  - **V1** A round `fdb` from the real HA instance: 3 pages, row count such as 3.3 (± fluctuation), uplink = port 2 measured, no router edge measured, conflict only where an entry gives a router a non-uplink port.
  - **V2** 24 h Operation: `sysUpTime` increases continuously, no time-expiration of the species `fdb`, `poll_duration` unchanged.
  - **V3** terminals: Port 4 (Home Assistant) shows exactly one known device, ports 10/11 show their devices.
  - **V4** case "Router directly at the port": does not exist at the owner's. Only verifiable if the owner himself plugs an AP to a free port (change on the network, only through him). Otherwise, the case remains a named gap, occupied only on the simulator.
- **Review:** independent of P1, P3 and P4.

## 13. Open questions for the user

**F1 Querying of the table**
1. **Recommended:** Pages to ≤ 32 lines, one page per update (Option A, 5.1). Rules remain unchanged; one round lasts ≈ 60–90 s.
2. Entire table in a query, up to 256 rows, ≤ 10 s (option B). Simpler, but an exception of ‘≤ 32 rows per column’.

**F2 On and off**
1. **Recommended:** on for the TL-SG3424, with the “Automatic Port Assignment” switch in the switch options (`switch_fdb_enabled`, default on).
2. Always on, no switch (no new option key).
3. Default off, the owner turns on.

**F3 end devices on port**
1. **Recommended:** only as information on the port LED or in the port detail of the switch card (names of known devices, number of unknown MACs).
2. Additionally move client nodes under the switch port (larger intervention in the client edges, own package).

**F4 New Entities**
1. **Recommended:** none. Everything in topology and diagnostics; both unique_id snapshots remain unchanged.
2. One diagnostic sensor "MAC table: entries" per switch (off), unique_id `{entry_id}_switch_fdb_entries`, supplemented in `tests/test_unique_ids_snapshot_switch_v1540.py` as `ADDED_V1570`.

**F5 measurement confirms entry - how to display?**
1. **Recommended:** “measured” with the addition “confirmed entry” (`provenance: observed`, `configured_matches: true`).
2. Continue “entered”, measurement only as a tick.

**F6 version**
1. **Recommended:** own release 1.57.0 after P7.
2. Bundle with other open points.

## 14. Decisions

- 2026-12-04 – Only read column `.3`, MAC and VLAN from the index – halves load and data volume – decided (planner)
- 2026-12-04 - Cursor is checked in the client on column `.3` - a caller error cannot start a walk somewhere else - decided (planner)
- 2026-12-04 – Round every 300 s, maximum 8 pages / 600 s, hold time 600 s – aging 300 s, table measured 78 rows – decided (planner)
- 2026-12-04 - Empty table = "no data", never `unsupported` - like `loop_state` after review of PR #101 - decided (planner)
- 2026-12-04 - "Port with the most MACs" never as an uplink, only note - second switch or AP with many clients - decided (planner)
- 2026-12-04 - MAC table outside `coordinator.data` - Diagnostics and fixtures do not see client MACs - decided (planner)
- 2026-12-04 - Measured occupancy is never written into the options - entry remains the owner's statement - decided (planner)
- 2026-12-04 - End devices without a known uplink only on ports with exactly one MAC - no guessing on the uplink - decided (planner)
- 2026-12-04 – Routers on non-uplink ports of two switches → unclear – same rule as entry – decided (planner)

## 15. Test report

- 2026-12-04 `docs/switch-port-assignment-plan` @ origin/main df865a5 - Hardware (read only): 1 GET scalars, 5 GETBULK (3 lines each, columns 1-5), 1 GETNEXT behind column 5, 2 × 10 GETBULK over column 3 in pages ≤ 32 lines, 1 GET `sysUpTime`; 28 requests, 0 timeouts, no restart. Raw data from 2026-12-01 for columns 1/2 checked against the index (78/78). Local: no tests (plan only). Review: none (only plan).
- **Not checked:** Router MACs against the table (router and HA not touched; receipt: console reading 2026-12-01); Behavior with > 256 lines; Columns 4/5 on values ​​other than 1; Behavior of the table while loopback detection blocks a port.
