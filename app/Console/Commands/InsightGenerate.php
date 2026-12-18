<?php

namespace App\Console\Commands;

use App\Services\GeminiInsightService;
use App\Services\InsightStatsService;
use Illuminate\Console\Command;

class InsightGenerate extends Command
{
    protected $signature = 'insights:generate {period=monthly} {--date=} {--from=} {--to=}';

    protected $description = 'Generate AI insights with Gemini (uses one API request)';

    public function handle(InsightStatsService $stats, GeminiInsightService $gemini): int
    {
        try {
            $data = $stats->build(
                $this->argument('period'),
                $this->option('date'),
                $this->option('from'),
                $this->option('to'),
            );
            $this->line(json_encode($gemini->generate($data), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        } catch (\InvalidArgumentException | \RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        return self::SUCCESS;
    }
}
