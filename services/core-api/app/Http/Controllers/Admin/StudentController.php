<?php

namespace App\Http\Controllers\Admin;

use App\Billing\Credits;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Students (docs/spec/12 §11): search, view sessions and credits, adjust credits with a mandatory reason. */
class StudentController extends Controller
{
    public function __construct(private Credits $credits) {}

    public function index(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        // Super admins see every tenant's students; filter by consultancy, or "none" for direct students.
        $tenant = (string) $request->query('consultancy', '');
        $rows = DB::table('users as u')->leftJoin('student_consultancy_links as l', fn ($j) => $j->on('l.student_id', '=', 'u.id')->where('l.status', 'active'))
            ->leftJoin('consultancies as c', 'c.id', '=', 'l.consultancy_id')
            ->where('u.type', 'student')->whereNull('u.deleted_at')
            ->when($q !== '', fn ($w) => $w->where(fn ($x) => $x->where('u.first_name', 'ilike', "%{$q}%")->orWhere('u.last_name', 'ilike', "%{$q}%")
                ->orWhere('u.email', 'ilike', "%{$q}%")->orWhere('u.phone_e164', 'like', '%'.preg_replace('/\D/', '', $q).'%')))
            ->when($tenant === 'none', fn ($w) => $w->whereNull('l.id'))
            ->when($tenant !== '' && $tenant !== 'none', fn ($w) => $w->where('c.public_id', $tenant))
            ->orderByDesc('u.id')->limit(100)
            ->get(['u.id', 'u.public_id', 'u.first_name', 'u.last_name', 'u.email', 'u.phone_e164', 'u.status', 'u.created_at', 'c.name as consultancy', 'c.public_id as consultancy_id']);
        Audit::log('students.searched', $request->user()->id, 'staff', null, null, $q !== '' ? 'query' : null);

        return response()->json(['data' => $rows->map(fn ($u) => [
            'id' => $u->public_id, 'name' => trim($u->first_name.' '.$u->last_name), 'email' => $u->email,
            'phone_masked' => $u->phone_e164 ? substr($u->phone_e164, 0, 4).'•••••'.substr($u->phone_e164, -2) : null,
            'status' => $u->status, 'created_at' => $u->created_at, 'credits' => $this->credits->balances((int) $u->id),
            'consultancy' => $u->consultancy, 'consultancy_id' => $u->consultancy_id,
        ])->values()]);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $u = $this->student($id);
        $sessions = DB::table('interview_sessions as s')->join('interview_types as it', 'it.id', '=', 's.interview_type_id')
            ->leftJoin('interview_evaluations as e', fn ($j) => $j->on('e.session_id', '=', 's.id')->where('e.is_current', true))
            ->where('s.user_id', $u->id)->whereNull('s.deleted_at')->orderByDesc('s.id')->limit(100)
            ->get(['s.public_id', 's.status', 's.pipeline_state', 's.created_at', 's.ended_at', 'it.name as interview_type', 'e.overall_score', 'e.needs_review']);
        $ledger = DB::table('credit_ledger')->where('user_id', $u->id)->orderByDesc('id')->limit(100)
            ->get(['created_at', 'credit_type', 'delta', 'reason', 'note', 'expires_at']);
        Audit::log('student.viewed', $request->user()->id, 'staff', 'user', $u->id);

        return response()->json(['data' => ['id' => $u->public_id, 'name' => trim($u->first_name.' '.$u->last_name), 'status' => $u->status,
            'created_at' => $u->created_at, 'credits' => $this->credits->balances((int) $u->id), 'sessions' => $sessions, 'ledger' => $ledger,
            'consultancies' => DB::table('student_consultancy_links as l')->join('consultancies as c', 'c.id', '=', 'l.consultancy_id')->where('l.student_id', $u->id)
                ->orderByDesc('l.started_at')->get(['c.public_id as id', 'c.name', 'l.status', 'l.started_at', 'l.ended_at', 'l.share_history', 'l.share_recordings']),
            'orders' => DB::table('orders')->where('user_id', $u->id)->orderByDesc('id')->limit(50)->get(['public_id', 'status', 'currency', 'total_minor', 'created_at', 'paid_at'])]]);
    }

    public function adjustCredits(Request $request, string $id): JsonResponse
    {
        $data = $request->validate(['credit_type' => ['required', 'in:interview'], 'delta' => ['required', 'integer', 'between:-10,10', 'not_in:0'],
            'reason' => ['required', 'string', 'min:5', 'max:290']]);
        $u = $this->student($id);
        $this->credits->adjust((int) $u->id, $data['credit_type'], (int) $data['delta'], $request->user()->id, $data['reason']);
        Audit::log('credits.adjusted', $request->user()->id, 'staff', 'user', $u->id, $data['reason'], null, ['delta' => $data['delta']]);

        return $this->show($request, $id);
    }

    private function student(string $id): object
    {
        return DB::table('users')->where(['public_id' => $id, 'type' => 'student'])->whereNull('deleted_at')->first()
            ?? throw new ApiException(404, 'not_found', 'Not found.');
    }
}
