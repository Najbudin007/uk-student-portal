<?php

namespace App\Console\Commands;

use App\Interview\RecordingStore;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/** Deletes recordings past their retention date (M-4, RECORDING_RETENTION_DAYS). Transcripts and feedback are kept. */
class ExpireRecordings extends Command
{
    protected $signature = 'recordings:expire {--limit=500}';

    protected $description = 'Delete interview recordings whose retention period has ended';

    public function handle(RecordingStore $store): int
    {
        $rows = DB::table('interview_answers')->where('recording_status', 'uploaded')->where('recording_expires_at', '<=', now())
            ->orderBy('recording_expires_at')->limit((int) $this->option('limit'))->get(['id', 'recording_key']);
        foreach ($rows as $r) {
            $store->delete($r->recording_key);
            DB::table('interview_answers')->where('id', $r->id)->update(['recording_status' => 'expired', 'recording_key' => null, 'recording_deleted_at' => now()]);
        }
        // Attempts that were never uploaded: nothing to keep after a day.
        DB::table('interview_answers')->where('recording_status', 'pending_upload')->where('created_at', '<', now()->subDay())
            ->update(['recording_status' => 'upload_failed']);
        $this->info("Expired {$rows->count()} recording(s).");

        return self::SUCCESS;
    }
}
