<?php

namespace App\Interview;

use App\Ai\AiClient;
use App\Billing\Credits;
use App\Exceptions\ApiException;
use App\Jobs\ProcessInterviewEvaluation;
use App\Models\ApplicationProfile;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

/**
 * Server-side interview sessions (docs/spec/12 §7, 13 §2.1). The server is the source of truth for which questions
 * are asked, in what order, and when each was shown, started and ended. The browser timer is for display only.
 */
class SessionService
{
    /** A report needs at least this many answered questions (shorter sessions are abandoned, not graded). */
    public const MIN_ANSWERS_FOR_REPORT = 3;

    /** Sessions with no activity for this long are treated as abandoned so the student can start again. */
    public const STALE_AFTER_MINUTES = 120;

    public function __construct(private Credits $credits, private QuestionSelector $selector, private RecordingStore $store, private AiClient $ai) {}

    /** Create a session: checks credit, records recording consent, snapshots profile + template, selects questions. */
    public function create(User $user, string $templateRef, string $profileId, string $mode, bool $recordingConsent, ?string $ip): object
    {
        if (! $recordingConsent) {
            throw new ApiException(422, 'consent_required', 'Please agree to the recording terms to start the interview.');
        }
        $template = DB::table('interview_templates')->where(fn ($q) => $q->where('public_id', $templateRef)->orWhere('key', $templateRef))
            ->where('status', 'published')->whereNull('deleted_at')->first();
        if (! $template) {
            throw new ApiException(404, 'not_found', 'That interview is not available.');
        }
        $profile = $user->applicationProfiles()->where('public_id', $profileId)->first();
        if (! $profile) {
            throw new ApiException(404, 'not_found', 'Application profile not found.');
        }
        if (! in_array($mode, ['real_conditions', 'practice'], true)) {
            throw new ApiException(422, 'validation_failed', 'Choose real conditions or practice mode.');
        }
        if ($template->university_id && (int) $profile->university_id !== (int) $template->university_id) {
            $uni = DB::table('universities')->where('id', $template->university_id)->value('name');
            throw new ApiException(422, 'university_mismatch', "This interview is for {$uni}. Choose {$uni} as the university in your application first.");
        }
        $type = Credits::typeFor($template->purpose);
        if (! $this->credits->hasLiveCredit($user->id, $type)) {
            throw Credits::paymentRequired($type);
        }
        $this->abandonStale($user->id);
        if ($active = DB::table('interview_sessions')->where('user_id', $user->id)->whereIn('status', ['scheduled', 'in_progress'])->whereNull('deleted_at')->first()) {
            throw new ApiException(409, 'session_active', 'You already have an interview in progress. Finish or end it first.', ['session_id' => $active->public_id]);
        }

        $profileArr = $this->profileSnapshot($profile);
        $seed = Str::random(24);
        $questions = $this->selector->select($template, $profileArr + ['university_id' => $profile->university_id], $user->id, $seed);

        return DB::transaction(function () use ($user, $template, $profile, $profileArr, $mode, $seed, $questions, $ip) {
            $publicId = (string) Str::ulid();
            $sessionId = DB::table('interview_sessions')->insertGetId([
                'public_id' => $publicId, 'user_id' => $user->id, 'application_profile_id' => $profile->id,
                'interview_type_id' => $template->interview_type_id, 'template_id' => $template->id,
                'template_snapshot' => json_encode($this->templateSnapshot($template)),
                'context_snapshot' => json_encode(['profile' => $profileArr, 'verified_facts' => VerifiedFacts::for($profile->university_id)]),
                'format' => $template->format, 'mode' => $mode,
                'consultancy_id' => DB::table('student_consultancy_links')->where(['student_id' => $user->id, 'status' => 'active'])->value('consultancy_id'),
                'status' => 'scheduled', 'seed' => $seed, 'last_activity_at' => now(),
            ]);
            foreach ($questions as $i => $q) {
                DB::table('interview_session_questions')->insert([
                    'session_id' => $sessionId, 'position' => $i + 1, 'question_id' => $q['question_id'], 'question_version_id' => $q['version_id'],
                    'topic_id' => $q['topic_id'], 'text_shown' => $q['text'],
                ]);
            }
            DB::table('consents')->insert(['user_id' => $user->id, 'type' => 'recording', 'version' => config('legal.recording_version'),
                'granted' => true, 'subject_type' => 'interview_session', 'subject_id' => $sessionId, 'ip' => $ip]);
            $profile->forceFill(['last_used_at' => now()])->save();

            return DB::table('interview_sessions')->find($sessionId);
        });
    }

    /** Show the first question and consume the credit in the same transaction (12 §10.3). */
    public function start(object $session): void
    {
        if ($session->status === 'in_progress') {
            return;
        }
        if ($session->status !== 'scheduled') {
            throw new ApiException(409, 'conflict', 'This interview has already finished.');
        }
        DB::transaction(function () use ($session) {
            $locked = DB::table('interview_sessions')->where('id', $session->id)->lockForUpdate()->first();
            if ($locked->status !== 'scheduled') {
                return;
            }
            $purpose = DB::table('interview_templates')->where('id', $session->template_id)->value('purpose');
            $this->credits->consumeForSession($session->user_id, $session->id, Credits::typeFor($purpose));
            DB::table('interview_sessions')->where('id', $session->id)->update(['status' => 'in_progress', 'first_question_shown_at' => now(), 'last_activity_at' => now()]);
            DB::table('interview_session_questions')->where(['session_id' => $session->id, 'position' => 1])->whereNull('shown_at')->update(['shown_at' => now()]);
        });
    }

    /** Mark a question shown. Questions are taken in order: no going back, no skipping ahead (12 §3.1). */
    public function show(object $session, int $position): object
    {
        $this->assertInProgress($session);
        $q = $this->question($session, $position);
        $pending = DB::table('interview_session_questions as sq')->where('sq.session_id', $session->id)->where('sq.position', '<', $position)
            ->whereNotExists(fn ($e) => $e->from('interview_answers as a')->whereColumn('a.session_question_id', 'sq.id')->where('a.is_submitted', true))
            ->whereNull('sq.answer_ended_at')->exists();
        if ($pending) {
            throw new ApiException(409, 'out_of_order', 'Answer the current question first.');
        }
        if (! $q->shown_at) {
            DB::table('interview_session_questions')->where('id', $q->id)->update(['shown_at' => now()]);
        }
        $this->touch($session);

        return $this->question($session, $position);
    }

    /**
     * Begin recording an answer: creates the attempt and returns where to upload it.
     * Real conditions: one attempt (the database refuses a second, 409). Practice: up to 3 attempts.
     */
    public function beginAnswer(object $session, int $position, string $mime): array
    {
        $this->assertInProgress($session);
        if (! in_array($mime, config('interview.allowed_mime'), true)) {
            throw new ApiException(422, 'validation_failed', 'Unsupported recording format.');
        }
        $q = $this->question($session, $position);
        if (! $q->shown_at) {
            throw new ApiException(409, 'out_of_order', 'This question has not been shown yet.');
        }
        if (DB::table('interview_answers')->where(['session_question_id' => $q->id, 'is_submitted' => true])->exists()) {
            throw new ApiException(409, 'already_answered', 'You have already answered this question.');
        }
        $attempt = (int) DB::table('interview_answers')->where('session_question_id', $q->id)->max('attempt_no') + 1;
        if ($session->mode === 'real_conditions' && $attempt > 1) {
            throw new ApiException(409, 'rerecord_not_allowed', 'Re-recording is not allowed in real-conditions mode, just like the real interview.');
        }
        if ($attempt > 3) {
            throw new ApiException(409, 'rerecord_limit', 'You can record each answer up to 3 times in practice mode.');
        }
        $publicId = (string) Str::ulid();
        $userPublic = DB::table('users')->where('id', $session->user_id)->value('public_id');
        $key = $this->store->key((string) $userPublic, $session->public_id, $publicId, $mime);
        DB::transaction(function () use ($q, $publicId, $attempt, $mime, $key) {
            DB::table('interview_answers')->insert(['public_id' => $publicId, 'session_question_id' => $q->id, 'attempt_no' => $attempt,
                'recording_status' => 'pending_upload', 'recording_mime' => $mime, 'recording_key' => $key]);
            DB::table('interview_session_questions')->where('id', $q->id)->update(['answer_started_at' => now(), 'answer_ended_at' => null, 'timed_out' => false]);
        });
        $this->touch($session);

        return ['answer_id' => $publicId, 'attempt' => $attempt, 'upload' => $this->store->uploadTarget($publicId, $key, $mime)];
    }

    /**
     * The student stopped answering. The server stamps the end from its own clock, cut at the limit + grace
     * (12 §7.2), and records whether this attempt is the graded one. The upload can continue in the background while
     * the next question is shown. Idempotent per attempt.
     * $submit = false keeps a practice attempt for review; true makes it the answer that is graded.
     */
    public function stopAnswer(object $session, string $answerId, int $clientDurationMs, bool $submit): array
    {
        $this->assertInProgress($session);
        [$answer, $q] = $this->answer($session, $answerId);
        if ($answer->duration_ms !== null) {
            return ['timed_out' => (bool) $q->timed_out];
        }
        $template = json_decode($session->template_snapshot, true);
        $limitMs = ((int) $template['answer_seconds']) * 1000;
        $started = $q->answer_started_at ? Carbon::parse($q->answer_started_at)->getTimestampMs() : null;
        $elapsed = $started ? now()->getTimestampMs() - $started : $clientDurationMs;
        $timedOut = $elapsed > $limitMs + ((int) config('interview.answer_grace_seconds')) * 1000;
        $duration = max(0, min($clientDurationMs, $elapsed, $limitMs));
        $submit = $session->mode === 'real_conditions' ? true : $submit;

        DB::transaction(function () use ($answer, $q, $duration, $timedOut, $submit, $started, $limitMs) {
            if ($submit) {
                DB::table('interview_answers')->where('session_question_id', $q->id)->where('id', '<>', $answer->id)->update(['is_submitted' => false]);
            }
            DB::table('interview_answers')->where('id', $answer->id)->update(['duration_ms' => $duration, 'is_submitted' => $submit]);
            $endedAt = $timedOut && $started ? Carbon::createFromTimestampMs($started + $limitMs) : now();
            DB::table('interview_session_questions')->where('id', $q->id)->update(['answer_ended_at' => $endedAt, 'timed_out' => $timedOut]);
        });
        $this->touch($session);

        return ['timed_out' => $timedOut];
    }

    /**
     * The browser finished uploading. The server checks the object (exists, size, really WebM/MP4) and sets the
     * retention expiry. Live formats then ask the AI service whether a follow-up is needed.
     * $withoutRecording: the student chose "submit without the recording" after uploads kept failing.
     */
    public function completeAnswer(object $session, string $answerId, ?int $clientDurationMs, bool $submit, bool $withoutRecording = false): array
    {
        $this->assertInProgress($session);
        [$answer, $q] = $this->answer($session, $answerId);
        if ($answer->duration_ms === null) {
            $timing = $this->stopAnswer($session, $answerId, $clientDurationMs ?? 0, $submit);
            [$answer, $q] = $this->answer($session, $answerId);
        } else {
            $timing = ['timed_out' => (bool) $q->timed_out];
        }
        if ($answer->recording_status === 'uploaded') {
            return $timing + ['follow_up' => null, 'questions' => $this->questionList($session)];
        }

        $status = 'uploaded';
        if ($withoutRecording) {
            $status = 'upload_failed';
        } else {
            $key = (string) $answer->recording_key;
            if (! $this->store->exists($key)) {
                throw new ApiException(409, 'upload_missing', 'We have not received your recording yet. Please keep this page open while it uploads.');
            }
            $bytes = $this->store->size($key);
            if ($bytes < 1 || $bytes > (int) config('interview.max_recording_bytes') || ! $this->store->looksLikeMedia($key)) {
                $this->store->delete($key);
                throw new ApiException(422, 'upload_invalid', 'The recording could not be read. Please record your answer again.');
            }
        }
        $update = ['recording_status' => $status];
        if ($status === 'uploaded') {
            $update += ['recording_bytes' => $this->store->size((string) $answer->recording_key), 'uploaded_at' => now(),
                'recording_expires_at' => now()->addDays((int) config('interview.recording_retention_days'))];
        } else {
            $this->store->delete($answer->recording_key);
            $update += ['recording_key' => null];
        }
        DB::table('interview_answers')->where('id', $answer->id)->update($update);
        $this->touch($session);

        $followUp = null;
        if ($answer->is_submitted && $session->format === 'live' && $status === 'uploaded') {
            $followUp = $this->maybeFollowUp($session, $q, $answer->id);
        }

        return $timing + ['follow_up' => $followUp, 'questions' => $this->questionList($session)];
    }

    /** Choose which practice attempt is graded (practice mode only). */
    public function submitAttempt(object $session, string $answerId): void
    {
        $this->assertInProgress($session);
        [$answer, $q] = $this->answer($session, $answerId);
        if ($answer->recording_status !== 'uploaded') {
            throw new ApiException(409, 'upload_missing', 'That recording has not finished uploading.');
        }
        DB::transaction(function () use ($answer, $q) {
            DB::table('interview_answers')->where('session_question_id', $q->id)->update(['is_submitted' => false]);
            DB::table('interview_answers')->where('id', $answer->id)->update(['is_submitted' => true]);
        });
    }

    public function tabLeave(object $session): void
    {
        if ($session->status === 'in_progress') {
            DB::table('interview_sessions')->where('id', $session->id)->increment('tab_leave_count');
        }
    }

    /**
     * Finish the interview. With enough answers it is queued for evaluation; otherwise it ends without a report
     * (an abandoned session is not refunded, M-12).
     */
    public function finish(object $session, bool $endedEarly): object
    {
        if (! in_array($session->status, ['in_progress', 'scheduled'], true)) {
            throw new ApiException(409, 'conflict', 'This interview has already finished.');
        }
        $pending = DB::table('interview_answers as a')->join('interview_session_questions as sq', 'sq.id', '=', 'a.session_question_id')
            ->where(['sq.session_id' => $session->id, 'a.is_submitted' => true, 'a.recording_status' => 'pending_upload'])->count();
        if ($pending > 0) {
            throw new ApiException(409, 'uploads_pending', 'Some answers are still uploading. Keep this page open until they finish.', ['pending' => $pending]);
        }
        $answered = $this->answeredCount($session->id);
        $total = DB::table('interview_session_questions')->where('session_id', $session->id)->where('is_follow_up', false)->count();
        $reason = $endedEarly && $answered < $total ? 'ended_by_student' : 'completed';
        $graded = $answered >= min(self::MIN_ANSWERS_FOR_REPORT, $total);

        DB::table('interview_sessions')->where('id', $session->id)->update([
            'status' => $graded ? 'completed' : 'abandoned', 'ended_at' => now(), 'end_reason' => $reason, 'submitted_at' => now(),
            'last_activity_at' => now(), 'pipeline_state' => $graded ? 'queued' : 'not_started', 'pipeline_queued_at' => $graded ? now() : null,
        ]);
        if ($graded) {
            ProcessInterviewEvaluation::dispatch($session->id);
        }

        return DB::table('interview_sessions')->find($session->id);
    }

    /** Re-queue a failed evaluation (student "Try again" or staff "Re-run"). */
    public function retryEvaluation(object $session): void
    {
        if (! in_array($session->pipeline_state, ['failed'], true)) {
            throw new ApiException(409, 'conflict', 'This interview is not waiting for a retry.');
        }
        DB::table('interview_sessions')->where('id', $session->id)->update(['status' => 'completed', 'pipeline_state' => 'queued',
            'pipeline_error' => null, 'pipeline_queued_at' => now(), 'pipeline_finished_at' => null]);
        ProcessInterviewEvaluation::dispatch($session->id);
    }

    public function answeredCount(int $sessionId): int
    {
        return DB::table('interview_answers as a')->join('interview_session_questions as sq', 'sq.id', '=', 'a.session_question_id')
            ->where(['sq.session_id' => $sessionId, 'a.is_submitted' => true])->count();
    }

    /** @return list<array<string, mixed>> */
    public function questionList(object $session): array
    {
        $rows = DB::table('interview_session_questions as sq')->leftJoin('interview_topics as t', 't.id', '=', 'sq.topic_id')
            ->where('sq.session_id', $session->id)->orderBy('sq.position')
            ->get(['sq.id', 'sq.position', 'sq.text_shown', 'sq.is_follow_up', 'sq.shown_at', 'sq.answer_started_at', 'sq.answer_ended_at', 'sq.timed_out', 't.code as topic']);
        $answers = DB::table('interview_answers')->whereIn('session_question_id', $rows->pluck('id'))->orderBy('attempt_no')->get()->groupBy('session_question_id');

        return $rows->map(fn ($r) => [
            'position' => (int) $r->position, 'text' => $r->text_shown, 'topic' => $r->topic, 'is_follow_up' => (bool) $r->is_follow_up,
            'shown_at' => $r->shown_at, 'answer_started_at' => $r->answer_started_at, 'answer_ended_at' => $r->answer_ended_at, 'timed_out' => (bool) $r->timed_out,
            'attempts' => ($answers[$r->id] ?? collect())->map(fn ($a) => ['id' => $a->public_id, 'attempt' => (int) $a->attempt_no,
                'status' => $a->recording_status, 'submitted' => (bool) $a->is_submitted, 'duration_ms' => $a->duration_ms])->values()->all(),
        ])->values()->all();
    }

    /** Live formats: ask the AI service whether this answer needs a follow-up; insert it right after (12 §7.2). */
    private function maybeFollowUp(object $session, object $q, int $answerDbId): ?array
    {
        $template = json_decode($session->template_snapshot, true);
        $used = DB::table('interview_session_questions')->where(['session_id' => $session->id, 'is_follow_up' => true])->count();
        if ($used >= (int) $template['max_follow_ups'] || $q->is_follow_up) {
            return null;
        }
        $answer = DB::table('interview_answers')->find($answerDbId);
        try {
            $turn = $this->ai->turn($session->id, $q->id, ['answer_id' => $answer->id, 'url' => $this->store->internalReadUrl($answer->public_id, (string) $answer->recording_key), 'mime' => $answer->recording_mime, 'duration_ms' => (int) $answer->duration_ms]);
        } catch (Throwable $e) {
            Log::warning('interview.follow_up_unavailable', ['session' => $session->public_id, 'error' => $e->getMessage()]);

            return null;   // no follow-up is always a safe outcome
        }
        $text = trim((string) ($turn['follow_up'] ?? ''));
        if ($text === '') {
            return null;
        }

        return DB::transaction(function () use ($session, $q, $text) {
            // Make room after the current question. Two steps because (session_id, position) is unique.
            DB::table('interview_session_questions')->where('session_id', $session->id)->where('position', '>', $q->position)
                ->update(['position' => DB::raw('-(position + 1)')]);
            DB::table('interview_session_questions')->where('session_id', $session->id)->where('position', '<', 0)
                ->update(['position' => DB::raw('-position')]);
            DB::table('interview_session_questions')->insert([
                'session_id' => $session->id, 'position' => $q->position + 1, 'parent_id' => $q->id, 'is_follow_up' => true,
                'topic_id' => $q->topic_id, 'text_shown' => Str::limit($text, 990),
            ]);

            return ['position' => $q->position + 1, 'text' => $text];
        });
    }

    private function assertInProgress(object $session): void
    {
        if ($session->status !== 'in_progress') {
            throw new ApiException(409, 'not_in_progress', 'This interview is not in progress.');
        }
    }

    private function question(object $session, int $position): object
    {
        return DB::table('interview_session_questions')->where(['session_id' => $session->id, 'position' => $position])->first()
            ?? throw new ApiException(404, 'not_found', 'Question not found.');
    }

    /** @return array{0: object, 1: object} */
    private function answer(object $session, string $answerId): array
    {
        $answer = DB::table('interview_answers as a')->join('interview_session_questions as sq', 'sq.id', '=', 'a.session_question_id')
            ->where('sq.session_id', $session->id)->where('a.public_id', $answerId)->select('a.*')->first()
            ?? throw new ApiException(404, 'not_found', 'Answer not found.');

        return [$answer, DB::table('interview_session_questions')->find($answer->session_question_id)];
    }

    private function touch(object $session): void
    {
        DB::table('interview_sessions')->where('id', $session->id)->update(['last_activity_at' => now()]);
    }

    private function abandonStale(int $userId): void
    {
        DB::table('interview_sessions')->where('user_id', $userId)->whereIn('status', ['scheduled', 'in_progress'])
            ->where('last_activity_at', '<', now()->subMinutes(self::STALE_AFTER_MINUTES))
            ->update(['status' => 'abandoned', 'ended_at' => now(), 'end_reason' => 'timed_out']);
    }

    /** The application profile as declared at the start (13 §2.1). No names: the interviewer doesn't need them (rule 17). */
    private function profileSnapshot(object $p): array
    {
        $row = collect($p->only(ApplicationProfile::FIELDS))->all();
        $row['modules'] = array_values($p->modules ?? []);

        return $row;
    }

    private function templateSnapshot(object $t): array
    {
        $slots = DB::table('interview_template_slots as s')->join('interview_topics as t', 't.id', '=', 's.topic_id')
            ->where('s.template_id', $t->id)->orderBy('s.position')->get(['t.code as topic', 's.question_count']);

        return ['key' => $t->key, 'name' => $t->name, 'purpose' => $t->purpose, 'format' => $t->format, 'question_count' => (int) $t->question_count,
            'prep_seconds' => (int) $t->prep_seconds, 'answer_seconds' => (int) $t->answer_seconds, 'max_follow_ups' => (int) $t->max_follow_ups,
            'id_check' => (bool) $t->id_check, 'shuffle_after_intro' => (bool) $t->shuffle_after_intro, 'version' => (int) $t->version,
            'interview_type' => DB::table('interview_types')->where('id', $t->interview_type_id)->value('code'), 'slots' => $slots->all(),
            // The pattern as it was when this session started (docs/spec/15): later versions never change it.
            'pattern_id' => $t->public_id, 'family_key' => $t->family_key, 'interaction_style' => $t->interaction_style,
            'stages' => json_decode($t->stages, true) ?: [], 'presentation' => json_decode($t->presentation, true) ?: [],
            'interviewer' => json_decode($t->interviewer, true) ?: [], 'report_format' => $t->report_format, 'rubric_id' => $t->rubric_id,
            'university' => $t->university_id ? DB::table('universities')->where('id', $t->university_id)->value('name') : null,
            'guidance_summary' => $t->guidance_summary];
    }
}
