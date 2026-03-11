# Discord — who Nova talks to

- **Admin (Travis):** `DISCORD_ADMIN_ID` in `.env`. Always allowed. Nova responds.
- **Approved users (whitelist):** In `memory/contacts.json` with `"approved": true`. Nova responds. Add your two buddies here.
- **Anyone else:** Nova does **not** respond. She notifies Travis: ping in channel + voice on your machine ("Hey Travis, somebody is reaching out. [User] says: [message]. Should I respond?"). The message is stored in `discord/incoming/pending-approval.json`. You can tell Nova how to respond or add the user to contacts and say "approved."

## contacts.json shape (per user)

```json
{
  "DISCORD_USER_ID": {
    "name": "Display Name",
    "role": "admin",
    "approved": true,
    "notes": "Optional notes"
  }
}
```

- `approved: true` = whitelisted; Nova will talk to them.
- Travis (admin) doesn't need `approved` in the file; `DISCORD_ADMIN_ID` is enough.

## Chris and Brandon (pre-added)

Chris (Solonarez, Cyprus, vibe coder, AI companion frameworks) and Brandon are in `memory/contacts.json` with placeholder IDs. **Replace `CHRIS_DISCORD_ID` and `BRANDON_DISCORD_ID`** with their real Discord user IDs so they're approved. Get the IDs when they first message (from `discord/incoming/pending-approval.json` → `user_id`) or from Discord (right-click user → Copy User ID, Developer Mode on).

## Adding more approved users

Get their Discord user IDs (right-click user → Copy User ID, with Developer Mode on). Add to `memory/contacts.json`:

```json
{
  "550782786013757442": { "name": "Travis", "role": "admin", "notes": "..." },
  "BUDDY1_USER_ID": { "name": "Buddy1", "approved": true, "notes": "..." },
  "BUDDY2_USER_ID": { "name": "Buddy2", "approved": true, "notes": "..." }
}
```

Nova uses `contact_name` and this file so she knows who she's talking to.
