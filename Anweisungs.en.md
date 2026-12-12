[English](Anweisungs.en.md) · [Deutsch](Anweisungs.md)

# instruction.md

## Target

This guidance defines a **meaningful testing and analysis process** for a Home Assistant integration distributed via **HACS**. The aim is not to produce as many green ticks as possible, but rather to find errors, side effects, regressions and unclear conditions early on and fix them reproducibly.

---

## What a good test has to do here

A test is only valuable if it verifies at least one of the following:

1. **Functionality**: The feature works as expected.
2. **Error behavior**: Timeouts, auth errors, empty responses, broken payloads and offline states do not break the integration apart chaotically.
3. **Regression Protection**: A problem that has already been solved does not come back silently.
4. **Home Assistant Compliance**: Setup, Config Flow, Entity Lifecycle, Coordinator Updates, Unique IDs, Device Registry and Unload/Reload follow HA patterns.
5. **HACS/Release Readiness**: Structure, metadata, versioning and installability are consistent.

---

## Test strategy in four stages

### 1. Static tests

These checks run **with every commit**:

* `ruff check .`
* `ruff format --check .`
* `python -m compileall custom_components`
* `pytest -q`

Additionally useful:

* Check for dead imports and unused variables
* Check whether `manifest.json`, `hacs.json`, `README.md`, `CHANGELOG.md` and `version` are consistent
* Check whether new entities have a stable `unique_id`

**Goal:** Immediately stop syntax errors, API abuse, style breaks, and obvious regressions.

---

### 2. Unit testing with targeted mocks

Unit tests are intended to check the integration logic **without a real device**. It's not the network, but your code that's on trial.

#### At least cover

* Successful `async_setup_entry`
* Incorrect `async_setup_entry`
  * Login fails
  * Device not reachable
  * Unexpected API response
* `async_unload_entry`
* `async_reload_entry`
* Config Flow
  * valid access data
  * invalid login details
  * Timeout
  * Double setup / already configured instance
* Options Flow
* Coordinator refresh
  * successful update
  * some missing fields
  * complete failure
* Entity creation
  * correct number
  * real names
  * correct `unique_id`
  * correct `device_info`
  * correct `available` logic
* Sensor values at zero, `None`, `unknown`, empty list, missing key
* Bandwidth/traffic sensors
  * Interface available
  * Interface missing
  * Interface returns empty values
  * WAN down / logically not present
* Regression cases from real bugs as your own tests

#### Rule

For **every bug that is fixed**, a failing test is first written or added. Only then will the fix come. Otherwise it's just hope in nice packaging.

---

### 3. Integration-related tests with Home Assistant test environment

Here the integration is tested within the HA test environment, i.e. closer to reality.

#### Cover

* Platforms load correctly
* Entities end up cleanly in the HA state machine
* Device Registry and Entity Registry are stable
* Restarting the integration produces **no duplicates**
* Removing and re-adding works cleanly
* Diagnostic data and logs can be used, but do not contain any secrets
* Errors result in meaningful log messages, not traceback spam

#### Particularly important

* Test that old states are not meaninglessly overwritten in the event of an API failure
* Test that `available` switches correctly between online/offline
* Test that missing optional router fields do not disassemble the entire integration

---

### 4. Manual end-to-end checking before release

Before each release, check against a real or reproducibly simulated target system.

#### Checklist

* Fresh installation via HACS
* Restart Home Assistant
* Add integration via UI
* Test access data
* All expected entities appear
* Values plausibly change with traffic / connection change / reconnect
* Reload from HA works
* Remove + Re-Add works
* Logs stay clean
* HACS shows correct version
* Release notes match the version actually delivered

---

## Mandatory test cases for bug-prone areas

### A. Network and Router Answers

* Router offline
* Router responds slowly
* Router delivers HTTP 200 with broken JSON
* Router returns JSON without expected keys
* Router returns values as a string instead of a number
* Router returns negative or unrealistic meter readings
* Interface is not available
* Interface is present, but `down`
* WAN without logical name
* IPv6 interface available separately

### B. Entity stability

* `unique_id` does not change between releases
* Renaming Friendly Names does not destroy any registry mapping
* New sensors complement existing devices cleanly
*Removed sensors do not leave ghost states

### C. Lifecycle

* multiple setup of the same config entry
* Reload after options change
* Unload if the coordinator is temporarily broken
* HA restart with Config Entry already present

### D. Error images from practice

* WAN down produces `unknown` instead of crash
* Interface counters are missing and sensor is still created
* UCI/ubus data format differs depending on router model
* Memory/disk values come as `0.0` even though field is missing

---

## Test data: build like this

Create fixed fixtures for at least these router states:

1. **Healthy Router** — everything available, WAN online, WLAN active
2. **WAN Down** — no logical WAN name, status `disconnected`, IPv6 optional
3. **Minimal Router** — reduced API response, optional fields missing
4. **Broken Payload** — wrong types, missing keys, empty lists
5. **High-Traffic Router** — large counter values, fast updates

These fixtures belong in the repo in a versioned manner so that errors remain reproducible.

---

## Definition of a good fix

A fix is only ready when all five points are met:

1. Cause understood and documented
2. Misbehavior reproduced with test
3. Fix minimally and specifically implemented
4. Regression test green
5. No side effect in Setup, Entities or Coordinator

### Mini-schema for bug fixes

```
Bug beobachten
→ Ursache eingrenzen
→ fehlschlagenden Test schreiben
→ Fix implementieren
→ gesamten Testlauf ausführen
→ Release Notes + progress.md aktualisieren
```

---

## Recommended project structure for testing

```
tests/
  conftest.py
  test_init.py
  test_config_flow.py
  test_options_flow.py
  test_coordinator.py
  test_sensor.py
  test_device_tracker.py
  test_diagnostics.py
  test_regressions.py
  fixtures/
    router_healthy.json
    router_wan_down.json
    router_minimal.json
    router_broken.json
    router_high_traffic.json
```

---

## Concrete quality rules for integration

### Logging

* No access data in the log
* No endless warnings for expected conditions
* A real error gets a clear message with context
* Debug logs are allowed to provide diagnostics, but not flood them

### Sensors

* Missing raw data results in `unknown` or `unavailable`, not exceptions
* Counter values must be robust against `None`, string and missing keys
* Sensors for optional interfaces may be created if sensible, but without hard assumptions

### Coordinator

* Catch API errors cleanly
* Do not blindly overwrite previous valid data with garbage
* Don't select update intervals unnecessarily aggressively
