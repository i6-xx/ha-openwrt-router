[English](2026-11-20-traffic-analytics.en.md) · [Deutsch](2026-11-20-traffic-analytics.md)

# User's order (2026-11-20), unchanged in content · implemented in 1.49.0

## Status

- **Status:** 2026-11-21 · **Phase:** A-L built (inventory, model, collection, history, anomalies, capacity, flows, collector, routes, panel tab with settings, sensors, performance and quality tests), version 1.49.0 in the branch, not yet released
- **Branch/PR:** `claude/traffic-analytics-d7ae50` · no PR yet (the master opens)
- **Completed:** all phases from the blueprint; Switches per router in the integration options, profiles `compact` (standard) and `standard` with hourly values ​​for 14 days; Collector input `traffic.collector.v1` (flows only, all or nothing, HTTPS only, own non-admin user); Settings form in tab with route `GET collector/users` (user only as `usr_…`); User documentation `docs/traffic-analytics.md`. Proof only through automatic tests without devices (backend suite on Python 3.13 and 3.14, frontend logic and rendering tests, performance tests with measured numbers in the user documentation §7)
- **Deviations:** the switch is in the options dialog, `config_flow.py` has been changed for this (blueprint §1.5 and §12.9 did not provide for this); Collector aggregates (`client_aggregate`, `interface_aggregate`) are rejected with `kind_not_supported`; Abnormalities are considered core events, not NI incidents (W1 missing); Security Center does not evaluate the information (W2 is missing)
- **Not done:** nothing checked on the real router or in a real home assistant instance (blueprint §12 risks 1, 2 and 11 open); Tab not viewed in browser, even at 360 px width; Wishes W1–W8 for other modules; conntrack replacement path in `api.get_active_connections` without upper limit (risk 3, question F2) unchanged
- **Blockers:** none
- **Next step:** Check and open PR for 1.49.0 (master); then reading check on the device (only with approval) and view of the tab at 360 px; Clarify wishes W1–W8 with the modules

Claude Code – Phase 5: Enterprise Advanced Traffic Analytics & Network Flow Intelligence
Repository: https://github.com/magicx78/ha-openwrt-router
Project: OpenWrt Enterprise Network Management
Module: Advanced Traffic Analytics, Flow Intelligence & Network Capacity Planning
Priority: P1
Target environment: Home Assistant, OpenWrt, four Cudy WR3000, Multi-AP, VLANs, numerous IoT/ESPHome devices and other network clients

## 1. Project goal
Implement professional, centralized network traffic analysis within the existing Home Assistant integration.
Functionally oriented towards UniFi Network, Aruba Central, ntopng, NetFlow analyzers and enterprise network observability systems.
The module should not only display network traffic as simple RX/TX counters, but also reliably analyze, historicize, correlate and visualize it in an understandable way.

Core functions
* Bandwidth monitoring per router
* Traffic analysis per interface and port
* Network traffic per client
* Traffic distribution by VLAN
* Top talker detection
* Historical bandwidth analysis
* Flow analysis where appropriate data sources are available
* Communication relationships between network devices
* Detect unusual traffic spikes
* Detection of long-term changes
* Traffic and bandwidth forecasts
* Capacity planning
* Correlation with network interference
* Integration with Security Intelligence
* Central visualization in the enterprise dashboard

The implementation must function locally, modularly, save data and conserve resources.
No paid cloud services and no external AI models required.

## 2. Mandatory repository inventory analysis
First, analyze the full repository.
Consider:
* CLAUDE.md and all project instructions
* OpenWrtAPI
* OpenWrtCoordinator
* RuntimeData
* Unified Router Identity
*Router Registry
* Capability detection
* Enterprise Configuration Manager
* Network intelligence
* Security intelligence
* Active Network Diagnostics
* WiFi RF intelligence
* Client stability intelligence
* Incident Correlation Engine
* Existing interface and traffic sensors
* Topology panel
* Existing historical data
* Existing APIs and tests

Check which traffic metrics are already available.
Use existing data collectors, identities, events and persistence mechanisms.
No need to develop a second router registry, no parallel client database and no unnecessary additional SSH processes.
Missing upstream enterprise modules must be treated as optional dependencies if this is possible with the existing architecture.

## 3. Traffic Data Collection Layer
Develop or expand central data collection for network traffic.
Check the following OpenWrt data sources:
* ubus
* netifd
* `/sys/class/net/*/statistics`
* `/proc/net/dev`
* rtnetlink / interface statistics
* nftables counters
* conntrack
* hostapd and WiFi station statistics
* Bridge/Switch port statistics
* Optional NetFlow/IPFIX
* Optionally supported eBPF mechanisms

Capture where available:
* Router ID
* Interface ID
* Port ID
* VLAN ID
* Client ID
* Timestamp
* RX bytes
* TX bytes
* RX/TX packages
* RX/TX drops
* RX/TX errors
* Link speed
* Data source
* Measuring interval
* Data quality

Counter processing
Calculate data rates from actual counter deltas.
Consider:
* Counter reset
* Counter overflow
* Router restart
* Interface restart
* Missing measurement points
* Time deviations
* Different polling intervals
* Changed interface mappings

Do not create negative or unrealistic data rates due to invalid counter deltas.
Use monotonic timing for intervals where technically possible.

## 4. Traffic Accounting & Data Accuracy
This is a particularly important component.
Develop a comprehensible traffic accounting model.
Make a clear distinction:
1. Interface traffic
2. Port traffic
3. WiFi station traffic
4. Client-attributed traffic
5. VLAN attributed traffic
6. Flow-based traffic
7. WAN traffic

These measuring ranges must not be added together in an uncontrolled manner.

Avoiding incorrect traffic data
Consider:
* NATURAL
* Hardware flow offloading
* Software flow offloading
* Bridge traffic
* Multiple observed packets
* Inter-VLAN routing
* WiFi roaming
* Different measuring points
* Uncaptured local traffic
* Incomplete client mapping

A client value cannot be described as full Internet consumption when only WLAN station counters are available.
Mark the measurement cover transparently.
Define clear semantics for RX/TX from the perspective of the respective measurement point.
Implement plausibility checks and document limits of measurement accuracy.

## 5. Client Traffic Intelligence
Implement historical traffic overview per network device.
As far as the data allows:
* Current download rate
* Current upload rate
* Amount of data received
* Amount of data sent
* Traffic within the last hour
* Traffic within 24 hours
* Traffic within 7 days
* Traffic within 30 days
* Average data rate
* Maximum observed data rate
* Current router or AP
* Associated VLAN
* Network activity over time

Use the existing client registry.
Consider mobile devices, changing IP addresses, MAC randomization, and Wi-Fi roaming.
A changing IP must not automatically lead to a new client identity.
Do not automatically merge devices if their identity is unclear.

Client detail view
Add historical traffic graphics and associated measurement information.

## 6. Top Talkers & Heavy Hitters
Implement centralized top talker analysis.
Investigate:
* Devices with highest observed traffic
* Clients with the highest current bandwidth
* Conspicuous upload consumers
* Conspicuous download consumers
* Interfaces with the highest utilization
* High traffic VLANs
* Recurring traffic spikes

Supported different time periods:
* 5 minutes
* 1 hour
* 24 hours
* 7 days
* 30 days

Show the number of observed bytes and the respective measurement range.
Prevent a client detected across multiple access points from being counted twice due to overlapping observations.
If the data is incompletely recorded, the evaluation must be expressly marked as partial.

## 7. VLAN Traffic Analytics
Create a traffic overview for each VLAN.
Analyze:
* Observed datasets
* Current bandwidth
* Historical utilization
* Number of active clients
* Top talker within the VLAN
* Inter-VLAN traffic, if measurable
* WAN-related VLAN traffic, if reliably attributable
* Noticeable changes

Distinguish configured VLAN membership from actual measured VLAN traffic association.
Use existing topology and configuration data.
No mathematically invented VLAN totals.

## 8. Network Flow Intelligence
Implement optional flow analysis.
Check suitable data sources:
* conntrack
* nftables
* NetFlow
*IPFIX
* External Flow Collector
* Optionally supported eBPF technologies

If the data source is available, collect:
* Source address
* Destination address
* Source port
* Destination port
* Transport log
* Start and end, as far as known
* Bytes and packets transferred, as far as measurable
* Associated router
* Associated client
* Associated VLAN
* Flow direction
* Measurement or export source

Special requirements
Conntrack snapshots are not a complete flow history.
Hardware offloading can affect measurability.
NAT can change source and destination mappings.
Connections that are not visible must not be interpreted as not existing.
Differences:
* Observed Flow
* Aggregated connection
* Estimated traffic category
* Unknown assignment

Implement clear data quality labels.

Data protection
Store flow metadata only to the extent necessary.
Supports configurable retention and optionally anonymized long-term statistics.
No automatic storage of complete package data.

## 9. Application & Protocol Visibility
Implement careful network traffic classification.
Use available metadata like:
* Protocol
* Ports
* Connection direction
* DNS mappings where permitted and available
* Optional external classification data

Distinguish, for example:
* DNS
* NTP
* HTTP/HTTPS
* MQTT
* SSH
* RTSP
* Other known protocols
*Unknown

Important:
A port number does not prove which application is generating the traffic.
TLS encrypted traffic must not be attributed to a specific application without an appropriate basis.
Label heuristic classifications and their accuracy.
No TLS decryption or deep packet inspection as a requirement.

## 10. Traffic Anomaly Detection
Expand the existing anomaly detection engine.
Recognize, among other things:
* Unusual upload spikes
* Unusual download spikes
* Greatly increased connection rates
* Sustained high utilization
* Sudden drops in traffic
* Changed communication patterns
* Conspicuous nocturnal activity
* Unusually high inter-VLAN communication
* Repeated short-term bursts
* Unusual amounts of data from individual IoT devices

Use historical baselines and statistical methods.
Consider device types and regular behavior patterns.
A camera stream should not automatically be viewed as suspiciously high traffic.
Software updates, backups and regular synchronizations must be taken into account in the evaluation.
Do not create uncontrolled floods of alarms.

## 11. Network Capacity Planning
Implement long-term utilization analysis.
Investigate:
* Average interface load
* Peak load
* 95th percentile of the measured data rate
* Historical utilization development
* Recurring shortages
* Approaching physical link capacities
* Possible uplink bottlenecks
* VLAN-related load development
* Capacity trends

Consider actual link speed and duplex information where available.
Develop cautious trend forecasts based on sufficiently long measurement series.
Forecasts must be marked as estimates.
If the data base is too small, no reliable prediction can be made.

## 12. Traffic Quality & Congestion Intelligence
Combine traffic metrics with Active Network Diagnostics and WiFi RF Intelligence.
Recognize possible connections between:
* High interface utilization
* Increased packet loss
* Increasing latency
* High WiFi airtime
* Increased retransmissions
* WAN bottlenecks
* Interface drops
* Connection failures

Example:
WARNING: Possible WAN uplink bottleneck
Router: Cudy-01
Observation:
* WAN utilization consistently high
* At the same time increased latency
* Recurring packet losses

Rating:
Possible capacity bottleneck or queuing issue.
Recommendation:
Check WAN capacity, SQM configuration and additional measurement points.
Do not claim a confirmed bottleneck due to high bandwidth usage alone.

## 13. Integration with Security Intelligence
Connect traffic analytics to the existing security engine.
Enable the use of the following indicators:
* Conspicuous outgoing connections
* Unusual amounts of traffic
* New communication goals
* Changed log distribution
* Unusual inter-VLAN communication
* Suspicious connection rates

Security incidents should be able to reference the corresponding traffic measurements as technical evidence.
Do not develop a second anomaly or incident engine.
Traffic anomalies are not automatically security attacks.

## 14. Historical Traffic Intelligence
Implement efficient historization.
Periods:
* 1 hour
* 24 hours
* 7 days
* 30 days
* Optional 90 days

Use appropriate temporal aggregation.
Save:
* Time window
* Measuring point
* Bytes received
* Bytes sent
* Average data rate
* Peak values
* Measurement coverage
* Data source

Implement:
* Limited raw data storage
* Compression of older measured values
* Data retention
* Efficient queries
* Protection against unlimited storage growth
* Restore after HA restart
* Robust handling of measurement gaps

Use existing persistence mechanisms or technically justify supplementary storage.

## 15. Enterprise Traffic Analytics Dashboard
Expand the existing dashboard with:
Enterprise → Traffic Analytics

Network Traffic Overview
Show:
* Total traffic observed
* Current WAN throughput
* Top talker
* Active traffic anomalies
* Utilization of important interfaces
* Traffic by VLAN
* Available flow data sources
* Monitoring coverage

Traffic timeline
Interactive graphics for:
*RX/TX
* Download/Upload
* Periods
*Routers
* Interfaces
* VLANs
* Clients

Top talkers
Sortable table with:
* Device
* Router/AP
* VLAN
* Bytes received
* Bytes sent
* Current bandwidth
* Traffic share, if mathematically sensible
* Recent activity

Flow Explorer
If appropriate flow data exists:
*Source
* Target
* Protocol
* Port
* Bytes
* Period
* Associated client
* Associated VLAN

With filters and limited result set.

Capacity Overview
Show:
* Interface utilization
* Average utilization
* Peak load
* 95th percentile
* Possible bottlenecks
* Long-term trends

Traffic Recommendations
Present recommendations with metrics, confidence, and possible causes.
No automatically generated recommendations without reliable data.

## 16. Topology integration
Use the existing physical network topology.
Optionally expand it with:
* Current port data rates
* Uplink utilization
* Interface error
* Traffic between known components, as far as measurable
* Load alerts
* Historical traffic information

Physical connections and logical flow relationships must be represented separately.
No invented links between devices.
A communication relationship is not automatically a physical connection.

## 17. Home Assistant Entities
Implement selected sensors.
Examples:
* Network WAN download rate
* Network WAN upload rate
* Network WAN Traffic Total
* Network Peak Bandwidth
* Network Active Traffic Anomalies
* Network monitoring coverage
* Router Interface Utilization
* Router Interface RX Errors
* Router Interface TX Errors

Use existing device and entity registrations.
Prevent uncontrolled entity creation for dynamic flows and short-term clients.
Client-specific sensors should be optionally activated.
Pay attention to correct home assistant units, device classes and state classes.

## 18. Performance and resource management
The four Cudy WR3000 must not be overloaded.
Mandatory requirements:
* No aggressive SSH queries
* No unlimited conntrack dumps
* Not complete packet recording
* No uncontrolled flow exports
* Limited parallel queries
* Adaptive polling intervals
* Result caching
* Asynchronous processing
* Limited data queues
* Back pressure
* Storage limits
* CPU-friendly aggregation
* Clean shutdown behavior

Heavy flow analyzes should optionally be able to be outsourced to an external collector.
The normal Home Assistant integration must remain operational without additional services.

## 19. Optional external collector architecture
Prepare a modular interface for external traffic collector.
Possible later integrations:
* NetFlow/IPFIX Collector
* ntopng
* External flow aggregation
* Supported eBPF collector
* Proxmox based analytics service

Do not install additional services automatically.
Define a versioned, documented interface so that external measurement systems can provide normalized traffic data.
Consider authentication, secure transmission, data limits, and schema versioning.

## 20. Security and privacy
Traffic data may contain sensitive usage information.
Implement:
* Authenticated dashboard and API accesses
* Authorization check
* Limited storage of flow metadata
* No secrets in logs
* No storage of package payloads
* Optional anonymization
* Configurable retention
* Secure export functions
* Protection against path traversal
* Validation of external collector data
* Protection against oversized payloads
* Secure processing of IP/MAC addresses
* No external uploads without approval

Writing changes to firewall, SQM, VLAN or routing are not part of this phase.

## 21. Automated testing
Implement tests for:
1. Interface RX/TX acquisition
2. Calculation of data rates
3. Counter reset
4. Counter overflow
5. Router restart
6. Interface restart
7. Measurement gaps
8. Incorrect or missing timestamps
9. NAT related mappings
10. Hardware offloading
11. Avoiding double traffic counting
12. Client Traffic Attribution
13. Wi-Fi roaming
14. VLAN traffic mapping
15. Top Talker Ranking
16. Missing flow data
17. conntrack snapshot evaluation
18. Traffic anomaly detection
19. Normal traffic spikes
20. Traffic Baselines
21. Interface capacity assessment
22. 95th percentile calculation
23. Historical data aggregation
24. Data Retention
25. High client counts
26. High event load
27. Back pressure
28. Dashboard Data Contracts
29. Home Assistant Entities
30. Security intelligence correlation
31. Network diagnostic correlation
32. Data protection and access protection
33. Regressions of existing functions

All tests must be executable without real routers.

## 22. Implementation phases
Work independently in the following order:
Phase A: Repository Analysis and Data Source Capability Matrix
Phase B: Traffic Data Collection and Counter Processing
Phase C: Traffic accounting and data quality model
Phase D: Client and VLAN Traffic Intelligence
Phase E: Top Talkers and Flow Intelligence
Phase F: Traffic Anomaly Detection
Phase G: Network Capacity Planning
Phase H: Security and Diagnostics Correlation
Phase I: Historical Traffic Analytics
Phase J: Enterprise Traffic Dashboard and Topology Integration
Phase K: Home Assistant entities and optional Collector interface
Phase L: Performance testing, documentation and quality assurance

Run relevant tests after each phase and fix regressions before the next step.

## 23. Acceptance criteria
The implementation is considered successful if:
1. Network traffic is reliably recorded per router and interface.
2. Data rates are calculated mathematically correctly from counter deltas.
3. Client and VLAN traffic is only allocated if there is sufficient data.
4. Top talkers can be identified in a comprehensible way.
5. Flow data is optional and interpreted correctly.
6. Detect traffic anomalies based on historical baselines.
7. Network bottlenecks can be identified using several indicators.
8. Historical traffic graphs are available.
9. The dashboard transparently displays the measurement coverage.
10. The existing topology is expanded sensibly.
11. Security Intelligence and Active Network Diagnostics can use the same metrics.
12. No duplicate traffic count is reported as total consumption.
13. Home Assistant and OpenWrt are not burdened unnecessarily.
14. Existing functions are retained.
15. All relevant tests are successful.

## 24. Conclusion and documentation
Update:
* README
* CHANGELOG
* Developer documentation
* Traffic data model
* Collector interfaces
* Capability matrix
* Data protection documentation
* Required OpenWrt permissions
* Performance and scaling limits

Explicitly document the difference between:
* Interface traffic
* Client traffic
* VLAN traffic
* Flow traffic
* WAN traffic

Create a final overview of all changed files, implemented features, successful tests, and known limitations.
Start now with the full repository analysis and then implement phase 5 ready for production.
No pure concept work, no mock data in the productive interface, no unnecessary architecture rewrites and no uncontrolled router queries.
Consistently use the existing Enterprise Core architecture and integrate all new functions into the existing dashboard.
Do not make any write changes on production routers without explicit approval.

---

# User technical recommendation (second part of the message)

I would build the implementation in two performance levels:

Level A: Native OpenWrt Traffic Analytics
Runs directly via the existing integration. Uses interface counters, WLAN station statistics, nftables and available conntrack metrics. No additional hardware required.

Level B: Advanced Flow Analytics on Proxmox
Optional collector in its own LXC or VM. ntopng, NetFlow/IPFIX and more extensive historical analyzes could later run here without burdening the four Cudy WR3000 or Home Assistant with the processing.

Most importantly, hardware offloading can prevent individual traffic data sources from seeing all traffic. Therefore, Claude Code should implement explicit measurement coverage instead of presenting incomplete data as full device consumption.

This is followed by phase 6: Network Time Machine. We use this to reconstruct historical network states, configuration changes, client connections and disruption histories on a common timeline.
