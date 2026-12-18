<?php

namespace App\Services;

use App\Models\Payment;
use App\Models\Ticket;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Read-only, aggregated statistics for AI insights.
 * Contains no motorist data and no staff names.
 */
class InsightStatsService
{
    public function build(string $period = 'monthly', ?string $date = null, ?string $from = null, ?string $to = null): array
    {
        [$start, $end, $prevStart, $prevEnd] = $this->ranges($period, $date, $from, $to);

        return [
            'period'           => $period,
            'current_range'    => $this->label($start, $end),
            'previous_range'   => $this->label($prevStart, $prevEnd),
            'current'          => $this->summary($start, $end),
            'previous'         => $this->summary($prevStart, $prevEnd),
            'open_tickets_now' => $this->openNow(),
            'data_checks'      => $this->dataChecks(),
            'unavailable'      => ['Audit log data (nothing is recorded in system_logs)'],
        ];
    }

    /**
     * An unfinished period ends now, and is compared with the same
     * length of the previous period, so the comparison stays fair.
     */
    private function ranges(string $period, ?string $date, ?string $from, ?string $to): array
    {
        $now = now();

        if ($period === 'custom') {
            if (!$from || !$to) {
                throw new InvalidArgumentException('Custom range needs a start and end date.');
            }
            $start = Carbon::parse($from)->startOfDay();
            $end   = Carbon::parse($to)->endOfDay();
        } else {
            $anchor = $date ? Carbon::parse($date) : $now->copy();
            $unit = ['daily' => 'day', 'weekly' => 'week', 'monthly' => 'month', 'yearly' => 'year'][$period]
                ?? throw new InvalidArgumentException("Unknown period: {$period}");
            $start = $anchor->copy()->startOf($unit);
            $end   = $anchor->copy()->endOf($unit);
        }

        $unfinished = $end->gt($now);
        if ($unfinished) {
            $end = $now->copy();
        }
        if ($start->gt($end)) {
            throw new InvalidArgumentException('The date range is invalid or in the future.');
        }

        if ($period === 'custom') {
            $days      = (int) $start->diffInDays($end->copy()->startOfDay()) + 1;
            $prevStart = $start->copy()->subDays($days);
            $prevEnd   = $end->copy()->subDays($days);
        } else {
            $prevStart = match ($period) {
                'daily'   => $start->copy()->subDay(),
                'weekly'  => $start->copy()->subWeek(),
                'monthly' => $start->copy()->subMonthNoOverflow(),
                'yearly'  => $start->copy()->subYearNoOverflow(),
            };
            $fullPrevEnd = $start->copy()->subSecond();
            $sameElapsed = $prevStart->copy()->addSeconds((int) $start->diffInSeconds($end));
            $prevEnd     = $unfinished ? $sameElapsed->min($fullPrevEnd) : $fullPrevEnd;
        }

        return [$start, $end, $prevStart, $prevEnd];
    }

    private function label(Carbon $start, Carbon $end): array
    {
        return ['from' => $start->toDateTimeString(), 'to' => $end->toDateTimeString()];
    }

    private function summary(Carbon $start, Carbon $end): array
    {
        $tickets = Ticket::query()->active()
            ->whereBetween('created_at', [$start, $end])
            ->get(['ticket_id', 'status', 'enforcer_id', 'location', 'violation_datetime'])
            ->each->setAppends([]);

        $lines = DB::table('ticket_violations as tv')
            ->join('violation_types as vt', 'vt.violation_id', '=', 'tv.violation_id')
            ->whereIn('tv.ticket_id', $tickets->pluck('ticket_id'));

        $payments = Payment::query()->active()
            ->where('payment_status', 'completed')
            ->whereBetween('payment_date', [$start, $end]);

        return [
            'tickets_issued'     => $tickets->count(),
            'now_paid'           => $tickets->where('status', 'paid')->count(),
            'now_unpaid'         => $tickets->where('status', 'issued')->count(),
            'fines_issued'       => round((float) (clone $lines)->sum('tv.fine_amount'), 2),
            'violations'         => (clone $lines)
                ->select('vt.violation_name as name', DB::raw('COUNT(*) as total'))
                ->groupBy('vt.violation_name')->orderByDesc('total')->orderBy('name')
                ->pluck('total', 'name')->map(fn ($n) => (int) $n)->all(),
            'by_hour'            => $tickets->whereNotNull('violation_datetime')
                ->countBy(fn ($t) => $t->violation_datetime->format('H:00'))
                ->sortKeys()->all(),
            'top_locations'      => $tickets->countBy(fn ($t) => trim((string) $t->location))
                ->sortDesc()->take(5)->all(),
            'payments_completed' => (clone $payments)->count(),
            'amount_collected'   => round((float) (clone $payments)->sum('amount_paid'), 2),
            'tickets_by_enforcer' => $this->byEnforcer($tickets),
        ];
    }

    /** Codes are based on user ID, so they stay the same across periods. */
    private function byEnforcer($tickets): array
    {
        $counts = $tickets->countBy('enforcer_id');

        return User::query()->where('role', 'enforcer')->orderBy('user_id')
            ->get(['user_id', 'is_active'])
            ->values()
            ->filter(fn ($u) => $u->is_active || $counts->has($u->user_id))
            ->mapWithKeys(fn ($u) => ["Enforcer #{$u->user_id}" => (int) $counts->get($u->user_id, 0)])
            ->sortDesc()->all();
    }

    private function openNow(): array
    {
        $open = fn () => Ticket::query()->active()->where('status', 'issued');

        return [
            'unpaid'           => $open()->count(),
            'past_deadline'    => $open()->where('payment_due_at', '<', now())->count(),
            'due_within_1_day' => $open()->whereBetween('payment_due_at', [now(), now()->addDay()])->count(),
            'note'             => 'past_deadline tickets are part of unpaid, not additional to it',
        ];
    }

    private function dataChecks(): array
    {
        $completed = fn ($q) => $q->where('payment_status', 'completed')->where('is_archived', false);

        return [
            'paid_tickets_without_payment_record' => Ticket::query()->active()->where('status', 'paid')
                ->whereDoesntHave('payments', $completed)->count(),
            'unpaid_tickets_with_completed_payment' => Ticket::query()->active()->where('status', 'issued')
                ->whereHas('payments', $completed)->count(),
        ];
    }
}
