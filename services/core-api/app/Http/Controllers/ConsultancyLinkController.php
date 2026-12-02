<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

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

        return response()->json(['data' => ['name' => $c->name, 'city' => $c->city, 'shares' => self::SHARED_BY_DEFAULT]]);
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
            ->where(['l.student_id' => $uid, 'l.status' => 'active'])->first(['c.name', 'c.city', 'l.share_history', 'l.share_recordings', 'l.started_at']);

        return $l ? (array) $l + ['shares' => self::SHARED_BY_DEFAULT] : null;
    }
}
