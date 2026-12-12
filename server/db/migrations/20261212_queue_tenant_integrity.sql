-- Smart Queue: enforce tenant ownership at database level.

ALTER TABLE shop_queues
  ADD CONSTRAINT shop_queues_tenant_id_id_key UNIQUE (tenant_id, id);

ALTER TABLE queue_entries
  ADD CONSTRAINT queue_entries_tenant_id_id_key UNIQUE (tenant_id, id);

ALTER TABLE queue_entries
  ADD CONSTRAINT queue_entries_tenant_queue_fk
  FOREIGN KEY (tenant_id, queue_id)
  REFERENCES shop_queues (tenant_id, id)
  ON DELETE CASCADE NOT VALID;

ALTER TABLE queue_entries
  VALIDATE CONSTRAINT queue_entries_tenant_queue_fk;

ALTER TABLE queue_events
  ADD CONSTRAINT queue_events_tenant_entry_fk
  FOREIGN KEY (tenant_id, queue_entry_id)
  REFERENCES queue_entries (tenant_id, id)
  ON DELETE CASCADE NOT VALID;

ALTER TABLE queue_events
  VALIDATE CONSTRAINT queue_events_tenant_entry_fk;
