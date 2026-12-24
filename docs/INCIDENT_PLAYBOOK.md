# StreamSphere Incident Playbook (Assessment 15)

| Scenario | Flag Key | Symptom | Mitigation & Recovery |
|---|---|---|---|
| **Failed Transcoding** | `failed_transcoding` | New jobs fail with 35% progress | Disable flag, inspect job error message, click **Retry Safe** (idempotency prevents duplicates). |
| **Playback Interruption** | `playback_interruption` | Heartbeat returns `503 PLAYBACK_INTERRUPTED` | Clear flag, verify CDN edge health, client automatically re-authorizes session. |
| **Entitlement Mismatch** | `entitlement_mismatch` | Unexpected access warning | Verify `subscriptions.status` and `current_period_end`, run support override if needed. |
| **High CDN/API Latency** | `high_api_latency` | +450ms response time across endpoints | Clear flag, check `/metrics` and Redis cache hit ratio, scale worker replicas. |
| **Media Storage Outage** | `storage_outage` | Uploads return `503 STORAGE_OUTAGE` | Clear flag, verify object storage mount and permissions, replay queued uploads safely. |
