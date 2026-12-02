<?php

namespace App\Console\Commands;

use App\Billing\Payments;
use Illuminate\Console\Command;

/** Every 5 minutes: confirm eSewa payments that never came back through the redirect (12 §10.2). */
class ReconcilePayments extends Command
{
    protected $signature = 'payments:reconcile';

    protected $description = 'Check open eSewa payment attempts with the status API';

    public function handle(Payments $payments): int
    {
        $this->info('Checked '.$payments->reconcile().' payment attempt(s).');

        return self::SUCCESS;
    }
}
