<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Interview\RecordingStore;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Local-disk stand-in for presigned S3 URLs (RECORDINGS_DISK=local). Both routes need a valid temporary signature,
 * which is only issued after an ownership check (upload: 10 minutes; playback: ≤ 5 minutes). Never used with s3.
 */
class RecordingController extends Controller
{
    public function __construct(private RecordingStore $store) {}

    public function upload(Request $request, string $answer): Response
    {
        abort_if($this->store->isS3(), 404);
        $a = DB::table('interview_answers')->where('public_id', $answer)->first() ?? throw new ApiException(404, 'not_found', 'Not found.');
        if ($a->recording_status !== 'pending_upload' || ! $a->recording_key) {
            throw new ApiException(409, 'conflict', 'This recording has already been uploaded.');
        }
        $type = strtolower(trim(explode(';', (string) $request->header('Content-Type'))[0]));
        if ($type !== $a->recording_mime) {
            throw new ApiException(415, 'unsupported_media_type', 'Unexpected recording type.');
        }
        $max = (int) config('interview.max_recording_bytes');
        if ((int) $request->header('Content-Length', '0') > $max) {
            throw new ApiException(413, 'too_large', 'The recording is too large.');
        }
        $in = $request->getContent(true);
        $tmp = fopen('php://temp', 'w+b');
        $bytes = 0;
        while (! feof($in)) {
            $chunk = fread($in, 1 << 20);
            $bytes += strlen((string) $chunk);
            if ($bytes > $max) {
                throw new ApiException(413, 'too_large', 'The recording is too large.');
            }
            fwrite($tmp, (string) $chunk);
        }
        rewind($tmp);
        $this->store->disk()->writeStream($a->recording_key, $tmp);

        return response()->noContent();
    }

    public function read(Request $request, string $answer): StreamedResponse
    {
        abort_if($this->store->isS3(), 404);
        $a = DB::table('interview_answers')->where('public_id', $answer)->where('recording_status', 'uploaded')->first();
        if (! $a || ! $a->recording_key || ! $this->store->exists($a->recording_key)) {
            throw new ApiException(404, 'not_found', 'This recording is no longer available.');
        }

        return $this->store->disk()->response($a->recording_key, null, [
            'Content-Type' => $a->recording_mime, 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
