BEGIN;

ALTER TABLE users
    DROP CONSTRAINT IF EXISTS ck_users_currency_code;

ALTER TABLE users
    ADD CONSTRAINT ck_users_currency_code
    CHECK (currency_code IN ('INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD'));

COMMIT;
