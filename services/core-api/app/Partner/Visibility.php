<?php

namespace App\Partner;

use App\Exceptions\ApiException;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * What a consultancy team member may see (rule 10, 11 §4.2, D-2). Visibility comes from the student's consent, not
 * from the link alone:
 * - only students with an ACTIVE link to this consultancy that carries a sharing consent (leaving ends it at once);
 * - counsellors see only students assigned to them; viewers see aggregate numbers only (11 §3.1);
 * - interviews from before the link only if the student chose "share my previous interviews";
 * - recordings only if the student opted in (D-2); contact details are never shared.
 * Every query also filters by consultancy_id explicitly; row-level security is the backstop, not the mechanism.
 */
final class Visibility
{
    /** Active, consented links this member may see. */
    public function links(object $member): Builder
    {
        return DB::table('student_consultancy_links as l')
            ->where(['l.consultancy_id' => $member->consultancy_id, 'l.status' => 'active'])->whereNotNull('l.consent_id')
            ->when($member->role === 'consultancy_counsellor', fn ($q) => $q->where('l.assigned_member_id', $member->member_id));
    }

    /** Interview sessions of those students that the student has shared (started, not deleted). */
    public function sessions(object $member): Builder
    {
        return $this->links($member)->join('interview_sessions as s', 's.user_id', '=', 'l.student_id')
            ->whereNull('s.deleted_at')->whereNotNull('s.first_question_shown_at')
            ->where(fn ($q) => $q->where('l.share_history', true)->orWhereColumn('s.created_at', '>=', 'l.started_at'));
    }

    public function link(object $member, string $studentPublicId): object
    {
        $this->denyViewer($member);

        return $this->links($member)->join('users as u', 'u.id', '=', 'l.student_id')->where('u.public_id', $studentPublicId)->whereNull('u.deleted_at')
            ->first(['l.*', 'u.public_id as student_public_id', 'u.first_name', 'u.last_name'])
            ?? throw new ApiException(404, 'not_found', 'Not found.');
    }

    public function session(object $member, object $link, string $sessionPublicId): object
    {
        return DB::table('interview_sessions as s')->where(['s.user_id' => $link->student_id, 's.public_id' => $sessionPublicId])
            ->whereNull('s.deleted_at')->whereNotNull('s.first_question_shown_at')
            ->when(! $link->share_history, fn ($q) => $q->where('s.created_at', '>=', $link->started_at))
            ->first(['s.*']) ?? throw new ApiException(404, 'not_found', 'Not found.');
    }

    public function denyViewer(object $member): void
    {
        if ($member->role === 'consultancy_viewer') {
            throw new ApiException(403, 'forbidden', 'Viewers see the dashboard only.');
        }
    }
}
