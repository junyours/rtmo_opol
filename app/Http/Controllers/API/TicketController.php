<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\Ticket;
use App\Models\TicketViolation;
use App\Models\Violator;
use App\Models\ViolationType;
use App\Models\RepeatOffender;
use App\Models\Setting;
use App\Services\NotificationService;
use App\Models\Notification;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Storage;

class TicketController extends Controller
{
    public function index(Request $request)
    {
        $perPage = (int) $request->get('per_page', 20);
        $page    = (int) $request->get('page', 1);

        $query = Ticket::with([
            'violator',
            'vehicle',
            'enforcer',
            'violations.violationType',
        ]);

        $visibility = $request->get('visibility', 'active');
        if ($visibility === 'archived') {
            $query->archived();
        } elseif ($visibility === 'all') {
            // no filter
        } else {
            $query->active();
        }

        if ($request->filled('status')) {
            $statuses = is_array($request->status)
                ? $request->status
                : array_filter(array_map('trim', explode(',', (string) $request->status)));
            if (!empty($statuses)) {
                $query->whereIn('status', $statuses);
            }
        }

        if ($request->filled('date_from')) {
            $query->whereDate('violation_datetime', '>=', $request->date_from);
        }
        if ($request->filled('date_to')) {
            $query->whereDate('violation_datetime', '<=', $request->date_to);
        }

        if ($request->filled('enforcer_id')) {
            $query->where('enforcer_id', $request->enforcer_id);
        }
        if ($request->filled('violator_id')) {
            $query->where('violator_id', $request->violator_id);
        }
        if ($request->filled('vehicle_id')) {
            $query->where('vehicle_id', $request->vehicle_id);
        }
        if ($request->filled('violation_id')) {
            $query->whereHas('violations', function ($q) use ($request) {
                $q->where('violation_id', $request->violation_id);
            });
        }

        if ($request->filled('min_fine') || $request->filled('max_fine')) {
            $query->whereHas('violations', function ($q) use ($request) {
                if ($request->filled('min_fine')) {
                    $q->havingRaw('SUM(fine_amount) >= ?', [(float) $request->min_fine]);
                }
                if ($request->filled('max_fine')) {
                    $q->havingRaw('SUM(fine_amount) <= ?', [(float) $request->max_fine]);
                }
            });
        }

        if ($request->filled('search')) {
            $s = $request->search;
            $query->where(function ($q) use ($s) {
                $q->where('ticket_number', 'like', "%{$s}%")
                    ->orWhere('location', 'like', "%{$s}%")
                    ->orWhereHas('violator', function ($vq) use ($s) {
                        $vq->where('firstname', 'like', "%{$s}%")
                            ->orWhere('lastname', 'like', "%{$s}%")
                            ->orWhere('license', 'like', "%{$s}%");
                    })
                    ->orWhereHas('vehicle', function ($vq) use ($s) {
                        $vq->where('platenumber', 'like', "%{$s}%");
                    });
            });
        }

        $sortable = ['created_at', 'violation_datetime', 'ticket_number', 'status', 'payment_due_at'];
        $sortBy   = in_array($request->get('sort_by'), $sortable, true)
            ? $request->get('sort_by')
            : 'created_at';
        $sortDir  = strtolower($request->get('sort_dir', 'desc')) === 'asc' ? 'asc' : 'desc';

        $tickets = $query->orderBy($sortBy, $sortDir)
            ->orderBy('ticket_id', 'desc')
            ->paginate($perPage, ['*'], 'page', $page);

        $tickets->getCollection()->each(function ($ticket) {
            $ticket->total_fine = $ticket->violations ? $ticket->violations->sum('fine_amount') : 0;
            $ticket->qr_code_url = $ticket->qr_code ? Storage::url($ticket->qr_code) : null;
        });

        $this->fireDueNotifications($tickets->getCollection());

        return response()->json($tickets);
    }

    public function show($id)
    {
        $ticket = Ticket::with([
            'violator',
            'vehicle',
            'enforcer',
            'violations.violationType',
            'archivedBy',
        ])->findOrFail($id);

        $ticket->total_fine = $ticket->violations ? $ticket->violations->sum('fine_amount') : 0;
        $ticket->qr_code_url = $ticket->qr_code ? Storage::url($ticket->qr_code) : null;

        return response()->json($ticket);
    }

    public function publicShow($ticketNumber)
    {
        $ticket = Ticket::with(['violator', 'vehicle', 'enforcer', 'violations.violationType'])
            ->where('ticket_number', $ticketNumber)
            ->where('is_archived', false)
            ->first();

        if (!$ticket) {
            return response()->json(['message' => 'Ticket not found'], 404);
        }

        $ticket->total_fine = $ticket->violations ? $ticket->violations->sum('fine_amount') : 0;
        $ticket->qr_code_url = $ticket->qr_code ? Storage::url($ticket->qr_code) : null;

        return response()->json($ticket);
    }

    private function generateTicketNumber(): string
    {
        $date = now()->format('Ymd');

        $lastTicket = Ticket::whereDate('created_at', now()->toDateString())
            ->lockForUpdate()
            ->orderBy('ticket_id', 'desc')
            ->first();

        if ($lastTicket) {
            $lastNumber = intval(substr($lastTicket->ticket_number, -4));
            $newNumber = str_pad($lastNumber + 1, 4, '0', STR_PAD_LEFT);
        } else {
            $newNumber = '0001';
        }

        return "TKT-{$date}-{$newNumber}";
    }

    public function saveQRCode(Request $request, $id)
    {
        try {
            $ticket = Ticket::find($id);
            if (!$ticket) {
                return response()->json(['message' => 'Ticket not found'], 404);
            }

            $validator = Validator::make($request->all(), [
                'qr_image' => 'required|string',
            ]);

            if ($validator->fails()) {
                return response()->json(['errors' => $validator->errors()], 422);
            }

            $qrImage = $request->qr_image;
            if (strpos($qrImage, 'data:image/png;base64,') === 0) {
                $qrImage = substr($qrImage, strpos($qrImage, ',') + 1);
            }
            $qrImage = str_replace(' ', '+', $qrImage);
            $qrImage = trim($qrImage);

            $qrData = base64_decode($qrImage);
            if ($qrData === false || empty($qrData)) {
                return response()->json(['message' => 'Invalid QR code data'], 400);
            }

            $directory = storage_path('app/public/qrcodes');
            if (!file_exists($directory)) {
                mkdir($directory, 0777, true);
            }

            $filename = 'qrcodes/' . $ticket->ticket_number . '.png';
            $fullPath = storage_path('app/public/' . $filename);

            if (file_put_contents($fullPath, $qrData) === false) {
                return response()->json(['message' => 'Failed to save QR code file'], 500);
            }

            $ticket->qr_code = $filename;
            $ticket->save();

            return response()->json([
                'message' => 'QR Code saved successfully',
                'qr_code_url' => Storage::url($filename),
            ]);
        } catch (\Exception $e) {
            Log::error('❌ Error saving QR Code: ' . $e->getMessage());
            return response()->json([
                'message' => 'Failed to save QR Code: ' . $e->getMessage()
            ], 500);
        }
    }

    public function store(Request $request)
    {
        if ($request->user()->role !== 'enforcer') {
            return response()->json(['message' => 'Only enforcers can create tickets'], 403);
        }

        $validator = Validator::make($request->all(), [
            'violator_id' => 'required|exists:violators,violator_id',
            'vehicle_id' => 'required|exists:vehicles,vehicle_id',
            'violation_ids' => 'required|array|min:1',
            'violation_ids.*' => 'exists:violation_types,violation_id',
            'location' => 'required|string',
            'latitude' => 'nullable|numeric',
            'longitude' => 'nullable|numeric',
            'violation_datetime' => 'required|date',
            'remarks' => 'nullable|string',
            'idempotency_key' => 'nullable|string|max:64',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        if ($request->filled('idempotency_key')) {
            $existing = Ticket::where('idempotency_key', $request->idempotency_key)
                ->with(['violator', 'vehicle', 'violations.violationType'])
                ->first();
            if ($existing) {
                $existing->total_fine = $existing->violations
                    ? $existing->violations->sum('fine_amount')
                    : 0;
                return response()->json([
                    'message' => 'Ticket already created',
                    'ticket' => $existing,
                    'idempotent_replay' => true,
                ], 200);
            }
        }

        $attempts = 0;
        $maxAttempts = 3;

        beginning:
        $attempts++;
        DB::beginTransaction();

        try {
            $ticketNumber = $this->generateTicketNumber();

            $ticket = Ticket::create([
                'ticket_number' => $ticketNumber,
                'idempotency_key' => $request->idempotency_key,
                'violator_id' => $request->violator_id,
                'vehicle_id' => $request->vehicle_id,
                'enforcer_id' => $request->user()->user_id,
                'location' => $request->location,
                'latitude' => $request->latitude,
                'longitude' => $request->longitude,
                'violation_datetime' => $request->violation_datetime,
                'payment_due_at' => Ticket::addBusinessHours(
                    \Carbon\Carbon::parse($request->violation_datetime)
                ),
                'remarks' => $request->remarks,
                'status' => 'issued',
            ]);

            foreach ($request->violation_ids as $violationId) {
                $violationType = ViolationType::find($violationId);
                TicketViolation::create([
                    'ticket_id' => $ticket->ticket_id,
                    'violation_id' => $violationId,
                    'fine_amount' => $violationType ? $violationType->fine_amount : 0,
                    'demerit_points' => $violationType ? $violationType->demerit_points : 0,
                ]);
            }

            $this->updateRepeatOffender($request->violator_id);

            DB::commit();

            $ticket->load(['violator', 'vehicle', 'violations.violationType']);
            $ticket->total_fine = $ticket->violations
                ? $ticket->violations->sum('fine_amount')
                : 0;

            try {
                $enforcer = $request->user();
                $violatorName = $ticket->violator
                    ? trim("{$ticket->violator->firstname} {$ticket->violator->lastname}")
                    : 'Unknown';
                $fine = number_format($ticket->total_fine, 2);
                $due = $ticket->payment_due_at
                    ? $ticket->payment_due_at->format('M d, Y')
                    : '—';

                NotificationService::notifyUser(
                    $enforcer->user_id,
                    'Ticket Issued',
                    "Ticket {$ticket->ticket_number} issued to {$violatorName}. Fine: ₱{$fine}. Due: {$due}.",
                    Notification::TYPE_TICKET_CREATED,
                    'ticket',
                    $ticket->ticket_id
                );

                NotificationService::notifyAdminStaff(
                    'New Ticket Issued',
                    "{$enforcer->firstname} {$enforcer->lastname} issued {$ticket->ticket_number} ({$violatorName}). Due {$due}.",
                    Notification::TYPE_TICKET_CREATED,
                    'ticket',
                    $ticket->ticket_id
                );
            } catch (\Throwable $ne) {
                Log::warning('Notification error on ticket store: ' . $ne->getMessage());
            }

            return response()->json([
                'message' => 'Ticket created successfully',
                'ticket' => $ticket,
            ], 201);

        } catch (\Illuminate\Database\QueryException $e) {
            DB::rollBack();

            if ($attempts < $maxAttempts && $e->getCode() === '23000') {
                usleep(50000 * $attempts);
                goto beginning;
            }

            Log::error('Ticket creation failed after retries: ' . $e->getMessage());
            return response()->json(['message' => 'Failed to create ticket'], 500);

        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Ticket creation failed: ' . $e->getMessage());
            return response()->json(['message' => 'Failed to create ticket'], 500);
        }
    }

    private function updateRepeatOffender($violatorId)
    {
        $violator = Violator::find($violatorId);
        if (!$violator) {
            return;
        }

        $tickets = Ticket::where('violator_id', $violatorId)->active()->get();
        $totalViolations = $tickets->count();

        $ticketIds = $tickets->pluck('ticket_id');
        $ticketViolations = TicketViolation::whereIn('ticket_id', $ticketIds)->get();

        $totalDemeritPoints = $ticketViolations->sum('demerit_points');
        $totalFines = $ticketViolations->sum('fine_amount');

        $repeatOffender = RepeatOffender::updateOrCreate(
            ['violator_id' => $violatorId],
            [
                'total_violations' => $totalViolations,
                'total_demerit_points' => $totalDemeritPoints,
                'total_fines' => $totalFines,
                'last_violation_date' => now(),
            ]
        );

        $threshold = Setting::where('setting_key', 'repeat_offender_threshold')->first();
        $thresholdValue = $threshold ? intval($threshold->setting_value) : 3;

        if ($totalViolations >= $thresholdValue && !$repeatOffender->is_flagged) {
            $repeatOffender->update([
                'is_flagged' => true,
                'flag_reason' => "Exceeded {$thresholdValue} violation(s)",
            ]);

            try {
                $name = trim("{$violator->firstname} {$violator->lastname}");
                NotificationService::notifyAdmins(
                    'Repeat Offender Flagged',
                    "{$name} has been flagged with {$totalViolations} total violations",
                    Notification::TYPE_REPEAT_OFFENDER,
                    'violator',
                    $violator->violator_id
                );
            } catch (\Throwable $ne) {
                Log::warning('Repeat offender notification failed: ' . $ne->getMessage());
            }
        }
    }

    public function updateStatus(Request $request, $id)
    {
        $validator = Validator::make($request->all(), [
            'status' => 'required|in:issued,paid',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $ticket = Ticket::findOrFail($id);
        $oldStatus = $ticket->status;
        $newStatus = $request->status;

        $ticket->update(['status' => $newStatus]);

        try {
            if ($oldStatus !== $newStatus) {
                $enforcerId = $ticket->enforcer_id;

                switch ($newStatus) {
                    case 'paid':
                        NotificationService::notifyUser(
                            $enforcerId,
                            'Ticket Paid',
                            "Ticket {$ticket->ticket_number} has been paid",
                            Notification::TYPE_TICKET_PAID,
                            'ticket',
                            $ticket->ticket_id
                        );
                        break;
                }
            }
        } catch (\Throwable $ne) {
            Log::warning('Ticket status notification failed: ' . $ne->getMessage());
        }

        return response()->json([
            'message' => 'Ticket status updated successfully',
            'ticket' => $ticket
        ]);
    }

    public function destroy(Request $request, $id)
    {
        $ticket = Ticket::findOrFail($id);

        if ($ticket->is_archived) {
            return response()->json([
                'message' => 'Ticket is already archived.',
            ], 400);
        }

        try {
            $ticket->archive($request->user()->user_id);

            try {
                $enforcerId = $ticket->enforcer_id;
                $actor = $request->user();
                $actorName = trim("{$actor->firstname} {$actor->lastname}");

                if ($enforcerId) {
                    NotificationService::notifyUser(
                        $enforcerId,
                        'Ticket Archived',
                        "Ticket {$ticket->ticket_number} was archived by {$actorName}",
                        Notification::TYPE_TICKET_ARCHIVED,
                        'ticket',
                        $ticket->ticket_id
                    );
                }

                NotificationService::notifyAdmins(
                    'Ticket Archived',
                    "{$actorName} archived ticket {$ticket->ticket_number}",
                    Notification::TYPE_TICKET_ARCHIVED,
                    'ticket',
                    $ticket->ticket_id
                );
            } catch (\Throwable $ne) {
                Log::warning('Ticket archive notification failed: ' . $ne->getMessage());
            }

            return response()->json([
                'message' => 'Ticket archived successfully',
                'archived' => true,
                'ticket' => $ticket->fresh(),
            ]);
        } catch (\Throwable $e) {
            Log::error('Ticket archive failed: ' . $e->getMessage());
            return response()->json(['message' => 'Failed to archive ticket'], 500);
        }
    }

    public function getMyTickets(Request $request)
    {
        $tickets = Ticket::with(['violator', 'vehicle', 'violations.violationType'])
            ->where('enforcer_id', $request->user()->user_id)
            ->active()
            ->orderBy('created_at', 'desc')
            ->get();

        $tickets->each(function ($ticket) {
            $ticket->total_fine = $ticket->violations
                ? $ticket->violations->sum('fine_amount')
                : 0;
            $ticket->qr_code_url = $ticket->qr_code ? Storage::url($ticket->qr_code) : null;
        });

        return response()->json($tickets);
    }

    public function search(Request $request)
    {
        $query = Ticket::with(['violator', 'vehicle', 'violations.violationType'])
            ->active();

        if ($request->has('ticket_number')) {
            $query->where('ticket_number', 'like', "%{$request->ticket_number}%");
        }
        if ($request->has('plate_number')) {
            $query->whereHas('vehicle', function ($q) use ($request) {
                $q->where('platenumber', 'like', "%{$request->plate_number}%");
            });
        }
        if ($request->has('violator_name')) {
            $query->whereHas('violator', function ($q) use ($request) {
                $q->where('firstname', 'like', "%{$request->violator_name}%")
                    ->orWhere('lastname', 'like', "%{$request->violator_name}%");
            });
        }
        if ($request->has('status')) {
            $query->where('status', $request->status);
        }
        if ($request->has('date_from') && $request->has('date_to')) {
            $query->whereBetween('violation_datetime', [$request->date_from, $request->date_to]);
        }

        $tickets = $query->orderBy('created_at', 'desc')->get();

        $tickets->each(function ($ticket) {
            $ticket->total_fine = $ticket->violations
                ? $ticket->violations->sum('fine_amount')
                : 0;
            $ticket->qr_code_url = $ticket->qr_code ? Storage::url($ticket->qr_code) : null;
        });

        return response()->json($tickets);
    }

    /* ==================================================================
     |  STATISTICS — dashboard payload (single call for the whole page)
     ================================================================== */

    public function statistics()
    {
        try {
            $base = Ticket::query()->active();

            // ── Core counts ────────────────────────────────────────────
            $totalTickets    = (clone $base)->count();
            $paidTickets     = (clone $base)->where('status', 'paid')->count();
            $issuedTickets   = (clone $base)->where('status', 'issued')->count();
            $archivedTickets = Ticket::query()->archived()->count();

            $overdueTickets = (clone $base)
                ->where('status', 'issued')
                ->whereNotNull('payment_due_at')
                ->where('payment_due_at', '<', now())
                ->count();

            $dueSoonTickets = (clone $base)
                ->where('status', 'issued')
                ->whereNotNull('payment_due_at')
                ->whereDate('payment_due_at', now()->addDay()->toDateString())
                ->count();

            $totalFines = DB::table('ticket_violations')
                ->join('tickets', 'ticket_violations.ticket_id', '=', 'tickets.ticket_id')
                ->where('tickets.is_archived', false)
                ->sum('ticket_violations.fine_amount');

            $collectedFines = DB::table('ticket_violations')
                ->join('tickets', 'ticket_violations.ticket_id', '=', 'tickets.ticket_id')
                ->where('tickets.status', 'paid')
                ->where('tickets.is_archived', false)
                ->sum('ticket_violations.fine_amount');

            $collectionRate = $totalFines > 0
                ? round(($collectedFines / $totalFines) * 100, 2)
                : 0;

            // ── Monthly trend ──────────────────────────────────────────
            $monthlyData = DB::select("
                SELECT
                    DATE_FORMAT(created_at, '%b %Y') as name,
                    COUNT(*) as tickets
                FROM tickets
                WHERE created_at IS NOT NULL
                  AND is_archived = 0
                GROUP BY DATE_FORMAT(created_at, '%b %Y')
                ORDER BY MIN(created_at) DESC
                LIMIT 6
            ");
            $monthlyData = array_reverse($monthlyData);

            // ── Insights (computed server-side) ───────────────────────
            $ticketsByDay  = $this->buildTicketsByDay();
            $topViolations = $this->buildTopViolations(90, 5);
            $topLocations  = $this->buildTopLocations(90, 5);
            $byHour        = $this->buildTicketsByHour(90);
            $trend         = $this->buildTrendInsight($monthlyData);
            $status        = $this->buildStatusInsight(
                (int) $paidTickets,
                (int) $issuedTickets,
                (int) $archivedTickets
            );

            // Court count — same predicate as PaymentController::overdue(),
            // but a bare COUNT (no pagination, no eager loading, no writes).
            $courtTotal = Ticket::query()
                ->where('status', 'issued')
                ->where('is_archived', false)
                ->whereNotNull('payment_due_at')
                ->where('payment_due_at', '<', now())
                ->count();

            return response()->json([
                'total_tickets'     => (int) $totalTickets,
                'paid_tickets'      => (int) $paidTickets,
                'issued_tickets'    => (int) $issuedTickets,
                'archived_tickets'  => (int) $archivedTickets,
                'overdue_tickets'   => (int) $overdueTickets,
                'due_soon_tickets'  => (int) $dueSoonTickets,
                'court_total'       => (int) $courtTotal,
                'total_fines'       => (float) $totalFines,
                'collected_fines'   => (float) $collectedFines,
                'collection_rate'   => (float) $collectionRate,
                'tickets_by_month'  => $monthlyData,
                'tickets_by_day'    => $ticketsByDay,
                'top_violations'    => $topViolations,
                'top_locations'     => $topLocations,
                'by_hour'           => $byHour,
                'insights_days'     => 90,
                'trend'             => $trend,
                'status'            => $status,
            ]);
        } catch (\Exception $e) {
            Log::error('Statistics error: ' . $e->getMessage());

            return response()->json([
                'total_tickets'     => Ticket::active()->count(),
                'paid_tickets'      => Ticket::active()->where('status', 'paid')->count(),
                'issued_tickets'    => Ticket::active()->where('status', 'issued')->count(),
                'archived_tickets'  => Ticket::archived()->count(),
                'overdue_tickets'   => 0,
                'due_soon_tickets'  => 0,
                'court_total'       => 0,
                'total_fines'       => 0,
                'collected_fines'   => 0,
                'collection_rate'   => 0,
                'tickets_by_month'  => [],
                'tickets_by_day'    => [],
                'top_violations'    => [],
                'top_locations'     => [],
                'by_hour'           => [],
                'insights_days'     => 90,
                'trend'             => null,
                'status'            => null,
            ]);
        }
    }

    /**
     * Last 7 calendar days, oldest → today, zero-filled.
     * Aggregates in SQL so we never pull every ticket row into PHP.
     */
    private function buildTicketsByDay(): array
    {
        $start = now()->subDays(6)->startOfDay();

        $rows = Ticket::query()
            ->selectRaw('DATE(created_at) as d, COUNT(*) as c')
            ->where('created_at', '>=', $start)
            ->where('is_archived', false)
            ->groupBy('d')
            ->orderBy('d')
            ->pluck('c', 'd');

        $out = [];
        for ($i = 6; $i >= 0; $i--) {
            $day = now()->subDays($i);
            $key = $day->toDateString();
            $out[] = [
                'date'    => $key,
                'label'   => $day->format('D'),
                'tickets' => (int) ($rows[$key] ?? 0),
            ];
        }
        return $out;
    }

    /**
     * Top-N violation types by ticket count over the last $days days.
     * Excludes archived tickets so totals match the rest of the payload.
     */
    private function buildTopViolations(int $days = 90, int $limit = 5): array
    {
        try {
            $window = fn () => DB::table('ticket_violations as tv')
                ->join('violation_types as vt', 'vt.violation_id', '=', 'tv.violation_id')
                ->join('tickets as t', 't.ticket_id', '=', 'tv.ticket_id')
                ->where('t.is_archived', false)
                ->where('t.created_at', '>=', now()->subDays($days));

            // Share is measured against ALL violations in the window, not just the top N.
            $totalLines = (int) $window()->count();

            return $window()
                ->select('vt.violation_name as name', DB::raw('COUNT(*) as count'))
                ->groupBy('vt.violation_name')
                ->orderByDesc('count')
                ->limit($limit)
                ->get()
                ->map(fn ($r) => [
                    'name'      => (string) $r->name,
                    'count'     => (int) $r->count,
                    'share_pct' => $totalLines ? (int) round($r->count / $totalLines * 100) : 0,
                ])
                ->all();
        } catch (\Throwable $e) {
            Log::warning('Top violations query failed: ' . $e->getMessage());
            return [];
        }
    }

    /**
     * Top-N locations by ticket count over the last $days days.
     * Location is free text, so it is trimmed before grouping.
     */
    private function buildTopLocations(int $days = 90, int $limit = 5): array
    {
        try {
            $base = fn () => Ticket::query()
                ->where('is_archived', false)
                ->where('created_at', '>=', now()->subDays($days))
                ->whereNotNull('location')
                ->where('location', '!=', '');

            $total = (int) $base()->count();

            return $base()
                ->selectRaw('TRIM(location) as name, COUNT(*) as c')
                ->groupByRaw('TRIM(location)')
                ->orderByDesc('c')
                ->limit($limit)
                ->get()
                ->map(fn ($r) => [
                    'name'      => (string) $r->name,
                    'count'     => (int) $r->c,
                    'share_pct' => $total ? (int) round($r->c / $total * 100) : 0,
                ])
                ->all();
        } catch (\Throwable $e) {
            Log::warning('Top locations query failed: ' . $e->getMessage());
            return [];
        }
    }

    /**
     * Tickets per hour of day (0-23, zero-filled) from when the violation happened.
     */
    private function buildTicketsByHour(int $days = 90): array
    {
        try {
            $rows = Ticket::query()
                ->selectRaw('HOUR(violation_datetime) as h, COUNT(*) as c')
                ->where('is_archived', false)
                ->where('created_at', '>=', now()->subDays($days))
                ->whereNotNull('violation_datetime')
                ->groupBy('h')
                ->pluck('c', 'h');

            if ($rows->isEmpty()) {
                return [];
            }

            $out = [];
            for ($h = 0; $h < 24; $h++) {
                $out[] = [
                    'hour'    => $h,
                    'label'   => date('gA', mktime($h, 0, 0)),
                    'tickets' => (int) ($rows[$h] ?? 0),
                ];
            }
            return $out;
        } catch (\Throwable $e) {
            Log::warning('Tickets by hour query failed: ' . $e->getMessage());
            return [];
        }
    }

    /**
     * Trend insight from monthly buckets. Null when < 2 buckets.
     */
    private function buildTrendInsight(array $monthly): ?array
    {
        if (count($monthly) < 2) {
            return null;
        }

        $latest = (array) end($monthly);
        $prev   = (array) $monthly[count($monthly) - 2];

        $latestCount = (int) ($latest['tickets'] ?? 0);
        $prevCount   = (int) ($prev['tickets'] ?? 0);
        $delta       = $latestCount - $prevCount;

        $peak = array_reduce($monthly, function ($best, $row) {
            $row = (array) $row;
            return ((int) ($row['tickets'] ?? 0)) > ((int) ($best['tickets'] ?? 0))
                ? $row
                : $best;
        }, (array) $monthly[0]);

        $total = array_sum(array_map(fn ($r) => (int) ((array) $r)['tickets'], $monthly));
        $avg   = round($total / count($monthly), 1);

        return [
            'latest'    => ['name' => $latest['name'] ?? '', 'tickets' => $latestCount],
            'previous'  => ['name' => $prev['name'] ?? '',   'tickets' => $prevCount],
            'delta'     => $delta,
            'direction' => $delta > 0 ? 'up' : ($delta < 0 ? 'down' : 'flat'),
            'peak'      => ['name' => $peak['name'] ?? '',   'tickets' => (int) ($peak['tickets'] ?? 0)],
            'average'   => $avg,
            'buckets'   => count($monthly),
        ];
    }

    /**
     * Status insight: percentages + dominant label. Null-dominant when total = 0.
     */
    private function buildStatusInsight(int $paid, int $issued, int $archived): array
    {
        $total = $paid + $issued + $archived;

        $paidPct = $total ? (int) round($paid / $total * 100) : 0;
        $openPct = $total ? (int) round(($issued + $archived) / $total * 100) : 0;

        $dominant = null;
        if ($total > 0) {
            $buckets = [
                ['key' => 'paid',     'label' => 'Paid',     'value' => $paid],
                ['key' => 'issued',   'label' => 'Issued',   'value' => $issued],
                ['key' => 'archived', 'label' => 'Archived', 'value' => $archived],
            ];
            usort($buckets, fn ($a, $b) => $b['value'] <=> $a['value']);
            $dominant = $buckets[0];
        }

        return [
            'total'    => $total,
            'paid'     => $paid,
            'issued'   => $issued,
            'archived' => $archived,
            'paid_pct' => $paidPct,
            'open_pct' => $openPct,
            'dominant' => $dominant,
        ];
    }

    public function publicShowHtml($ticketNumber)
    {
        $ticket = Ticket::with(['violator', 'vehicle', 'enforcer', 'violations.violationType'])
            ->where('ticket_number', $ticketNumber)
            ->where('is_archived', false)
            ->first();

        if (!$ticket) {
            return response()->view('tickets.not-found', [], 404);
        }

        $ticket->total_fine = $ticket->violations
            ? $ticket->violations->sum('fine_amount')
            : 0;

        return view('tickets.public', compact('ticket'));
    }

    /**
     * Fire "due tomorrow" and "overdue" notifications for any tickets
     * the caller can currently see. Idempotent: at most one notification
     * of each type per ticket per calendar day.
     */
    private function fireDueNotifications($tickets): void
    {
        if (empty($tickets) || $tickets->isEmpty()) {
            return;
        }

        $ticketIds = $tickets->pluck('ticket_id')->all();

        $already = Notification::query()
            ->whereIn('type', [
                Notification::TYPE_TICKET_DUE_SOON,
                Notification::TYPE_TICKET_OVERDUE,
            ])
            ->where('related_entity_type', 'ticket')
            ->whereIn('related_entity_id', $ticketIds)
            ->whereDate('created_at', now()->toDateString())
            ->get(['type', 'related_entity_id'])
            ->groupBy('type')
            ->map(fn ($rows) => $rows->pluck('related_entity_id')->all());

        $dueSoonAlready = $already[Notification::TYPE_TICKET_DUE_SOON] ?? [];
        $overdueAlready = $already[Notification::TYPE_TICKET_OVERDUE] ?? [];

        foreach ($tickets as $ticket) {
            if ($ticket->status !== 'issued' || !$ticket->payment_due_at) {
                continue;
            }

            $violatorName = $ticket->violator
                ? trim("{$ticket->violator->firstname} {$ticket->violator->lastname}")
                : 'Unknown';
            $due = $ticket->payment_due_at->format('M d, Y');
            $days = $ticket->days_until_due;

            // ── Overdue ─────────────────────────────────────────────
            if ($ticket->payment_due_at->isPast() && !in_array($ticket->ticket_id, $overdueAlready, true)) {
                try {
                    if ($ticket->enforcer_id) {
                        NotificationService::notifyUser(
                            $ticket->enforcer_id,
                            'Ticket Overdue',
                            "Ticket {$ticket->ticket_number} ({$violatorName}) was due on {$due} and is now overdue.",
                            Notification::TYPE_TICKET_OVERDUE,
                            'ticket',
                            $ticket->ticket_id
                        );
                    }
                    NotificationService::notifyAdminStaff(
                        'Ticket Overdue',
                        "{$ticket->ticket_number} ({$violatorName}) was due on {$due} and is now overdue.",
                        Notification::TYPE_TICKET_OVERDUE,
                        'ticket',
                        $ticket->ticket_id
                    );
                } catch (\Throwable $e) {
                    Log::warning("Overdue notification failed for ticket {$ticket->ticket_id}: " . $e->getMessage());
                }
                continue;
            }

            // ── Due tomorrow (1 day left) ──────────────────────────
            if ($days === 1 && !in_array($ticket->ticket_id, $dueSoonAlready, true)) {
                try {
                    if ($ticket->enforcer_id) {
                        NotificationService::notifyUser(
                            $ticket->enforcer_id,
                            'Payment Due Tomorrow',
                            "Ticket {$ticket->ticket_number} ({$violatorName}) is due tomorrow ({$due}).",
                            Notification::TYPE_TICKET_DUE_SOON,
                            'ticket',
                            $ticket->ticket_id
                        );
                    }
                    NotificationService::notifyAdminStaff(
                        'Ticket Due Tomorrow',
                        "{$ticket->ticket_number} ({$violatorName}) is due tomorrow ({$due}).",
                        Notification::TYPE_TICKET_DUE_SOON,
                        'ticket',
                        $ticket->ticket_id
                    );
                } catch (\Throwable $e) {
                    Log::warning("Due-soon notification failed for ticket {$ticket->ticket_id}: " . $e->getMessage());
                }
            }
        }
    }
}