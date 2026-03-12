$b = Get-CimInstance Win32_Battery | Select-Object -First 1
if ($b) {
  @{
    status = [int]$b.BatteryStatus
    percent = [int]$b.EstimatedChargeRemaining
    runtime = [long]$b.EstimatedRunTime
    designCapacity = [long]$b.DesignCapacity
    fullChargeCapacity = [long]$b.FullChargeCapacity
  } | ConvertTo-Json -Compress
}
