<?php

namespace App\Interview;

use App\Exceptions\ApiException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;

/**
 * Picks the questions for one session (docs/spec/12 §6.2). Pure reads; the caller stores the result.
 *
 *  1. The template's slots give topic, count and difficulty range.
 *  2. Eligible: approved, tagged for this interview, matching level, conditions met, general or for this university
 *     (university-specific preferred when the template says so). Rule 18: only approved questions, whose approval the
 *     database allows only with a verified source for this interview.
 *  3. No repeats from the student's last N sessions of the same interview; if a slot runs dry, the question asked
 *     longest ago is used.
 *  4. Weak topics from the last evaluated session (< threshold) get one extra question. Extras are capped at 2 per
 *     session and never added to the free demo (its 4 questions are the product, M-3).
 *  5. Recorded formats shuffle everything after the first question; live formats keep the slot order.
 *  6. Seeded: the same seed, profile and history always give the same questions.
 */
class QuestionSelector
{
    public const MAX_EXTRA_FOR_WEAK_TOPICS = 2;

    /**
     * @param  array<string, mixed>  $profile  application profile row as array
     * @return list<array{question_id: int, version_id: int, topic_id: int, text: string}>
     */
    public function select(object $template, array $profile, int $userId, string $seed): array
    {
        $rng = new Randomizer(new Xoshiro256StarStar(hash('sha256', $seed, true)));
        $slots = DB::table('interview_template_slots')->where('template_id', $template->id)->orderBy('position')->get();
        $recent = $this->recentlyAsked($userId, (int) $template->interview_type_id);
        $lastAsked = $this->lastAskedAt($userId, (int) $template->interview_type_id);
        $weak = $template->purpose === 'demo' ? [] : $this->weakTopics($userId, (int) $template->interview_type_id);

        $picked = [];
        $used = [];
        $extras = 0;
        foreach ($slots as $slot) {
            $want = (int) $slot->question_count;
            if ($extras < self::MAX_EXTRA_FOR_WEAK_TOPICS && in_array((int) $slot->topic_id, $weak, true)) {
                $want++;
                $extras++;
            }
            $pool = $this->eligible($template, $slot, $profile)->reject(fn ($q) => isset($used[$q->id]));
            $fresh = $pool->reject(fn ($q) => isset($recent[$q->id]))->values();
            $stale = $pool->filter(fn ($q) => isset($recent[$q->id]))
                ->sortBy(fn ($q) => $lastAsked[$q->id] ?? '')->values();   // asked longest ago first

            $chosen = $this->preferUniversity($template, $fresh, $want, $rng);
            foreach ($stale as $q) {
                if (count($chosen) >= $want) {
                    break;
                }
                $chosen[] = $q;
            }
            foreach ($chosen as $q) {
                $text = Placeholders::fill($q->text, $profile);
                if ($text === null) {
                    continue;
                }
                $used[$q->id] = true;
                $picked[] = ['question_id' => (int) $q->id, 'version_id' => (int) $q->version_id, 'topic_id' => (int) $q->topic_id, 'text' => $text];
            }
        }

        if (count($picked) < max(1, (int) ceil(((int) $template->question_count) * 0.75))) {
            throw new ApiException(503, 'question_pool_too_small',
                'This interview is not available yet: there are not enough approved questions for it. Please try another format.');
        }
        if ($template->shuffle_after_intro && count($picked) > 2) {
            $first = array_shift($picked);
            $picked = [$first, ...$rng->shuffleArray($picked)];
        }

        return $picked;
    }

    /** @return Collection<int, object> */
    private function eligible(object $template, object $slot, array $profile): Collection
    {
        $q = DB::table('interview_questions as q')
            ->join('interview_question_versions as v', 'v.id', '=', 'q.current_version_id')
            ->join('interview_question_types as qt', fn ($j) => $j->on('qt.question_id', '=', 'q.id')->where('qt.interview_type_id', $template->interview_type_id))
            ->where('q.status', 'approved')->whereNull('q.deleted_at')
            ->where('q.topic_id', $slot->topic_id)
            ->where(fn ($w) => $w->whereNull('q.study_level')->orWhere('q.study_level', $profile['study_level']))
            ->where(fn ($w) => $w->whereNull('q.university_id')->when($profile['university_id'] ?? null, fn ($w2, $uid) => $w2->orWhere('q.university_id', $uid)))
            ->when($slot->min_difficulty, fn ($w, $d) => $w->where(fn ($x) => $x->whereNull('q.difficulty')->orWhere('q.difficulty', '>=', $d)))
            ->when($slot->max_difficulty, fn ($w, $d) => $w->where(fn ($x) => $x->whereNull('q.difficulty')->orWhere('q.difficulty', '<=', $d)))
            ->orderBy('q.id')
            ->get(['q.id', 'q.topic_id', 'q.university_id', 'v.id as version_id', 'v.text', 'v.condition']);

        return $q->filter(fn ($row) => Conditions::met(json_decode((string) $row->condition, true) ?: [], $profile))->values();
    }

    /** @param Collection<int, object> $fresh @return list<object> */
    private function preferUniversity(object $template, Collection $fresh, int $want, Randomizer $rng): array
    {
        $shuffled = $rng->shuffleArray($fresh->all());
        if ($template->prefer_university_questions) {
            usort($shuffled, fn ($a, $b) => ($b->university_id !== null) <=> ($a->university_id !== null));
        }

        return array_slice($shuffled, 0, $want);
    }

    /** @return array<int, true> question ids asked in the last N sessions of this interview type */
    private function recentlyAsked(int $userId, int $typeId): array
    {
        $sessions = DB::table('interview_sessions')->where(['user_id' => $userId, 'interview_type_id' => $typeId])
            ->whereNotNull('first_question_shown_at')->whereNull('deleted_at')
            ->orderByDesc('created_at')->limit((int) config('interview.no_repeat_sessions'))->pluck('id');

        return DB::table('interview_session_questions')->whereIn('session_id', $sessions)->whereNotNull('question_id')
            ->pluck('question_id')->mapWithKeys(fn ($id) => [(int) $id => true])->all();
    }

    /** @return array<int, string> question id => last time this student was asked it */
    private function lastAskedAt(int $userId, int $typeId): array
    {
        return DB::table('interview_session_questions as sq')->join('interview_sessions as s', 's.id', '=', 'sq.session_id')
            ->where(['s.user_id' => $userId, 's.interview_type_id' => $typeId])->whereNotNull('sq.question_id')
            ->groupBy('sq.question_id')->selectRaw('sq.question_id, max(s.created_at) as last')
            ->pluck('last', 'question_id')->mapWithKeys(fn ($v, $k) => [(int) $k => (string) $v])->all();
    }

    /** @return list<int> topic ids the student averaged below the threshold on in their last evaluated session */
    private function weakTopics(int $userId, int $typeId): array
    {
        $eval = DB::table('interview_evaluations as e')->join('interview_sessions as s', 's.id', '=', 'e.session_id')
            ->where(['s.user_id' => $userId, 's.interview_type_id' => $typeId, 'e.is_current' => true])->whereNull('s.deleted_at')
            ->orderByDesc('e.completed_at')->value('e.id');
        if (! $eval) {
            return [];
        }

        return DB::table('interview_answer_feedback as f')->join('interview_session_questions as sq', 'sq.id', '=', 'f.session_question_id')
            ->where('f.evaluation_id', $eval)->groupBy('sq.topic_id')
            ->havingRaw('avg(f.score) < ?', [(int) config('interview.weak_topic_threshold')])
            ->pluck('sq.topic_id')->map(fn ($t) => (int) $t)->all();
    }
}
