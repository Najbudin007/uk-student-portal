<?php

// docs/spec/03 §5: access 15 min; refresh 30 days, rotating, reuse revokes the whole family.
return [
    'access_ttl_minutes' => 15,
    'refresh_ttl_days' => 30,
];
