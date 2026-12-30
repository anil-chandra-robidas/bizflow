ALTER TABLE expenses
    ADD CONSTRAINT uq_expenses_id_company UNIQUE (id, company_id);

CREATE TABLE purchase_payment_events (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id      BIGINT NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
    purchase_id     BIGINT NOT NULL,
    payment_id      BIGINT,
    expense_id      BIGINT,
    created_by      BIGINT NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    request_hash    CHAR(64) NOT NULL,
    response_status SMALLINT NOT NULL CHECK (response_status BETWEEN 200 AND 299),
    response_body   JSONB NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_purchase_payment_events_id_company UNIQUE (id, company_id),
    CONSTRAINT chk_purchase_payment_events_key
        CHECK (idempotency_key <> '' AND LENGTH(idempotency_key) <= 128
               AND idempotency_key ~ '^[A-Za-z0-9._~-]+$'),
    CONSTRAINT chk_purchase_payment_events_request_hash
        CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    CONSTRAINT fk_purchase_payment_events_purchase_company
        FOREIGN KEY (purchase_id, company_id)
        REFERENCES purchases(id, company_id) ON DELETE RESTRICT,
    CONSTRAINT fk_purchase_payment_events_payment_company
        FOREIGN KEY (payment_id, company_id)
        REFERENCES payments(id, company_id) ON DELETE RESTRICT,
    CONSTRAINT fk_purchase_payment_events_expense_company
        FOREIGN KEY (expense_id, company_id)
        REFERENCES expenses(id, company_id) ON DELETE RESTRICT,
    CONSTRAINT fk_purchase_payment_events_created_by_membership
        FOREIGN KEY (created_by, company_id)
        REFERENCES company_memberships(user_id, company_id) ON DELETE RESTRICT,
    CONSTRAINT uq_purchase_payment_events_company_key UNIQUE (company_id, idempotency_key)
);

CREATE INDEX idx_purchase_payment_events_company_purchase
    ON purchase_payment_events (company_id, purchase_id, created_at DESC);
