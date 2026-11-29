<?php

return [
    /*
    | Recording retention (M-4, decided 2026-11-30): 90 days by default, configurable per environment. Students are told
    | the period before recording and can delete earlier; transcripts, scores and feedback are kept separately.
    */
    'recording_retention_days' => (int) env('RECORDING_RETENTION_DAYS', 90),
];
