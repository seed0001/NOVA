# Battery daemon — outline

**Purpose:** Background daemon that monitors battery and power, uses real equations, and sends notifications. Nova's Tamagotchi energy monitor.

## What it monitors

- **Battery percentage** — `EstimatedChargeRemaining` (0–100)
- **Power state** — AC vs battery (`BatteryStatus`: 1 = discharging, 2 = AC, etc.)
- **Estimated time remaining** — `EstimatedRunTime` (minutes, or 71582788 when on AC / unknown)
- **Discharge rate** — if available from WMI or powercfg (Watts)
- **Charge rate** — when plugged in and charging
- **Cycle count / health** — if exposed by OS (Windows: limited; `powercfg /batteryreport` has design capacity vs full charge)

## Hard-coded facts (equations & constants)

### Battery basics
- **Power (Watts)** = Voltage × Current (P = V × I)
- **Energy (Wh)** = Power × Time (E = P × t)
- **Time remaining (h)** = (Remaining energy in Wh) / (Discharge rate in W)
- **Design capacity** — Dell Latitude 5300 2-in-1: typically 52–68 Wh (varies by config). Assume **56 Wh** as a sane default unless we read from `powercfg /batteryreport`.
- **Voltage** — Li-ion laptop packs ~11.1 V (3S) or 14.8 V (4S). Use **11.4 V** nominal for calculations when needed.

### Thresholds (configurable)
- **Low** — 20%
- **Critical** — 10%
- **Hungry** — 15% (Nova speaks up: "Getting hungry, might need shore power soon")
- **Shore power needed** — 5% or when user asks for heavy task on battery

### Windows WMI (Win32_Battery)
- `EstimatedChargeRemaining` — %
- `EstimatedRunTime` — minutes (0xFFFFFFFF or 71582788 = unknown/unlimited on AC)
- `BatteryStatus` — 1=discharging, 2=AC/charging, 3=fully charged, 4=low, 5=critical, 6=charging, etc.
- `DesignCapacity` / `FullChargeCapacity` — in mWh or similar (check units); used for health: FullChargeCapacity / DesignCapacity = health %.

### Discharge rate estimation (when not directly available)
- If we have `DesignCapacity` (Wh) and `EstimatedRunTime` (min):  
  `DischargeRate (W) ≈ (DesignCapacity × (EstimatedChargeRemaining/100)) / (EstimatedRunTime/60)`  
  when discharging.
- If we only have % and runtime:  
  `RemainingWh ≈ DesignCapacity × (Remaining%/100)`  
  `DischargeRate ≈ RemainingWh / (RuntimeMinutes/60)`

## Daemon behavior

1. **Poll interval** — Every 60 seconds when on battery; every 5 minutes when on AC (conserve).
2. **Single instance** — Lock file (e.g. `battery-daemon/.lock`) like discord/curiosity.
3. **Notifications** — Windows toast (`powershell` + `BurntToast` or `node-notifier`) or fallback: write to `battery/status.txt` + optional `speak_reply.py` for voice.
4. **Events to notify:**
   - Switched to battery (unplugged) — "On battery. Conserving."
   - Switched to AC — "Shore power. Full capacity."
   - Low (≤20%) — "Battery low, 20 percent."
   - Hungry (≤15%) — "Getting hungry. Might need shore power soon."
   - Critical (≤10%) — "Critical. Plug in soon."
   - Rapid discharge warning — if rate spikes (optional, needs history).

## Output / state files

- `battery/status.json` — current snapshot: `{ percent, status, runtimeMin, dischargeRateW, lastUpdate }`
- `battery/last-notify.json` — last notification sent per event type (to avoid spam)
- `battery/history.jsonl` — optional: append readings for analysis

## Dependencies

- Node.js (same as rest of project)
- Windows: `Get-CimInstance Win32_Battery` or `wmic` — we call from Node via `child_process` and parse, or use `node` + `edge-ps` / similar. Simplest: spawn `powershell` with a small script, parse JSON/CSV.
- Notifications: `node-notifier` (cross-platform) or Windows-only `node-windows` toast, or write to file + let Nova speak.

## File structure

```
battery-daemon.js
battery/
  status.json
  last-notify.json
  history.jsonl  (optional)
.lock
```

## npm script

```json
"battery": "node battery-daemon.js"
```

## Startup

- User runs `npm run battery` (or we add to a "start all Nova services" script).
- Could optionally register as Windows startup task (Task Scheduler) so it runs on boot — separate step.

---

*Outline only. Ready to implement when you say go.*
