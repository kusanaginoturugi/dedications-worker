PRAGMA foreign_keys = ON;

-- Rails 20261021090000_add_authentik_subject_to_users
ALTER TABLE users ADD COLUMN authentik_subject TEXT;
CREATE UNIQUE INDEX index_users_on_authentik_subject ON users (authentik_subject);

-- Rails の帳票入力値 (回次ごと)
CREATE TABLE pre_event_quantities (
  id INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  item_index INTEGER NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE UNIQUE INDEX index_pre_event_quantities_on_event_id_and_item_index
  ON pre_event_quantities (event_id, item_index);

CREATE TABLE proxy_inventory_quantities (
  id INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  item_index INTEGER NOT NULL,
  quantity INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE UNIQUE INDEX index_proxy_inventory_quantities_on_event_id_and_item_index
  ON proxy_inventory_quantities (event_id, item_index);

CREATE TABLE inventory_check_quantities (
  id INTEGER PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  item_index INTEGER NOT NULL,
  field_name TEXT NOT NULL,
  quantity INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE UNIQUE INDEX index_inventory_check_quantities_on_event_item_field
  ON inventory_check_quantities (event_id, item_index, field_name);
