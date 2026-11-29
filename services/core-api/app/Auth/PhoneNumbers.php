<?php

namespace App\Auth;

use App\Exceptions\ApiException;
use libphonenumber\NumberParseException;
use libphonenumber\PhoneNumberFormat;
use libphonenumber\PhoneNumberType;
use libphonenumber\PhoneNumberUtil;

final class PhoneNumbers
{
    /** Parse, validate (mobile, allowed country) and normalise to E.164 (docs/spec/04 §3.4). */
    public static function normalise(string $raw, ?string $regionHint = null): string
    {
        $util = PhoneNumberUtil::getInstance();
        try {
            $number = $util->parse($raw, $regionHint ? strtoupper($regionHint) : null);
        } catch (NumberParseException) {
            throw self::invalid();
        }
        $region = $util->getRegionCodeForNumber($number);
        $type = $util->getNumberType($number);
        $isMobile = in_array($type, [PhoneNumberType::MOBILE, PhoneNumberType::FIXED_LINE_OR_MOBILE], true);
        if (! $util->isValidNumber($number) || ! $isMobile || ! in_array($region, config('otp.allowed_regions'), true)) {
            throw self::invalid();
        }

        return $util->format($number, PhoneNumberFormat::E164);
    }

    /** "+977 98•••••12" for display; never the full number in API responses. */
    public static function mask(?string $e164): ?string
    {
        if (! $e164) {
            return null;
        }
        $util = PhoneNumberUtil::getInstance();
        $cc = (string) $util->parse($e164)->getCountryCode();
        $national = substr($e164, strlen($cc) + 1);

        return '+'.$cc.' '.substr($national, 0, 2).str_repeat('•', max(0, strlen($national) - 4)).substr($national, -2);
    }

    private static function invalid(): ApiException
    {
        return new ApiException(422, 'phone_invalid', 'Enter a valid mobile number.', ['phone' => ['This is not a valid mobile number.']]);
    }
}
