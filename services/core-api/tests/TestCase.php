<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /** The schema uses native enums and views, so a fresh migrate must drop them too. */
    protected bool $dropTypes = true;

    protected bool $dropViews = true;
}
