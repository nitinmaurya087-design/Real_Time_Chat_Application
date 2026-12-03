# UI/UX Design Plan — REALTIME

## 1. Original Brand Identity
- **Name:** REALTIME
- **Palette:** Deep Teal / Emerald Accent (`#0EA5E9` / `#10B981` primary gradient) with crisp slate surfaces in Light Mode (`#F8FAFC`, `#FFFFFF`) and rich Obsidian surfaces in Dark Mode (`#0B1120`, `#111827`).
- **Typography:** Inter / Plus Jakarta Sans (system fallback on Android).
- **Logo:** Custom geometric pulse/wave speech emblem — zero WhatsApp visual assets or green-bubble clones.

## 2. Screen Inventory & Responsive Layout
- **Desktop (>= 1024px):** 3-column / 2-pane split layout: Navigation Rail (Chats, Contacts, Status, Calls, Settings, Admin) | Conversation Inbox Sidebar (Search, Filter, Pinned/All) | Active Conversation Canvas (Header, Virtualized/Paginated Message Timeline, Typing Banner, Reply Bar, Composer + Voice/Media).
- **Tablet & Mobile Web (< 768px):** Stack-like responsive transitions between Inbox List and Active Conversation with accessible back button and bottom/top touch targets (>= 44px).
- **Android (React Native + Expo):** Native Stack + Bottom Tabs (Chats, Status, Calls, Settings), keyboard-avoiding composer, haptic/visual receipt indicators, and dark/light theme support.

## 3. Required UI States
Every screen implements:
- **Loading skeletons** during initial fetch
- **Empty states** with clear CTAs (e.g., "Start a new conversation")
- **Offline banner** when Socket.IO is disconnected with auto-reconnect indicator
- **Error banners & retry controls** on failed API/message sends
- **Accessibility:** Semantic ARIA labels, keyboard navigation (`Enter` to send, `Shift+Enter` newline, `Esc` to cancel reply/edit), WCAG AA contrast.
