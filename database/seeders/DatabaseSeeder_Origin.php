<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder_Origin extends Seeder
{
    public function run(): void
    {
        DB::statement('SET FOREIGN_KEY_CHECKS=0');
        $this->truncateTables();
        DB::statement('SET FOREIGN_KEY_CHECKS=1');

        $this->seedAdmin();

        $this->command->info('');
        $this->command->info('✅ Database seed. Only the admin account was seeded.');
        $this->command->info('');
    }

    /* ==================================================================
     |  TRUNCATE
     ================================================================== */

    private function truncateTables(): void
    {
        $tables = [
            'notifications',
            'appeals',
            'payments',
            'ticket_violations',
            'tickets',
            'repeat_offenders',
            'violator_vehicles',
            'enforcer_attendance',
            'enforcer_schedules',
            'duty_locations',
            'enforcer_locations',
            'faces',
            'face_registrations',
            'face_takeover_requests',
            'biometric_requests',
            'otp_codes',
            'personal_access_tokens',
            'sessions',
            'password_resets',
            'system_logs',
            'settings',
            'violators',
            'vehicles',
            'violation_types',
            'users',
            'cache',
            'cache_locks',
        ];

        foreach ($tables as $table) {
            if ($this->tableExists($table)) {
                DB::table($table)->truncate();
            }
        }
    }

    private function tableExists(string $table): bool
    {
        try {
            DB::table($table)->limit(1)->get();
            return true;
        } catch (\Throwable $e) {
            return false;
        }
    }

    /* ==================================================================
     |  ADMIN
     ================================================================== */

    private function seedAdmin(): void
    {
        $now = now();

        DB::table('users')->insert([
            'email' => 'admin@gmail.com',
            'password_hash' => Hash::make('123456'),
            'firstname' => 'admin',
            'middlename' => '',
            'lastname' => 'administrator',
            'suffix' => null,
            'role' => 'admin',
            'contact_number' => '09171234501',
            'profile_image' => null,
            'last_login' => null,
            'is_active' => true,
            'has_face_registered' => false,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $this->command->info('  ✓ Admin account: admin@gmail.com');
    }
}