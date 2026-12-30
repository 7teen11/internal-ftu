# FTU Internal — Unified Messaging, Rich HTML & Multi-File Sharing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebrand the workspace to **FTU Internal** and replace separate Direct/Group tabs with an industry-standard unified `Messages` hub supporting pinned `Saved Messages (You)`, persistent unread counts, XSS-safe rich HTML & multi-paragraph messaging, clipboard image paste (`Ctrl+V`), drag-and-drop, and multi-file sharing (< 50 MB per file, all file types).

**Architecture:** Extend the existing SQLite WAL `Messages` table backward-compatibly (`content_html`, `attachments` JSON) plus a `GroupReadState` table, enforce server-side HTML sanitization (`sanitize-html`) and group access control on every write, and expose unified conversation list + read-state REST endpoints synced via Socket.io. On the React frontend, consolidate `DirectChat` and `GroupChat` into one responsive `MessagesHub` backed by `DOMPurify` rendering and a `contentEditable` + `XMLHttpRequest` progress-tracked `ChatComposer`.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Frontend (React 18 + Tailwind CSS)"
        SB[Sidebar: Directory / MustRead / Messages / Admin] --> MH[MessagesHub]
        MH --> CL[ConversationList: Saved Messages + All/Direct/Groups]
        MH --> TH[ThreadView: All / Files & Images Filter]
        TH --> MC[MessageContent: DOMPurify HTML]
        TH --> MA[MessageAttachment: Image Grid + File Cards]
        TH --> CC[ChatComposer: Rich-Text + Ctrl+V Image + Multi-File XHR %]
    end

    subgraph "Backend (Express + Socket.io + SQLite WAL)"
        CONV[GET /api/conversations & POST /api/conversations/read] --> CS[chatService.js]
        UP[POST /api/upload < 50MB/file] --> FS[(data/uploads)]
        SOCK[chatSocket.js: direct/group + attachments + html] --> SAN[htmlSanitizer.js: sanitize-html]
        SAN --> CS
        CS --> DB[(SQLite: Users, Messages, Groups, GroupReadState)]
    end

    MH <--> CONV
    CC --> UP
    CC <--> SOCK
```

**Tech Stack:** Node.js (native `node:sqlite`, `node:test`), Express 4, Socket.io 4, Multer, `sanitize-html` (backend), React 18, Vite 6, Tailwind CSS 3.4, `dompurify` (frontend), Lucide Icons.

**Spec:** Agreed design from `/brainstorming` + `/grill-me` session (2026-12-30).

## Global Constraints

- **Rebrand scope:** Update all visible UI copy, page `<title>`, and `README.md` to `FTU Internal`. Keep repo directory (`internal-ftu`), SQLite path (`data/chat.db`), and `ftu_*` `localStorage` keys unchanged so existing data and sessions stay intact.
- **Backward compatibility:** Existing SQLite databases must auto-migrate via `ALTER TABLE` / `CREATE TABLE IF NOT EXISTS` without data loss. Legacy messages with `file_path` (and `attachments = NULL`) must render identically alongside new `attachments[]` messages.
- **Strict XSS defense in depth:** Sanitize HTML on **both** backend (`sanitize-html`) before DB write/broadcast AND frontend (`DOMPurify`) before render. Allowed tags only: `p`, `br`, `b`, `strong`, `i`, `em`, `u`, `s`, `code`, `pre`, `blockquote`, `ul`, `ol`, `li`, `a` (`href` restricted to `http:`, `https:`, `mailto:`, `target="_blank" rel="noopener noreferrer"`), `h1`, `h2`, `h3`, `table`, `thead`, `tbody`, `tr`, `th`, `td`. Strip all `<script>`, `<iframe>`, `style`, and `on*` attributes.
- **File limits & access:** All file types & images allowed, strictly `> 0 bytes` and `<= 50 MB` (`52,428,800 bytes`) per file; `/uploads/*` remains authenticated via `ftu_session` cookie or Bearer token.
- **Self-sharing (`Saved Messages`):** Stored as a standard direct message with `sender_id = user.id` and `recipient_id = user.id`, pinned at the top of the conversation list, with zero notification chime/unread increment for self-messages.
- **Composer shortcuts:** `Enter` sends message; `Shift + Enter` inserts a newline/paragraph.
- **Accessibility & Responsive floor:** WCAG AA contrast (≥ 4.5:1), `100dvh`, mobile single-pane list ↔ thread with Back button, ≥ 44px touch targets on mobile, `prefers-reduced-motion` respected.

## Review Focus

1. **XSS payload smuggling via pasted HTML or raw socket emit:** A user pastes or emits `<img src=x onerror=alert(1)>` or `<a href="javascript:alert(1)">click</a>` — both server storage and client render must strip executable vectors while preserving safe text/formatting. (Pinned in Task 2 & Task 6 tests.)
2. **Legacy single-file vs new multi-attachment message normalization:** Old DB rows have `file_path`/`file_name` populated with `attachments = NULL`; new rows have `attachments = JSON.stringify([...])` — both must appear in the thread and in the `Files & Images` filter without crashing or duplicating. (Pinned in Task 3 & Task 6 tests.)
3. **Self-message (`Saved Messages`) notification & unread loop:** Sending a message to `recipient_id === user.id` must NOT emit a duplicate `new_direct_message` to the sender, must NOT trigger a bell alert/chime, and must mark `is_read = 1` immediately so `Saved Messages` never shows a stuck unread badge. (Pinned in Task 3 tests.)
4. **Partial failure during multi-file upload:** Selecting 3 files where 1 is 0-byte or > 50 MB (or network fails mid-upload) must reject/report the failing file clearly without silently dropping the message text or leaving stuck `uploading` state. (Pinned in Task 7 tests.)
5. **Group read-state persistence across reload & non-member isolation:** Marking a group read updates `GroupReadState` for `req.user.id` only; non-members calling `POST /api/conversations/read` for another group must receive `403`. (Pinned in Task 3 tests.)

---

## Phase 1 — Rebrand `FTU Internal` + Backend Data Layer & Sanitization

### Task 1: Rebrand UI & Documentation to `FTU Internal`

**Files:**
- Modify: `internal-ftu/frontend/index.html`
- Modify: `internal-ftu/frontend/src/App.jsx`
- Modify: `internal-ftu/frontend/src/components/Header.jsx`
- Modify: `internal-ftu/frontend/src/components/LoginModal.jsx`
- Modify: `internal-ftu/README.md`
- Modify: `internal-ftu/backend/src/config/database.js` (seed welcome title only)

**Interfaces:**
- Consumes: none
- Produces: consistent `FTU Internal` branding across HTML `<title>`, Header `<h1>`, LoginModal `<h1>`, loading screen, and `README.md`.

- [ ] **Step 1: Update brand strings across frontend & docs**

```diff
--- a/frontend/index.html
-    <title>Internal FTU Chat</title>
+    <title>FTU Internal</title>
```
Apply matching updates:
- `App.jsx`: `"Loading FTU Internal Workspace..."`
- `Header.jsx`: `<h1>FTU Internal</h1>`, subtitle `"Internal Communication Hub"`
- `LoginModal.jsx`: `<h1>FTU Internal</h1>`, subtitle `"Enter your name and password to access the workspace"`
- `README.md`: `# FTU Internal`
- `database.js`: seed welcome notice title `'Welcome to FTU Internal'` (only affects fresh DBs).

- [ ] **Step 2: Build frontend and run full test suite**

Run: `cd frontend && npm.cmd run build && cd .. && npm.cmd test`
Expected: `vite build` exit 0; `17 pass, 0 fail`.

- [ ] **Step 3: Commit**

```bash
git add frontend/index.html frontend/src/App.jsx frontend/src/components/Header.jsx frontend/src/components/LoginModal.jsx README.md backend/src/config/database.js backend/public/
git commit -m "chore(brand): rename workspace display branding to FTU Internal"
```

---

### Task 2: SQLite Schema Migration & Server-Side HTML Sanitizer

**Files:**
- Modify: `internal-ftu/backend/package.json` (add `sanitize-html`)
- Create: `internal-ftu/backend/src/utils/htmlSanitizer.js`
- Create: `internal-ftu/backend/test/sanitizer.test.js`
- Modify: `internal-ftu/backend/src/config/database.js`

**Interfaces:**
- Consumes: `sanitize-html`
- Produces:
  - `sanitizeMessageHtml(rawHtml: string) -> { html: string | null, plainText: string }`
  - SQLite columns `Messages.content_html TEXT`, `Messages.attachments TEXT`
  - SQLite table `GroupReadState (group_id INTEGER, user_id INTEGER, last_read_message_id INTEGER, PRIMARY KEY (group_id, user_id))`

- [ ] **Step 1: Install `sanitize-html` in `backend/`**

Run: `cd backend && npm.cmd install sanitize-html`
Expected: exit 0, `sanitize-html` added to `backend/package.json`.

- [ ] **Step 2: Write failing unit tests in `backend/test/sanitizer.test.js`**

Test cases:
- Strips `<script>alert(1)</script>`, `<img src=x onerror=alert(1)>`, `<iframe src="evil">`, and `href="javascript:alert(1)"`.
- Preserves safe tags (`<p>`, `<br>`, `<b>`, `<strong>`, `<i>`, `<em>`, `<u>`, `<s>`, `<code>`, `<pre>`, `<blockquote>`, `<ul>`, `<ol>`, `<li>`, `<h1>`–`<h3>`, `<table>`/`<tr>`/`<td>`, `<a href="https://...">`).
- Enforces `target="_blank"` and `rel="noopener noreferrer"` on `<a>` tags.
- Produces clean `plainText` preview preserving line breaks for search/notifications.
- Returns `{ html: null, plainText: '' }` for empty/whitespace-only HTML (e.g. `<p><br></p>`).

- [ ] **Step 3: Run test to verify RED**

Run: `node --test backend/test/sanitizer.test.js`
Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `htmlSanitizer.js`).

- [ ] **Step 4: Implement `backend/src/utils/htmlSanitizer.js` and schema migration in `backend/src/config/database.js`**

- In `database.js` `initDatabase()`:
  - Safely add `content_html TEXT` and `attachments TEXT` to `Messages` (wrapped in `try { db.exec(...) } catch {}` just like `acknowledged_by`).
  - Create `GroupReadState (group_id INTEGER NOT NULL REFERENCES Groups(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES Users(id) ON DELETE CASCADE, last_read_message_id INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (group_id, user_id))`.
- In `htmlSanitizer.js`: implement `sanitizeMessageHtml(rawHtml)` using `sanitize-html` with the exact whitelist from Global Constraints.

- [ ] **Step 5: Run tests to verify GREEN**

Run: `npm.cmd test`
Expected: All sanitizer tests + existing 17 tests pass (`0 fail`).

- [ ] **Step 6: Commit**

```bash
git add backend/package.json backend/package-lock.json backend/src/utils/htmlSanitizer.js backend/src/config/database.js backend/test/sanitizer.test.js
git commit -m "feat(backend): add GroupReadState, HTML/attachments columns, and XSS sanitizer"
```

---

### Task 3: Unified Conversations API, Persistent Read State & Multi-Attachment Persistence

**Files:**
- Modify: `internal-ftu/backend/src/services/chatService.js`
- Modify: `internal-ftu/backend/src/services/adminService.js` (cleanup `attachments[]` files on `deleteGroup`)
- Create: `internal-ftu/backend/src/routes/conversations.js`
- Modify: `internal-ftu/backend/src/server.js` (mount `/api/conversations`)
- Modify: `internal-ftu/backend/src/sockets/chatSocket.js`
- Modify: `internal-ftu/backend/test/chat.test.js`

**Interfaces:**
- Consumes: `sanitizeMessageHtml` from Task 2
- Produces:
  - `GET /api/conversations` → returns `{ saved, items }` where each item has `{ key, type: 'saved' | 'direct' | 'group', id, name, eid?, shift?, role?, memberIds?, lastMessage: { id, preview, sender_name, created_at, has_attachments } | null, unreadCount, updatedAt }`, sorted with `saved` pinned first and remaining items sorted by `updatedAt DESC` (then name).
  - `POST /api/conversations/read` with `{ type: 'direct' | 'group', id: number }` → marks direct messages from `id` to `req.user.id` as `is_read = 1`, OR upserts `GroupReadState(id, req.user.id, latestGroupMsgId)` (returning `403` if `!canAccessGroup`).
  - `saveDirectMessage(senderId, recipientId, content, options)` & `saveGroupMessage(groupId, senderId, content, options)` accepting `{ contentHtml, attachments, file }` — normalizes `attachments` JSON array (and populates legacy `file_*` with the first attachment for backward compatibility), runs `sanitizeMessageHtml` when `contentHtml` is provided, and sets `is_read = 1` automatically when `senderId === recipientId`.
  - Socket events `send_direct_message` & `send_group_message` accept `{ content, content_html, attachments, file_path, file_name, file_size, file_mime }`; when `recipient_id === userId`, emit `new_direct_message` **once** to `user_${userId}` and skip `notification_bell_alert`.

- [ ] **Step 1: Add failing integration tests in `backend/test/chat.test.js`**

Tests to add:
1. `saveDirectMessage` with `contentHtml` strips `<script>` and stores both sanitized `content_html` and `plainText` `content`, plus multi-file `attachments[]`.
2. Self-message (`senderId === recipientId`) stores `is_read = 1` and appears in `GET /api/conversations` as pinned `saved` with `unreadCount = 0`.
3. `GET /api/conversations` sorts conversations by latest message timestamp, includes accurate `unreadCount` for direct and group threads, and `POST /api/conversations/read` clears unread count persistently (and returns `403` for non-member group read).
4. `deleteGroup` unlinks all files inside `attachments[]` JSON array from disk.

- [ ] **Step 2: Run tests to verify RED**

Run: `node --test backend/test/chat.test.js`
Expected: FAIL (missing `/api/conversations` and `attachments[]` support).

- [ ] **Step 3: Implement `chatService.js`, `conversations.js`, `server.js`, `chatSocket.js`, `adminService.js`**

- Add `normalizeMessageRow(row)` in `chatService.js` so every returned message always includes a parsed `attachments` array (combining `row.attachments` JSON or falling back to legacy `row.file_path`).
- Implement `getUnifiedConversations(user)` and `markConversationRead(user, type, targetId)`.
- Update `chatSocket.js` to prevent duplicate self-emit and self-chime when `recipient_id === userId`.

- [ ] **Step 4: Run full test suite to verify GREEN**

Run: `npm.cmd test`
Expected: All backend + frontend tests pass (`0 fail`).

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/chatService.js backend/src/services/adminService.js backend/src/routes/conversations.js backend/src/server.js backend/src/sockets/chatSocket.js backend/test/chat.test.js
git commit -m "feat(chat): add unified conversations API, persistent unread state, HTML & multi-attachments"
```

---

## Phase 2 — Unified `Messages` Hub & `Saved Messages (You)`

### Task 4: Unified Conversation List Component (`ConversationList.jsx`)

**Files:**
- Create: `internal-ftu/frontend/src/components/chat/ConversationList.jsx`
- Create: `internal-ftu/frontend/src/utils/conversationHelpers.js`
- Create: `internal-ftu/frontend/src/utils/conversationHelpers.test.js`

**Interfaces:**
- Consumes: `GET /api/conversations` payload shape from Task 3
- Produces:
  - `filterConversations(items, { filterType: 'all'|'direct'|'group', query: string })`
  - `formatConversationTime(isoString: string) -> string` (e.g., `14:20`, `Yesterday`, `Dec 28`)
  - `<ConversationList saved={...} items={...} activeKey={...} onlineUsers={...} onSelect={...} onCreateGroup={...} />`

- [ ] **Step 1: Write failing unit tests in `frontend/src/utils/conversationHelpers.test.js`**

Tests:
- `filterConversations` filters by `'all'`, `'direct'`, `'group'` and matches by name, EID, or last message preview (case-insensitive).
- `formatConversationTime` formats same-day timestamps as `HH:MM` and older dates concisely without crashing on invalid dates.

- [ ] **Step 2: Run test to verify RED**

Run: `node --test frontend/src/utils/conversationHelpers.test.js`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `conversationHelpers.js` and `ConversationList.jsx`**

- Pinned **Saved Messages (You)** card at the top (bookmark icon, subtitle `"Notes, images & files to yourself"`, preview of latest saved item).
- Search input (`aria-label="Search conversations"`), `+ Group` button, and filter pills (`All`, `Direct`, `Groups`).
- Each row shows avatar + online dot (for direct), name, timestamp (`tabular-nums`), 1-line last message preview (or `📎 N files`), and rose unread count badge (`unreadCount > 0`).

- [ ] **Step 4: Run unit tests to verify GREEN**

Run: `node --test frontend/src/utils/conversationHelpers.test.js`
Expected: PASS (`0 fail`).

- [ ] **Step 5: Commit**

```bash
git add frontend/src/utils/conversationHelpers.js frontend/src/utils/conversationHelpers.test.js frontend/src/components/chat/ConversationList.jsx
git commit -m "feat(ui): add unified ConversationList with Saved Messages, filters, and unread badges"
```

---

### Task 5: Unified `MessagesHub.jsx`, Media/Files Filter & Navigation Consolidation

**Files:**
- Create: `internal-ftu/frontend/src/components/MessagesHub.jsx`
- Modify: `internal-ftu/frontend/src/App.jsx`
- Modify: `internal-ftu/frontend/src/components/Sidebar.jsx`
- Modify: `internal-ftu/frontend/src/components/Header.jsx`

**Interfaces:**
- Consumes: `ConversationList`, `GET /api/conversations`, `POST /api/conversations/read`, `GET /api/messages/direct/:id`, `GET /api/messages/group/:id`, `POST /api/groups`, `POST /api/groups/:id/members`, `DELETE /api/admin/messages/:id`, `DELETE /api/admin/groups/:id`
- Produces:
  - `<MessagesHub initialTarget={{ type: 'saved'|'direct'|'group', id: number } | null} onUnreadTotalChange={(n) => void} />`
  - Unified `Messages` tab in `Sidebar.jsx` (removing the separate `Group Chat` tab; Directory "Message" button and Header notification clicks route directly into `MessagesHub` with `initialTarget`).

- [ ] **Step 1: Build `MessagesHub.jsx`**

Key capabilities:
- Fetches `GET /api/conversations` on mount and updates live on `new_direct_message`, `new_group_message`, `group_updated`, `group_deleted`, `message_deleted`, and `user_roster_updated`.
- Selecting a conversation loads its messages, calls `POST /api/conversations/read`, clears its local `unreadCount`, and sets `activeChatContext` in `SocketContext`.
- Thread header includes a quick segmented toggle: **`Messages`** vs **`Files & Images`** (filters the current thread — especially useful in `Saved Messages (You)` — to show all shared images & downloadable files cleanly).
- Group conversations include `Invite` and (for Admin) `Delete Group` + per-message Admin delete via `ConfirmModal`.
- Full mobile responsive single-pane switching (list ↔ thread with `44x44px` Back button).

- [ ] **Step 2: Wire `MessagesHub` into `App.jsx`, `Sidebar.jsx`, and `Header.jsx`**

- Remove the separate `groups` tab from `Sidebar.jsx`; combine unread direct + group counts onto the single `Messages` nav item.
- Route `Header.jsx` `GroupMessage` notifications to `onNavigate('messages', { type: 'group', id: notif.reference_id })` and `DirectMessage` to `{ type: 'direct', id: notif.reference_id }`.

- [ ] **Step 3: Build frontend and run all tests**

Run: `cd frontend && npm.cmd run build && cd .. && npm.cmd test`
Expected: `vite build` exit 0; all tests pass.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/MessagesHub.jsx frontend/src/App.jsx frontend/src/components/Sidebar.jsx frontend/src/components/Header.jsx backend/public/
git commit -m "feat(ui): launch unified MessagesHub with Saved Messages and thread Files filter"
```

---

## Phase 3 — Rich-Text HTML Composer, Clipboard Paste & Multi-File Upload

### Task 6: Safe HTML Message Renderer & Multi-Attachment Gallery

**Files:**
- Modify: `internal-ftu/frontend/package.json` (add `dompurify`)
- Create: `internal-ftu/frontend/src/components/chat/MessageContent.jsx`
- Modify: `internal-ftu/frontend/src/components/chat/MessageAttachment.jsx`
- Modify: `internal-ftu/frontend/src/index.css` (scoped `.chat-rich-html` typography styles for lists, blockquotes, code blocks, tables, links)

**Interfaces:**
- Consumes: `dompurify`, `msg.content`, `msg.content_html`, `msg.attachments` (with fallback to legacy `msg.file_path`)
- Produces:
  - `<MessageContent content={string} contentHtml={string|null} isMe={boolean} />`
  - `<MessageAttachment msg={object} isMe={boolean} onEnlargeImage={(src, alt) => void} />` rendering an inline responsive image grid (1–2+ images) + stacked file download cards with file type badge and size.

- [ ] **Step 1: Install `dompurify` in `frontend/`**

Run: `cd frontend && npm.cmd install dompurify`
Expected: exit 0.

- [ ] **Step 2: Implement `MessageContent.jsx`, scoped `.chat-rich-html` styles in `index.css`, and upgrade `MessageAttachment.jsx`**

- Configure `DOMPurify.sanitize` with the exact allowed-tag whitelist and enforce `target="_blank" rel="noopener noreferrer"` on links via `afterSanitizeAttributes` hook.
- Fallback gracefully to `whitespace-pre-wrap break-words` plain text when `content_html` is absent.
- Upgrade `MessageAttachment.jsx` to normalize `attachments[]` (falling back to `[legacyFile]` when `msg.attachments` is empty and `msg.file_path` exists), rendering images in a clean 1-col or 2-col grid (`loading="lazy" decoding="async"`) and all other file types (PDF, Office, ZIP, audio, video, binary) as crisp download cards.

- [ ] **Step 3: Wire `MessageContent` into `MessagesHub.jsx` and build**

Run: `cd frontend && npm.cmd run build`
Expected: exit 0, zero warnings/errors.

- [ ] **Step 4: Commit**

```bash
git add frontend/package.json frontend/package-lock.json frontend/src/components/chat/MessageContent.jsx frontend/src/components/chat/MessageAttachment.jsx frontend/src/components/MessagesHub.jsx frontend/src/index.css backend/public/
git commit -m "feat(ui): render sanitized rich HTML and multi-attachment image/file grids"
```

---

### Task 7: Rich-Text Multi-Line Composer, Clipboard Image Paste (`Ctrl+V`) & Multi-File Upload Progress

**Files:**
- Create: `internal-ftu/frontend/src/utils/uploadHelper.js`
- Create: `internal-ftu/frontend/src/utils/uploadHelper.test.js`
- Modify: `internal-ftu/frontend/src/components/chat/ChatComposer.jsx`
- Modify: `internal-ftu/frontend/src/components/MessagesHub.jsx`

**Interfaces:**
- Consumes: `POST /api/upload`, `DOMPurify`
- Produces:
  - `validatePendingFiles(files: FileList | File[]) -> { valid: File[], errors: string[] }` (enforces `> 0 bytes` and `<= 52,428,800 bytes` per file, max 10 files per message).
  - `uploadFileWithProgress(file: File, token: string, onProgress: (pct: number) => void) -> Promise<AttachmentMeta>` using `XMLHttpRequest` (`xhr.upload.onprogress`).
  - Upgraded `<ChatComposer />` with:
    - Multi-line auto-growing `contentEditable` editor (`Enter` sends, `Shift+Enter` inserts newline/paragraph).
    - Collapsible compact formatting toolbar (`Bold`, `Italic`, `Underline`, `Bullet List`, `Numbered List`, `Code`, `Quote`, `Link`).
    - Smart `onPaste` handler: extracts any clipboard image (`item.type.startsWith('image/')`) into pending attachments with instant `URL.createObjectURL` thumbnail preview (revoked on unmount/clear); sanitizes pasted `text/html` from Word/Web/Excel before inserting.
    - Drag-and-drop overlay (`onDragOver` / `onDrop`) accepting multiple files/images of any type < 50 MB.
    - Live per-file upload progress bar (`0%`–`100%`) and clear partial-error feedback without losing typed text.

- [ ] **Step 1: Write failing unit tests in `frontend/src/utils/uploadHelper.test.js`**

Tests:
- `validatePendingFiles` accepts valid images & arbitrary file types (`application/zip`, `application/pdf`, `application/octet-stream`) under 50 MB.
- Rejects 0-byte files and files > 52,428,800 bytes while still returning valid sibling files in `valid[]` alongside descriptive `errors[]`.
- Enforces the 10-file-per-message cap cleanly.

- [ ] **Step 2: Run test to verify RED**

Run: `node --test frontend/src/utils/uploadHelper.test.js`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `uploadHelper.js`, upgrade `ChatComposer.jsx`, and connect multi-file/HTML submit in `MessagesHub.jsx`**

- In `MessagesHub.jsx`, upload each queued file via `uploadFileWithProgress`, track per-file `%`, emit `send_direct_message` or `send_group_message` with `{ content, content_html, attachments }`, and reset composer only after upload succeeds.

- [ ] **Step 4: Run all tests and build**

Run: `cd frontend && npm.cmd run build && cd .. && npm.cmd test`
Expected: `vite build` exit 0; all backend + frontend unit tests pass (`0 fail`).

- [ ] **Step 5: Commit**

```bash
git add frontend/src/utils/uploadHelper.js frontend/src/utils/uploadHelper.test.js frontend/src/components/chat/ChatComposer.jsx frontend/src/components/MessagesHub.jsx backend/public/
git commit -m "feat(composer): add rich HTML formatting, Ctrl+V image paste, drag-drop, and multi-file upload progress"
```

---

## Phase 4 — Cleanup, Full Verification & Push

### Task 8: Remove Legacy Components, Visual/A11y Verification & Git Push

**Files:**
- Delete: `internal-ftu/frontend/src/components/DirectChat.jsx`
- Delete: `internal-ftu/frontend/src/components/GroupChat.jsx`

**Interfaces:**
- Consumes: all Phase 1–3 deliverables
- Produces: clean repo with zero dead components, verified production build, passing full test suite, and live rendered UI check.

- [ ] **Step 1: Delete superseded `DirectChat.jsx` and `GroupChat.jsx` and verify zero remaining references**

Run: `Select-String -Path "frontend/src/**/*.jsx" -Pattern "DirectChat|GroupChat"`
Expected: 0 matches.

- [ ] **Step 2: Run full fresh verification**

Run:
1. `cd frontend && npm.cmd run build` → Expected: exit 0
2. `cd .. && npm.cmd test` → Expected: exit 0, 0 failures across all backend & frontend suites
3. Boot temporary server on port 3099 and run `impeccable detect --json "http://localhost:3099"` + `impeccable shot` (desktop `1280×800` & mobile `375×812`) → Expected: `[]` (0 contrast/antipattern issues) and visually verified screenshots.

- [ ] **Step 3: Commit cleanup and push to current branch**

```bash
git add -A
git commit -m "refactor(ui): remove superseded DirectChat and GroupChat after MessagesHub migration"
git push origin feat/ui-upgrade
```
