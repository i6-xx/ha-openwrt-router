[English](2026-11-16-network-intelligence.en.md) · [Deutsch](2026-11-16-network-intelligence.md)

# Plan: OpenWrt Network Intelligence (events, incidents, health score)

<!-- Ablage: docs/plans/2026-11-16-network-intelligence.md · wird im Feature-Branch mit dem PR committet.
     Keine IPs, MACs, Hostnamen echter Geräte, Passwörter oder Tokens. Rollen statt Namen. -->

Marking each statement: **verified** (in code or in a repo file with `datei:zeile`
proven), **assumption** (plausible, but not yet proven; test method is included), **suggestion**
(Plan decision, not yet released). All lines of code refer to `main@f8a2ac7`
(v1.39.0 plus `[Unreleased]` to `CHANGELOG.md:5-23`).

## Status

- **Status:** 2026-11-16 · **Phase:** released (user, 2026-11-16), in implementation
- **Branch/PR:** `feature/network-intelligence` · Worktree `../ha-openwrt-router-net-intel` · PR #— · Base: v1.39.0 (`main@f8a2ac7`)
- **Completed:** Live checks, P1, P2, P3, P3 review, P4, P4 review, P5, P6, P5 review, P7, P6 review, P8 (documentation), P7 review, release preparation 1.40.0 (local) · **Open:** P8 cleanup (code, own order)
- **Commits:** P1 in `8326a18` + `e03ac96`, review fixes P1 in `4e62d7b`; P2 in `76cca2b`, review fixes P2 in `db30a64`; P3 in `e851ac0`, review fixes P3 in commit `fix(intel): harden infrastructure detectors (P3 review)`; P4 in `4cc2935`, review fixes P4 in `1e8fb71`; P5 in `2ba7674`; P6 in `4cef6a8`; Review fixes P5 in commit `fix(intel): address P5 review`; P7 in `fd21931`; Review fixes P6 in `9fe9d54`; P8 (documentation) in commit `docs(intel): document network intelligence (P8)`; Review fixes P7 in `4464a84`; Version 1.40.0 in commit `chore(release): 1.40.0`
- **Blockers:** none
- **Next step:** Master review of P7 review fixes; then P8 cleanup (`_record_events`, `useAlerts.ts`) as a separate order, then PR (only with release).

### Decisions (2026-11-16)

The user approved the plan and left the product decisions to the coordinator.
Decided according to the recommendation of the plan:

- F1 fleet entities at anchor entry; Fallback to pure router entities if A9 does not hold up in the test.
- F2 thresholds and settings in the store, edited in the panel (no config entry migration).
- F3 No ACL v9. Conntrack only as a jump in number.
- F4 30 days, 3000 events, 500 incidents, maximum 1.5 MB.
- F5 channel utilization via `hostapd get_status` all 5 polls, default off (L2 shows the fields).
- F6 No additional notifications; HA event and entities are sufficient.

Decided on the implementation of P1 review and P2 (coordinator or implementer, 2026-11-16):

- Ruff Gate (Coordinator): `ruff 0.17.3`, `ruff check` and `ruff format --check`
  `custom_components/` and `tests/test_net_*.py`. Old findings in `scripts/` and older tests
  are follow-up work.
- Clock model: The engine has a clock for the entire fleet that never runs backwards
  (`AlarmMachine.sync_clock`). A jump back up to 300 s counts as “no time has passed”;
  a larger one shifts all saved times in the machine and in the ring buffer
  the same amount (router time `src_ts` remains). After a forward jump it becomes accurate
  one step nothing deleted by age. A jump is a step that takes the past
  monotonic time (`time.monotonic()`, passed by listener) by more than 300 s;
  without a monotonic reference (first step after a restart) every step over 300 s, but
  never two steps in a row. Keep slow polls (SSH fallback, 300 s plus poll time).
  This means that deletion is no longer possible (P2 review M1, preferred variant).
- A maximum of one level document per poll (type, scope); a guy without a rule solves with one
  The fallback rule is activated automatically. Own rules for `router_unreachable`/`lan_unreachable`
  come in P5.
- Settings from the store are limited (integers, window/duration > 0, shares 0..1,
  `retention_days` ≤ 365, `max_events` ≤ 10000); invalid values ​​fall to the default.
- Store content different from c5: `{settings, seq, events, machine, counters, log_marks}`;
  `machine` is the full `AlarmMachine.to_dict()` (Incidents and Traces).
  Events are stored compactly: fields with default value are missing, `msg_key` is missing if
  it is equal to `kind`; loading also reads the full form (P2 review K1). Measured with
  realistic events (26-character entry IDs): 681 B per event before, 360 B after;
  3000 events ≈ 1.09 MB, fit without shortening. Only with a lot of open incidents
  (measured: 500) is shortened; The user data is only created once.
- A store that cannot be read, recognized or restored
  (also a newer major version), is copied once as `<store>.bak` before the engine
  writes; the copy runs in the executor. If it fails, there is only a warning
  (Decision Master, P2 review M4). Any failure to restore starts blank
  with `load_failed` (M2).
- After the last unload the engine is closed: late polls are ignored, it will
  nothing more marked for writing; only registered routers are read in (M3).
  The router is also deregistered if the setup fails (`async_on_unload`, K2).
- If the last entry is removed, the delete will claim the store before reading it; a
  simultaneous setup only loads afterwards. An engine that is still loading is waited for (K4).
- Lines from the gap after a reboot are only considered `clock_skew` if the router time
  is more than 300 s before HA (K3); they are, by definition, newer than the brand.
- `async_delay_save` defers a waiting write operation on every call.
  The engine therefore only calls it once per 300-s window (`_save_pending`).
- Instead of relying on a write from HA on exit, the last one writes
  Unload immediately and wait for it (`async_unload_entry`, only after successful unload).
  A setup that falls within this write is waiting.
- Size limit 1.5 MB measured with `homeassistant.helpers.json.prepare_save_json` on the
  entire file (including cover); the oldest events are also lost in memory.
- Log transfer: `coordinator.py` sets `new_log_events` (also at the baseline) and
  `new_log_batch` (`LogBatch`: Baseline, missed rows, first/last time, last ID) directly
  according to `LogCursor.ingest`. Both fields are not in `as_dict()`. The engine refills
  a restart closes the gap over `log_marks` (time > `last_time_ms`); the logd buffer begins
  Only after the mark does an info event `system.log_gap` arise. Without a brand, none will exist
  History taken over.
- The engine listener is registered before the channel plan listener.

P3 (infrastructure detectors, converters):

- New fields only from existing answers:
  - `get_port_stats` keeps `carrier` and the error counters (rx/tx_errors, rx/tx_dropped,
    collisions, rx_crc_errors); If a counter is missing or broken, it is `None`, never 0.
  - `get_services` puts the PIDs of all instances of all services in `api.service_instances`
    (side channel). The switch list and `DEFAULT_SERVICES` remain unchanged; at
    rc fallback is the field `None`.
  - `get_router_status` keeps `localtime` and the HA time when the response arrives
    (`localtime_at`).
  - `coordinator.py` carries on `localtime`, `localtime_at` and `service_instances`. This
    is not in the file list of P3, but is necessary for the transfer; the fields are there
    not in `as_dict()`.
- Detectors in `net_rules.py` (`detect_infrastructure` → `Finding`), condition `InfraState` each
  Router in memory only. It is created again at register/unregister/close and at a
  The big clock jump has also been postponed.
- The engine has its own roster (`dnsmasq`, `odhcpd`, `wpad`, `hostapd`, `network`).
  `rpcd` is deliberately missing because every ACL deployment restarts it.
- A service whose instance disappears (specifically stopped) is not reported. A
  Crashed service (`running` false) keeps the incident open until it runs again.
- Clock offset: `localtime` is Epoch plus UTC offset. The remainder is measured modulo 900 s
  within ±14 h 15 min, otherwise the absolute difference. → Replaced by P3 review M1; Modulo
  is just the fallback without log data.
- Restart strictly according to c7: only decreased uptime with both values > 0. A restart during
  an HA break or a long outage with little uptime may be missing. After a restart
  All base values begin again (no follow-up events from counter or PID jumps). → Added
  by P3 review K2 (boot time).
- `lan_uplink_down` only observed: a port is considered 24 hours after the last LLDP neighbor
  Infrastructure port. The derived variant needs the host IPs of the fleet
  (`trunk_port_map` contains all hosts) and follows in P5.
- `lan_port_speed_drop` only on infrastructure and `wan*` ports; on client ports changes
  Speed with the device.
- Port flap = link down. The log lines only count what the poll missed
  (Maximum per writing process minus downs from the poll). In a short race can
  a down counts as double.
- Link/interface log lines are counters only (`COUNT_ONLY_KINDS`). They are saved
  events derived from it. odhcpd errors are also just counters.
- New log categories (link, iface, system, dns) never become HA bus events
  (`FIRE_CATEGORIES`).
- `system` and `dns` lines are combined into one event with `count` for each retrieval.
- RAM mirrors `ram_high` with ≥ instead of > and counts less than 16 MB available as high.
- Pool utilization is considered unknown without a lease list (0% would be recommended).
- ARP conflict (one IP, ≥ 2 MACs) only after 2 polls, as a hypothesis with confidence 0.7.
  `DHCPDECLINE` is confirmed. → Replaced by P3-Review M3 and K5: no more ARP detector,
  `DHCPDECLINE` is a hypothesis.
- DNS lines are just a hypothesis (`dns_resolution`, 0.5) without its own rule and without
  Incident.
- A procd crash loop line plus a PID change in the same period can count twice.
- Not built:
  - IPv6 prefix change at `wan_ip_changed` (A7 open);
  - Backhaul-down (sta) at `lan_uplink_down`, follows with P4/P5;
  - `system_reboot` as info in maintenance mode (maintenance mode will come later);
  - Loops, packet loss, IPv6 RA, MAC switching (3.16) and VLAN (3.18) because they are not in the
    P3 order stands.

P3 review (decisions by the master, implemented by the implementer):

- **H1 WAN only on the gateway:** `wan_down` and `wan_unstable` only apply to a router whose
  IPv4-WAN was connected at least once and carried the default route.
  - `get_wan_status` returns `default_route` from the `route` list of the same dump response
    (Target `0.0.0.0`, mask 0). If the list is missing, the field is missing (unknown, does not count against
    the router).
  - The role is in the store (`wan_gateways`); a reboot of HA during a WAN failure
    don't lose it. `remove_router` deletes them.
  - IPv4 only: `proto` `dhcpv6` or an interface name on `6` is never evaluated (`wan6` is in
    Normal operation `pending`, live report).
  - Limit: If the integration is reestablished during a WAN failure, the router applies
    not as a gateway until the first connection; this first failure is missing.
- **M1 clock deviation in UTC over log times:** New log lines (router time, UTC-ms) must
  between the previous and current log retrieval (HA time, `LogBatch.fetched_at`); the value
  is the distance outside this window, tolerance is `raise` usually (120 s).
  - With good log value (< `clear`) lernt der Detektor den Offset `localtime − UTC`, gerundet
    auf 900 s (live +3600 s auf allen Routern), und prüft `localtime` danach absolut.
  - Modulo 900 s nur als Rückfall, solange kein Offset gelernt ist. Blinder Fleck: ein Fehler
    um ganze Viertelstunden ist dort unsichtbar.
  - Ergänzung des Umsetzers: Weicht `localtime` in einem Poll ohne neue Logzeile um ganze
    Viertelstunden vom gelernten Offset ab (Sommerzeit/Zeitzone oder Fehler), wartet der
    Detektor auf die nächste Logzeile. Bei einem ruhigen Log bleibt das unbekannt.
- **M2 WAN-Failover:** Zustand je `wan["interface"]`. Ein Wechsel (mwan3 `wan` → `lte`)
  speichert ein Info-Event `wan.failover` (`from`, `to`, ohne Regel) und beginnt eine neue
  Basis: kein Reconnect, keine IP-Änderung.
- **M3 DHCPDECLINE:** Hypothese mit Konfidenz 0,8. Bestätigt (1,0) nur, wenn die ARP-Tabelle
  desselben Polls die abgelehnte IP auf einer anderen MAC zeigt.
- **M4 Infrastruktur-Port:** nur über LLDP-Nachbarn mit Fähigkeit Bridge oder Router (live
  senden die APs Bridge+Router, Wlan/Station aus, deshalb ist Wlan kein Merkmal) oder über
  Chassis-ID/Management-IP eines anderen Flotten-Routers. Die Engine sammelt dafür je Router
  die eigenen MACs (`topology_ports.collect_own_macs`) und die Host-IP des Eintrags.
  - Der lldpcli-Parser verarbeitet `interface` als Objekt, Liste oder fehlend (Tests mit den
    Live-Formen).
  - Grenze: Ein NAS oder Server mit lldpd und Docker meldet oft Router; sein Port gilt dann
    als Infrastruktur.
- **M5 Eigene Dienstaktion:** `api.control_service` merkt sich die HA-Zeit je Dienst
  (start/stop/restart, nicht enable/disable) in `api.service_actions`; der Coordinator gibt
  sie als `service_actions` weiter.
  - Der Detektor ignoriert PID-Wechsel und Stopps, wenn die Aktion höchstens 120 s
    zurückliegt. Ergänzung des Umsetzers: auch, wenn sie zwischen vorigem und aktuellem
    Dienst-Lesen liegt (Polls mit 300 s im SSH-Rückfall).
  - Grenze: Ein Apply in LuCI oder ein Neustart per SSH ist nicht erkennbar und wird
    gemeldet.
- **M6 Port-Flap:** `lan_port_flap` nur an Infrastruktur- und `wan*`-Ports. An Client-Ports
  werden Poll- und Log-Downs nur gezählt (kein Event, keine Evidenz).
- **K1 WAN-Logzeilen:** Up-Zeilen mit Router-Zeit nach dem WAN-Lesen (`wan_status_at`) zählen
  erst beim nächsten Log-Lesen (Übertrag `wan_carry`). Grenze: Router- und HA-Uhr werden
  direkt verglichen; bei großer Abweichung (die `system_clock_skew` meldet) kann eine Zeile
  im falschen Poll landen.
- **K2 Neustart über den Boot-Zeitpunkt:** zusätzlich Neustart, wenn `Lesezeit − Uptime`
  um mehr als 60 s plus Poll-Intervall später liegt (Parameter `boot_shift_s`). Ein
  Vorwärtssprung der HA-Uhr löscht den Bezug (`InfraState.clock_jumped`).
- **K3 Dienst bleibt aus:** Halte-Evidenz (`Evidence.hold`) hält den Incident offen, zählt
  aber weder für Schwelle, Vorkommen noch Eskalation.
- **K4** `dns.no_servers` ist Info.
- **K5 ARP-Konflikt entfällt:** `/proc/net/arp` hat einen Eintrag je (IP, Gerät). Zwei MACs
  zu einer IP in der zusammengeführten Tabelle kommen von zwei Geräten (Bridges, VLANs) oder
  aus veralteten `getHostHints`-Zeilen, nicht von einem Konflikt im selben Segment.
- **K6** `dnsmasq: failed to send packet` bekommt keine Ursache: dnsmasq schreibt die Zeile in
  `send_from()` (`src/forward.c`), das Antworten an DNS-Clients sendet. Upstream-Anfragen
  gehen in `forward_query()` über `sendto()` und werden nicht so geloggt.
- **Nicht live gesehen** (Live-Report 2026-11-16, Parser nur mit Mustern aus Quelltext und
  Doku getestet): odhcpd-Fehler, DHCPNAK/DHCPDECLINE, dnsmasq-DNS-Fehler (`no servers`,
  `query limit`, `failed to send packet`), procd-Crash-Loop, SAE/MIC/PSK-Fehler, DFS und
  `reason=`-Codes. Kernel-, netifd- und procd-Zeilen von ap6 sind live gesehen und stehen als
  Parser-Tests in `tests/test_net_infra_review.py`.

Entschieden bei der Umsetzung von P4 (Umsetzer, 2026-11-16; 0 neue Router-Aufrufe, Aufrufzähler-Test
erweitert):

- **W1 Parser:** neue Arten `wifi.deauth`, `wifi.disassoc` (auch `Prune association`),
  `wifi.handshake_completed`, `wifi.usteer_connected`/`_disconnected` (nur Zähler, nie Bus-Event)
  sowie `wifi.assoc_rejected`, `wifi.sae_failed`, `wifi.backhaul_auth_failed` (`ENGINE_ONLY_KINDS`:
  die Engine speichert sie, `EventLimiter` feuert sie nicht). `LogEvent.reason` trägt den Grund im
  Klartext (`inactivity`, `local_request`, `prune`, `timeout`, `invalid_mic`, `psk`, `max_sta`,
  `blocked`, `other`). Das Bus-Verhalten bleibt gleich: `psk_mismatch`, `handshake_failed` und
  `inactivity_timeout` feuern wie bisher.
- **W2 Abweichung von 2.5:** Keine eigene Art `handshake_timeout`. Der Timeout bleibt
  `wifi.handshake_failed` mit `reason=timeout` (sonst ändert sich das Bus-Event). Er zählt für
  `wifi_auth_failures`; ein gemessenes Signal ≤ −75 dBm bestätigt dort `weak_signal`.
- **W3 Versuch statt Zeile:** Zeilen eines Schlüssels (MAC oder Backhaul-Interface) innerhalb
  von 5 s sind ein Versuch (PSK-MISMATCH + invalid MIC; doppelte Zeilen). Backhaul-Fehler
  (`wpa_supplicant`) laufen unter `<entry>:backhaul:<iface>` mit Scope Router.
- **W4 Reconnect:** Connect auf demselben Interface höchstens 300 s nach einer Down-Zeile
  desselben Routers. Bandwechsel und `Prune` (Roaming) sind kein Reconnect. Ursachen als Liste je
  Event (`params.causes`), oben die bestätigte; `weak_signal` bestätigt nur bei gemessenem
  Signal ≤ −75 dBm.
- **W5 Auth-Welle:** flottenweit (`fleet:wifi_auth_wave`), Evidenz nur, solange das Fenster
  Fehler von mindestens 3 MACs enthält; dann wird alles noch nicht Gezählte auf einmal
  nachgereicht, je Router eine Evidenz. Dazu merkt sich der Automat je Track-Eintrag den Router
  (5. Feld, alte 4-Feld-Einträge laden weiter) und übernimmt beim Öffnen alle gezählten Router.
- **W6 Massen-Disconnect:** aus Logzeilen (verschiedene MACs in 30 s Routerzeit, ≥ 5 oder
  ≥ 3 und ≥ 50 % des Maximums der letzten 3 Client-Zahlen). Ohne lesbares Log Rückfall auf
  den Poll-Unterschied (abgeleitet, ≤ 0,6), nicht nach einem Neustart. Kein Halten.
- **W7 Ohne IP:** `client_dhcp_status` mit dem Flotten-DHCP-Bild (`fleet.dhcp_context`),
  Level 1/0, Debounce 2. `pending` wird übersprungen, ohne DHCP-Bild nichts. Ab 3 Clients eines
  Routers Warnung. Abgeleitet (0,6), Event nur beim ersten Übergang. `dhcp_missing_after` spiegelt
  `DHCP_MISSING_AFTER_SECONDS` (die Formel aus `dhcp_health` wird direkt genutzt).
- **W8 DHCP nach Connect:** flottenweite Paarung Connect-Zeile ↔ NAK/`no address` derselben MAC
  innerhalb 60 s Routerzeit, in beiden Reihenfolgen (AP und Gateway pollen versetzt).
- **W9 Band/AP:** Ort je MAC aus den Client-Listen. Steht ein Client bei einem anderen frischen
  Router (≤ 300 s), ist er unentschieden (alte APs halten Stationen bis zum Inaktivitäts-Timeout).
  Bandwechsel nur innerhalb eines Routers, AP-Wechsel nur zwischen Routern; beides abgeleitet
  (≤ 0,6). usteer: genau ein `connected`-Knoten, `<ip>#`-Knoten über die Host-IP der Einträge;
  diese Wechsel sind beobachtet (Quelle usteer). Poll-Roams entfallen, solange usteer die MAC in
  den letzten 300 s sah.
- **W10 Schwache Clients:** je Radio (`<entry>:radio:<phy>`), Hysterese −75/−70 dBm, Halten über
  das `hold` (600 s) des Automaten statt eines eigenen `HoldTimer`; abgeleitet.
- **W11 Fehlende Logdaten:** `wifi_coverage` in den Diagnosen (Clients, Log-Anteil, verpasste
  Zeilen, usteer). Ohne lesbares Log ist der Log-Anteil 0. Log-basierte Incidents (Sturm,
  Auth-Fehler, DHCP nach Connect) werden dann gehalten, nie als gesund gelöst. Verpasste Zeilen
  (`LogBatch.new_lines`, `missed`) senken nur die Abdeckung.
- **W12 Nicht gebaut:** `wifi_rate_unstable` (60-s-Momentwerte der PHY-Rate, Einheit live nicht
  geprüft; `rate` wird nur als `rx_rate`/`tx_rate` am Client behalten). `wifi_channel_busy` /
  `optional_sources.hostapd_status` zurückgestellt: braucht einen neuen Aufrufpfad, die
  Einstellung bis in den Coordinator und L2. `wifi.assoc_rejected` nur als Event ohne Regel.
- **W13 Zähler:** `counts_24h` des Log-Sensors bekommt die neuen Arten als Schlüssel.
- **Nicht live gesehen (P4):** SAE-Fehler, invalid MIC, PSK-MISMATCH, EAPOL-Timeout,
  `AP-REJECTED-*`/Assoc-Reject, die `wpa_supplicant`-Backhaul-Zeile und usteer
  „connected to node“. Diese Tests sind synthetisch; die Live-Formen (Connect/Disconnect,
  Deauth/Disassoc mit Grund, Prune, EAPOL-4WAY-HS-COMPLETED, usteer disconnected, Rauschen)
  stehen anonymisiert in `tests/test_net_wifi.py`.

Entschieden beim P4-Review (Master E1–E4, Umsetzer; ersetzt die genannten W-Punkte, 2026-11-16):

- **R1 Schwaches Signal (E1, M2; ersetzt W2/W4 teilweise):** `weak_signal` ist nur beim
  Handshake-Timeout und beim Reconnect bestätigt, und nur, wenn das gemessene Signal höchstens
  einen Poll nach der Logzeile liegt (`0 ≤ now − Zeilenzeit ≤ Poll-Intervall`, ±5 s Spielraum).
  Bei Band, Roaming, PSK, MIC und `assoc_rejected` ohne Grund immer Hypothese.
- **R2 usteer-Roaming (E2; ersetzt W9 teilweise):** Ein Vergleich zweier usteer-Bilder ist
  abgeleitet (0,6). Beobachtet (1,0) nur mit passender usteer-Logzeile seit dem letzten Bild:
  „connected to“ den neuen Knoten oder „disconnected from“ den alten.
- **R3 Reconnect (E3, M3, M4; ersetzt W4):** Down → Up höchstens 30 s (`max_gap`). Ein
  schlafender IoT-Client kommt nach Minuten wieder und ist kein Sturm. Eine Connect-Zeile eines
  anderen Routers dazwischen ist Ping-Pong-Roaming; das Paar zählt nicht.
- **R4 Ausschlüsse (E3):** `exclusions.macs` gilt in allen WLAN-Detektoren: Logzeilen, Client-
  Listen, usteer, Auth-Fehler und Auth-Welle. Die Logzeilen selbst werden weiter gespeichert.
- **R5 DHCPNAK (E4, M1):** Ein NAK zählt nur ohne ACK derselben MAC innerhalb 30 s
  (`ack_grace`; INIT-REBOOT fragt erst nach der alten Adresse). Entschieden wird, sobald das
  Log des DHCP-Routers 30 s nach dem NAK wieder gelesen wurde. Danach bleibt es Warnung.
- **R6 Massen-Disconnect (M5, K4; ersetzt W6):**
  - Inaktivitäts-Abmeldungen zählen nicht.
  - **Gewähltes Fenster: 5 s.** Fällt ein Radio oder hostapd aus, gehen alle Stationen in etwa
    1 s; der Rest ist Spielraum für sekundengenaue Logzeiten.
  - Kein Bericht bei Neustart, bei einer hostapd-Zeile `AP-DISABLED`/`INTERFACE-DISABLED`
    (±10 s) oder bei eigener Aktion.
  - Eigene Aktionen merkt `api.wifi_actions` (`reload_wifi`, `set_wifi_state`, HA-Zeit, keine
    neuen Aufrufe); es gilt dasselbe Fenster wie für `service_actions` (120 s oder seit dem
    vorigen Poll).
  - Der Poll-Rückfall braucht den Rückgang in zwei Polls hintereinander.
- **R7 Auth-Welle (M6; ersetzt W5 teilweise):** Sie zählt verschiedene Client-MACs, je MAC einmal
  im Fenster. Handshake-Timeouts zählen nicht. Die Schwelle ist jetzt **5 Clients in 600 s**;
  vorher waren es 10 Versuche von mindestens 3 MACs, `min_sources` entfällt. Die Router je
  Track-Eintrag (W5) bleiben.
- **R8 Halten (K3; ersetzt W11 teilweise):** höchstens 3600 s nach Verlust des Logs. Ein
  Client-Incident wird nur gehalten, solange der Router den Client noch listet.
  `AlarmMachine.open_keys` liefert offene Incidents ohne Kopie.
- **R9 Klein:** K1 `_newest_ms` einmal je Aufruf. K2 `wifi_log_meta` nur für frische Zeilen,
  nicht für Lücken-/Baseline-Zeilen.
- **Grenzen (P4-Review):**
  - Liest HA das Log des alten APs erst nach dem des neuen, zählt ein Ping-Pong-Paar noch.
  - Dasselbe gilt für usteer-Zeilen, die erst nach dem Bild gelesen werden; der Wechsel bleibt
    dann abgeleitet.
  - Eine große Uhrabweichung des Routers macht `weak_signal` zur Hypothese, die sichere
    Richtung.
  - `AP-DISABLED`/`INTERFACE-DISABLED` sind nicht live gesehen.
  - Ein Apply in LuCI ist keine eigene Aktion und wird gemeldet, wenn die Schwelle erreicht ist.
- K5 und K6 (P3-Review) bleiben als bekannte Grenzen unverändert.
- R7 vom Master bestätigt (vor P5): Auth-Welle 5 verschiedene Clients in 600 s, `min_sources`
  entfällt.
- **Grenzen nach P4, vom Master übernommen (vor P5):**
  - **K5 Roam an APs ohne usteer:** War usteer in den letzten 300 s aktiv, wird ein Wechsel zu
    oder von einem AP ohne usteer (ap3, ap6) nicht gemeldet. Das ist eine Untererkennung, kein
    Fehlalarm.
  - **K6 Zufalls-MACs:** Private MACs, die je Verbindung wechseln, machen Sturm- und
    Roaming-Erkennung zu selten. Der Speicher bleibt über `_cap` begrenzt.
  - Die vier Grenzen oben (Ping-Pong-Reihenfolge, späte usteer-Zeilen, Uhrabweichung bei
    `weak_signal`, LuCI-Apply) gelten unverändert weiter.
  - K2 (`wifi_log_meta` nur für frische Zeilen) hat jetzt einen eigenen Test
    (`test_k2_gap_lines_get_no_wifi_context`).

Entschieden in P5 (Umsetzer, 2026-11-16; Korrelation und Root-Cause):

- **P5-1 Ausfall-Quelle:** `FleetOutageTracker` bekommt nur Beobachter (`add_listener`,
  `snapshot`, `RouterOutage`, `OutageView`); sein Verhalten, Bus-Event und Repairs bleiben
  gleich. Ein fehlerhafter Beobachter wird geloggt und erreicht den Tracker nicht. Die Engine
  meldet sich beim Anlegen an und beim `close` ab.
- **P5-2 Ausfall-Incidents:** `router_unreachable` (warning) je Router, sobald der Tracker ihn
  gemeldet hat (3 Fehlpolls, `since` = erster Fehlpoll) oder solange die Flotte aus ist;
  `lan_unreachable` (critical, Schlüssel `fleet:lan_unreachable`, Scope Flotte), solange der
  Tracker einen Flotten-Ausfall hat; `routers` = alle betroffenen Router. Beide sind
  Level-Regeln mit festem `stay_open`: Ohne Daten lösen sie sich nicht auf, nur über
  `report_up` oder den nächsten erfolgreichen Poll. Auth-Fehler sind nie ein Ausfall.
  Geändert im P5-Review (E7): Wird der Entry eines Routers entladen oder entfernt, wird sein
  offener `router_unreachable` aufgelöst (Grund `router_removed`, Zeitpunkt = letzter Schritt
  des Automaten). Er zählt danach nirgends mehr.
  Zustandswechsel werden als Events gespeichert (`system.router_unreachable` /
  `system.router_reachable`, die Flotte unter Router `fleet`), Quelle `fleet`.
- **P5-3 Topologie (`build_topology`):** Ohne bekanntes Gateway gibt es keine Topologie.
  Beobachtete Kanten kommen aus LLDP (Breitensuche ab den Gateways). Abgeleitete Kanten kommen
  aus den Trunk-Karten (ARP + FDB: `host_ip → Port`): Genommen wird der nächste Router, nur
  wenn er eindeutig ist, sonst keine Kante. Eine Identität, die zwei Router beanspruchen, wird
  ignoriert; Zyklen werden verworfen. Eine bekannte Kante bleibt gemerkt, solange beide Router
  geladen sind (ein Router im Ausfall liefert keine Karte). Geändert im P5-Review (M3): Eine
  gemerkte Kante ist nie `observed` und fällt 24 h nach der letzten Ableitung aus frischen
  Daten weg (`Uplink.seen`). Sie liefert keinen Uplink-Port für den Detektor mehr.
- **P5-4 Wurzelwahl:** Stufen wie c4: `lan_unreachable` 1, `router_unreachable` und
  `system_reboot` 2, `wan_down` 3, `wifi_radio_change` 4, `lan_uplink_down` 5,
  `wifi_mass_disconnect` 6, alles andere 7 (nur Kind). Ein Kind gehört zu einer Wurzel, wenn
  sein `first_seen` im Fenster der Wurzel liegt (c4; Level-Wurzeln bis zur Auflösung,
  Ereignis-Wurzeln bis `last_seen`) und die Regel der Wurzel es erklärt. Passen mehrere:
  `lan_unreachable` zuerst (AK2), dann bestätigte Verknüpfung, dann die genaueste Wurzel
  (höhere Stufe, tieferer Router), dann die frühere. Die Kette ist zyklenfrei.
- **P5-5 Ursache am Kind:** `cause` der Wurzel (`lan_unreachable`, `router_unreachable`,
  `router_reboot`, `wan_down`, `radio_change`, `uplink_down`, `mass_disconnect`). Bestätigt nur
  bei Messdaten: eigener Router, LLDP-Kante oder beobachteter Pfad. Über eine abgeleitete Kante
  oder eine Hypothesen-Wurzel ist sie Hypothese, Konfidenz höchstens 0,6 (AK6); die Kappung
  bleibt bei späteren Belegen. Ein Kind mit eigener bestätigter Ursache behält sie gegen eine
  Hypothese. Ein Neustart unter dem Ausfall desselben Routers setzt beim Ausfall die bestätigte
  Ursache `router_reboot`.
- **P5-6 Verknüpfung (geändert im P5-Review, E6):** Ein Kind bleibt Kind, solange seine
  Wurzel nicht länger als ihr Fenster + 1 h aufgelöst ist. Danach wird ein offenes Kind
  freigegeben: `parent_id` weg, eine geerbte bestätigte Ursache wird Hypothese. Die
  abgelaufene Wurzel ist kein Kandidat mehr. Ein aufgelöstes Kind behält seine Verknüpfung
  (Verlauf). Beim erneuten Öffnen verliert ein Kind `parent_id` und die geerbte Ursache; es wird
  nach dem Zeitpunkt des Wiederöffnens (`reopened_at`) neu verknüpft. Ein verwaistes
  `parent_id` (Elternteil fehlt) wird beim Laden, nach dem Kappen und nach `remove_router`
  gelöscht. Eine Wurzel kann später selbst Kind werden (gestaffelte Polls, Settle); ihre Kinder
  behalten den direkten Elternteil und dessen Ursache (keine Weitergabe; Grenze).
  `correlate` liefert neue Verknüpfungen und Freigaben. Events bekommen `parent_id`, die
  Belege der Wurzel und Events ihrer eigenen Arten am selben Router nicht.
- **P5-7 Regeln der Wurzeln:** `wan_down` erklärt `wan_unstable`/`wan_ip_changed` desselben
  Gateways, DNS-Events und WAN-Events außer `wan.down`. Ein Funkwechsel (`wifi_radio_change`,
  Info-Ereignis aus `dfs.radar_detected`, `dfs.new_channel`, `dfs.cac_failed` mit Interface)
  erklärt den Massen-Disconnect desselben Routers und WLAN-Events auf demselben `phy`. Ein
  Ausfall des Gateways erklärt `wifi_no_ip`/`wifi_dhcp_after_connect` aller Router als
  Hypothese. Ein Massen-Disconnect erklärt Client-Incidents desselben Routers als Hypothese.
- **P5-8 Abgeleiteter Uplink:** `lan_uplink_down` auch ohne LLDP, wenn der Port in der
  abgeleiteten Topologie Uplink ist (Gedächtnis 24 h, weil die FDB den Router beim Link-down
  vergisst): Quelle `topology`, `inferred`, warning, Konfidenz ≤ 0,6, Ursache `uplink_lost` als
  Hypothese. Mit LLDP-Nachbar bleibt er beobachtet.
- **P5-9 Kleinkram:** `system_reboot` beginnt beim Boot-Zeitpunkt (`Evidence.since` setzt
  `first_seen` früher). Abgeleitete Evidenz eröffnet mit `inferred_severity`; spätere
  beobachtete Evidenz hebt die Schwere auf die der Regel.
- **P5-10 Store kompakt:** Automat (Incidents, Tracks) wie die Events ohne Standardwerte; ein
  Incident speichert nur seine 5 neuesten Belege (`STORE_EVIDENCE`, im Speicher bleiben 20).
  Der alte volle Stand wird weiter gelesen (Test). Gemessen mit `prepare_save_json`: 500 offene
  Level-Incidents mit je 20 Belegen + 3000 Events → 1 499 732 B; der Automat allein 803 243 B
  (voll gespeichert 2 126 743 B); 1931 Events bleiben, 1069 fallen.
- **Übergabe an P6:** Bus-Events für Kinder unterdrücken. Eine Wurzel kann vor ihrem
  Elternteil entstehen (Settle 90 s und mehr). P6 muss deshalb die Incidents nach `correlate`
  neu lesen und den Settle abwarten, bevor es eine Wurzel meldet.
- **Grenzen (P5):**
  - Kinder einer später verknüpften Wurzel behalten deren alte Ursache (P5-6).
  - 500 gleichzeitig stürmende Clients: Die Tracks halten ihre Einträge 1800 s (`clear`), der
    Automat allein braucht dann 2 897 243 B. Die Datei wird ohne Events und mit Warnung
    geschrieben (Verhalten seit P2: Incidents werden nie gekappt). Folgearbeit, falls nötig:
    Track-Einträge offener Incidents kürzer speichern (erledigt in P6-11).
  - Die Topologie kennt nur Router der Flotte. Ein Switch dazwischen ist unsichtbar; sein
    Ausfall zeigt sich als Ausfall der Router dahinter.
  - DFS-Zeilen sind nicht live gesehen.

Entschieden in P6 (Umsetzer, 2026-11-16; Score, Entities, Bus-Event, Wartungsmodus):

- **P6-1 Melden nach dem Settle (AK1, AK11):** Nach jedem Schritt des Automaten (Poll eines
  Routers, Beginn oder Ende eines Ausfalls) liest die Engine die Incidents nach `correlate`
  neu. Gemeldet wird eine Wurzel: aktiv (nicht bestätigt, nicht ignoriert), Schwere ab
  `notify_min_severity`, ohne `parent_id` eines bekannten Incidents, nicht nur auf Routern im
  Wartungsmodus. Sie wird erst gemeldet, wenn seit dem ersten Sehen als Kandidat die
  Settle-Zeit vergangen ist (`max(90 s, längstes Poll-Intervall + 30 s)`) und kein Router
  „spät“ ist. Spät heißt: Daten älter als 1,25 Intervalle, aber noch nicht als Ausfall
  gemeldet. Ein Ausfall braucht 3 Fehlpolls, und so lange wartet die Meldung auf den
  möglichen Elternteil. Spätestens nach 900 s wird trotzdem gemeldet. Ein Timer
  (`async_call_later`) weckt die Engine zum nächsten Fälligkeitszeitpunkt, auch ohne Poll.
- **P6-2 Zustände:** `opened`, dann `reopened` (gleiche Incident-ID, neuer `reopen_count`),
  `resolved` nur für einen gemeldeten Incident. Bestätigte Incidents melden kein
  `opened`/`reopened` mehr, wohl aber `resolved` (Automat c2). Ignorierte Incidents bleiben
  stumm. Gemeldete IDs (`announced`: ID → `reopen_count`) stehen im Store, damit nach einem
  Neustart kein zweites `opened` kommt. Grenze: Ein Incident, der vor Ablauf der
  Settle-Zeit wieder aufgelöst ist, wird nie gemeldet (weder `opened` noch `resolved`);
  er bleibt im Verlauf sichtbar.
- **P6-3 Payload:** wie c9. `routers` sind die Titel der Config-Entries. `device_id` gibt es
  nur, wenn genau ein Router betroffen ist; `mac` nur bei Scope `client` mit
  MAC-Schlüssel. Die Logbook-Beschreibung ist englisch wie die vorhandenen (Muster
  `logbook.py`).
- **P6-4 Kind und Zählen:** Kind ist ein Incident mit `parent_id` eines bekannten Incidents,
  auch nachdem der Elternteil aufgelöst ist. Für Score, `incidents_active` und Bus gilt
  dieselbe Regel (`counted_incidents`). Ein verwaistes Kind zählt wieder als Wurzel. Die
  Freigabe eines Kindes nach dem Ende seiner Wurzel regelt E6 (P5-Review).
- **P6-5 Score-Indikatoren (c6):**
  - WLAN (bei AP-Interfaces): Clients gelesen, Log `ok`.
  - System (immer): erreichbar, CPU, RAM (nur mit Uptime > 0), service PIDs, router time.
  - LAN (with ports): port list.
  - WAN (IPv4 gateway only): `wan_status` with `wan_found`, WAN uptime.
  - DHCP/DNS (with pools): Pools, Leases, Log `ok`.

  Fresh means: new data no more than 3 poll intervals old. Without data there is only that
  System area with `c = 0`, the score is then `unknown`. Coverage counts for everyone
  applicable areas, including unknown ones (formula c6). Confirmed incidents count half,
  ignored and children not at all. Offline (router in failure): System `s=0, c=1`. A
  Router with WLAN and LAN then only has 25 out of 70 weight points (0.36) and is `unknown`
  (AK4); in the fleet it counts as 0 with the system share as the weight.
- **P6-6 Maintenance Mode (AK9):**
  - Switch per router with `RestoreEntity`. The condition lies in the engine and in the store
    (`maintenance_routers`); at startup, the state last set in HA wins.
  - In addition, `settings.maintenance.fleet_until` applies fleet-wide.
  - Events are saved marked, `system.reboot` as info.
  - Receipts of a router in maintenance mode are marked unless the incident has already occurred
    open: An open incident continues to count and resolves normally. A new or
    Resolved incident does not open or reopens.
  - Marked receipts break off ongoing series, so none come after the end
    Latecomer alarms (test: 4 + 4 reconnects in 10 minutes do not open anything).
  - The router falls out of the fleet score; his own score is `maintenance: true`.
  - Limit: Open incidents from before maintenance mode further reduce the router score.
- **P6-7 Exceptions:**
  - `incident_types` and `routers` keep receipts away from the machine; excepted routers
    also fall out of the fleet score.
  - `ssids`: The clients that a loaded router lists on such an SSID come to it
    `exclusions.macs`, therefore apply to all WLAN detectors. Limit: One client is only
    known via the SSID as long as a router lists it.
- **P6-8 Entities:** New module `net_entities.py`. All entities only read `engine.view`;
  the view is built after each step, updates come via dispatcher signal
  `openwrt_router_net_intel_updated`. No polling, no network calls. Unique IDs and
  Translation key as in c9.
  - The windows “1 h” (WLAN) are rolling from the ring buffer.
  - WAN stability counts `wan.up` and `wan.reconnect` over the last 24 hour buckets.
  - The WLAN sensors are only available if AP interfaces are present during setup.
- **P6-9 Fleet Anchor (F1, A9):** Whoever claims first becomes an anchor. That deviates from
  “smallest `entry_id`” because a later smaller entry would otherwise contain the entities
  would have to move. If the anchor unloads, the smallest remaining `entry_id` takes over
  (after its platforms are unloaded). A9 is being tested with a real one
  `EntityRegistry` occupied: The same `unique_id` from another entry takes over
  `config_entry_id` and `entity_id`. The fleet entities do not have a device.
- **P6-10 `PARALLEL_UPDATES`:** `sensor` and `binary_sensor` 0, `switch` 1. This differs from
  c9 off. Reason: The switches execute `uci commit` and reloads on the router. The
  Quality scale rule “parallel updates” requires a limit per device for actions.
  Previously, asynchronous entities had no limit.
- **P6-11 Store (AK5, master decision):** The track entries of open incidents are
  packed (`"<router>:|ts,count,id;…"`, without type and router). Both will be at
  no longer read due to an open incident. Measured with `prepare_save_json`: 500 at the same time
  storming clients + 3000 events → 1 499 794 B with 1285 events retained, without warning
  “written without events”. The full machine without packing would need 4,235,295 B. 500
  Level incidents + 3000 events → 1 499 784 B with 1931 events (values with the P6 fields
  `announced` and `maintenance_routers`). The restoration of one
  packed tracks results in the same entries (ts, count, id), Dedup continues.
- **Limits (P6):**
  - Score weights and penalties can only be set via the store (panel in P7).
  - Diagnostics now shows score, coverage, areas and maintenance mode (none
    identities).
  - hassfest didn't run locally (only in CI); are the translation files
    JSON checked and tested against every `translation_key`.

Decided in the P5 review (implementer, 2026-11-16; master decisions E5–E7):

- **E5 / K1 router behind an outage:** A `router_unreachable` takes over incidents and
  Events of a router behind him only as long as this router is at the same time (window
  included) has its own `router_unreachable`. An accessible router behind it
  refutes the link (case: only the management of the gateway is gone). `system_reboot`
  continues to take the routers behind it with it (short window). `_GATEWAY_CHILDREN` remains a hypothesis.
- **E6 / K2 release:** see P5-6. New field `Incident.reopened_at` (compact only saved,
  if set).
- **E7 Unloaded routers:** see P5-2. `AlarmMachine.resolve_router`.
- **M1 radio change:** A mass disconnect is only confirmed as a child of a radio change,
  if its saved events call an interface this `phy`; otherwise hypothesis. This
  Window applies ±60 s around each receipt of the radio change, not from the first to the last.
- **M2 Own Incidents Before Outage:** Are before the start of an outage or restart
  only client and WLAN incidents (`wifi_*`) of the Kinder router; for events only the category
  WiFi. From the beginning, everything remains a child of the router. The child types per root are in
  `_incident_link` (c4).
- **M3 topology memory:** see P5-3. The detector only gets uplink ports from fresh
  derived edges. Its own 24-hour memory per port remains (the FDB forgets it
  router during link-down).
- **M4 Expiration:** `correlate` only considers roots that have not expired and only children
  and events during the period of their windows. Measured (best value from 5 × 10 views,
  `perf_counter`): 301 roots, 491 incidents, 3000 events: 0.6-1.1 ms per call, before
  54.6 ms.
- **L1 Own Events:** A root does not link events of its own types to the same one
  Router (fixed list per root type plus the types of their documents), even if the event ID is not
  more is in their documents.
- **L2 Save:** New links and shares schedule a save.
- **Limits (P5 review):**
  - Whether a cause is inherited is recognized by its value (one of the root causes or the
    cause of the parent). A separate confirmed cause with the same name would
    also to the hypothesis.
  - `prune_incidents` itself remains a pure selection; The machine solves the orphans directly
    after that.
  - An open `router_unreachable` of a router saved at startup, whose entry is not possible
    no longer loads, remains open until the entry is removed.

Decided in P7 (implementer, 2026-11-16; API routes, diagnostics tab, badges, settings):

- **P7-1 routes:** The six views are in `topology_panel.py` (access like the snapshot:
  Admin or all users if an entry releases the panel; 410 after the last unloading).
  Writing routes (POST status, POST settings) only for admin, even if enabled
  panel. The query logic is in `net_query.py` (pure, without HA). 503 as long as the engine
  hasn't read your store; 404 for an unknown incident.
- **P7-2 Limits:** `limit` outside 1-500 (events) or 1-200 (incidents) and unknown
  Filter values are 400 (no silent capping). Cursor `before` = Event ID; an unknown
  Cursor (event already capped) returns a blank page. A status change that doesn't work
  (e.g. confirm resolved incident), is 409.
- **P7-3 `cause_level`:** Derived in `net_query.cause_level`, English key,
  German labeling in the frontend:

  | `cause_status` | `confidence` | `cause_level` | Advertisement |
  |---|---|---|---|
  | `confirmed` | any | `confirmed` | confirmed |
  | `hypothesis` | ≥ 0.7 | `likely` | probably |
  | `hypothesis` | ≥ 0.4 | `possible` | possible |
  | otherwise | – | `unknown` | unknown |

- **P7-4 Recommendations:** static per incident type in the frontend (`utils/intel.ts`); the engine
  never act yourself.
- **P7-5 Tab:** New tab “Diagnostics” (overview, incidents with expandable follow-up problems,
  Timeline, WiFi, Infrastructure, Settings, Incident Detail). “Alarms” remains until P8
  (clean up there). Reloading only occurs with a new snapshot (30 s) or when the user
  filters – no second polling.
- **P7-6 Badges:** Router nodes in the snapshot carry `entry_id` and `incidents`
  (critical/warning/info of counted roots); `meta.intelligence` carries fleet score and
  Cover. Clicking on the warning symbol opens the diagnostics of this router. Left without an engine
  the snapshot as before.
- **P7-7 Mobile:** Below 420 px the sidebar is off; The diagnosis is achieved via this
  Warning symbol on the knot, back using the back button. From 560 px downwards single column, tabs
  horizontally scrollable.
- **P7-8 Settings:** POST takes a subtree and checks strictly (`settings_errors`:
  unknown keys, fixed keys, ranges from `merge_settings`, lists maximum 200
  Entries of 64 characters, MACs checked). Maintenance per router remains at the switch entity (only
  displayed), fleet maintenance 1/4/24 h in the panel. Ring and storage are instant
  adapted (`EventRing.resize`).
- **P7-9 Reset “ignored”:** `reactivate` resets an ignored incident
  active (or disbanded if its track is no longer alive); he can then report again
  become.
- **P7-10 Dev mount:** The existing `MOCK_DATA` dev mount remains unchanged; the
  Diagnostic tab has no mock data and only shows a note without Home Assistant.

Decided in the P6 review (implementer, 2026-11-16; master decisions E8–E11):

- **E8 / K1 child after the root:** An open child counts as a root again as soon as its
  Root resolved and its subsequent window (`resolved_at` + second value from `_ROOT_WINDOWS`)
  is over: for score, counter, warning symbols and bus (`opened` after the settle). `parent_id`
  remains for the history, E6 (release after 1 hour) continues to apply to the inherited cause.
  `net_rules.suppressed_child` is the one rule for counting and reporting; remains without a time
  a child mute. The engine also sets its timer to `child_release_time`.
- **E9/M3 unloading is silent:** `router_removed` does not fire when unloading or reloading
  `resolved` on the bus and writes nothing to the logbook; The incident is then resolved and
  no longer noted as reported.
- **E10 / L4 fleet incidents:** `lan_unreachable` and `wifi_auth_wave` (Scope Fleet) count
  only in the fleet entities. Router score, router counter, router problem sensor and
  Warning symbols only count incidents caused by this router
  (`counts_for_router`).
- **E11 / L1 WLAN needs the log:** The WLAN area only counts in the score if the log is readable
  is. An empty client list and an empty `memory_pressure` are not a measurement. The sample
  “Score 100 with coverage 0.64 without log” no longer results in a score of 100.
- **M1 Late Router:** “late” only between 1.25 and error threshold + 1 poll intervals
  (`NOTIFICATION_FAILURE_THRESHOLD` + 1 = 4); After that, his failure is reported or is coming
  not. A router with auth error in `FleetOutageTracker` is never late.
- **M2 fleet entities when unloading:** `async_unload_entry` calls first
  `net_entities.async_withdraw_fleet`: the engine takes back the claims of the entry and
  selects the successor (smallest entry ID); the three registry entries of the fleet entities
  go to him immediately via `async_update_entity(..., config_entry_id=…)`. The entities themselves
  only creates its `create` in `unregister` when the old entities are gone (HA rejects one
  second entity with live entity ID).
- **L2 Inherited cause:** New field `Incident.cause_inherited`, set when linking,
  when the child takes over the cause of the root; reset if its own cause them
  replaced. Older stores without the field will be loaded once with the old estimate
  proven. This eliminates the limit from the P5 review (own cause of the same name).
- **L3 Restore:** The maintenance switch only accepts `on` and `off`; `unavailable` and
  `unknown` leave the saved state.
- **L5 First “opened”:** The engine remembers (`opened`) which incidents
  `opened` fired. A reopening without prior `opened` reports `opened`. Older
  Stores without the key take the reported incidents.
- **L6 Timer:** The alarm timer will only reset when its time changes. The two
  Long-running tests (`test_m1_slow_polls_*`) patch timers and dispatchers.
- **Limits (P6 review):**
  - M2 is tested without a full HA test environment: registry move with real `EntityRegistry`,
    Order in `async_unload_entry` with mocks. Investing via a real one
    Entity platform after unloading is not tested.
  - If unloading the platforms fails, the registry entries are already there
    Successors, the old entities live on; is not created until the next one
    successful unloading of this entry. Rare case, not tested.

Decided in P8 (implementer, 2026-11-16; documentation only, code is checked in parallel):

- **P8-1 Scope:** Only `README.md`, `CHANGELOG.md`, `TODO.md` and `docs/`. The cleanup
  (`_record_events` in Coordinator, Panel Rules in `useAlerts.ts`, Alarms Tab) is code and
  follows as a separate order; it is in `TODO.md`.
- **P8-2 User Documentation:** `docs/network-intelligence.md` (detailed, English) and a section
  “Network Intelligence” in the README (overview). All names, fields, routes, default values and
  Limits come from the code (`net_*.py`, `const.py`, `topology_panel.py`, `translations/en.json`,
  frontend labels). The boundaries from the coverage table (2.12, 2.13, 3.5, 3.17, 3.20-3.22)
  are under “Limits and FAQ”, the way back (downgrade, delete store file) is there.
- **P8-3 CHANGELOG:** A section under `[Unreleased]` with the note "planned as 1.40.0"
  (Added, Changed, Fixed) because P1-P8 come in one release; the distribution PR-1 to PR-5
  above is therefore obsolete. The manifest version remains unchanged until the release PR.
- **P8-4 Carefully worded:** `wifi_channel_busy` is in the settings, but has
  no data source (`optional_sources.hostapd_status` off, not read anywhere) and is as
  described as inactive. The conditions of `wifi_mass_disconnect` are only with the
  Keys `min_clients`/`min_ratio`.
- **P8-5 AKs:** P8 does not check off any AK; the documentation is not proof of AK2, AK3, AK6, AK7 or AK8
  (This requires testing in the code or on hardware).

Decided in the P7 review (implementer, 2026-11-16; master decisions E12–E15):

- **E12 / Finding 1 child without own evidence:** A child of a dissolved root counts
  its after window only returns as a root if it has its own evidence after the window
  (`inc.last_seen > parent.resolved_at + after`). Without it, it remains silent until it finds itself
  dissolves. This means that a reconnect storm does not report a `opened` after the AP failure has ended
  the confirmed cause `router_unreachable` more. A router, which is still missing, supplies it
  new receipts for each poll and counts as before (E8 remains the same in this case).
  `child_release_time` remains the end of the window; new evidence comes in one step anyway.
- **E13 / Finding 2 Reload without additional window:** New field `Incident.resolve_reason` (the
  Reason for dissolution, compact in the store; when reopening `None`). A root that with
  `router_removed` (`net_events.ROUTER_REMOVED`) has been resolved, no follow-up window starts:
  their children remain silent until the E6 release (window + 1 h); `child_release_time` there
  this time for the wake-up timer.
- **Finding 3 MACs with hyphens:** `net_rules.normalize_mac` (colons, capital letters,
  This is how the WLAN detectors compare) for `exclusions.macs` in `merge_settings` (charging and
  `apply_settings`) and in `_excluded_macs`. Deviation from the order (here “lowercase”): the
  Comparison in `net_rules` works with capital letters, hence capital letters.
- **E14 / Finding 4 Fleet Score:** `fleet_score(scores, settings, incidents, now)` draws each
  counted fleet incident penalty × confidence (acknowledged half) × weight share of his
  Range loss (critical `wifi_auth_wave`: 40 × 30/100 = 12 points), like a range loss
  on every router. Router scores remain unaffected (E10). The engine just passes
  Fleet incidents whose routers are not all in maintenance or excluded
  (`_fleet_counts`, decision implementer).
- **E15 / Finding 5 Ignore:** A reported incident that is ignored fires once
  `resolved` with `reason: ignored`. The bus event has the field `reason` (otherwise `null`),
  the logbook writes “incident resolved (ignored)”. Re-activated and still present: `reopened`,
  if he has already fired `opened` (sample: `opened`, `resolved`, `reopened`), otherwise
  `opened`. This does not change `reopen_count`.
- **Finding 6:** `_choice` first turns `allowed` into a tuple; the 400 message calls again
  all values.
- **Finding 7 Duration:** `duration_s` ends at `resolved_at` even for an ignored one
  Incident whose state is over (`resolved_at` set); without `resolved_at` it grows
  further. This is what the sample expects (“condition ended after 60 s”).
- **Findings 8 Panel:** The diagnosis list only indents if `inc.child` is set; a
  The child who counts again is at the top. Bundle newly built, `_PANEL_VERSION`
  `20261116-intel-p7r`.
- **Regression tests:** `tests/test_net_p7_review.py` (the seven samples reversed, plus
  Release after E6, store field, loading of MACs, fleet score in the engine, logbook).
- **Limits (P7 review):**
  - A child who has his own evidence after the window retains the inherited cause of the root
    (with their `cause_status`) up to E6 release; That was the case before E12.
  - The fleet penalty is not weighted by coverage and can affect the score for many
    Reduce simultaneous fleet incidents to 0.

Still open and only with the user's own approval: changes to routers, deployment after
Home Assistant, Merge to `main`, Release.

### Live checks (2026-11-16, reading, gateway and a dumb AP, both OpenWrt 25.12.1 mediatek/filogic)

- A1 **confirmed:** `network.device status` supplies `carrier`, `rx_errors`, `tx_errors`, `rx_dropped`, `tx_dropped`, `collisions`, additionally `rx_crc_errors`.
- A2 **confirmed:** `hostapd.<if> get_status` supplies `airtime` with `time`, `time_busy`, `utilization`.
- A3 **confirmed:** `get_clients` delivers `rate`, `airtime`, `signal`, `packets`, `bytes` per station.
- A4 **partial:** `service list` delivers `pid`, `running`, `respawn` per instance. A `exit_code` was not visible (no crashed service at the moment of query). Restart detection therefore via PID change.
- A5 **confirmed:** `system info` delivers `localtime`.
- A6 **partial:** In 300 log lines there were only `hostapd`, `crond`, `dropbear`, `usteer`. Kernel, netifd, procd, odhcpd and ntpd lines were not visible in the window, their form remains assumed. hostapd writes at the standard log level (L11: `log_level` not set) “deauthenticated due to local deauth request”, “deauthenticated due to inactivity”, “disassociated due to inactivity”, plus `AP-STA-CONNECTED`/`-DISCONNECTED`. Failed association and SAE errors did not appear in the window.
- **New finding:** On the gateway, 90 of 300 lines were `crond`. The 200-line log retrieval window may lose WLAN lines as a result. Check in P4 (`LogCursor` reports missed lines), then lower the cover visibly.
- A7 **open:** `wan6` exists on the gateway but is not connected (`up: false`, `pending`). IPv6 is not operational on this network; Rule 3.26 cannot be checked live here. There is no `wan6` on the Dumb AP (expected).
- A8 **confirmed:** `network.interface.wan status` supplies `uptime` (gateway).

## Problem and target behavior

The integration today recognizes many individual signals (WLAN log lines, DHCP problems, DFS, RAM pressure,
Channel conflicts, router failures), but each on its own: as an HA bus event, as a repairs issue, as
Entry in a list of 30 in memory or as a rule in the panel. There is no common
Event model, no aggregation to a root cause across routers, no health score and
no history beyond a HA reboot (verified: `coordinator.py:459`, `TODO.md:101-102`,
`PROGRESS.md:210`).

The following applies: Each observation is assigned a `NetEvent` with time, router, affected person, type,
Frequency, signal, severity, cause and confidence. Related events become one
`Incident` with status, documents and optional parent cause. If an AP fails, the user sees it
**one** main AP unreachable incident instead of twenty client alarms. If data is missing, it shows
Health score `unknown` instead of “healthy”. History survives an HA restart (30 days).
In the event of an error (router gone, log unreadable, store broken), the integration remains functional;
The engine then reports `unknown` or empty lists, never a crash of the poll.

**Non-targets:**
- No external AI, no cloud service; just an empty interface for later local analysis.
- No second topology, no second panel.
- No entity per WLAN client (the existing `device_tracker` remain as they are).
- No new SSH commands in the poll, no `ubus listen`, no permanent SSH.
- No ACL change in P1–P8 (an optional ACL v9 only after self-release, F3).
- No packet loss, DNS or interference measurement on the router (not reliably measurable, see coverage).
- No automatic intervention (no restart, no reload) in response to incidents.

## Acceptance criteria

- [x] AK1 If a dumb AP fails (all polls fail), exactly **one** active incident `router_unreachable` (Scope Router) occurs. Disconnect events of his clients in the 120 s before are assigned to him as children and do not trigger HA events or their own incidents.
- [ ] AK2 If all routers are gone at the same time, an incident `lan_unreachable` (Scope Fleet) occurs. The router incidents are his children. The behavior matches the existing `FleetOutageTracker`.
- [ ] AK3 A client with ≥ 5 reconnects in 10 min creates an incident `wifi_reconnect_storm` (Scope Client). Further reconnects only increase `occurrences`. After 30 minutes of silence, the incident becomes `resolved`. A new storm within cooldown reopens the same incident (`reopen_count` + 1).
- [x] AK4 If a router's health score sensor is active, its value is between 0 and 100 or is `unknown`. It is `unknown` as long as the coverage is below the minimum coverage, for example immediately after HA start or when the router is offline. It is never 100 for missing data.
- [x] AK5 After a HA restart, incidents and problem events from the last 30 days are visible again in the panel. The store file remains under 1.5 MB.
- [ ] AK6 Each cause carries `cause_status`: `confirmed` only for measurement data, otherwise `hypothesis`. An incident based on a derived topology edge has at most confidence 0.6 and `cause_status = hypothesis`.
- [ ] AK7 The diagnostic file only contains counters, types and times from the engine. MAC, IP, hostname, SSID and router name are redacted.
- [ ] AK8 New queries per router and poll: 0. Optionally from P4 onwards a maximum of 1 `hostapd.* get_status` per AP interface every 5 polls, and only to L2. ACL remains v8.
- [x] AK9 maintenance mode on: Events are saved marked, there are no incidents, HA events or score deductions. Maintenance mode off: Normal operation without straggler alarms.
- [x] AK10 Panel: The “Diagnostics” tab shows overview, timeline with filters (router, category, severity, time period), WLAN, infrastructure and incident detail. The topology has warning symbols on affected nodes. Confirm and ignore are only possible as an admin.
- [x] AK11 An HA event `openwrt_router_incident_event` fires exactly once for `opened`, `resolved` and `reopened`, from severity level `warning` (adjustable). For children under an active parent cause, it does not fire.

## Findings in the code (verified)

### a) Inventory

**Event sources and sinks**
- `custom_components/openwrt_router/log_parser.py:149-177` – `parse_entry` only evaluates processes `hostapd` and `dnsmasq*` (`:173-176`). Lines from netifd, procd, odhcpd, kernel, ntpd and dropbear are dropped. (verified)
- `log_parser.py:87-102` – detected hostapd types: `connected`, `disconnected`, `psk_mismatch`, `inactivity_timeout` (only “deauthenticated due to inactivity”) and `handshake_failed` (incl. “EAPOL-Key timeout”, “invalid MIC”). General deauth/disassoc with reason code, association reject and SAE/WPA3 errors are missing. (verified)
- `log_parser.py:104-112` – DHCP types `ack`, `nak`, `decline`; `no_address` separately. `:39-51` DFS types. `:55-61` `COUNT_ONLY_KINDS` (connect/disconnect/ack are only counted). (verified)
- `log_parser.py:128-146` – `LogEvent` (frozen) has Category, Type, Log ID, Time, MAC, Interface, IP, Text, Frequency and Channel. SSID/Band, Signal, Severity, Cause and Confidence are missing. (verified)
- `log_parser.py:269-313` `LogCursor` (ID dedup, baseline, missed rows, logd restart), `:316-355` `EventLimiter`, `:358-377` `RollingCounter`. These building blocks are reusable. (verified)
- `coordinator.py:459` – `_event_history = deque(maxlen=30)`, in memory only. `coordinator.py:1774-1858` `_record_events` writes WAN connected/disconnected, CPU ≥ 80 / < 65 % und RAM erhöht/normal mit fest deutschen Texten (`:1788`, `:1797`, `:1810`, `:1820`, `:1843`, `:1853`). (verifiziert)
- `coordinator.py:1443-1488` `_fire_log_event` feuert `EVENT_WIFI`/`EVENT_DHCP` (`const.py:526-527`) nur für Problem-Arten. `coordinator.py:1646` feuert `EVENT_DFS` (`const.py:531`). (verifiziert)
- `topology_diagnostic.py:374-375` – Der Router-Knoten im Snapshot trägt `events` und `cpu_history`. Das Panel liest höchstens 30 davon (`frontend/topology/src/api.ts:670`, `:797`) und zeigt 10 in der Router-Detailansicht (`components/DetailPanel.tsx:228-242`). (verifiziert)

**Bündelung, Entprellung, Repairs**
- `fleet.py:92-314` `FleetOutageTracker` ist ein hass.data-Singleton (`fleet.py:84`) mit 30 s Settle-Zeit (`fleet.py:60`). `_all_down` (`fleet.py:176`) bündelt ab 2 Routern ohne Auth-Fehler zu **einem** `lan_unreachable`, sonst einem Issue pro Router. Er feuert `EVENT_OUTAGE` (`const.py:194`) mit `scope`/`state`. Das ist bereits Root-Cause-Bündelung über Router hinweg. (verifiziert)
- `fleet.py:444-525` `ChannelPlanMonitor`: 2-Poll-Entprellung, Hysterese beim Aufheben. (verifiziert)
- `issues.py:32-50` – Issues sind nicht reparierbar und nicht persistent. IDs: `channel_plan_conflict`, `lan_unreachable`, `ram_high`, `router_unreachable`. (verifiziert)
- `coordinator.py:1703-1768` RAM-Druck mit Hold (`const.py:200-203`: 85 %/80 %, 15 min). Dazu gibt es zwei weitere Speicherformeln: `cpu_history` (`coordinator.py:925`) und `_record_events` (RAM ≥ 90/< 80). (verifiziert)

**WLAN-Client-Analyse**
- `client_stability.py:26-35` – Konstanten: Sticky-Delta 8 dB, Hold 600 s, schwaches Signal −75 dBm, Reconnect-Fenster 300 s, ≥ 3 Reconnects = instabil, Top 10. (verifiziert)
- `client_stability.py:163-209` `AssociationTracker`: Ein Reconnect zählt nur auf demselben Interface innerhalb von 300 s; ein Bandwechsel zählt **nicht**. `:146` `HoldTimer`, `:92` `sticky_candidates`, `:212` `unstable_top`. (verifiziert)
- `fleet.py:342` `collect_radios`, `:394` `usteer_node_info`, `:417` `client_counts` (Clients pro Router über die Flotte). (verifiziert)
- `dhcp_health.py:82` `pool_usage` (usage_pct), `:137` `client_dhcp_status` (`ok`/`pending`/`dhcp_missing`/`static_no_lease`, 180 s); `fleet.py:359` `dhcp_context` (None, wenn ein Pool-Server nicht erreichbar ist). (verifiziert)
- `api.py:2691-2715` – `hostapd.<if> get_clients` läuft pro Interface in jedem Poll. Behalten werden nur Signal, `connected_time` und Bytes. `rate`, `airtime`, `retries` und Ähnliches werden verworfen. (verifiziert für das Verwerfen; welche Felder hostapd liefert, ist **Annahme** → L3)

**Infrastruktur**
- `coordinator.py:687-700` – `ping_ms` ist eine **TCP-Verbindung vom HA-Host** zu einem öffentlichen DNS-Server auf Port 53. Sie läuft in jedem Router-Coordinator gleich und misst weder vom Router aus noch Paketverlust. (verifiziert)
- `coordinator.py:745` – `uptime` fällt bei fehlendem Wert auf 0. Eine Neustart-Erkennung muss 0 als „fehlt“ behandeln. (verifiziert)
- `api.py:4282-4307` `get_port_stats`: Aus `network.device status` werden `up`, Speed/Duplex, Bytes und Pakete übernommen. `statistics.*_errors`/`*_dropped` und `carrier` werden **verworfen**, obwohl die Antwort ohnehin geladen ist. (verifiziert für das Verwerfen; die Felder selbst sind **Annahme** → L1)
- `api.py:4908-4960` `get_services`: Pro Poll läuft procd `service list`. Behalten wird nur `running` pro Dienst, keine PID und keine Neustart-Zähler. `const.py:557` `DEFAULT_SERVICES` = dnsmasq, dropbear, firewall, network, uhttpd, wpad (ohne odhcpd). Die Liste speist die Dienst-Schalter und -Buttons (`switch.py:363`, `button.py:294`). (verifiziert)
- `coordinator.py:1006` `active_connections` (Conntrack-Anzahl). `acl_provisioning.py:92` erlaubt nur `nf_conntrack_count`, nicht `nf_conntrack_max`. Eine Prozent-Auslastung ist ohne ACL-Änderung nicht messbar. (verifiziert)
- `coordinator.py:831` LLDP läuft per SSH höchstens alle 600 s (`docs/plans/2026-10-28-ssh-polling-und-audit.md:28`, `:86`). (verifiziert)
- `topology_mesh.py:1533-1839` `build_mesh_snapshot`: Rollen sind eine Flottenentscheidung (`:1571-1593`). Offline-Router werden `stale` markiert (`:1626-1649`). `inferred` gibt es an Knoten und Kanten (`topology_diagnostic.py:345`, `topology_mesh.py:1817-1820`). (verifiziert)

**HA-Anbindung**
- `__init__.py:182-188` `_LEGACY_DYNAMIC_PATTERNS` = `_iface_`, `_rate`, `_radio_`, `_ap_`, `_port_` als **Teilstring**-Treffer. Eine neue `unique_id` mit einem dieser Teilstrings wird bei der Migration abgeschaltet (`__init__.py:202-206`). (verifiziert)
- Unique-ID-Muster `f"{entry.entry_id}_{key}"` (`sensor.py:696`, `binary_sensor.py:125`, `button.py:149`, `topology_entities.py:151`). `PARALLEL_UPDATES` ist in keiner Plattform gesetzt (Grep: 0 Treffer). (verifiziert)
- `config_flow.py:94-160` OptionsFlow (`step_id="init"`, Merge `:103`, Panel-Zielgruppe direkt ohne Update-Listener `:118-135`). `VERSION` 2/`MINOR_VERSION` 2 (`:179`, `:182`). `__init__.py:499` `async_reload_entry` ist nicht verdrahtet. (verifiziert)
- `diagnostics.py:162-175` `_redact`: HA-Redaktion nach Schlüssel plus Teilstring-Pass. Client-Listen werden zu Zählern (`:96-106`). (verifiziert)
- `topology_panel.py:63` `_PANEL_VERSION`, `:119-165` einzige View `GET /api/openwrt_topology/snapshot` (Auth, Admin-Pflicht außer Option, 410 nach Unload, 500 mit `meta.error`). (verifiziert)
- `frontend/topology/src/useAlerts.ts:15-21` – Panel-Regeln mit **eigenen** Schwellen (CPU 85 %, RAM 90 %, Ping 100 ms, 30 Clients/AP, Backhaul/Client −80 dBm). Sie weichen vom Backend ab (CPU 80 %, RAM 85 %, schwach −75 dBm). `TopologyView.tsx:525-532` Tab `alerts`. (verifiziert)
- `acl_provisioning.py:45` `ACL_VERSION = 8`. `:100-129` erlaubt bereits `hostapd.* get_status`, `network.device status`, `network.interface.* status`, `log read`, `usteer get_clients`, `service list`, `system info`. Ein `iwinfo survey` fehlt; `iwinfo scan` ist erlaubt, aber störend. (verifiziert)

**Frühere Entscheidungen, an die dieser Plan anknüpft**
- `docs/plans/2026-10-27-wlan-diagnose-features.md:38` – „persistenter Verlauf über HA-Neustarts“ war damals ein Nicht-Ziel. Dieser Plan macht ihn zum Ziel. (verifiziert)
- `docs/plans/2026-10-28-ssh-polling-und-audit.md:28` – kein SSH im normalen Poll; Daten, die es nur per SSH gibt, höchstens alle 600 s. (verifiziert)

### Annahmen (offen, mit Prüfweg)

- **Annahme A1:** `network.device status` liefert pro Port `statistics.rx_errors`, `tx_errors`, `rx_dropped`, `tx_dropped`, `collisions` und `carrier`. → L1
- **Annahme A2:** `hostapd.<if> get_status` liefert eine Kanalauslastung (`airtime`/`chan_util` o. ä.), wenn der Treiber es kann. → L2
- **Annahme A3:** `get_clients` liefert pro Station `rate.rx`/`rate.tx` (und eventuell `retries`). → L3
- **Annahme A4:** procd `service list` liefert pro Instanz `pid` und bei Abstürzen `exit_code`/`respawn`. → L4
- **Annahme A5:** `system info` liefert `localtime`, damit ist die NTP-Abweichung gegen die HA-Zeit messbar. → L5
- **Annahme A6:** Kernel-, netifd-, procd-, odhcpd- und ntpd-Zeilen stehen mit erkennbarem Prozess-Präfix im logd-Puffer. hostapd protokolliert beim Standard-Log-Level Deauth/Disassoc-Gründe und SAE-Fehler. → L6, L11
- **Annahme A7:** `network.interface.wan6 status` (bzw. `dump`) liefert IPv6-Präfix und RA-Zustand. → L7
- **Annahme A8:** `network.interface.wan status` liefert `uptime`, damit sind WAN-Reconnects auch ohne einen Poll im Ausfall erkennbar. → L8
- **Annahme A9:** Das HA-Entity-Registry übernimmt bei gleicher `unique_id` aus einem anderen Config-Entry dessen `config_entry_id`. Das betrifft Flotten-Entities (F1) und ist im Test mit Registry-Mock zu prüfen.

## b) Abdeckungstabelle

Status: **vorhanden** (gibt es schon, wird nur angeschlossen) · **erweitern** (Bausteine vorhanden,
Logik/Feld fehlt) · **neu** · **nicht belastbar messbar** (ohne neue Messquelle nur als Hypothese
oder gar nicht). Datenquelle ohne Zusatz = schon im Poll vorhanden, **0 neue Aufrufe**.

| # | Anforderung | Status | Begründung | Datenquelle |
|---|---|---|---|---|
| **1** | **Bestandsaufnahme** | | | |
| 1.1 | Bestand mit Belegen | vorhanden | Abschnitt a) oben, alle Belege mit `datei:zeile` | Code |
| **2** | **WLAN-Fehlererkennung** | | | |
| 2.1 | Reconnect-Stürme | erweitern | Der `AssociationTracker` zählt Reconnects nur pro Interface und 300 s (`client_stability.py:163-209`). Eine Sturm-Regel (≥ 5/10 min) mit Incident fehlt. | hostapd-Log `connected` (`log_parser.py:88`), `get_clients` je Poll |
| 2.2 | Verbindungsabbrüche | erweitern | `disconnected` wird nur gezählt (`log_parser.py:55-61`). Neu: stündliche Zähler pro Router/Band und ein Massen-Regel-Event. | hostapd-Log |
| 2.3 | WPA2/WPA3-Auth-Fehler | erweitern | WPA2: `psk_mismatch`, `handshake_failed` vorhanden (`log_parser.py:90-101`). SAE/WPA3-Fehlerzeilen fehlen (Annahme A6). | hostapd-Log |
| 2.4 | Fehlgeschlagene Assoziation | neu | Kein Muster vorhanden. Ob hostapd das beim Standard-Log-Level schreibt, ist Annahme A6. | hostapd-Log (L6, L11) |
| 2.5 | Handshake-Timeouts | erweitern | „EAPOL-Key timeout“ wird schon als `handshake_failed` erkannt (`log_parser.py:95-101`). Neu: eigene Art `handshake_timeout` und ein Incident. | hostapd-Log |
| 2.6 | Deauth/Disassoc | erweitern | Nur Inaktivitäts-Deauth wird erkannt (`log_parser.py:92-94`). Allgemeine Deauth/Disassoc-Zeilen mit Reason-Code sind neu (Annahme A6). | hostapd-Log |
| 2.7 | DHCP-Fehler nach Connect | erweitern | `nak`/`decline`/`no_address` sind vorhanden (`log_parser.py:104-112`). Neu: Zuordnung zu einem `connected` derselben MAC innerhalb von 60 s. | dnsmasq- + hostapd-Log |
| 2.8 | Verbunden ohne IP | erweitern | `client_dhcp_status` liefert `dhcp_missing` nach 180 s (`dhcp_health.py:137`). Bisher entsteht daraus kein Event und kein Incident. | Leases + Clients |
| 2.9 | Bandwechsel | neu | Der `AssociationTracker` blendet Bandwechsel bewusst aus (`client_stability.py:163-209`). Neu: Wechsel von Radio/Band pro MAC zwischen zwei Polls. | `get_clients` + `collect_radios` (`fleet.py:342`) |
| 2.10 | Roaming-Flapping | erweitern | Flottenweit fehlt eine AP-Wechsel-Zählung. Bausteine: `client_counts` (`fleet.py:417`), usteer (`fleet.py:394`). | Clients aller Router, usteer |
| 2.11 | Dauerhaft schwaches Signal | erweitern | −75 dBm und `HoldTimer` sind vorhanden (`client_stability.py:26-35`, `:146`). Neu: Incident pro AP („N Clients dauerhaft schwach“) statt pro Client. | `get_clients` Signal |
| 2.12 | Schwankende Datenrate | nicht belastbar messbar | Bei 60 s Abtastung gibt es nur Momentwerte. `rate` wird zudem verworfen (`api.py:2701-2715`). Möglich ist eine grobe Spannweite über 10 Polls als **Hypothese** (A3). | `get_clients` `rate` (L3) |
| 2.13 | Kanalauslastung / Interferenz | erweitern / nicht belastbar messbar | Auslastung: `hostapd get_status` ist im ACL (`acl_provisioning.py:102`), Feld ist Annahme A2. Gleichkanal zwischen eigenen APs: vorhanden (`fleet.py:444`). Fremd-Interferenz: nicht messbar (kein `survey` im ACL, `scan` stört den Betrieb). | `hostapd get_status` (optional, L2) |
| 2.14 | Event-Felder (Zeit, Router, SSID/Band, Client, Typ, Häufigkeit, Signal, Schwere, Ursache, Konfidenz) | neu | `LogEvent` hat diese Felder nicht (`log_parser.py:128-146`). Neues `NetEvent`-Modell (c). | Engine |
| 2.15 | Ursache nur mit Messdaten bestätigt | neu | Neues Feld `cause_status` = `confirmed` / `hypothesis` (c). | Engine |
| **3** | **Infrastruktur** | | | |
| 3.1 | Router-Neustart | neu | `uptime` ist vorhanden (`coordinator.py:745`). Neu: Erkennung, wenn die Uptime sinkt (0 = fehlt). | `system info` |
| 3.2 | Router nicht erreichbar | vorhanden | Über `FleetOutageTracker` (`fleet.py:92-314`); die Engine übernimmt dessen Zustand. | Poll-Ergebnis |
| 3.3 | CPU | erweitern | Schwellen 80/65 % gibt es nur als Timeline-Text (`coordinator.py:1774-1858`). Neu als Incident mit Hysterese. | `system info` |
| 3.4 | RAM | vorhanden | `ram_high` mit Hold (`coordinator.py:1703-1768`). Die Engine spiegelt das Issue; es bleibt eine einzige Formel (`calc_memory_pressure`, `coordinator.py:170`). | `system info` |
| 3.5 | Conntrack | erweitern | Anzahl ist vorhanden (`coordinator.py:1006`). Prozent ist ohne `nf_conntrack_max` nicht messbar (`acl_provisioning.py:92`). Ohne ACL: Trend bzw. Sprung der Anzahl. | `nf_conntrack_count`; Prozent nur mit ACL v9 (F3) |
| 3.6 | Abgestürzte Dienste (dnsmasq/hostapd/wpad/odhcpd) | erweitern | `service list` läuft bereits je Poll, behalten wird aber nur `running` (`api.py:4950-4957`). Neu: PID-Wechsel = Neustart (A4), eigene Dienstliste in der Engine. `DEFAULT_SERVICES` bleibt unverändert, sonst entstehen neue Schalter (`const.py:557`, `switch.py:363`). | procd `service list` (L4) |
| 3.7 | ubus/rpcd-Fehler | erweitern | `error_type` und `consecutive_failures` stehen in den Daten (`coordinator.py:241-349`, `:1297`). Neu als Events. | Poll-Ergebnis |
| 3.8 | Auth/ACL | erweitern | `ConfigEntryAuthFailed` nach 3 Fehlschlägen (`coordinator.py:1036-1110`), `log_status = not_permitted` (`const.py:550-554`). Neu als Events/Incident. | Poll-Ergebnis |
| 3.9 | NTP | neu | Abweichung `localtime` gegen HA-Zeit (A5). Ein Zeitsprung im Log ist ein zweiter Hinweis. | `system info` (L5) |
| 3.10 | Link-Flapping | erweitern | `up` pro Port und Poll ist vorhanden (`api.py:4300`). Flaps unter 60 s sind nur über Kernel-/netifd-Logzeilen sichtbar (A6). | `network.device status`, Log |
| 3.11 | Speed-Wechsel | erweitern | `speed_mbps` ist vorhanden (`api.py:4301`). Neu: Abfall unter das 24-h-Maximum. | `network.device status` |
| 3.12 | RX/TX-Fehler und Drops | erweitern | Die Zähler werden heute verworfen (`api.py:4296-4307`). Neu: Felder behalten (A1), Delta-Regel. | `network.device status` (L1) |
| 3.13 | Port-Last | erweitern | Raten sind vorhanden (`coordinator.py:965`, `sensor.py:1186`). Neu: Schwelle in % der Link-Speed. | `network.device status` |
| 3.14 | Uplink-Verlust | erweitern | Der Uplink-Port kommt aus Inter-Router-Kanten (`topology_mesh.py:1640-1650`). Das ist Heuristik: `inferred`, Konfidenz ≤ 0,6. | Ports + Topologie |
| 3.15 | LLDP-Änderungen | erweitern | Nachbarn sind vorhanden (`coordinator.py:831`, 600 s). Neu: Diff zwischen zwei LLDP-Ständen. | LLDP (SSH, 600 s, unverändert) |
| 3.16 | MAC-Änderungen | erweitern | Router-ID kommt aus der MAC (`topology_diagnostic.py:318`). FDB pro Port ist vorhanden (`port_fdb_map`). Neu: Router-MAC gewechselt; Client-MAC wandert zwischen Ports. | `system board`, FDB |
| 3.17 | Loops (nur belastbar) | nicht belastbar messbar | Ohne STP-Zustand und ohne Broadcast-Zähler je Port im ACL gibt es keinen belastbaren Indikator. Ein MAC-Wandern im FDB ergibt höchstens eine Hypothese (Konfidenz ≤ 0,4, nie `critical`). | FDB (Hypothese) |
| 3.18 | VLAN | erweitern | `port_vlan_map` und `vlans_stale` sind vorhanden (`coordinator.py:241-349`). Neu: Konfigurationsänderung als Event. | `uci get network` |
| 3.19 | WAN-Ausfall/-Reconnect | erweitern | Verbunden/getrennt gibt es als Timeline-Text (`coordinator.py:1784-1797`). Neu: Zähler, WAN-Uptime-Reset (A8), Incident. | `network.interface.wan status` (L8) |
| 3.20 | Paketverlust | nicht belastbar messbar | Kein Ping vom Router aus. `ping_ms` ist eine einzelne TCP-Verbindung vom HA-Host (`coordinator.py:687-700`). | – |
| 3.21 | Latenz | erweitern | Nur als „Latenz vom HA-Host“, klar so beschriftet, einmal je Flotte statt je Router (`coordinator.py:687-700`). Router-seitig nicht messbar. | HA-Host |
| 3.22 | DNS | nicht belastbar messbar | Es gibt keine Auflösungsprobe. dnsmasq-Fehlerzeilen ergeben höchstens eine Hypothese (A6). | dnsmasq-Log (Hypothese) |
| 3.23 | Lease-Probleme | vorhanden | `nak`/`decline`/`no_address` (`log_parser.py:104-112`), Events (`coordinator.py:1443-1488`). | dnsmasq-Log |
| 3.24 | Pool fast voll | vorhanden | `pool_usage` (`dhcp_health.py:82`), Pool-Sensor (`sensor.py:1486`). Neu: Incident ab 90 %. | `uci` + Leases |
| 3.25 | Konflikte | erweitern | `DHCPDECLINE` = Client meldet Konflikt (`log_parser.py:112`). Neu: eine IP mit mehreren MACs in `arp_table`. | Log, ARP |
| 3.26 | IPv6 RA/Präfix | neu | Bisher nicht ausgewertet. `network.interface.*` ist im ACL (`acl_provisioning.py:106`). Die Daten kommen aus `dump`/`wan6` (A7), nur auf dem Gateway. | `network.interface dump` (L7) |
| 3.27 | WAN-IP-Wechsel | erweitern | `wan_status.ipv4` ist vorhanden (`topology_diagnostic.py:349`). Neu: Wechsel = Info-Event. | `network.interface.wan status` |
| 3.28 | Unterscheidung lokal / DNS / WAN / einzelner Client | neu | Entscheidungstabelle in der Korrelation (c4). DNS bleibt eine Hypothese. | Engine |
| **4** | **Multi-AP / Mesh** | | | |
| 4.1 | AP-Ausfall | vorhanden | `FleetOutageTracker` (`fleet.py:92`), Panel-Regel (`useAlerts.ts:108-119`). | Poll-Ergebnis |
| 4.2 | Häufige AP-Wechsel | erweitern | Wie 2.10, aber pro AP aggregiert. | Clients aller Router |
| 4.3 | Hohe / ungleiche Clientzahl | erweitern | Zähler sind vorhanden (`fleet.py:417`), Panel-Schwelle 30 (`useAlerts.ts:18`). Neu: Ungleichverteilung (max/Median) als Info. | Clients |
| 4.4 | Schwacher Uplink | erweitern | Mesh: Backhaul-Signal aus `sta_interfaces`, Panel −80 dBm (`useAlerts.ts:19`). Kabel: Speed/Fehler am Uplink-Port (3.11/3.12). | `sta_interfaces`, Ports |
| 4.5 | Geänderte Verkabelung | erweitern | Diff von LLDP und Inter-Router-Kanten (`topology_mesh.py:1640`). Ohne LLDP ist das nur eine Hypothese. | LLDP, FDB |
| 4.6 | Backhaul-Unterbrechungen | erweitern | Mesh: `sta_interfaces` wechselt auf down. Kabel: Uplink-Port down. | `sta_interfaces`, Ports |
| 4.7 | Gleichzeitige Disconnects | neu | Regel: ≥ 5 Clients oder ≥ 50 % eines APs in 30 s. | hostapd-Log, Clients |
| 4.8 | Root-Cause, ein Haupt-Incident | erweitern | Das Muster gibt es in `_all_down` (`fleet.py:176`). Neu als allgemeine Eltern/Kind-Korrelation. | Engine |
| 4.9 | Heuristische Topologie ist kein Beweis | neu | `inferred` existiert (`topology_mesh.py:1817-1820`). Neu: Kappung der Konfidenz und `hypothesis`. | Engine |
| **5** | **Engine** | | | |
| 5.1 | Modular, deterministisch | neu | Reine Funktionen ohne HA-Import (Vorbild `log_parser.py`). | – |
| 5.2 | Keine externe KI | neu | Festgelegt; keine Netzwerkaufrufe aus der Engine. | – |
| 5.3 | Schnittstelle für spätere lokale Analyse | neu | Leeres `Protocol` plus Export-Funktion, standardmäßig aus (c1). | – |
| **6** | **Datenquellen** | | | |
| 6.1 | hostapd | vorhanden | Log und `get_clients` (`api.py:2691`). | – |
| 6.2 | iwinfo | vorhanden | `info`/`assoclist` (`acl_provisioning.py:113-119`). | – |
| 6.3 | iw | nicht belastbar messbar | Nur per SSH-exec erreichbar; das widerspricht „kein aggressives SSH“. Bewusst nicht genutzt. | – |
| 6.4 | logread | vorhanden | `log read`, `stream:false` (`api.py:1867-1889`). | – |
| 6.5 | procd | erweitern | `service list` (`api.py:4936`), PID neu (A4). | – |
| 6.6 | netifd | erweitern | `network.device status`, `network.interface.*` (`api.py:4240`); Logzeilen neu. | – |
| 6.7 | odhcpd | neu | Logzeilen (A6) und Dienststatus. | – |
| 6.8 | dnsmasq | vorhanden | Log (`log_parser.py:175`). | – |
| 6.9 | Kernel | neu | Logzeilen (Link up/down, OOM) (A6). | – |
| 6.10 | LLDP | vorhanden | SSH, 600 s (`coordinator.py:831`). | – |
| 6.11 | ubus-Events | nicht belastbar messbar | Über die HTTP-JSON-RPC-Abfrage gibt es kein `listen`. Dauer-SSH ist ausgeschlossen. Ob die SSE-Subscription von uhttpd-mod-ubus nutzbar wäre, ist eine Annahme und nicht Teil des Plans. | – |
| 6.12 | Kein aggressives SSH | vorhanden | Kein SSH im normalen Poll (`docs/plans/2026-10-28-ssh-polling-und-audit.md:28`). | – |
| 6.13 | Inkrementelle Logs | vorhanden | `LogCursor` (`log_parser.py:269-313`). | – |
| 6.14 | Ringpuffer | erweitern | `deque(30)` (`coordinator.py:459`) → Engine-Ring mit Kappung. | – |
| 6.15 | Dedup | vorhanden | `LogCursor`-ID-Dedup, `EventLimiter` (`log_parser.py:316`). Neu: Incident-Dedup. | – |
| 6.16 | Rotation/Neustart überstehen | erweitern | logd-Neustart: vorhanden (`LogCursor`). HA-Neustart: Store neu (c5). | – |
| 6.17 | Minimale ACL | vorhanden | v8 (`acl_provisioning.py:45`), in P1–P8 unverändert. | – |
| 6.18 | Beobachtet vs. abgeleitet | erweitern | `inferred` an der Topologie vorhanden. Neu: `origin` an jedem Event/Incident. | – |
| **7** | **Health-Score** | | | |
| 7.1 | 0–100 | neu | Formel in c6. | Engine |
| 7.2 | Teilbereiche | neu | WLAN, System, LAN, WAN, DHCP/DNS. | Engine |
| 7.3 | Konfigurierbar | neu | Gewichte und Abzüge in den Einstellungen (c8). | Store |
| 7.4 | Fehlende Daten = `unknown` | neu | Abdeckungsmaß; Vorbild ist `not_permitted` statt „ok“ (`const.py:550-554`). | Engine |
| **8** | **Dashboard** | | | |
| 8.1 | Im bestehenden Panel, keine zweite Topologie | erweitern | Tabs in `TopologyView.tsx:505-534`; `alerts` wird zu „Diagnose“. | API |
| 8.2 | Übersicht | erweitern | `AlertsView` (`components/AlertsView.tsx:30`) → Score, aktive Incidents. | `/intelligence/summary` |
| 8.3 | Timeline mit Filtern | erweitern | Bisher 10 Events pro Router ohne Filter (`DetailPanel.tsx:228-242`). | `/intelligence/events` |
| 8.4 | WLAN-Diagnose | neu | Ansicht nach SSID/Band/AP. | `/intelligence/events?category=wifi` |
| 8.5 | Infrastruktur | neu | Ansicht nach Router/Port/Dienst/WAN. | `/intelligence/summary` |
| 8.6 | Incident-Detail mit Status aktiv/behoben/bestätigt/ignoriert | neu | Belege, Kinder, Ursache, Konfidenz, Admin-Aktionen. | `/intelligence/incidents/{id}` |
| 8.7 | Warnsymbole in der Topologie | erweitern | Router-Knoten bekommen `incidents` im Snapshot. Der Gesundheitsmodus existiert (`TopologyView.tsx:491`, `:501`). | Snapshot |
| **9** | **HA-Entities und Events** | | | |
| 9.1 | Health-Score | neu | `sensor …_net_health` (c9). | Engine |
| 9.2 | Aktive / kritische Incidents | neu | `sensor …_incidents_active`, `binary_sensor …_incident_critical`. | Engine |
| 9.3 | Reconnect-Events | erweitern | `unstable_clients` vorhanden (`sensor.py:477`). Neu: Zähler pro Stunde. | Engine |
| 9.4 | Auth-Fehler | erweitern | Zähler in `log_stats` (`coordinator.py:1350-1405`). Neu als Sensor. | Engine |
| 9.5 | WAN-Stabilität | neu | Nur Gateway, standardmäßig aus auf Routern ohne WAN (wie in v1.38). | Engine |
| 9.6 | Router-/AP-Health | erweitern | `router_status` vorhanden (`sensor.py:1354`). Der Score kommt dazu. | Engine |
| 9.7 | Keine unbegrenzten Client-Entities | vorhanden | Regel bleibt. Neue Entities sind fest pro Router (7) plus Flotte (3). | – |
| 9.8 | Events neu/behoben | erweitern | Muster aus `EVENT_OUTAGE` (`fleet.py:295-314`). | Engine |
| 9.9 | Konfigurierbare Schwellen | neu | Einstellungen im Store (c8). | Store |
| 9.10 | Ausnahmen | neu | MAC, SSID, Router, Incident-Typ. | Store |
| 9.11 | Wartungsmodus | neu | Schalter pro Router plus Flotten-Zeitfenster. | Engine |
| **10** | **Persistenz** | | | |
| 10.1 | 30 Tage Standard | neu | Retention in den Einstellungen. | Store |
| 10.2 | `helpers.storage.Store` | neu | Offen laut `TODO.md:101-102`. | Store |
| 10.3 | Wiederherstellung nach HA-Neustart | neu | Laden in `async_setup_entry` vor dem ersten Ingest. | Store |
| 10.4 | Redigiert in der Diagnose | erweitern | `diagnostics.py:162-175` plus Engine-Zusammenfassung ohne Identitäten. | – |
| **11** | **Alarmqualität** | | | |
| 11.1 | Debounce | erweitern | Gibt es punktuell (`fleet.py:60`, `:444`); neu als generischer Zustandsautomat. | Engine |
| 11.2 | Hysterese | erweitern | CPU 80/65, RAM 85/80 (`coordinator.py:1774-1858`, `const.py:200-201`). | Engine |
| 11.3 | Cooldown | neu | – | Engine |
| 11.4 | Dedup | erweitern | `EventLimiter` (`log_parser.py:316-355`). | Engine |
| 11.5 | Gruppierung | erweitern | `lan_unreachable` (`fleet.py:176`). | Engine |
| 11.6 | Auto-Resolve | erweitern | Issues werden bei Erholung gelöscht (`issues.py`). | Engine |
| 11.7 | Reopen | neu | – | Engine |
| 11.8 | Unterdrückung unter Eltern-Ursache | erweitern | `lan_unreachable` ersetzt Router-Issues (`fleet.py:176`). | Engine |
| **12** | **Tests** | | | |
| 12.1 | Hardwarefrei | vorhanden | MagicMock-`hass`, 51 Testdateien (`tests/`). | – |
| 12.2 | Alle Szenarien | neu | Liste im Validierungsplan. | – |
| **13** | **Rollout** | | | |
| 13.1 | 8 Phasen | neu | P1–P8 (d). | – |
| 13.2 | README, CHANGELOG, Doku | neu | Pro Release ein CHANGELOG-Abschnitt; der Release-Text kommt aus dem CHANGELOG. | – |

Selbstprüfung: Gruppen 1–13 stehen alle in der Tabelle (1: 1 Zeile, 2: 15, 3: 28, 4: 9, 5: 3,
6: 18, 7: 4, 8: 7, 9: 11, 10: 4, 11: 8, 12: 2, 13: 2).

## Komponenten und Datenfluss

### c1) Module (Vorschlag)

Drei neue Python-Module, keine neue Plattform:

| Modul | Inhalt | HA-Import |
|---|---|---|
| `net_events.py` | `NetEvent`, `Incident`, Enums, Ringpuffer `EventRing`, Stundenzähler, (De-)Serialisierung, Redaktions-Helfer | nein |
| `net_rules.py` | Detektoren (reine Funktionen auf vorherigem/aktuellem Zustand), Alarm-Zustandsautomat, Korrelation, Health-Score, Schwellen-Defaults | nein |
| `net_engine.py` | Flotten-Singleton `NetIntelligence` in `hass.data` (Muster `fleet.py:84`), Store, Bus-Events, Dispatcher-Signal, Einstellungen, Wartungsmodus | ja |

Dazu kommen Änderungen in bestehenden Dateien:
- `log_parser.py`: neue Arten.
- `api.py`: Felder behalten statt verwerfen.
- `coordinator.py`: Übergabe-Feld.
- `sensor.py`, `binary_sensor.py`, `switch.py`: Entities.
- `topology_panel.py`: Routen.
- `topology_diagnostic.py`: Badge-Feld.
- `diagnostics.py`, `logbook.py`, `const.py`.
- `strings.json`, `translations/en.json`, `translations/de.json`.
- Frontend.

Schnittstelle für spätere lokale Analyse (Vorschlag): `class IncidentAnalyzer(Protocol): def
analyze(self, incident: dict, events: list[dict]) -> dict | None`. Registration only takes place in
Code, default is none. The input is the already edited form as in the diagnosis. There is
no network call in the engine.

### c2) Event and incident model (proposal)

`NetEvent` (frozen data class):

| field | Type | Meaning |
|---|---|---|
| `id` | str | `"<router_key>:<seq>"`, unique per fleet |
| `ts` | float | Reception time in HA (UTC). The router log time is in `src_ts`. If it deviates by more than 300 s, `ts` and `clock_skew=True` apply. |
| `router` | str | `entry_id` (the display name is not resolved until rendering) |
| `category` | enum | `wifi`, `dhcp`, `system`, `lan`, `wan`, `dns`, `mesh` |
| `kind` | str | e.g. E.g. `wifi.reconnect`, `wifi.auth_failed`, `lan.port_flap`, `system.reboot` |
| `origin` | enum | `observed` (directly measured/read) · `inferred` (derived) |
| `source` | enum | `log`, `hostapd`, `poll`, `procd`, `netifd`, `fleet`, `usteer`, `lldp`, `topology` |
| `subject` | dict | optional `mac`, `ssid`, `band`, `iface`, `port`, `service` |
| `signal` | int \| None | dBm at the time if known |
| `count` | int | Frequency (summarized in the window at Dedup) |
| `severity` | enum | `info`, `warning`, `critical` |
| `cause` | str \| None | Cause key (`psk_wrong`, `ap_reboot`, `wan_down` …) |
| `cause_status` | enum \| None | `confirmed` (measurement data proves it) · `hypothesis` |
| `confidence` | float | 0.0-1.0 |
| `msg_key`, `params` | str, dict | Translation keys instead of fixed texts |
| `maintenance` | bool | recorded during maintenance mode |

`Incident`:

| field | Meaning |
|---|---|
| `id`, `type`, `scope` (`client`/`radio`/`port`/`router`/`segment`/`fleet`), `scope_key` | Dedup key = (`type`, `scope_key`) |
| `status` | `active` · `resolved` · `acknowledged` (confirmed, remains visible until corrected, without new HA events) · `ignored` (suppressed until `ignore_until` expires) |
| `severity`, `confidence`, `origin`, `cause`, `cause_status` | like at the event; Confidence = maximum of evidence, capped at `inferred` |
| `evidence` | up to 20 event IDs with short form; oldest fall out, `occurrences` continues counting |
| `parent_id`, `children` | Parent cause or number of children |
| `routers`, `affected` | affected `entry_id`s, number of clients |
| `first_seen`, `last_seen`, `resolved_at`, `reopen_count`, `occurrences` | History |

Rule “confirmed only with measurement data” (suggestion):
- `cause_status = confirmed` only if the cause itself is a `observed` event from the same measurement source, e.g. E.g. `system.reboot` due to decreased uptime as the cause of client disconnects on this router.
- Everything about topology, timeliness or majority is `hypothesis`.

### c3) Data flow

```mermaid
flowchart LR
  subgraph Router["je Router, unverändert 60 s"]
    R1["log read (jeder 2. Poll)"]
    R2["hostapd get_clients"]
    R3["network.device status"]
    R4["service list"]
    R5["system info / wan status"]
  end
  R1 & R2 & R3 & R4 & R5 --> A["api.py: Felder behalten (Fehlerzähler, rate, pid, localtime)"]
  A --> C["coordinator.py: OpenWrtCoordinatorData + new_log_events"]
  C -->|Listener je Entry| E["net_engine.NetIntelligence (Flotte)"]
  F["fleet.FleetOutageTracker"] -->|report_up/down| E
  E --> D["net_rules: Detektoren → Zustandsautomat → Korrelation → Score"]
  D --> S[("Store openwrt_router.intelligence")]
  D -->|Dispatcher-Signal| N["Sensoren / Binary / Switch"]
  D -->|Bus| B["openwrt_router_incident_event → Logbook"]
  D --> P["topology_panel.py: /api/openwrt_topology/intelligence/*"]
  D -->|Badge je Router| M["build_mesh_snapshot → Topologie-Warnsymbole"]
```

Process per poll (suggestion):
1. The coordinator puts newly parsed `LogEvent`s into `data.new_log_events` (Tuple). The field is not in `as_dict` so that it does not get included in the diagnosis and is reset every poll.
2. `NetIntelligence.ingest(entry_id, data, now)` runs over `coordinator.async_add_listener`. Detectors compare with the stored previous state per router (in memory only) and generate `NetEvent`s.
3. The state machine pro (`type`, `scope_key`) processes debounce, hysteresis, cooldown, reopen and auto-resolve.
4. The correlation runs fleet-wide at most every 30 s after an ingest (Settle as in `fleet.py:60`).
5. Result: Dispatcher signal, bus events (roots only), `Store.async_delay_save(…, 300)`.

`_record_events` (`coordinator.py:1774`) continues to write in P2 in parallel. Only P7 sets the panel timeline
to the engine. Afterwards, `_record_events` is removed (P8, suggestion).

**Poll costs:**
- P1–P8: **0 additional ubus calls** and 0 SSH commands per router. Only fields from existing answers (verified for the sources in section a) are retained. More memory per router: Pre-state about 5-20 KB.
- Optional from P4, only if L2 shows the fields: `hostapd.<if> get_status` per AP interface every 5 polls. With 2-4 interfaces this is around 0.4-0.8 calls per minute per router, response around 1-2 KB (assumption). `get_status` is already running today with the SSID setup (`api.py:2654`). An rpcd leak is not known because `hostapd.*` is served by the hostapd process (assumption, like `service list` with procd, `api.py:4913-4914`).
- HA side: per ingest O(clients + new log lines). The correlation runs at most 2 times per minute.

**ACL change:** no (remains v8). Optional ACL v9 (`/proc/sys/net/netfilter/nf_conntrack_max`
read) only after F3 and explicit release, because every distribution restarts rpcd on every router.

### c4) Correlation and root cause (proposal, deterministic, fixed order)

| Prior | root | Children (oppressed) | Time window | `cause_status` |
|---|---|---|---|---|
| 1 | `lan_unreachable` (all routers gone, from `FleetOutageTracker`) | all `router_unreachable`, all client events | −120 s … end | confirmed |
| 2 | `router_unreachable` / `system.reboot` of a router | Disconnects/reconnects of its clients, LLDP loss at the neighbor, port down on the uplink port of the gateway | −120 s … +180 s | confirmed (own router) / hypothesis (neighboring port via derived edge) |
| 3 | `wan_down` at the gateway | `wan.latency_ha`, `dns.*` | Duration + 120 s | confirmed (netifd) |
| 4 | Radio down, channel change, DFS radar | Disconnects on this radio | ±60 s | confirmed |
| 5 | `lan.uplink_down` (Uplink port or backhaul of an AP) | Disconnects and accessibility of this AP | ±60 s | hypothesis if the edge is `inferred` |
| 6 | `wifi.mass_disconnect` without root 1–5 | Client Disconnects in Window | 30s | hypothesis (“AP/Radio problem”) |
| 7 | Single Client | – | – | depending on the rule |

Decision local / DNS / WAN / single client (suggestion):

| observation | Classification |
|---|---|
| No router accessible | local: HA host or LAN (`lan_unreachable`) |
| One router cannot be reached, others can | local: this router or its uplink |
| Gateway accessible, `wan_connected = false` | WAN (observed) |
| WAN up, TCP test from HA host fails | Internet not reachable from HA host (hypothesis, “measured from HA host”) |
| WAN up, dnsmasq error lines (A6) | DNA (hypothesis) |
| Only one MAC affected, other clients on the same AP inconspicuous | single client |

### c5) Persistence (suggestion)

- `Store(hass, version=1, key="openwrt_router.intelligence", minor_version=1)`, a file for the fleet.
- Contents: `{settings, incidents[], events[], counters{router:{kind:{hour|day: n}}}, log_marks{router:{last_id, last_time_ms}}}`.
- Limits:
  - Problem events: maximum 3000 and maximum `retention_days` (default 30).
  - Counting types (connect/disconnect/ack): only counters, hourly for 48 hours, then daily up to 30 days.
  - Incidents: maximum 500. `resolved`/`ignored` that are older than the retention are deleted first; `active` is never capped.
  - `msg` maximum 120 characters.
- Size estimate (assumption): Event about 350 B JSON → 3000 ≈ 1.05 MB; Incidents 500 × 600 B ≈ 0.3 MB; Counter < 0,1 MB.
  Gemessen in P5 (P5-10): 500 offene Incidents mit je 5 gespeicherten Belegen samt Tracks
  ≈ 0,8 MB; mit 20 Belegen ≈ 2,1 MB.
- Harte Grenze 1,5 MB: Vor dem Speichern wird die Länge geprüft, älteste Events fallen zuerst.
- Speichern mit `async_delay_save` (300 s); der Store sichert beim Beenden selbst (Annahme: HA-Final-Write für verzögerte Saves).
- Laden in der ersten `async_setup_entry` vor dem ersten Ingest. Bei einem kaputten oder fremden Schema wird leer gestartet, mit einer Warnung im Log. Die Integration läuft weiter.
- Nach einem HA-Neustart: `log_marks` erlaubt, Zeilen aus der Lücke einzulesen, wenn logd sie noch hat (Zeit > `last_time_ms`, ID dedup). If the logd buffer is rotated, the gap is noted as `system.log_gap` (info).
- Removing a config entry (`async_remove_entry`): Events and counters of this router are deleted. When unloaded they stay.
- Diagnosis: Only `intelligence: {active_by_type, counts_by_category_24h, score, coverage}` is added per entry. No subjects, no texts.

### c6) Health score (suggestion)

Subareas `i` with weight `w_i` (standard):

| Area | `w_i` | Indicators (Cover `c_i`) | applies to |
|---|---|---|---|
| WiFi | 30 | Clients read, log readable (`log_status`), usteer optional | Routers with AP interfaces |
| System | 25 | Accessibility, CPU, RAM, Services, Time | all |
| LAN | 15 | Port status, error counter (A1), LLDP optional | all with ports |
| WAN | 20 | `wan_status`, WAN uptime | only gateway (otherwise not applicable) |
| DHCP/DNS | 10 | Pools, leases, dnsmasq log | DHCP server only (otherwise not applicable) |

- `c_i` = Proportion of indicators in the area with fresh data (age ≤ 3 poll intervals). “Not applicable” counts neither in the numerator nor in the denominator.
- `s_i = max(0, 100 − Σ p(sev) · conf)` about active, not suppressed, not ignored incidents of the area. Standard: `p(critical)=40`, `p(warning)=15`, `p(info)=3`. Confirmed incidents count with `0,5 · p`.
- If `c_i < 0,3`, the range becomes `unknown` and falls out of the sum.
- Total value per router: `score = Σ w_i·c_i·s_i / Σ w_i·c_i` over known areas.
- Coverage per router: `coverage = Σ w_i·c_i / Σ w_i` across applicable areas.
- Is `coverage < min_coverage` (default 0.5), is `score = unknown`.
- Fleet: Average of router scores weighted by router coverage. An offline router counts as a system area with `s=0, c=1` because the accessibility is measured.
- Maintenance mode: The router is removed from the fleet score and reported with attribute `maintenance: true`.
- Sensor attributes: `areas` (s_i, c_i), `coverage`. They are in `_unrecorded_attributes` (test `tests/test_unrecorded_attributes.py`).

### c7) Standard thresholds (suggestion; times in seconds)

| Rule | Trigger | Cancel (hysteresis) | Debounce | Cooldown | Heavy |
|---|---|---|---|---|---|
| `wifi_reconnect_storm` (client) | ≥ 5 reconnects (gap ≤ 30 s) / 600 | 0 in 1800 | – | 3600 | warning |
| `wifi_auth_failures` (client) | ≥ 3 PSK/Handshake/SAE / 600 | 0 in 1800 | – | 3600 | warning |
| `wifi_auth_wave` (Fleet) | ≥ 5 different client MACs with failed attempts / 600 (without timeouts; P4 review M6; confirmed by master, without `min_sources`) | < 2 in 1800 | – | 3600 | warning (Hypothese „PSK geändert/Angriff“) |
| `wifi_mass_disconnect` (AP) | ≥ 5 Clients oder ≥ 3 und ≥ 50 % in 5 (ohne Inaktivität; P4-Review M5) | – (Ereignis) | – | 600 | warning |
| `wifi_no_ip` (Client) | `dhcp_missing` (180, `dhcp_health.py:137`) | Lease da | 2 Polls | 3600 | info, ab 3 Clients/AP warning |
| `wifi_dhcp_after_connect` | NAK (ohne ACK in 30) / NoAddr ≤ 60 nach Connect | 0 in 1800 | – | 3600 | warning |
| `wifi_band_flapping` (Client) | ≥ 4 Bandwechsel / 600 | 0 in 1800 | – | 3600 | info |
| `wifi_roam_flapping` (Client) | ≥ 4 AP-Wechsel / 600 | 0 in 1800 | – | 3600 | info |
| `wifi_weak_clients` (AP) | ≥ 3 Clients ≤ −75 dBm für 600 (HoldTimer) | > −70 dBm | Hold 600 | 3600 | info |
| `wifi_radio_change` (Radio, P5) | DFS radar, new channel, CAC failed (log line with interface) | – (event) | – | 600 | info (root for disconnects on this radio) |
| `wifi_channel_busy` (Radio, optional) | Utilization ≥ 70% in 3 out of 5 measurements | < 55 % | 3 Messungen | 3600 | info |
| `system_cpu_high` | Last/Kern ≥ 80 % | < 65 % | 3 Polls | 900 | warning |
| `router_unreachable` (P5) | Tracker meldet den Router (3 Fehlpolls, ohne Auth) | wieder erreichbar | 1 | 600 | warning; bleibt ohne Daten offen |
| `lan_unreachable` (P5, Flotte) | Flotten-Ausfall des Trackers | ein Router wieder da | 1 | 600 | critical; bleibt ohne Daten offen |
| `system_ram_high` | wie `ram_high` (85 %/80 %, 900 Hold) | – | – | – | warning (gespiegelt) |
| `system_reboot` | Uptime gesunken (beide Werte > 0) | – (event) | – | – | warning (info in maintenance mode) |
| `system_service_restart` | PID change / `running` false | runs 600 stable | – | 900 | warning; ≥ 3/3600 critical |
| `system_clock_skew` | \|localtime − HA\| > 120 | < 30 | 3 Polls | 3600 | warning |
| `system_conntrack_jump` | Anzahl > 3× median 1 h and > 5000 | < 1,5× | 3 Polls | 3600 | info (ohne Prozent) |
| `lan_port_flap` | ≥ 3 up/down / 600 (Poll + Log) | 0 in 1800 | – | 3600 | warning |
| `lan_port_speed_drop` | Speed < 24-h-Max | = Max | 2 Polls | 3600 | warning |
| `lan_port_errors` | ΔFehler/ΔPakete > 0.1% for ΔPackets ≥ 1000 over 300 | < 0,01 % | – | 3600 | warning; Zähler-Reset (Δ < 0) = Neustart, kein Event |
| `lan_port_load` | > 90% link speed | < 70% | 5 polls | 1800 | info |
| `lan_uplink_down` | Uplink port or backhaul down | up | 1 Poll | 600 | critical (inferred: warning, confidence ≤ 0.6) |
| `lan_lldp_change` | Neighbor on port away/different in 2 LLDP stalls | – (event) | 2 stalls | – | info |
| `wan_down` | `wan_connected = false` | true | 1 Poll | 300 | critical |
| `wan_unstable` | ≥ 3 reconnects / 3600 | 0 in 7200 | – | 3600 | warning |
| `wan_ip_changed` | IPv4/prefix changed | – (event) | – | – | info |
| `dhcp_pool_full` | ≥ 90% | < 85% | 2 polls | 3600 | warning; ≥ 98% critical |
| `dhcp_conflict` | DECLINE or an IP with 2 MACs in ARP | 0 in 3600 | – | 3600 | warning |
| Incident Auto-Resolve general | – | no receipts since `auto_resolve` (1800) | – | – | – |
| `ignored` | – | valid until `ignore_until` (standard 7 days) | – | – | – |

### c8) Settings (suggestion)

Fleet-wide in the store (not in the config entry options). Therefore there is no change to `VERSION`/`MINOR_VERSION` and
no option migration. They are processed in the panel via admin POST with voluptuous checking.

```json
{
  "schema": 1,
  "retention_days": 30,
  "max_events": 3000,
  "notify_min_severity": "warning",
  "score": {"weights": {"wifi": 30, "system": 25, "lan": 15, "wan": 20, "dhcp_dns": 10},
            "penalty": {"critical": 40, "warning": 15, "info": 3},
            "min_coverage": 0.5, "min_area_coverage": 0.3},
  "thresholds": {"wifi_reconnect_storm": {"count": 5, "window": 600, "clear": 1800, "cooldown": 3600}, "...": {}},
  "exclusions": {"macs": [], "ssids": [], "routers": [], "incident_types": []},
  "maintenance": {"fleet_until": null},
  "optional_sources": {"hostapd_status": false}
}
```

Maintenance mode per router: `switch` with `RestoreEntity`, category `config`. This can be used for automation
and doesn't need an options reload.

### c9) New entities (suggestion)

Check against `_LEGACY_DYNAMIC_PATTERNS` (`__init__.py:182-188`): None `unique_id` contains `_rate`, `_ap_`,
`_port_`, `_radio_` or `_iface_`. A test checks this for all new keys (P6).

| Platform | `unique_id` | `translation_key` | Note |
|---|---|---|---|
| sensor | `{entry_id}_net_health` | `net_health` | 0-100 or `unknown`; `state_class: measurement` |
| sensor | `{entry_id}_incidents_active` | `incidents_active` | Number of roots, without children/ignored |
| sensor | `{entry_id}_wifi_reconnects_1h` | `wifi_reconnects_1h` | only for AP interfaces |
| sensor | `{entry_id}_wifi_auth_errors_1h` | `wifi_auth_errors_1h` | only for AP interfaces |
| sensor | `{entry_id}_wan_stability` | `wan_stability` | Reconnects in 24 hours; by default off without WAN |
| binary_sensor | `{entry_id}_incident_critical` | `incident_critical` | `device_class: problem` |
| switch | `{entry_id}_maintenance_mode` | `maintenance_mode` | `RestoreEntity`, `entity_category: config` |
| sensor (fleet) | `openwrt_router_fleet_net_health` | `fleet_net_health` | Anchor see F1 |
| sensor (fleet) | `openwrt_router_fleet_incidents_active` | `fleet_incidents_active` | Anchor see F1 |
| binary_sensor (fleet) | `openwrt_router_fleet_incident_critical` | `fleet_incident_critical` | Anchor see F1 |

Quantity structure: 7 per router + 3 fleet, fixed and not dependent on clients. All entities
read only from the engine (no network calls). `PARALLEL_UPDATES = 0` comes into the touched
Platforms (0 hits today).

HA event `openwrt_router_incident_event` (pattern `const.py:194`) with the fields:
- `state` (`opened`/`resolved`/`reopened`)
- `incident_id`, `type`, `severity`, `confidence`, `cause`, `cause_status`
- `scope`, `routers` (names), `entry_ids`, `device_id`
- `mac` only with Scope `client` (like `EVENT_WIFI`, `coordinator.py:1443-1488`).

There is also a logbook description in `logbook.py`. There is no persistent_notification and no additional
Repairs Issue; the existing four issues remain (F6).

### c10) New API routes (proposal, in `topology_panel.py`)

Same access check as `OpenWrtMeshSnapshotView` (`topology_panel.py:119-165`): Auth, Admin except
All users option, 410 after unload. **Writing** routes are always for admins only.

| Method | path | Purpose | Boundaries |
|---|---|---|---|
| GET | `/api/openwrt_topology/intelligence/summary` | Score/coverage per router and fleet, active incidents by severity, counter 24 h | – |
| GET | `/api/openwrt_topology/intelligence/events` | timeline; Filters `router`, `category`, `severity`, `kind`, `since`, `until`, `mac` | `limit` ≤ 500, cursor `before` |
| GET | `/api/openwrt_topology/intelligence/incidents` | List; Filters `status`, `router`, `severity` | `limit` ≤ 200 |
| GET | `/api/openwrt_topology/intelligence/incidents/{id}` | Detail with receipts and children | – |
| POST | `/api/openwrt_topology/intelligence/incidents/{id}` | `{"status": "acknowledged" \| "ignored" \| "active", "ignore_days"?}` | admin only |
| GET/POST | `/api/openwrt_topology/intelligence/settings` | Read/Change Settings (Schema Check) | POST admin only |

The snapshot gets `attributes.incidents = {critical, warning, info}` and per router node
`meta.intelligence = {fleet_score, coverage}`. So the topology for warning symbols doesn't need one
second call.

## Alternatives

| option | Advantages | Disadvantages |
|---|---|---|
| A: Expand logic per coordinator (one router). small, not a singleton | no correlation across routers; AP failure continues to generate many alarms; Duplicates per router |
| **B: Fleet engine as hass.data singleton (pattern `FleetOutageTracker`) + pure rule modules** | a correlation, a store, testable without HA, follows existing pattern | Lifecycle over multiple entries; Fleet entities need an anchor (F1) |
| C: Agent on the router (script writes events) | Events in real time, including ubus events | Installation on every router, new ACL/rights, more load; contradicts “no aggressive SSH” |
| D: Evaluation outside (Node-RED, external AI) | quickly put together | contradicts requirement 5, not testable in repo |

**Recommendation:** B. It is based directly on `fleet.py` and `log_parser.py` and does not need any new ones
Router calls. The rules remain pure functions and can therefore be tested without hardware.

## Risks and Compatibility

- HA Floor (`hacs.json`): 2026.2.0; Python 3.13 syntax. `Store` with `minor_version` and `HomeAssistantView` are available for a long time. There is no new options flow pattern and therefore no `OptionsFlowWithReload` + update listener conflict (suggestion: settings in the store).
- OpenWrt 24.x/25.x:
  - Log formats and hostapd log levels differ (A6). All new patterns are therefore optional: no hit means “no data”, not “healthy”.
  - The cover then visibly sinks.
  - DSA and swconfig ports provide different counters (A1).
  - A gateway without usteer or lldpd results in areas with lower coverage.
- Roles:
  - Dumb APs have no WAN and no DHCP range (not applicable).
  - A router with a gateway change gets its role from `_resolve_router_roles` (`topology_mesh.py:1593`) as before.
- Multiple routers/config entries:
  - The singleton is created during the first setup and is only saved and removed during the last unload.
  - Reload an entry: The previous state of this router is discarded, no false alarm (debounce).
  - Staggered polls (`__init__.py:346`) require correlation with settle time instead of in the same poll.
- `unique_id`/Registry:
  - Traps of the old patterns are excluded (c9, test).
  - Fleet entities without `entry_id` prefix hang on anchor entry. An anchor change is assumption A9 → F1.
- Load:
  - Router: no new calls.
  - HA: Store write every 300 s, file ≤ 1.5 MB.
  - Recorder: Score attributes not recorded.
- Data protection:
  - The store contains MACs and SSIDs locally at `.storage` (like the registry).
  - The diagnosis only shows counters (AK7).
  - The HA event contains a MAC only for Scope `client`.
- Migration and return route:
  - No change of the config entry version.
  - Downgrade: Older versions ignore the Store file; the new entities will `unavailable`/orphaned and can be removed in HA.
  - Back: The file `.storage/openwrt_router.intelligence` delete while HA is stopped. This is just a hint in the documentary; without release, nothing is automatically deleted.
Frontend: The bundle gets bigger. `_PANEL_VERSION` (`topology_panel.py:63`) is reset (cache-buster) for each panel change.

## Work packages

| ID | Role | Content | Files | Depends on | Effort | Definition of Done |
|---|---|---|---|---|---|---|
| P1 | HA (pure) | Model, ring buffer, counter, automatic state, serialization | `net_events.py`, `net_rules.py` (automaton), `tests/test_net_events.py`, `tests/test_net_rules_state.py` | – | M | All vending machine transitions tested; not imported from `__init__` |
| P2 | HA | Engine Singleton, Store, Coordinator Handover, Diagnostics | `net_engine.py`, `coordinator.py`, `__init__.py`, `diagnostics.py`, `const.py`, Tests | P1 | M | Restart restore and editorial tested; 0 new views (Test counts) `_call`) |
| P3 | OpenWrt + HA | Infrastructure detectors, fields retained | `api.py`, `net_rules.py`, `log_parser.py` (kernel/netifd/procd/odhcpd), tests | P2, L1/L4/L5/L6/L8 | L | detector tests per rule incl. broken/missing fields green |
| P4 | OpenWrt + HA | WLAN detectors | `log_parser.py`, `api.py` (`rate`), `net_rules.py`, Tests | P2, L3/L6/L11 (L2 optional) | L | Scenario tests Wi-Fi green; coverage drops without log data |
| P5 | HA | Correlation and suppression over the fleet | `net_rules.py`, `net_engine.py`, `fleet.py` (observer hook only), tests | P3, P4 | M | AK1, AK2, AK6 as tests green |
| P6 | HA | Score, Entities, Bus Event, Logbook, Translations, Maintenance Mode | `net_rules.py`, `sensor.py`, `binary_sensor.py`, `switch.py`, `logbook.py`, `strings.json`, `translations/*.json`, Tests | P5 | M | AK4, AK9, AK11 green; `unique_id`-Model testing green; hateful green |
| P7 | Frontend + HA | API routes, diagnostic tab, badges, settings | `topology_panel.py`, `topology_mesh.py`/`topology_diagnostic.py` (badge), `frontend/topology/src/*`, `frontend/dist/*`, `tests/test_topology_panel_access.py` | P6 | L | AK10; route access (403/410) tested; `--frontend`-Build green; visual inspection mobile phone open |
| P8 | Doku | README, CHANGELOG, TODO, Docu Page, Cleaning up `_record_events`/`useAlerts` | `README.md`, `CHANGELOG.md`, `TODO.md`, `docs/network-intelligence.md`, `coordinator.py`, `useAlerts.ts` | P7 | S | Documentary describes boundaries (not measurable), return path, thresholds |

### d Package details

**P1 – Foundation** (Effort M)
- Objective: Data types and alarm logic without HA.
- Files: `net_events.py`, `net_rules.py` (only Automat and Defaults).
- Dependencies: none.
- Acceptance:
  - `NetEvent`/`Incident` can be (de)serialized without loss.
  - The ring caps according to number and age.
  - The machine can debounce, hysteresis, cooldown, dedup, reopen and auto-resolve.
- Tests:
  - Every transition, clock jumps, capping, unknown fields when loading.
- Risk trigger: none (not wired).

**P2 – Engine and Store** (M)
- Goal: Collect and save events.
- Files: `net_engine.py`, `coordinator.py` (field `new_log_events`), `__init__.py` (listener, load/save, unload, `async_remove_entry`), `diagnostics.py`, `const.py`.
- Acceptance:
  - AK5 and AK7.
  - Broken store → empty start without exception.
  - The existing timeline runs unchanged.
- Tests:
  - Load/save with `Store` mock, capping 1.5 MB.
  - Diagnosis without MAC/IP/SSID (pattern from `tests/test_diagnostics.py`).
  - Unload/Reload multiple entries.
  - Counting of router calls unchanged (`tests/test_poll_no_ssh.py` as a model).
- Risk triggers:
  - **Diagnosis** (new data).
  - **Logic across multiple routers** (Singleton lifecycle).

**P3 – Infrastructure** (L)
- Target: System, LAN, WAN and DHCP detections.
- Files: `api.py` (`get_port_stats` keeps error counter/`carrier`, `get_services` keeps PID, `get_router_status` keeps `localtime`), `log_parser.py` (new processes), `net_rules.py`.
- Acceptance:
  - Rules from c7 for System/LAN/WAN/DHCP.
  - Counter reset does not generate an event.
  - `uptime = 0` does not produce a restart.
- Tests:
  - Parser with real, anonymized answer forms from L1/L4/L5/L6.
  - Missing fields → `unknown`.
- Risk triggers:
  - **New fields in the poll path**: only parsing, no new call.
  - **`unique_id`**: no entity in P3.
  - `DEFAULT_SERVICES` remains unchanged, otherwise new service switches will be created.

**P4 – WLAN** (L)
- Target: WLAN detections from group 2.
- Files: `log_parser.py` (Deauth/Disassoc with Reason, Assoc-Reject, SAE, Handshake-Timeout), `api.py` (`rate`), `net_rules.py`.
- Acceptance: c7 rules for WLAN; Event fields complete (2.14).
- Tests: Storm, PSK series, SAE, band change, roaming flapping, weak signal, no IP, DHCP after connect, mass disconnect.
- Risk triggers:
  - **New call in the poll path**, only if `hostapd get_status` is enabled (L2, all 5 polls, option `optional_sources.hostapd_status`, standard off).
  - **Logic across multiple routers** (roaming).

**P5 – Correlation** (M)
- Goal: one main incident instead of many.
- Files: `net_rules.py`, `net_engine.py`, `fleet.py` (Observer hook for `report_up`/`report_down`, no behavior change).
- Acceptance: AK1, AK2, AK6, decision table c4.
- Tests:
  - AP failure with 20 clients.
  - All routers gone.
  - WAN gone + DNS hypothesis.
  - Derived edge → confidence ≤ 0.6.
  - Staggered polls (Settle).
- Risk trigger: **Logic across multiple routers**.

**P6 – Score and HA surface** (M)
- Target: Entities, Event, Logbook, Maintenance Mode.
- Files: `sensor.py`, `binary_sensor.py`, `switch.py`, `logbook.py`, `strings.json`, `translations/en.json`, `translations/de.json`.
- Acceptance: AK4, AK9, AK11; Entities `has_entity_name` + `translation_key`.
- Tests:
  - Score formula including “not applicable” and `unknown`.
  - `unique_id` without old sample.
  - Event payload.
  - Maintenance mode and exceptions.
  - Fleet Anchor (A9).
- Risk triggers:
  - **`unique_id` trap** (sample test).
  - **Notifications** (deliberately no new ones).
  - **Logic across multiple routers** (fleet entities).

**P7 – Panel** (L)
- Target: Diagnostics tab and warning icons.
- Files: `topology_panel.py` (routes), snapshot badge, `TopologyView.tsx`, `AlertsView.tsx` → diagnostic views, `api.ts`, `types.ts`, `dist`.
- Acceptance: AK10; Non-admin gets 403 on POST.
- Tests:
  - Access like `tests/test_topology_panel_access.py`.
  - Filters and limits.
  - Frontend only build, no frontend tests (according to project skill).
- Risk triggers: access rights of the new routes; Size of the bundle.

**P8 – Documentation and cleanup** (S)
- Goal: user documentation and reduction of duplication.
- Content:
  - The panel rules from `useAlerts.ts` are no longer applicable, except for the “possible router/repeater” rule, which remains (`useAlerts.ts:160-194`).
  - `_record_events` is removed when the panel is moved.
  - TODO “Persistent Event History” will be closed.
- Acceptance: CHANGELOG section per release; the limits from the coverage table are in the documentation.
- Risk trigger: none.

### Division into PRs and releases (suggestion)

Every merge after `main` with a new manifest version automatically creates a public release.
That's why:

| PR | Packages | Manifesto | Release |
|---|---|---|---|
| PR-1 | P1 | unchanged (1.39.0) | none, dead code, just tests |
| PR-2 | P2 + P3 + P5 (infrastructure part) + P6 | 1.40.0 | “Network Intelligence (Beta): Infrastructure incidents, health score, restart history” |
| PR-3 | P4 + P5 (WLAN part) | 1.41.0 | “WLAN Diagnosis: Storms, Auth Errors, Mass Disconnects” |
| PR-4 | P7 | 1.42.0 | “Diagnostics tab in the panel” |
| PR-5 | P8 | 1.42.1 or without version | Documentation/cleaning up |

Before each version jump, the appropriate section must appear in the CHANGELOG (release text = section).
The current `[Unreleased]` entries (`CHANGELOG.md:5-23`) will accompany the first release.

## e) Open questions (maximum 6, each with recommendation)

- **F1 Fleet Entities: Where are they located?**
  - Options: (a) at the anchor entry (smallest `entry_id`) with `unique_id` without entry prefix · (b) only router entities, fleet value only in the panel · (c) own config entry “Network”.
  - Recommendation: **(a)**, with anchor change test (A9). If A9 does not hold: (b).
- **Q2 Where are thresholds, weights and exceptions?**
  - Options: (a) in the store, edited in the panel (admin) · (b) in the options flow of each router.
  - Recommendation: **(a)**. This is one position for the entire fleet, without config entry migration and without reload.
- **F3 ACL v9 for Conntrack percent (`nf_conntrack_max`)?**
  - Options: (a) no, just count/trend · (b) yes, with rpcd restart on each router.
  - Recommendation: **(a)** up to a real need.
- **F4 Retention and limits?**
  - Options: (a) 30 days, 3000 problem events, 500 incidents, ≤ 1.5 MB · (b) 30 days without event limit.
  - Recommendation: **(a)**.
- **F5 Optional channel utilization via `hostapd get_status` every 5 polls?**
  - Options: (a) only if L2 shows the fields, default off · (b) never.
  - Recommendation: **(a)**.
- **Q6 Additional notifications at `critical`?**
  - Options: (a) no, only HA event + entity; User builds automation/blueprint · (b) persistent_notification.
  - Recommendation: **(a)**. There are already repairs for failure/RAM/channel; this avoids double reporting and open i18n debts (`TODO.md:78-81`).

### Live checks (read only, executed by the user on the gateway and a dumb AP)

Placeholder `<ap-if>` = an AP interface from `ubus list 'hostapd.*'`, `<port>` = a LAN port. Results please
without MAC/IP/hostname enter here.

| ID | command | Clarifies |
|---|---|---|
| L0 | `ubus list 'hostapd.*'` and `ubus -v list hostapd.<ap-if>` | Interfaces and methods |
| L1 | `ubus call network.device status '{"name":"<port>"}'` | A1: `statistics.rx_errors/tx_errors/rx_dropped/tx_dropped/collisions`, `carrier`, `speed` |
| L2 | `ubus call hostapd.<ap-if> get_status` | A2: Channel utilization/airtime fields |
| L3 | `ubus call hostapd.<ap-if> get_clients` | A3: `rate`, `retries`, `airtime` per station |
| L4 | `ubus call service list '{"name":"wpad"}'`, same for `dnsmasq` and `odhcpd` | A4: `pid`, `exit_code`, `respawn` |
| L5 | `ubus call system info` | A5: `localtime` |
| L6 | `ubus call log read '{"lines":300,"stream":false}'` | A6: Process prefixes of kernel, netifd, procd, odhcpd and ntpd; Fields `source`/`priority` |
| L7 | `ubus call network.interface.wan6 status` (Gateway) | A7: `ipv6-prefix`, `ipv6-prefix-assignment` |
| L8 | `ubus call network.interface.wan status` (Gateway) | A8: `uptime`, `up` |
| L9 | `ubus call network.interface dump` (Gateway) | size of response; whether `wan6` is in it (then no extra call) |
| L10 | `ubus call iwinfo info '{"device":"<ap-if>"}'` | `noise`, `quality` for link quality |
| L11 | `ubus call uci get '{"config":"wireless"}'` | `log_level` from hostapd (determines whether deauth reasons and SAE errors are logged) |
| L12 | `ubus call system board` | `release.version` to map log formats to OpenWrt version |

## f) Validation gaps that only real hardware closes

- Real log lines for Deauth/Disassoc/SAE/Assoc-Reject below the set hostapd log level, both OpenWrt 24.10 and 25.12 (A6).
- When and how quickly error counters and `carrier` increase, for DSA and swconfig, as well as resetting the counters after a restart (A1).
- Timing of a real AP restart: Do the client disconnect lines in the gateway log come before or after the first failed poll? This sets the window in c4.
- A real cable relocation or uplink interruption with LLDP interval of 600 s.
- A WAN reconnect with the real provider (forced disconnection), IPv6 prefix change.
- NTP deviation after a router restart without internet.
- Store size and write frequency after 30 days of real operation.
- Engine HA CPU time with six routers and many clients.
- Panel display on the mobile phone (diagnosis tab), rights as non-admin.
- Possible load from `hostapd get_status`, if F5 = (a) and L2 positive: rpcd/hostapd RSS over 24 h, analogous to `scripts/_prod_24h_sample.sh`.
- Mesh backhaul (WLAN uplink) only if a router in the fleet is connected via WLAN (assumption: predominantly cable uplinks).

## Validation plan

- **Local:** `python ~/.claude/skills/project/scripts/checks.py --repo <repo> --ruff-ci` (from P7 with `--frontend`), ruff 0.17.3.
- **New tests (hardware-free, MagicMock-`hass`)** - each scenario from group 12:
  - **WiFi:**
    - Reconnect Storm with Reopen on cooldown
    - PSK series
    - SAE error
    - Handshake timeout
    -Deauth with Reason
    - Mass disconnect on AP restart (child of `system_reboot`)
    - Band changing and roaming flapping
    - weak signal with hold
    - without IP
    - DHCP NAK after Connect
  - **Infrastructure:**
    - Uptime return (and `uptime=0` without event)
    - CPU hysteresis
    - Service PID change and crash series
    - Port flap
    - Speed drop
    - Error counter with counter reset
    - WAN Reconnect series
    - WAN IP change
    - Pool 90/98%
    - IP conflict from ARP
    - Time deviation
  - **Fleet:**
    - AP offline with children
    - all offline → `lan_unreachable`
    - WAN down → DNS hypothesis suppressed
    - derived edge → confidence ≤ 0.6
    - staggered polls
    - Reload an entry without false alarms
  - **Persistence:**
    - Load/Save
    - Capping
    - broken store
    - Log gap after HA restart
    - logd restart/rotation
    - duplicate log lines
    - Retention
  - **Score:**
    - missing data → `unknown`
    - AP without WAN area
    - Maintenance mode
    - Exceptions
    - Ignore with expiry
  - **Surface:**
    - Diagnostic editorial team
    - API access (403/410, POST admin only)
    - Filter limits
    - `unique_id` sample test
    - Event payload
- **CI:** tests (Py 3.13/3.14), hateproof, hacs after PR creation.
- **Hardware (reading):** L0–L12 before P3/P4. After each release: store size, score plausible, AP restart creates an incident. Only with user approval; AP restart triggered only by itself.
- **Review:** independently by the reviewer agent per PR, with a focus on correlation and access rights.

## Decisions

- 2026-11-16 - Fleet engine as hass.data singleton (option B) - builds on `fleet.py`, enables root cause via router - suggestion, scheduler
- 2026-11-16 - No ACL change and 0 new calls in P1-P8; only keep fields of existing answers - router load, rpcd restart needs release - suggestion, scheduler
- 2026-11-16 - One bus event `openwrt_router_incident_event` with `state` instead of multiple event types - same pattern as `EVENT_OUTAGE` (`fleet.py:295-314`) - suggestion, planner
- 2026-11-16 – Module names `net_events.py`, `net_rules.py`, `net_engine.py` – short, unique names, rules without HA import – suggestion, planner
- 2026-11-16 – `DEFAULT_SERVICES` remains unchanged; the engine evaluates `service list` itself - otherwise new service switches/buttons (`switch.py:363`) - suggestion, planner
- 2026-11-16 - Latency only as "measured from HA host", once per fleet - `coordinator.py:687-700` does not measure from router - suggestion, scheduler
- 2026-11-16 - Ruff gate on `custom_components/` + `tests/test_net_*.py` (ruff 0.17.3); Old findings are follow-up work – Gate only checks what P1/P2 touch – decided, Coordinator
- 2026-11-16 – Engine clock never runs backwards; large jump back moves machine and ring buffer, forward jump stops deletion by age one step - review P1-1/P1-2 - decided, implementer
- 2026-11-16 - Store saves the entire machine (`machine`), writes once every 300 s, last unload writes immediately and waits - `async_delay_save` pushes backwards with every call; `async_on_unload` coroutines are not waited for - decided, implementers
- 2026-11-16 – `LogBatch` + `log_marks` with gap filling and `system.log_gap` – c5, restart without loss and without double lines – decided, converter
- 2026-11-16 - Jump detection via `time.monotonic()`, stop at most one step - slow polls stopped deletion permanently (P2 review M1) - decided, implementer (preferred version of the review)
- 2026-11-16 - For `load_failed` once `<store>.bak` before the first write, in the executor - otherwise the first save overwrites the history (P2 review M4) - decided, Master
- 2026-11-16 - Save events compactly, 3000 events / 1.5 MB remain - 681 → 360 B per event (P2 review K1) - decided, Master
- 2026-11-16 - Service PIDs as side channel `api.service_instances`; own engine service list without `rpcd` – `DEFAULT_SERVICES` remains, ACL deploy restarts rpcd – decided, implementer
- 2026-11-16 – `lan_uplink_down` only LLDP observed, derived variant in P5; Speed drop only on infrastructure/WAN ports – no secure derivation without fleet host IPs – decided, implementer
- 2026-11-16 – Link/interface log lines only counters, events derived from poll + log; new log categories never as a bus event - no duplicate events, bus behavior unchanged - decided, implementer
- 2026-11-16 - DNS only hypothesis without incident, ARP conflict hypothesis after 2 polls - log texts not seen live (A6), ARP can become outdated - decided, implementer (ARP part replaced by P3 review K5)
- 2026-11-16 - WAN rules only on the IPv4 gateway (default route, role in the store), `wan6` never - Dumb APs with `wan` section and `wan6 pending` generated false alarms (P3 review H1) - decided, master
- 2026-11-16 - Clock deviation over log times in UTC, learned offset, modulo only as a fallback - modulo overlooked errors by whole hours (P3 review M1) - decided, master; Summer time waiting case supplemented by the converter
- 2026-11-16 - WAN state per interface, change as info event `wan.failover` - mwan3 failover counted as reconnect and IP change (P3 review M2) - decided, master
- 2026-11-16 - DHCPDECLINE Hypothesis 0.8, confirmed only by second MAC in ARP; ARP conflict detector omitted - client statement, ARP table is per device (P3 review M3, K5) - decided, master
- 2026-11-16 - Infrastructure port only via LLDP bridge/router or fleet identity - PCs/NAS with lldpd made client ports into uplinks (P3 review M4) - decided, master
- 2026-11-16 – Own service actions ignored for 120 s or until next read; LuCI-Apply not recognizable – HA button generated restart events (P3 review M5) – decided, master; Window for slow polls added by the converter
- 2026-11-16 - Port flap rule only on infrastructure/WAN ports, client ports only meters - a restarting PC is not a network problem (P3 review M6) - decided, master
- 2026-11-16 - K1 transfer of later WAN-up lines, K2 restart via boot time, K3 hold evidence without escalation, K4 `dns.no_servers` info, K6 `send_failed` without cause (`send_from()` in `src/forward.c`) - P3 review - decided, Master
- 2026-11-16 - Handshake timeout remains `wifi.handshake_failed` with `reason=timeout` (no type `handshake_timeout`, deviation from 2.5) - Bus event remains unchanged - decided, converter (W2)
- 2026-11-16 - New WLAN log types only counter or only engine (`ENGINE_ONLY_KINDS`), never bus event - bus behavior unchanged - decided, converter (W1)
- 2026-11-16 - `wifi_rate_unstable` not built - 60 s torque values, unit not tested live - decided, converter (W12)
- 2026-11-16 – `wifi_channel_busy`/`hostapd_status` deferred – new call path, setting up to coordinator, L2 open – decided, implementer (W12)
- 2026-11-16 - Poll change (band, AP, without IP, weak clients, mass disconnect without log) only derived ≤ 0.6; usteer change observed – no measurement of the change in the poll – decided, implementer (W6–W10)
- 2026-11-16 - Keep log-based Wi-Fi incidents without a readable log, missed lines only lower coverage - no lines are not proof of calm - decided, implementer (W11)
- 2026-11-16 – ATM track entries carry the router; when opening all routers counted - auth wave over several routers only listed the last one - decided, converter (W5)
- 2026-11-16 - `weak_signal` only confirmed with handshake timeout and reconnect with measurement ≤ 1 poll after the line - "confirmed" only with suitable measurement data (P4 review M2) - decided, master (E1)
- 2026-11-16 - usteer change only observed with a matching usteer log line, otherwise derived 0.6 - Image comparison is not an observation - decided, Master (E2)
- 2026-11-16 – Reconnect only if gap ≤ 30 s, no pair when connecting on another router in between; `exclusions.macs` in all WLAN detectors - deep sleep and ping pong false alarms (P4 review M3, M4) - decided, master (E3) / translator (M4)
- 2026-11-16 - DHCPNAK only counts without ACK in 30 s, then warning - INIT-REBOOT is normal (P4 review M1) - decided, master (E4)
- 2026-11-16 - Mass Disconnect: Window 5 s, without inactivity, suppressed on restart, `AP-DISABLED` and own WLAN action (`api.wifi_actions`); Poll fallback over two polls - idle logouts and own reloads were mass events (P4 review M5, K4) - decided, master; 5 s chosen by the converter
- 2026-11-16 - Auth wave counts different MACs (5 in 600 s), without timeouts - a device with old PSK was a wave (P4 review M6) - decided, master; Threshold 5 chosen by the converter
- 2026-11-16 - Keep log-based WLAN incidents for a maximum of 3600 s, client incidents only as long as the client is listed - otherwise open without end (P4 review K3) - decided, implementer
- 2026-11-16 – Auth wave 5 different clients in 600 s, without `min_sources`; K5 (roam on APs without usteer) and K6 (random MACs) as limits - acceptance P4 - decided, master
- 2026-11-16 - Outages from `FleetOutageTracker` via observers without behavior change; `router_unreachable` warning, `lan_unreachable` critical, both remain open without data; Auth error not a failure - c4 level 1/2 from existing data (P5-1, P5-2) - decided, converter
- 2026-11-16 - Topology from LLDP (observed) and trunk cards (derived, only unique), without gateway none - no new calls, no guessing (P5-3) - decided, converter
- 2026-11-16 – Root choice: `lan_unreachable` before confirmed link before most accurate root; A child remains a child; derived link hypothesis ≤ 0.6 – AK1, AK2, AK6 (P5-4 to P5-6) – decided, implementer
- 2026-11-16 - `wifi_radio_change` from DFS lines as info event; derived `lan_uplink_down` via topology port with 24-hour memory - c4 level 4/5 without new calls (P5-7, P5-8) - decided, converter
- 2026-11-16 - Save machine compactly, 5 receipts per incident in the store - 500 incidents with 20 receipts alone needed ≈ 2.1 MB (P5-10) - decided, implementer
- 2026-11-16 - Save track entries of open incidents packed - 500 storming clients + 3000 events 1 499 794 B instead of warning without events (P6-11, AK5) - decided, master; Format from the converter
- 2026-11-16 - Bus event only for roots after Settle (90 s or interval + 30 s) and without late router, maximum 900 s stop; resolved before the Settle remains silent - root can arise before its parent (P5 transfer, P6-1, P6-2) - decided, Master (Settle) / Converter (Details)
- 2026-11-16 - Child = `parent_id` of a known incident, same for score, counter and bus - one rule instead of three (P6-4) - decided, implementer
- 2026-11-16 – Maintenance mode only marks documents without an open incident; State in Engine + Store, switch restores – open incidents resolve normally, no stragglers (P6-6, AK9) – decided, implementer
- 2026-11-16 - Fleet anchor: first claim, handover to smallest remaining `entry_id` - no moving when loading a smaller entry; A9 confirmed by registry test (P6-9) – decided, implementer
- 2026-11-16 - `PARALLEL_UPDATES` 0 for sensor/binary_sensor, 1 for switch - Quality Scale Rule: Limit actions per device (P6-10) - decided, implementer
- 2026-11-16 – Router behind it only takes over if its own fails at the same time; Restart takes it with it - an accessible router refutes the connection (E5, K1) - decided, master
- 2026-11-16 – child is released if the root is resolved for longer than window + 1 h; Reopening breaks the link; orphaned `parent_id` are deleted - otherwise the child remained a child for weeks (E6, K2) - decided, Master
- 2026-11-16 - Open `router_unreachable` of an unloaded or removed router is resolved (`router_removed`) - state unknown, may not count (E7) - decided, master
- 2026-11-16 - Radio change confirms mass disconnect only on same `phy`, window per receipt; before an outage only client/WLAN children; memorized edges never observed, 24 h; own event types never child - P5 review M1-M3, L1 - decided, implementer
- 2026-11-16 - API routes in `topology_panel.py`, logic in `net_query.py`; Write only admin; 400 for limits instead of caps, 409 for impossible status change, 503 without engine loaded - same access rules as the snapshot (P7-1, P7-2) - decided, implementer
- 2026-11-16 - `cause_level` derived from `cause_status` + `confidence` (0.7 / 0.4), recommendations static in the frontend - no new field in the store (P7-3, P7-4) - decided, implementer
- 2026-11-16 - New tab "Diagnostics" next to "Alarms" (cleaning up in P8), loading in snapshot cycle, cell phone via warning symbol + Back - no second query loop (P7-5 to P7-7) - decided, implementer
- 2026-11-16 - Settings strictly checked (lists ≤ 200 × 64 characters, MACs), maintenance per router remains at the switch - one source per state (P7-8) - decided, converter
- 2026-11-16 – P8 documentation only (README section, `docs/network-intelligence.md`, CHANGELOG `[Unreleased]` as 1.40.0, TODO); Cleaning up the code as a separate task - code is checked in parallel (P8-1 to P8-3) - decided, master
- 2026-11-16 – Open child counts as a root again after the root has been dissolved + its subsequent window; `parent_id` remains - child was otherwise invisible until 1 hour (E8, K1) - decided, Master
- 2026-11-16 - `router_removed` silent during unloading/reloading (no bus, no logbook) - unloading is not the end of a fault (E9, M3) - decided, master
- 2026-11-16 - Fleet incidents only count in fleet entities, routers only count incidents with a cause on the router - no double counting (E10, L4) - decided, master
- 2026-11-16 – WLAN area only counts with a readable log; empty client list/memory values no measurement – no score 100 with blind log (E11, L1) – decided, master
- 2026-11-16 – “late” only up to error threshold + 1 intervals, auth error never late; Fleet entities move at the start of unloading; `cause_inherited` as field; Restore only on/off; `reopened` only after `opened` – P6 review M1, M2, L2, L3, L5, L6 – decided, implementer
- 2026-11-16 - Child of a resolved root counts after the after window only with its own documents afterwards, otherwise silent until its own end - Storm without new reconnects reported "opened" with confirmed external cause (E12, P7 review finding 1) - decided, Master
- 2026-11-16 – Root resolved with `router_removed` does not start a follow-up window; Children silent until E6 (field `resolve_reason`) - reloading a failed uplink made his children loud after 4.5 min (E13, finding 2) - decided, master; Field from the converter
- 2026-11-16 - Fleet incidents lower the fleet score (penalty × confidence × weight share of the area), router scores untouched - so far have not lowered any score at all (E14, finding 4) - decided, master; Formula from the converter
- 2026-11-16 - Ignoring a reported incident fires `resolved` with `reason: ignored`; Re-activate `opened` if never reported - otherwise automations would wait forever (E15, finding 5) - decided, master
- 2026-11-16 - MAC exceptions uniform `AA:BB:…` (also when loading), 400 message with values, duration of ignored terminated incidents fixed, indentation only for `child` - P7 review findings 3, 6, 7, 8 - decided, implementer

## Test protocol

- 2026-11-16 `main@f8a2ac7` – read only, no code changed · local: – · CI: – · Hardware: not tested (L0–L12 open) · Review: –
- 2026-11-16 `feature/network-intelligence` (P1 review fixes `4e62d7b`, P2) - local: `ruff check` + `ruff format --check` (0.17.3) on `custom_components/` and `tests/test_net_*.py` green; `pytest tests/` 1884 passed (Python 3.13, HA 2026.2.3) · CI: – (no push) · Hardware: not tested · Review: P1 review implemented (P1-1, P1-2, P2-1…P2-8, cheap P3 input checks), remaining P3 points open
- 2026-11-16 `feature/network-intelligence` (P2 review fixes M1-M4, K1-K4) - local: `ruff check` + `ruff format --check` (0.17.3) on `custom_components/` and `tests/test_net_*.py` green; `pytest tests/` 1904 passed (Python 3.13, HA 2026.2.3); every M-point with a test that failed before the fix · CI: – (no push) · Hardware: not tested · Review: P2 review fully implemented
- 2026-11-16 `feature/network-intelligence` (P3) – local: `ruff check` + `ruff format --check` (0.17.3) on `custom_components/` and `tests/test_net_*.py` green; `pytest tests/` 1991 passed (Python 3.13, HA 2026.2.3); new `tests/test_net_infra.py` (parser, api fields, detectors per rule, scenarios). The call counter test generates infrastructure events with the same number of router calls · CI: – (no push) · Hardware: not checked (kernel, netifd, procd, odhcpd and dnsmasq resolver lines not seen live, A6) · Review: –
- 2026-11-16 `feature/network-intelligence` (P3 review fixes H1, M1-M6, K1-K6) - local: `ruff check` + `ruff format --check` (0.17.3) on `custom_components/` and `tests/test_net_*.py` green; `pytest tests/` 2041 passed (Python 3.13, HA 2026.2.3); new `tests/test_net_infra_review.py` (51 tests), 37 of which are against the `e851ac0` red status (each review point at least one failure test); the remaining 14 secure live forms (lldpcli forms, ap6 kernel/netifd/procd lines) and countercases. Adapted: `tests/test_net_infra.py` (LLDP neighbors with bridge, ARP test removed, DNS info, DECLINE with second MAC), `tests/test_net_engine.py` (call counter: carrier loss on `wan` as an event, on `lan1` only counted; `fetched_at`; listener with `host`/`interval`) · CI: - (no push) · Hardware: not checked (live report 2026-11-16 only used as data; DHCPDECLINE, DNS error, crash loop, mwan3 failover, default route on dumb AP not seen live) · Review: P3 review fully implemented
- 2026-11-16 `feature/network-intelligence` (P4) – local: `ruff check` + `ruff format --check` (0.17.3) on `custom_components/` and `tests/test_net_*.py` green; `pytest tests/` 2102 passed (Python 3.13, HA 2026.2.3); new `tests/test_net_wifi.py` (63 tests: parser with live and synthetic forms, bus unchanged, keep `rate`, storm 8/10 min at −78 dBm, PSK/SAE series, backhaul, auth wave via router, band/roaming flapping with and without usteer, weak clients with hold and hysteresis, without IP, DHCP after Connect, mass disconnect, single short abort, duplicate lines, missing log, old track entries). Adapted: `tests/test_net_engine.py` (call counter with live WLAN lines and `get_clients` with `rate`, same number of calls; restore test with second MAC; `LogBatch.new_lines`), `tests/test_log_parser.py` (EAPOL-4WAY-HS-COMPLETED and usteer no longer ignored) · CI: – (no push) · Hardware: not checked (SAE, MIC, PSK, Assoc-Reject, backhaul line, usteer “connected” not seen live; `rate` unit open) · Review: P4 review implemented (commit `fix(intel): address P4 review`)
- 2026-11-16 `feature/network-intelligence` (P4 review fixes M1-M6, K1-K4) - local: `ruff check` + `ruff format --check` (0.17.3) on `custom_components/` and `tests/test_net_*.py` green; `pytest tests -q` 2128 passed (Python 3.13, HA 2026.2.3); new `tests/test_net_wifi_review.py` (26 tests), 25 of which are against the status `4cc2935` red (each M at least one error case test; the 26th secures the observed usteer case); the 6 review samples no longer run against the new status (misbehavior gone). Adapted: `tests/test_net_wifi.py` (Auth wave counts MACs, roam without confirmed signal, usteer with log lines, NAK after 30 s, mass cluster in 5 s, poll fallback over two polls), `tests/test_net_engine.py` (call counter: reconnect cause hypothesis, fixture lines older than one poll) · CI: – (no push) · Hardware: not tested (`AP-DISABLED`/`INTERFACE-DISABLED`, usteer “connected to”, DHCPNAK→ACK not seen live) · Review: –
- 2026-11-16 `feature/network-intelligence` (P5) - local: `ruff check` + `ruff format --check` (0.17.3) on `custom_components/` and `tests/test_net_*.py` green; `pytest tests -q` 2170 passed (Python 3.13, HA 2026.2.3); new `tests/test_net_correlation.py` (40 tests, 41 cases): topology (LLDP, trunk cards with next router, ambiguous, without gateway, double identity, memory, cycle), every root rule with countercase (window, other router, sibling, other `phy`, client on AP in front of the port, WAN other router), confirmed cause remains, child remains child, capping 0.6 remains, engine scenarios with real `FleetOutageTracker`: AP failure with 20 clients (AK1: one root `router_unreachable`, all open incidents and events under it), all routers gone (AK2: `lan_unreachable` critical, router incidents as children, recovery), WAN away + DNS line (child) and WAN up + DNS (hypothesis without parents), derived edge ≤ 0.6 + hypothesis (AK6), staggered polls (Settle), auth error no failure, unloaded router, observer error; Fleet Hook; DFS → radio change; derived uplink port; compact format with old full format; K2 test; Store 500 open incidents + 3000 events = 1,499,732 B (worst case 500 storming clients 2,897,243 B, with warning). Adapted: `tests/test_net_rules_review.py` (type without rule now `something_new` because `router_unreachable` has a rule; new test `stay_open`). AK1 only for the correlation part: Children remain linked incidents, their HA events are only suppressed by P6 (AK11) · CI: – (no push) · Hardware: not checked (DFS lines, trunk cards with a real switch in between, failure of an AP with clients) · Review: –
- 2026-11-16 `feature/network-intelligence` (P6) - local: `ruff check` + `ruff format --check` (0.17.3) on `custom_components/` and `tests/test_net_*.py` green; `pytest tests -q` 2251 passed (Python 3.13, HA 2026.2.3); new `tests/test_net_score.py` (22 tests: indicators per area, not applicable, unknown for missing/old data, penalties based on severity and confidence, confirmed half, ignored/resolved/not child, offline, fleet weighted), `tests/test_net_p6.py` (37 tests: bus event after Settle, late router lasts until 900 s, resolved before Settle remains silent, `reopened`, confirmed/ignored, child mute, no second `opened` after reboot, timer without poll, AK1 scenario with one event, maintenance mode without stragglers and with open incident, exceptions by type/router/SSID, view, fleet anchor and handover), `tests/test_net_entities.py` (19 tests, 22 cases: Unique ID patterns, entities only read the view, translations each `translation_key`, unsaved attributes, switch with restore, A9 with real `EntityRegistry`, logbook, `PARALLEL_UPDATES`). Adapted: `tests/test_net_correlation.py` (compact round-trip compares compact to compact), `tests/test_net_engine.py` (diagnosis with score/coverage/maintenance mode) · CI: - (no push; hateproof not local) · Hardware: not tested · Review: -
- 2026-11-16 `feature/network-intelligence` (P5 review fixes E5-E7, K1, K2, M1-M4, L1, L2) - local: `ruff check` + `ruff format --check` (0.17.3) on `custom_components/` and `tests/test_net_*.py` green; `pytest tests -q` 2272 passed (Python 3.13, HA 2026.2.3); new `tests/test_net_p5_review.py` (21 tests): the 7 review samples reversed for the correct behavior (sample 6 already ran correctly), E5 with simultaneous and without its own failure, restart takes router behind it with it, release after window + 1 h, resolved child remains linked, own confirmed cause remains, orphaned when loading/capping/removing, `resolve_router`, removed router, radio change each `phy` and window per document, noted edge ages, old port does not open `lan_uplink_down` (engine), save new links, runtime < 10 ms. Against the status `4cef6a8`, 16 of the 21 new tests are red (the remaining 5 ensure unchanged behavior). Adapted: `tests/test_net_correlation.py` (memory edge `remembered`, own CPU/port incidents before the failure no children, radio change with mass disconnect event, unloaded router resolves its failure) · CI: – (no push) · Hardware: not checked · Review: P5 review implemented
- 2026-11-16 `feature/network-intelligence` (P7) – local: `ruff check` + `ruff format --check` (0.17.3) on `custom_components/` and `tests/test_net_*.py` green; `pytest tests -q` 2354 passed (Python 3.13, HA 2026.2.3); new `tests/test_net_panel_api.py` (82 tests: 403 for non-admins per GET route, release for all users, POST remains admin, 410, 503 without loaded engine, route name, overview, event filter/cursor/invalid filter, incident list with order, detail with children and chain, 404, confirm/ignore/reactivate, 409, invalid bodies, settings GET/partial POST/15 invalid cases/default values, `cause_level` mapping, snapshot warning symbols, ring capping, AK5 routes after reboot from the store). Adapted: `tests/test_panel_lifecycle.py` (six views instead of one). Frontend: `npm run build` (tsc + vite) without errors, no TS test available; Bundle 373 007 → 422 667 B. Render proof local (127.0.0.1): real engine (`ingest` → detectors → automaton) with synthetic polls from three routers, real view classes and `build_mesh_snapshot`, bundle in headless Chromium; Overview, incidents, detail, timeline, settings, topology with warning symbols, mobile width 390 px (list and detail). AK5 and AK10 checked off; AK1 open up to the P6 review fixes (K1) · CI: – (no push) · Hardware/real HA: not tested (no HA frontend, no real cell phone) · Review: –
- 2026-11-16 `feature/network-intelligence` (P6 review fixes E8-E11, K1, M1-M3, L1-L6) - local: `ruff check` + `ruff format --check` (0.17.3) on `custom_components/` and `tests/test_net_*.py` green; `pytest tests -q` 2380 passed in 47.5 s (Python 3.13, HA 2026.2.3); new `tests/test_net_p6_review.py` (26 tests): the review samples reversed (blind log does not give a score of 100, restore `unavailable`/`unknown` allows maintenance, open child counts from root resolution + 180 s, `opened` after window + settle instead of ~1 h later, router with auth error holds nothing back), End of late band, timer on `child_release_time`, silent unloading (E9), fleet incident without router counter and symbol (E10), `cause_inherited` when linking, own same-named cause remains, old store migration, `opened` before `reopened` and saved with old store fallback (L5), `withdraw_fleet` and registry move with real `EntityRegistry` (M2), order in `async_unload_entry` (mocks), timer stays at the same time (L6). Adapted: `tests/test_net_p6.py` and `tests/test_net_score.py` (full test data with one client, L1), `tests/test_net_engine.py` (`test_m1_slow_polls_*` with patched timer and dispatcher: 6.1 + 1.2 s → 3.9 + 0.5 s). AK1 checked · CI: – (no push) · Hardware/real HA: not checked (M2 without real entity platform) · Review: P6 review implemented
- 2026-11-16 `feature/network-intelligence` (P8, documentation) – changed only `README.md`, `CHANGELOG.md`, `TODO.md`, `docs/network-intelligence.md` (new) and this plan; Facts compared against the code (entity names from `translations/en.json`, unique IDs from `const.py`, event fields from `NetIntelligence._event_data`, routes/limits from `topology_panel.py`/`net_query.py`, default values from `net_rules.DEFAULT_SETTINGS`, window off `_ROOT_WINDOWS`, tab names from `DiagnoseView.tsx`); Markdown links/anchors checked. No tests necessary (no code changed) · CI: – (no push) · Hardware/real HA: not checked · AKs: none checked off again · Review: –
- 2026-11-16 `feature/network-intelligence` (P7 review fixes E12-E15, findings 1-8) - local: `ruff check` + `ruff format --check` (0.17.3) on `custom_components/` and `tests/test_net_*.py` green; `pytest tests -q` 2396 passed in 45.0 s (Python 3.13); the seven samples of the review as reverse regression tests in `tests/test_net_p7_review.py` (16 tests); Panel with `tsc && vite build` newly built (`topology-bundle.js` 422 667 → 422 676 B), `_PANEL_VERSION` `20261116-intel-p7r` · CI: – · Hardware: not tested · Review: Sample file only read
