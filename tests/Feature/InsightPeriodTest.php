<?php

namespace Tests\Feature;

use App\Services\GeminiInsightService;
use App\Services\InsightStatsService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** Needs MySQL or MariaDB: the project's migrations do not run on SQLite. */
class InsightPeriodTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow('2026-12-21 13:00:00');
        DB::statement('SET FOREIGN_KEY_CHECKS=0'); // only tickets, fines and payments matter here

        DB::table('violation_types')->insert([
            'violation_id' => 1, 'violation_code' => 'V1', 'violation_name' => 'No Seatbelt', 'fine_amount' => 100,
        ]);

        // date => [fine, paid?]
        $rows = [
            '2025-06-10' => [100, false], '2026-09-30' => [5000, true], '2026-10-01' => [15000, true],
            '2026-10-02' => [700, false], '2026-12-20' => [300, false],
        ];
        $id = 0;
        foreach ($rows as $date => [$fine, $paid]) {
            $id++;
            $at = "{$date} 09:00:00";
            DB::table('tickets')->insert([
                'ticket_id' => $id, 'ticket_number' => "T{$id}", 'violator_id' => 1, 'vehicle_id' => 1,
                'enforcer_id' => 1, 'location' => 'Poblacion', 'violation_datetime' => $at,
                'payment_due_at' => Carbon::parse($at)->addDays(3), 'status' => $paid ? 'paid' : 'issued',
                'created_at' => $at, 'updated_at' => $at,
            ]);
            DB::table('ticket_violations')->insert(['ticket_id' => $id, 'violation_id' => 1, 'fine_amount' => $fine]);
            if ($paid) {
                DB::table('payments')->insert([
                    'ticket_id' => $id, 'payment_reference' => "P{$id}", 'receipt_number' => "R{$id}",
                    'amount_paid' => $fine, 'payment_date' => $at, 'payment_method' => 'cash',
                    'payment_status' => 'completed',
                ]);
            }
        }
    }

    public function test_every_period_counts_only_its_own_records(): void
    {
        // period => [tickets, fines, collected, unpaid, previous tickets]
        $expected = [
            'daily'   => [1, 15000, 15000, 0, 1],
            'weekly'  => [3, 20700, 20000, 1, 0],
            'monthly' => [2, 15700, 15000, 1, 1],
            'yearly'  => [4, 21000, 20000, 2, 1],
        ];
        foreach ($expected as $period => [$tickets, $fines, $collected, $unpaid, $before]) {
            $stats = app(InsightStatsService::class)->build($period, '2026-10-01');
            $now = $stats['current'];

            $this->assertSame($tickets, $now['tickets_issued'], $period);
            $this->assertEquals($fines, $now['fines_issued'], $period);
            $this->assertEquals($collected, $now['amount_collected'], $period);
            $this->assertSame($unpaid, $now['now_unpaid'], $period);
            // The Dec 20 ticket is unpaid but not yet due.
            $this->assertSame($period === 'yearly' ? 1 : $unpaid, $now['now_unpaid_past_deadline'], $period);
            $this->assertSame($before, $stats['previous']['tickets_issued'], $period);
            $this->assertArrayNotHasKey('open_tickets_now', $stats);
        }

        $custom = app(InsightStatsService::class)->build('custom', null, '2026-10-01', '2026-10-02');
        $this->assertSame(2, $custom['current']['tickets_issued']);
        $this->assertSame(1, $custom['previous']['tickets_issued']); // Sep 29 to 30
    }

    public function test_ai_receives_no_figures_from_outside_the_period(): void
    {
        config(['services.gemini.key' => 'test']);
        Http::fake(['*' => Http::response(['candidates' => [['content' => ['parts' => [
            ['text' => '{"executive_summary":"ok"}'],
        ]]]]])]);

        app(GeminiInsightService::class)->generate(app(InsightStatsService::class)->build('daily', '2026-10-01'));

        Http::assertSent(function ($request) {
            $sent = json_decode($request['contents'][0]['parts'][0]['text'], true);

            return !isset($sent['open_tickets_now'], $sent['data_checks'])
                && !isset($sent['previous']['now_unpaid'])
                && $sent['current']['now_unpaid'] === 0
                && $sent['changes']['amount_collected']['percent'] == 200;
        });
    }

    public function test_empty_period_and_missing_previous_data(): void
    {
        Http::fake();
        $stats = app(InsightStatsService::class);

        $empty = app(GeminiInsightService::class)->generate($stats->build('daily', '2026-11-05'));
        $this->assertStringContainsString('No tickets or payments', $empty['executive_summary']);
        $this->assertSame([], $empty['recommended_actions']);
        Http::assertNothingSent();

        $first = $stats->build('yearly', '2025-06-10'); // nothing recorded in 2024
        $this->assertSame(0, $first['previous']['tickets_issued']);
    }
}
