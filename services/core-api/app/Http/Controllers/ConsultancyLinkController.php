<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * A student joins their consultancy with its invite code (docs/spec/11 §4.2, defaults D-1, D-2 accepted 2026-12-02).
 * One active consultancy at a time. Joining needs an explicit consent naming exactly what the consultancy will see; the
 * student can leave at any time, which hides their data from the consultancy (rule 10).
 */
class ConsultancyLinkController extends Controller
{
    public const SHARED_BY_DEFAULT = ['interview scores and readiness', 'red flags and feedback', 'transcripts of your answers'];

    public function show(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->current($request->user()->id)]);
    }

    /** Look up a code before joining, so the consent screen can name the consultancy. */
    public function lookup(Request $request): JsonResponse
    {
        $c = $this->joinable((string) $request->query('code'));

        return response()->json(['data' => ['id' => $c->public_id, 'name' => $c->name, 'city' => $c->city, 'logo_url' => self::logoUrl($c->public_id, $c->logo_path), 'shares' => self::SHARED_BY_DEFAULT]]);
    }

    public function join(Request $request): JsonResponse
    {
        $d = $request->validate(['code' => ['required', 'string', 'max:16'], 'consent' => ['required', 'accepted'],
            'share_history' => ['sometimes', 'boolean'], 'share_recordings' => ['sometimes', 'boolean']]);
        $c = $this->joinable($d['code']);
        $uid = $request->user()->id;
        DB::transaction(function () use ($c, $d, $uid, $request) {
            $active = DB::table('student_consultancy_links')->where(['student_id' => $uid, 'status' => 'active'])->lockForUpdate()->first();
            if ($active && (int) $active->consultancy_id === (int) $c->id) {
                throw new ApiException(409, 'already_linked', 'You are already linked to this consultancy.');
            }
            if ($active) {
                DB::table('student_consultancy_links')->where('id', $active->id)->update(['status' => 'ended', 'ended_at' => now(), 'ended_reason' => 'switched consultancy']);
            }
            $consent = DB::table('consents')->insertGetId(['user_id' => $uid, 'type' => 'share_interview_data_with_consultancy', 'version' => '2026-12',
                'granted' => true, 'subject_type' => 'consultancy', 'subject_id' => $c->id, 'ip' => $request->ip()]);
            DB::table('student_consultancy_links')->insert(['student_id' => $uid, 'consultancy_id' => $c->id, 'status' => 'active', 'source' => 'invite_code',
                'share_history' => (bool) ($d['share_history'] ?? false), 'share_recordings' => (bool) ($d['share_recordings'] ?? false), 'consent_id' => $consent]);
        });
        Audit::log('consultancy.joined', $uid, 'student', 'consultancy', $c->id);

        return response()->json(['data' => $this->current($uid)], 201);
    }

    /** Leave: ends the link and withdraws the sharing consent. */
    public function leave(Request $request): Response
    {
        $uid = $request->user()->id;
        $active = DB::table('student_consultancy_links')->where(['student_id' => $uid, 'status' => 'active'])->first()
            ?? throw new ApiException(404, 'not_found', 'You are not linked to a consultancy.');
        DB::transaction(function () use ($active, $uid, $request) {
            DB::table('student_consultancy_links')->where('id', $active->id)->update(['status' => 'ended', 'ended_at' => now(), 'ended_reason' => 'left by student']);
            DB::table('consents')->insert(['user_id' => $uid, 'type' => 'share_interview_data_with_consultancy', 'version' => '2026-12', 'granted' => false,
                'subject_type' => 'consultancy', 'subject_id' => $active->consultancy_id, 'ip' => $request->ip()]);
        });
        Audit::log('consultancy.left', $uid, 'student', 'consultancy', $active->consultancy_id);

        return response()->noContent();
    }

    private function joinable(string $code): object
    {
        $code = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $code));
        $c = DB::table('consultancies')->where('invite_code', $code)->whereNull('deleted_at')->first();
        if (! $c || $c->status !== 'approved') {
            throw new ApiException(404, 'invalid_code', 'That consultancy code is not valid. Check it with your consultancy.');
        }

        return $c;
    }

    private function current(int $uid): ?array
    {
        $l = DB::table('student_consultancy_links as l')->join('consultancies as c', 'c.id', '=', 'l.consultancy_id')
            ->where(['l.student_id' => $uid, 'l.status' => 'active'])->first(['c.public_id', 'c.logo_path', 'c.name', 'c.city', 'l.share_history', 'l.share_recordings', 'l.started_at']);
        if (! $l) {
            return null;
        }

        return ['id' => $l->public_id, 'name' => $l->name, 'city' => $l->city, 'share_history' => $l->share_history, 'share_recordings' => $l->share_recordings, 'started_at' => $l->started_at,
            'logo_url' => self::logoUrl($l->public_id, $l->logo_path), 'shares' => self::SHARED_BY_DEFAULT];
    }

    /** D-11: an approved consultancy's logo, public (it is shown on its invite page and to its students). */
    public function logo(string $id): StreamedResponse
    {
        $c = DB::table('consultancies')->where('public_id', $id)->where('status', 'approved')->whereNull('deleted_at')->first(['logo_path']);
        $disk = Storage::disk(config('partner.logo_disk'));
        abort_unless($c && $c->logo_path && $disk->exists($c->logo_path), 404);
        $mime = ['png' => 'image/png', 'jpg' => 'image/jpeg', 'webp' => 'image/webp'][pathinfo($c->logo_path, PATHINFO_EXTENSION)] ?? 'application/octet-stream';

        return $disk->response($c->logo_path, null, ['Content-Type' => $mime, 'Cache-Control' => 'public, max-age=3600', 'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'"]);
    }

    public static function logoUrl(string $publicId, ?string $path): ?string
    {
        return $path ? '/api/v1/consultancies/'.$publicId.'/logo?v='.substr(md5($path), 0, 8) : null;
    }
}
