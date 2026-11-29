<?php

namespace App\Casts;

use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;

/** PostgreSQL TEXT[] <-> PHP list<string>. Elements are always quoted, so commas, quotes and braces are safe. */
class PgTextArray implements CastsAttributes
{
    /** @return list<string> */
    public function get(Model $model, string $key, mixed $value, array $attributes): array
    {
        if ($value === null || $value === '{}') {
            return [];
        }
        $inner = substr((string) $value, 1, -1);
        preg_match_all('/"((?:[^"\\\\]|\\\\.)*)"|([^,]+)/', $inner, $m, PREG_SET_ORDER);

        return array_map(fn ($x) => isset($x[2]) && $x[2] !== '' ? $x[2] : stripcslashes($x[1]), $m);
    }

    public function set(Model $model, string $key, mixed $value, array $attributes): string
    {
        $items = array_map(fn ($v) => '"'.addcslashes((string) $v, '"\\').'"', array_values((array) $value));

        return '{'.implode(',', $items).'}';
    }
}
