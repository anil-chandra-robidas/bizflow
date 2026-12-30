-- Migration 004: durable financial write replay and source-payment integrity

ALTER TABLE income
    ADD CONSTRAINT uq_income_id_company UNIQUE (id, company_id);

-- Reject historical or concurrent duplicate mirrored links before creating uniqueness.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM income
        WHERE payment_id IS NOT NULL
        GROUP BY company_id, payment_id
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Migration 004 preflight failed: duplicate income payment links';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM expenses
        WHERE payment_id IS NOT NULL
        GROUP BY company_id, payment_id
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Migration 004 preflight failed: duplicate expense payment links';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM payments p
        WHERE (p.sale_id IS NOT NULL
               AND NOT EXISTS (
                   SELECT 1 FROM sales s
                   WHERE s.id = p.sale_id AND s.company_id = p.company_id
               ))
           OR (p.purchase_id IS NOT NULL
               AND NOT EXISTS (
                   SELECT 1 FROM purchases pu
                   WHERE pu.id = p.purchase_id AND pu.company_id = p.company_id
               ))
    ) THEN
        RAISE EXCEPTION 'Migration 004 preflight failed: cross-company or missing payment source';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM income i
        WHERE (i.sale_id IS NOT NULL
               AND NOT EXISTS (
                   SELECT 1 FROM sales s
                   WHERE s.id = i.sale_id AND s.company_id = i.company_id
               ))
           OR (i.payment_id IS NOT NULL
               AND NOT EXISTS (
                   SELECT 1 FROM payments p
                   WHERE p.id = i.payment_id AND p.company_id = i.company_id
               ))
    ) THEN
        RAISE EXCEPTION 'Migration 004 preflight failed: cross-company or missing income source';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM expenses e
        WHERE (e.supplier_id IS NOT NULL
               AND NOT EXISTS (
                   SELECT 1 FROM suppliers s
                   WHERE s.id = e.supplier_id AND s.company_id = e.company_id
               ))
           OR (e.payment_id IS NOT NULL
               AND NOT EXISTS (
                   SELECT 1 FROM payments p
                   WHERE p.id = e.payment_id AND p.company_id = e.company_id
               ))
    ) THEN
        RAISE EXCEPTION 'Migration 004 preflight failed: cross-company or missing expense source';
    END IF;
END;
$$;

CREATE UNIQUE INDEX uq_income_company_payment_all
    ON income (company_id, payment_id)
    WHERE payment_id IS NOT NULL;

CREATE UNIQUE INDEX uq_expenses_company_payment_all
    ON expenses (company_id, payment_id)
    WHERE payment_id IS NOT NULL;

ALTER TABLE payments
    ADD CONSTRAINT fk_payments_sale_company
    FOREIGN KEY (sale_id, company_id)
    REFERENCES sales(id, company_id)
    ON DELETE RESTRICT;

ALTER TABLE payments
    ADD CONSTRAINT fk_payments_purchase_company
    FOREIGN KEY (purchase_id, company_id)
    REFERENCES purchases(id, company_id)
    ON DELETE RESTRICT;

ALTER TABLE income
    ADD CONSTRAINT fk_income_sale_company
    FOREIGN KEY (sale_id, company_id)
    REFERENCES sales(id, company_id)
    ON DELETE RESTRICT;

ALTER TABLE income
    ADD CONSTRAINT fk_income_payment_company
    FOREIGN KEY (payment_id, company_id)
    REFERENCES payments(id, company_id)
    ON DELETE RESTRICT;

ALTER TABLE expenses
    ADD CONSTRAINT fk_expenses_supplier_company
    FOREIGN KEY (supplier_id, company_id)
    REFERENCES suppliers(id, company_id)
    ON DELETE RESTRICT;

ALTER TABLE expenses
    ADD CONSTRAINT fk_expenses_payment_company
    FOREIGN KEY (payment_id, company_id)
    REFERENCES payments(id, company_id)
    ON DELETE RESTRICT;

CREATE TABLE financial_write_events (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id      BIGINT NOT NULL,
    actor_user_id   BIGINT NOT NULL,
    operation_type  VARCHAR(32) NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    request_hash    CHAR(64) NOT NULL,
    response_status SMALLINT NOT NULL,
    response_body   JSONB NOT NULL,
    sale_id         BIGINT,
    payment_id      BIGINT,
    income_id       BIGINT,
    expense_id      BIGINT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_financial_write_events_id_company UNIQUE (id, company_id),
    CONSTRAINT uq_financial_write_events_company_actor_key
        UNIQUE (company_id, actor_user_id, idempotency_key),
    CONSTRAINT chk_financial_write_events_operation
        CHECK (operation_type IN (
            'sale_create',
            'sale_payment',
            'manual_income_create',
            'manual_expense_create'
        )),
    CONSTRAINT chk_financial_write_events_key
        CHECK (
            idempotency_key <> ''
            AND LENGTH(idempotency_key) BETWEEN 1 AND 128
            AND idempotency_key ~ '^[A-Za-z0-9._~-]+$'
        ),
    CONSTRAINT chk_financial_write_events_hash
        CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    CONSTRAINT chk_financial_write_events_status
        CHECK (response_status BETWEEN 200 AND 299),
    CONSTRAINT chk_financial_write_events_reference_shape
        CHECK (
            (
                operation_type = 'sale_create'
                AND sale_id IS NOT NULL
                AND expense_id IS NULL
                AND ((payment_id IS NULL) = (income_id IS NULL))
            )
            OR
            (
                operation_type = 'sale_payment'
                AND sale_id IS NOT NULL
                AND payment_id IS NOT NULL
                AND income_id IS NOT NULL
                AND expense_id IS NULL
            )
            OR
            (
                operation_type = 'manual_income_create'
                AND sale_id IS NULL
                AND payment_id IS NULL
                AND income_id IS NOT NULL
                AND expense_id IS NULL
            )
            OR
            (
                operation_type = 'manual_expense_create'
                AND sale_id IS NULL
                AND payment_id IS NULL
                AND income_id IS NULL
                AND expense_id IS NOT NULL
            )
        ),
    CONSTRAINT fk_financial_write_events_company
        FOREIGN KEY (company_id)
        REFERENCES companies(id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_financial_write_events_actor_membership
        FOREIGN KEY (actor_user_id, company_id)
        REFERENCES company_memberships(user_id, company_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_financial_write_events_sale_company
        FOREIGN KEY (sale_id, company_id)
        REFERENCES sales(id, company_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_financial_write_events_payment_company
        FOREIGN KEY (payment_id, company_id)
        REFERENCES payments(id, company_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_financial_write_events_income_company
        FOREIGN KEY (income_id, company_id)
        REFERENCES income(id, company_id)
        ON DELETE RESTRICT,
    CONSTRAINT fk_financial_write_events_expense_company
        FOREIGN KEY (expense_id, company_id)
        REFERENCES expenses(id, company_id)
        ON DELETE RESTRICT
);

CREATE INDEX idx_financial_write_events_company_created
    ON financial_write_events (company_id, created_at DESC);
