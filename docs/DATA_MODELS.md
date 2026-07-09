# Data Models

Core entities the Desktop Runtime persists/tracks. These are conceptual schemas (storage engine — SQLite vs. embedded KV — is an implementation choice for the Beta phase, not fixed here).

## Device

A paired phone.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `name` | string | user-editable label |
| `publicKey` | bytes | from pairing ECDH exchange |
| `lastSeen` | timestamp | |
| `trusted` | bool | revocable by the user |

## PairingRecord

| Field | Type | Notes |
|---|---|---|
| `deviceId` | uuid | → Device |
| `sessionKeyFingerprint` | string | for trust-on-first-use verification on reconnect |
| `pairedAt` | timestamp | |

## Companion

An installed Companion instance (manifest + local install state).

| Field | Type | Notes |
|---|---|---|
| `id` | string | from `manifest.json` |
| `version` | semver | |
| `requiresRuntime` | semver range | checked against running runtime version |
| `verificationStatus` | enum | `unsigned` \| `signed` \| `verified-publisher` |
| `capabilities` | Capability[] | required/optional, from `capabilities.json` |
| `triggers` | Trigger[] | from `triggers.json` |
| `lifecycleState` | enum | see LifecycleState below |
| `installedAt` | timestamp | |

## PermissionGrant

| Field | Type | Notes |
|---|---|---|
| `companionId` | string | → Companion |
| `permissionId` | string | e.g. `shell.execute` |
| `granted` | bool | user decision, revocable at runtime |
| `grantedAt` | timestamp | |

## Capability

Not per-Companion — a runtime-wide detected-fact table, queried by id.

| Field | Type | Notes |
|---|---|---|
| `type` | enum | `desktop` \| `mobile` |
| `id` | string | e.g. `obs`, `flashlight` |
| `available` | bool | live-updated by detector plugins |
| `detectorPluginId` | string | which plugin reports this |

## Signature / PublisherIdentity

| Field | Type | Notes |
|---|---|---|
| `checksum` | string | SHA-256 of packed Companion |
| `signature` | bytes | over `checksum` |
| `publisherIdentity` | string | key id the signature verifies against |
| `verificationStatus` | enum | derived, not stored independently |

## Setting

| Field | Type | Notes |
|---|---|---|
| `companionId` | string | → Companion |
| `key` | string | from `settings.schema.json` |
| `value` | any | user-configured |

## ActiveAppContext

Current App Detector output — ephemeral, not persisted beyond the running session.

| Field | Type | Notes |
|---|---|---|
| `processName` | string | |
| `windowTitle` | string | |
| `windowClass` | string | |
| `url` | string? | present only if the browser-extension bridge is installed |
| `matchedTriggers` | Trigger[] | which installed Companions' triggers matched this context |

## LifecycleState

Enum matching [ARCHITECTURE.md §11](ARCHITECTURE.md#11-companion-lifecycle): `installed`, `enabled`, `loaded`, `active`, `suspended`, `deactivated`, `unloaded`. (`updating`/`removing` are transient, not stored.)

## CompanionSession

One active Activate→Deactivate span, scoping State Engine versioning.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `companionId` | string | |
| `deviceId` | uuid | which phone this session is rendering to |
| `stateVersion` | int | current State Engine version for this session |
| `startedAt` | timestamp | |

## StateEngine Version / History Record

| Field | Type | Notes |
|---|---|---|
| `sessionId` | uuid | → CompanionSession |
| `version` | int | monotonic |
| `patch` | JSON Patch | the diff applied to reach this version |
| `snapshotRef` | optional | periodic full snapshots to bound replay cost |
| `createdAt` | timestamp | |
