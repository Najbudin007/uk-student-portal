<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Products, prices, orders, eSewa/Khalti payments, refunds and the credit ledger (docs/spec/11 §5.2, §6; 12 §10; 13 §3.6).
 * Money is integer minor units (rule 11): NPR 500 = 50000 paisa.
 *
 * The ledger is append-only and the single source of truth for "can this student start an interview?".
 * Balances are maintained by trigger in the same transaction, and a CHECK makes overspending impossible.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::unprepared(<<<'SQL'
        CREATE TABLE products (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          code VARCHAR(48) UNIQUE NOT NULL,
          name VARCHAR(120) NOT NULL,
          description TEXT NULL,
          credit_type credit_type NOT NULL,
          credits_granted SMALLINT NOT NULL CHECK (credits_granted > 0),
          is_active BOOLEAN NOT NULL DEFAULT true,
          created_by BIGINT NULL REFERENCES users(id), updated_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        -- Price history: a change never alters past orders. No overlapping prices per product and currency.
        CREATE TABLE prices (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          product_id BIGINT NOT NULL REFERENCES products(id),
          currency CHAR(3) NOT NULL REFERENCES currencies(code),
          amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
          active_from TIMESTAMPTZ NOT NULL,
          active_to TIMESTAMPTZ NULL,
          created_by BIGINT NULL REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          CHECK (active_to IS NULL OR active_to > active_from),
          CONSTRAINT prices_no_overlap EXCLUDE USING gist (
            product_id WITH =, currency WITH =, tstzrange(active_from, active_to, '[)') WITH &&)
        );

        CREATE TABLE orders (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          user_id BIGINT NOT NULL REFERENCES users(id),
          status order_status NOT NULL DEFAULT 'pending',
          currency CHAR(3) NOT NULL REFERENCES currencies(code),
          subtotal_minor BIGINT NOT NULL CHECK (subtotal_minor >= 0),
          discount_minor BIGINT NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
          total_minor BIGINT NOT NULL CHECK (total_minor >= 0),
          idempotency_key VARCHAR(80) NOT NULL,
          expires_at TIMESTAMPTZ NOT NULL,
          paid_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (user_id, idempotency_key),
          CONSTRAINT orders_total_is_subtotal_minus_discount CHECK (total_minor = subtotal_minor - discount_minor),
          CONSTRAINT orders_paid_has_time CHECK (status NOT IN ('paid','refunded','partially_refunded') OR paid_at IS NOT NULL)
        );
        CREATE INDEX orders_user_recent ON orders (user_id, created_at DESC);
        CREATE TRIGGER orders_updated_at BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        CREATE TABLE order_items (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
          product_id BIGINT NOT NULL REFERENCES products(id),
          price_id BIGINT NOT NULL REFERENCES prices(id),
          quantity SMALLINT NOT NULL CHECK (quantity BETWEEN 1 AND 20),
          unit_amount_minor BIGINT NOT NULL CHECK (unit_amount_minor > 0),
          line_total_minor BIGINT NOT NULL,
          credits_per_unit SMALLINT NOT NULL CHECK (credits_per_unit > 0),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          CHECK (line_total_minor = unit_amount_minor * quantity)
        );

        -- One row per trip to eSewa or Khalti. public_id is sent as Khalti purchase_order_id / eSewa transaction_uuid.
        CREATE TABLE payment_attempts (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          order_id BIGINT NOT NULL REFERENCES orders(id),
          provider payment_provider NOT NULL,
          provider_ref VARCHAR(191) NULL,              -- Khalti pidx / eSewa transaction code
          amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
          currency CHAR(3) NOT NULL REFERENCES currencies(code),
          status payment_attempt_status NOT NULL DEFAULT 'initiated',
          raw_request JSONB NULL,                      -- secrets removed before storing
          raw_response JSONB NULL,
          verification_payload JSONB NULL,             -- server-to-server lookup result
          verified_at TIMESTAMPTZ NULL,
          failure_reason VARCHAR(200) NULL,
          expires_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (provider, provider_ref),
          -- Never trust the redirect: "completed" requires a server-side verification.
          CONSTRAINT completed_is_verified CHECK (status <> 'completed' OR (verified_at IS NOT NULL AND verification_payload IS NOT NULL AND provider_ref IS NOT NULL))
        );
        CREATE UNIQUE INDEX payment_attempts_one_completed_per_order ON payment_attempts (order_id) WHERE status = 'completed';
        CREATE INDEX payment_attempts_reconcile ON payment_attempts (created_at) WHERE status IN ('initiated','pending');
        CREATE TRIGGER payment_attempts_updated_at BEFORE UPDATE ON payment_attempts FOR EACH ROW EXECUTE FUNCTION set_updated_at();

        -- Every redirect, webhook and lookup payload, deduplicated so a replay is processed once.
        CREATE TABLE payment_webhook_events (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          provider payment_provider NOT NULL,
          kind payment_event_kind NOT NULL,
          dedupe_key VARCHAR(200) NOT NULL,
          payment_attempt_id BIGINT NULL REFERENCES payment_attempts(id),
          payload JSONB NOT NULL,
          signature_valid BOOLEAN NULL,
          received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          processed_at TIMESTAMPTZ NULL,
          processing_error TEXT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (provider, dedupe_key)
        );

        CREATE TABLE refunds (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          order_id BIGINT NOT NULL REFERENCES orders(id),
          payment_attempt_id BIGINT NOT NULL REFERENCES payment_attempts(id),
          amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
          currency CHAR(3) NOT NULL REFERENCES currencies(code),
          credits_reversed SMALLINT NOT NULL DEFAULT 0 CHECK (credits_reversed >= 0),
          reason TEXT NOT NULL,
          provider_ref VARCHAR(191) NULL,     -- refund done in the eSewa/Khalti merchant portal, recorded here
          status refund_status NOT NULL DEFAULT 'requested',
          created_by BIGINT NOT NULL REFERENCES users(id),
          completed_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        -- Append-only. Positive rows are "lots" (grants with an optional expiry); every negative row draws from a lot.
        CREATE TABLE credit_ledger (
          id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          public_id CHAR(26) UNIQUE NOT NULL,
          user_id BIGINT NOT NULL REFERENCES users(id),
          credit_type credit_type NOT NULL,
          delta INT NOT NULL CHECK (delta <> 0),
          reason credit_reason NOT NULL,
          lot_id BIGINT NULL REFERENCES credit_ledger(id),
          order_item_id BIGINT NULL REFERENCES order_items(id),
          session_id BIGINT NULL REFERENCES interview_sessions(id),
          refund_id BIGINT NULL REFERENCES refunds(id),
          adjusted_by BIGINT NULL REFERENCES users(id),
          note VARCHAR(300) NULL,
          expires_at TIMESTAMPTZ NULL,
          idempotency_key VARCHAR(120) UNIQUE NOT NULL,   -- e.g. 'free_demo:user:42', 'order:9:item:1', 'session_start:77'
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          CONSTRAINT grants_are_lots CHECK ((delta > 0) = (lot_id IS NULL)),
          CONSTRAINT only_grants_expire CHECK (delta > 0 OR expires_at IS NULL),
          CONSTRAINT free_demo_is_one_credit CHECK (reason <> 'free_demo' OR (delta = 1 AND credit_type = 'demo')),
          CONSTRAINT demo_credits_are_never_sold CHECK (reason <> 'purchase' OR credit_type <> 'demo'),
          CONSTRAINT purchase_has_item CHECK (reason <> 'purchase' OR (delta > 0 AND order_item_id IS NOT NULL)),
          CONSTRAINT session_start_consumes_one CHECK (reason <> 'session_start' OR (delta = -1 AND session_id IS NOT NULL)),
          CONSTRAINT session_refund_returns_one CHECK (reason <> 'session_refund' OR (delta = 1 AND session_id IS NOT NULL)),
          CONSTRAINT adjustment_has_actor_and_note CHECK (reason <> 'admin_adjustment' OR (adjusted_by IS NOT NULL AND note IS NOT NULL)),
          CONSTRAINT refund_reversal_has_refund CHECK (reason <> 'refund_reversal' OR (delta < 0 AND refund_id IS NOT NULL)),
          CONSTRAINT expiry_is_negative CHECK (reason <> 'expiry' OR delta < 0)
        );
        -- One free demo per student account (M-2), ever.
        CREATE UNIQUE INDEX credit_ledger_one_free_demo ON credit_ledger (user_id) WHERE reason = 'free_demo';
        CREATE UNIQUE INDEX credit_ledger_one_start_per_session ON credit_ledger (session_id) WHERE reason = 'session_start';
        CREATE UNIQUE INDEX credit_ledger_one_refund_per_session ON credit_ledger (session_id) WHERE reason = 'session_refund';
        CREATE INDEX credit_ledger_user ON credit_ledger (user_id, created_at DESC);
        CREATE INDEX credit_ledger_lot ON credit_ledger (lot_id) WHERE lot_id IS NOT NULL;
        CREATE INDEX credit_ledger_expiring ON credit_ledger (expires_at) WHERE delta > 0 AND expires_at IS NOT NULL;
        CREATE TRIGGER credit_ledger_append_only BEFORE UPDATE OR DELETE ON credit_ledger FOR EACH ROW EXECUTE FUNCTION forbid_update_delete();

        CREATE TABLE credit_balances (
          user_id BIGINT NOT NULL REFERENCES users(id),
          credit_type credit_type NOT NULL,
          balance INT NOT NULL CHECK (balance >= 0),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (user_id, credit_type)
        );

        -- Draws must come from a live lot of the same student and type, and never take it below zero.
        -- The lot row is locked, so two concurrent draws on one lot are serialised.
        CREATE OR REPLACE FUNCTION credit_ledger_check_draw() RETURNS trigger LANGUAGE plpgsql AS $$
        DECLARE lot credit_ledger%ROWTYPE; remaining INT;
        BEGIN
          IF NEW.delta > 0 OR NEW.lot_id IS NULL THEN RETURN NEW; END IF;   -- a draw without a lot fails CHECK grants_are_lots
          SELECT * INTO lot FROM credit_ledger WHERE id = NEW.lot_id FOR UPDATE;
          IF lot.id IS NULL OR lot.delta <= 0 OR lot.user_id <> NEW.user_id OR lot.credit_type <> NEW.credit_type THEN
            RAISE EXCEPTION 'Invalid credit lot %', NEW.lot_id USING ERRCODE = 'check_violation';
          END IF;
          IF NEW.reason <> 'expiry' AND lot.expires_at IS NOT NULL AND lot.expires_at <= now() THEN
            RAISE EXCEPTION 'Credit lot % has expired', NEW.lot_id USING ERRCODE = 'check_violation';
          END IF;
          SELECT lot.delta + COALESCE(sum(delta), 0) INTO remaining FROM credit_ledger WHERE lot_id = NEW.lot_id;
          IF remaining + NEW.delta < 0 THEN
            RAISE EXCEPTION 'Credit lot % has % left', NEW.lot_id, remaining USING ERRCODE = 'check_violation';
          END IF;
          RETURN NEW;
        END $$;
        CREATE TRIGGER credit_ledger_draw BEFORE INSERT ON credit_ledger FOR EACH ROW EXECUTE FUNCTION credit_ledger_check_draw();

        CREATE OR REPLACE FUNCTION credit_ledger_apply_balance() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          -- Ensure the row exists first: a CHECK is evaluated on the proposed INSERT row before ON CONFLICT applies,
          -- so inserting a negative delta directly would fail even when the student has credit.
          INSERT INTO credit_balances (user_id, credit_type, balance) VALUES (NEW.user_id, NEW.credit_type, 0)
          ON CONFLICT (user_id, credit_type) DO NOTHING;
          UPDATE credit_balances SET balance = balance + NEW.delta, updated_at = now()
           WHERE user_id = NEW.user_id AND credit_type = NEW.credit_type;   -- CHECK (balance >= 0) stops overspending
          RETURN NEW;
        END $$;
        CREATE TRIGGER credit_ledger_balance AFTER INSERT ON credit_ledger FOR EACH ROW EXECUTE FUNCTION credit_ledger_apply_balance();

        -- The free demo pays for demo templates only; NPR 500 interview credits pay for full interviews only.
        CREATE OR REPLACE FUNCTION credit_ledger_check_session_type() RETURNS trigger LANGUAGE plpgsql AS $$
        DECLARE p template_purpose;
        BEGIN
          IF NEW.reason NOT IN ('session_start','session_refund') THEN RETURN NEW; END IF;
          SELECT t.purpose INTO p FROM interview_sessions s JOIN interview_templates t ON t.id = s.template_id WHERE s.id = NEW.session_id;
          IF (p = 'demo') <> (NEW.credit_type = 'demo') THEN
            RAISE EXCEPTION 'A % credit cannot pay for a % session', NEW.credit_type, p USING ERRCODE = 'check_violation';
          END IF;
          RETURN NEW;
        END $$;
        CREATE TRIGGER credit_ledger_session_type BEFORE INSERT ON credit_ledger FOR EACH ROW EXECUTE FUNCTION credit_ledger_check_session_type();

        -- Survives account deletion, so deleting and re-creating an account with the same phone can't claim a second demo.
        CREATE TABLE free_demo_claims (
          claim_hash CHAR(64) PRIMARY KEY,          -- HMAC of the verified phone (or Google account id), keyed by OTP_PEPPER
          user_id BIGINT NOT NULL REFERENCES users(id),
          claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        SQL);
    }

    public function down(): void
    {
        DB::unprepared(<<<'SQL'
        DROP TABLE IF EXISTS free_demo_claims, credit_balances, credit_ledger, refunds, payment_webhook_events, payment_attempts,
          order_items, orders, prices, products CASCADE;
        DROP FUNCTION IF EXISTS credit_ledger_check_session_type(), credit_ledger_apply_balance(), credit_ledger_check_draw();
        SQL);
    }
};
