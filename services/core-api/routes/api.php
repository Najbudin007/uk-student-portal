<?php

/*
| Public API, served under /api/v1 (docs/spec/01 §3). Routes arrive phase by phase (docs/spec/12 §13):
| Phase 1 auth and application profiles, Phase 2 admin question bank, Phase 3 interview sessions, ...
| Liveness is GET /up (framework health route).
*/
