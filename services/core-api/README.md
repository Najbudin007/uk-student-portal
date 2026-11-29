# core-api

Laravel 12 (PHP 8.3). The source of truth for accounts, profiles, the question bank, interview sessions, credits and payments (`docs/spec/12`, `docs/spec/13`). API under `/api/v1`; liveness at `/up`.

```bash
cp .env.example .env && php artisan key:generate   # point DB_* at Postgres 16
php artisan migrate --seed                          # reference data + question bank + draft templates
vendor/bin/pest                                     # schema and rule tests, against Postgres (DB interviewready_test)
vendor/bin/pint --test
```

- Migrations are SQL (`database/migrations/2026_11_30_*`); `docs/spec/13` explains them.
- The question bank seed is `database/seeders/data/question_bank.json`. Re-running the seeder is safe; changed wording creates a new version.
- Tests need the `ai_service` role (`infra/docker/postgres/init.sql`).
