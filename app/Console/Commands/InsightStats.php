<?php

namespace App\Console\Commands;

use App\Services\InsightStatsService;
use Illuminate\Console\Command;

class InsightStats extends Command
{
    protected $signature = 'insights:stats {period=monthly} {--date=} {--from=} {--to=}';

    protected $description = 'Show the aggregated statistics used for AI insights (read-only)';

    public function handle(InsightStatsService $service): int
    {
        try {
            $data = $service->build(
                $this->argument('period'),
                $this->option('date'),
                $this->option('from'),
                $this->option('to'),
            );
        } catch (\InvalidArgumentException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $this->line(json_encode($data, JSON_PRETTY_PRINT));

        return self::SUCCESS;
    }
}
