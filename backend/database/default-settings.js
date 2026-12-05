// ============================================================
// LabCare - Default system settings
// These are CONFIGURATION values only (fault thresholds etc.),
// NOT monitoring data. The agent scans once per boot, so there
// are no "interval" or "offline timeout" settings any more.
// ============================================================
module.exports = [
  { key: 'cpu_warning_threshold',   value: '75',      category: 'THRESHOLD' },
  { key: 'cpu_critical_threshold',  value: '90',      category: 'THRESHOLD' },
  { key: 'ram_warning_threshold',   value: '75',      category: 'THRESHOLD' },
  { key: 'ram_critical_threshold',  value: '90',      category: 'THRESHOLD' },
  { key: 'disk_warning_threshold',  value: '80',      category: 'THRESHOLD' },
  { key: 'disk_critical_threshold', value: '90',      category: 'THRESHOLD' },
  { key: 'latest_agent_version',    value: '1.0.0',   category: 'AGENT' },
  { key: 'auto_backup_enabled',     value: 'false',   category: 'BACKUP' }
];
