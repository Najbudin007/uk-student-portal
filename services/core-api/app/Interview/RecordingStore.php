<?php

namespace App\Interview;

use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

/**
 * Private recording storage (rule 16). Only object keys are stored in the database, never URLs.
 *
 * s3:    presigned PUT (10 min, fixed content type) and presigned GET (≤ 5 min) on a private bucket.
 * local: the same contract through temporary signed routes on core-api (development without object storage).
 *        Files sit in storage/app/private, outside any public directory.
 */
class RecordingStore
{
    public function key(string $userPublicId, string $sessionPublicId, string $answerPublicId, string $mime): string
    {
        $ext = str_ends_with($mime, 'mp4') ? 'mp4' : 'webm';

        return config('interview.recordings_prefix')."/{$userPublicId}/{$sessionPublicId}/{$answerPublicId}.{$ext}";
    }

    public function isS3(): bool
    {
        return config('interview.recordings_disk') === 's3';
    }

    public function disk(): Filesystem
    {
        return Storage::disk($this->isS3() ? 's3' : 'local');
    }

    /** @return array{method: string, url: string, headers: array<string, string>, expires_at: string} */
    public function uploadTarget(string $answerPublicId, string $key, string $mime): array
    {
        $ttl = now()->addSeconds((int) config('interview.upload_url_ttl_seconds'));
        if ($this->isS3()) {
            ['url' => $url, 'headers' => $headers] = $this->disk()->temporaryUploadUrl($key, $ttl, ['ContentType' => $mime]);

            return ['method' => 'PUT', 'url' => $url, 'headers' => array_map(fn ($v) => is_array($v) ? implode(',', $v) : (string) $v, $headers) + ['Content-Type' => $mime], 'expires_at' => $ttl->toIso8601String()];
        }

        // Relative signature: the web app relays it to core-api (the student's browser never talks to core-api directly).
        return ['method' => 'PUT', 'url' => URL::temporarySignedRoute('recordings.upload', $ttl, ['answer' => $answerPublicId], absolute: false),
            'headers' => ['Content-Type' => $mime], 'expires_at' => $ttl->toIso8601String()];
    }

    /** Signed playback/download URL, valid ≤ 5 minutes. Callers must check ownership first. */
    public function readUrl(string $answerPublicId, string $key, int $ttlSeconds = 0): array
    {
        $ttl = now()->addSeconds(min($ttlSeconds ?: (int) config('interview.playback_url_ttl_seconds'), 300));
        $url = $this->isS3()
            ? $this->disk()->temporaryUrl($key, $ttl)
            : URL::temporarySignedRoute('recordings.read', $ttl, ['answer' => $answerPublicId], absolute: false);

        return ['url' => $url, 'expires_at' => $ttl->toIso8601String()];
    }

    /** For server-to-server readers (the AI service): an absolute URL it can fetch directly. */
    public function internalReadUrl(string $answerPublicId, string $key): string
    {
        $url = $this->readUrl($answerPublicId, $key)['url'];

        return $this->isS3() ? $url : rtrim((string) config('interview.internal_base_url'), '/').$url;
    }

    public function exists(string $key): bool
    {
        return $this->disk()->exists($key);
    }

    public function size(string $key): int
    {
        return (int) $this->disk()->size($key);
    }

    public function delete(?string $key): void
    {
        if ($key) {
            $this->disk()->delete($key);
        }
    }

    /** Reads the first bytes, to check the container really is WebM/MP4 (not just what the client claimed). */
    public function looksLikeMedia(string $key): bool
    {
        $stream = $this->disk()->readStream($key);
        if (! $stream) {
            return false;
        }
        $head = (string) fread($stream, 16);
        fclose($stream);

        return str_starts_with($head, "\x1A\x45\xDF\xA3")          // EBML (WebM/Matroska)
            || substr($head, 4, 4) === 'ftyp';                      // ISO BMFF (MP4)
    }
}
