ALTER TABLE applications
    ADD COLUMN submission_snapshot_json JSON NULL,
    ADD COLUMN approved_amount_inr INTEGER NULL;
