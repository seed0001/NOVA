# Discord contacts

Nova uses **memory/contacts.json** to map Discord user IDs to names and optional notes. That way she knows who she's talking to and can keep context across the server.

## Format

```json
{
  "DISCORD_USER_ID": {
    "name": "Display Name",
    "role": "admin",
    "notes": "Optional notes for Nova."
  }
}
```

- **user_id** (key): Discord user ID. Right‑click the user in Discord (Developer Mode on) → Copy User ID.
- **name**: Name to use in context (e.g. "Jake").
- **role**: Optional, e.g. `"admin"`.
- **notes**: Optional; things you want Nova to remember about this person.

## Adding a contact

Edit **memory/contacts.json** and add an entry:

```json
"123456789012345678": {
  "name": "Jake",
  "notes": "Works on the same project; prefers short answers."
}
```

Save the file. The next time that user messages (and the bot accepts their messages), the request will include `contact_name: "Jake"` and Nova can use it.

## Admin-only builds

Build commands (messages that trigger the agent) are still **admin-only** if `DISCORD_ADMIN_ID` is set in `.env`. Contacts don’t change that; they only add identity and context for whoever is allowed to send commands.
