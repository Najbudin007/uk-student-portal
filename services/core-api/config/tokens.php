<?php

// docs/spec/03 §5: access 15 min; refresh 30 days, rotating, reuse revokes the whole family.
return [
    'access_ttl_minutes' => 15,
    'refresh_ttl_days' => 30,
    // Staff (docs/spec/03 §5): session 8 h absolute, idle 30 min (access token lifetime; refresh keeps the 8 h cap).
    'admin_access_ttl_minutes' => 30,
    'admin_session_hours' => 8,
];
