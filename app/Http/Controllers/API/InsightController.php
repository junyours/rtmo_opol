<?php

namespace App\Http\Controllers\API;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\GeminiInsightService;
use App\Services\InsightStatsService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\RateLimiter;

class InsightController extends Controller
{
    private const CACHE_HOURS = 6;
    private const DAILY_LIMIT = 100; // Gemini calls per day, all users together

    public function generate(Request $request, InsightStatsService $statsService, GeminiInsightService $gemini)
    {
        $input = $request->validate([
            'period'     => 'required|in:daily,weekly,monthly,yearly,custom',
            'date'       => 'nullable|date_format:Y-m-d|before_or_equal:today',
            'start_date' => 'required_if:period,custom|nullable|date_format:Y-m-d|before_or_equal:today',
            'end_date'   => 'required_if:period,custom|nullable|date_format:Y-m-d|after_or_equal:start_date',
            'refresh'    => 'boolean',
        ]);

        try {
            $stats = $statsService->build(
                $input['period'],
                $input['date'] ?? null,
                $input['start_date'] ?? null,
                $input['end_date'] ?? null,
            );
        } catch (\InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        $range = $stats['current_range'];
        $cacheKey = "ai-insights:v5:{$input['period']}:{$range['from']}:" . substr($range['to'], 0, 10);

        if (!$request->boolean('refresh') && ($cached = Cache::get($cacheKey))) {
            return response()->json($this->withNames($cached) + ['cached' => true]);
        }

        if (RateLimiter::tooManyAttempts('gemini-daily', self::DAILY_LIMIT)) {
            return response()->json(['message' => "Today's AI limit has been reached. Please try again tomorrow."], 429);
        }

        // Stops two people from generating the same report at once.
        $lock = Cache::lock("{$cacheKey}:lock", 60);
        if (!$lock->get()) {
            return response()->json(['message' => 'These insights are already being generated. Please try again shortly.'], 409);
        }

        try {
            RateLimiter::hit('gemini-daily', 86400);

            $result = [
                'insights'       => $gemini->generate($stats),
                'current_range'  => $stats['current_range'],
                'previous_range' => $stats['previous_range'],
                'generated_at'   => now()->toIso8601String(),
            ];
            Cache::put($cacheKey, $result, now()->addHours(self::CACHE_HOURS));
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 503);
        } finally {
            $lock->release();
        }

        return response()->json($this->withNames($result) + ['cached' => false]);
    }

    /** Names are added only here, after Gemini has answered with codes. */
    private function withNames(array $result): array
    {
        $names = User::query()->where('role', 'enforcer')
            ->get(['user_id', 'firstname', 'lastname'])
            ->mapWithKeys(fn ($u) => [$u->user_id => trim("{$u->firstname} {$u->lastname}")]);

        $replace = fn (string $text) => preg_replace_callback(
            '/Enforcer #(\d+)/',
            fn ($m) => $names[(int) $m[1]] ?? $m[0],
            $text,
        );

        array_walk_recursive($result['insights'], function (&$value) use ($replace) {
            if (is_string($value)) {
                $value = $replace($value);
            }
        });

        return $result;
    }
}
