# End-to-End Encryption (E2EE) Architecture Design — REALTIME

> **Important Notice:** REALTIME currently encrypts data in transit (HTTPS/WSS) and at rest (managed PostgreSQL encryption). E2EE is **NOT** yet active in production and must not be advertised until an audited implementation is completed and reviewed.

## 1. Protocol Selection
- **Direct (1:1) Chats:** Signal Protocol (**X3DH** key agreement + **Double Ratchet** forward-secret messaging) using an audited library (`@signalapp/libsignal-client` or audited WebCrypto/Rust WASM bindings). Never invent custom cryptography.
- **Group Chats:** Sender Keys or **MLS (Messaging Layer Security, RFC 9420)** for scalable multi-device group key rotation.

## 2. Key Lifecycle & Multi-Device Sync
1. **Device Identity Keys:** Each registered `Device` generates an Ed25519/Curve25519 identity keypair locally (stored in `expo-secure-store` on Android, IndexedDB non-extractable keys on Web).
2. **Pre-Key Bundles:** Devices upload signed pre-keys + one-time pre-keys to the server (`device_prekeys` table).
3. **Session Establishment:** Sender fetches recipient's active devices' pre-key bundles, runs X3DH, and encrypts each message separately per recipient device (and sender's other linked devices).
4. **Safety Numbers:** Users can compare a 60-digit safety number / QR fingerprint derived from both parties' identity keys.
5. **Key Rotation & Recovery:** Signed pre-keys rotate every 7–30 days. Revoking a device invalidates its key bundle and triggers re-keying in group sessions.
