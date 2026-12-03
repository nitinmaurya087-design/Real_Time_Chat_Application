# REST API Documentation — REALTIME (`/api/v1`)

All protected endpoints require `Authorization: Bearer <accessToken>`.
All responses use a consistent JSON envelope:
```json
{ "success": true, "data": { ... } }
```
Errors return:
```json
{ "success": false, "error": { "code": "ERROR_CODE", "message": "Human readable message", "details": {} } }
```

## Endpoints Summary
| Area | Method & Path | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| Health | `GET /api/v1/health`, `GET /api/v1/ready` | Public | Liveness & DB readiness |
| Auth | `POST /api/v1/auth/register` | Public | Create user, profile, device, session |
| Auth | `POST /api/v1/auth/login` | Public | Authenticate & issue tokens |
| Auth | `POST /api/v1/auth/refresh` | Public | Rotate refresh token |
| Auth | `POST /api/v1/auth/logout` | User | Revoke current session |
| Auth | `POST /api/v1/auth/logout-all` | User | Revoke all user sessions |
| Auth | `POST /api/v1/auth/verify-email` | Public | Verify email token (dev adapter) |
| Auth | `POST /api/v1/auth/forgot-password` | Public | Request reset token (dev adapter) |
| Auth | `POST /api/v1/auth/reset-password` | Public | Reset password & revoke sessions |
| Auth | `DELETE /api/v1/auth/account` | User | Soft-delete account & revoke sessions |
| Users | `GET /api/v1/users/me` | User | Current user + profile + privacy |
| Users | `PATCH /api/v1/users/me` | User | Update profile & privacy preferences |
| Users | `GET /api/v1/users/search?q=` | User | Privacy-aware user discovery |
| Users | `GET /api/v1/users/:id` | User | Public profile respecting privacy & blocks |
| Contacts | `GET /api/v1/contacts`, `POST /api/v1/contacts`, `DELETE /api/v1/contacts/:userId` | User | Manage contacts |
| Blocks/Reports | `GET /api/v1/blocks`, `POST /api/v1/blocks`, `DELETE /api/v1/blocks/:userId`, `POST /api/v1/reports` | User | Block/unblock & abuse reports |
| Conversations | `GET /api/v1/conversations` | User | Paginated inbox with unread counts |
| Conversations | `POST /api/v1/conversations/direct` | User | Idempotent 1:1 conversation create/get |
| Conversations | `GET /api/v1/conversations/:id`, `PATCH /api/v1/conversations/:id` | Member | Get metadata, pin/mute/archive |
| Messages | `GET /api/v1/conversations/:id/messages?cursor=&limit=` | Member | Cursor-paginated message history |
| Messages | `POST /api/v1/conversations/:id/messages` | Member | Idempotent REST message send |
| Messages | `GET /api/v1/conversations/:id/messages/search?q=` | Member | Search messages in conversation |
| Messages | `PATCH /api/v1/messages/:id` | Sender | Edit message within policy |
| Messages | `DELETE /api/v1/messages/:id?scope=self\|everyone` | Member/Sender | Delete for self or everyone |
| Messages | `POST /api/v1/messages/:id/reactions` | Member | Toggle emoji reaction |
| Groups | `POST /api/v1/groups`, `PATCH /api/v1/groups/:id`, `POST /api/v1/groups/:id/members`, `PATCH /api/v1/groups/:id/members/:userId`, `DELETE /api/v1/groups/:id/members/:userId` | Member/Admin | Group management |
| Media | `POST /api/v1/media/upload`, `GET /api/v1/media/:id` | User/Authorized | Secure upload & authorized download |
| Devices | `GET /api/v1/devices`, `POST /api/v1/devices/push-token`, `DELETE /api/v1/devices/:id` | User | Multi-device session & push token mgmt |
| Notifications | `GET /api/v1/notifications`, `POST /api/v1/notifications/:id/read` | User | In-app notification feed |
| Statuses | `GET /api/v1/statuses`, `POST /api/v1/statuses`, `POST /api/v1/statuses/:id/view`, `DELETE /api/v1/statuses/:id` | User | 24h status updates |
| Calls | `GET /api/v1/calls`, `POST /api/v1/calls` | User | Call history & initiation |
| Admin | `GET /api/v1/admin/users`, `GET /api/v1/admin/reports`, `PATCH /api/v1/admin/reports/:id`, `POST /api/v1/admin/users/:id/suspend`, `POST /api/v1/admin/users/:id/restore`, `GET /api/v1/admin/health`, `GET /api/v1/admin/audit-logs` | Admin | Moderation & operations |

See [API-OPENAPI.yaml](file:///Users/nitinmaurya/Desktop/Whatapp/docs/API-OPENAPI.yaml) for machine-readable schema definitions.
