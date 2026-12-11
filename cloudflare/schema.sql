CREATE TABLE IF NOT EXISTS exchanges (
 id TEXT PRIMARY KEY, sender_hash TEXT NOT NULL, recipient_hash TEXT NOT NULL,
 expires INTEGER NOT NULL, revision INTEGER NOT NULL, payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS expires_idx ON exchanges(expires);
