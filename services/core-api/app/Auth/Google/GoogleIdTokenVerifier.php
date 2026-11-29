<?php

namespace App\Auth\Google;

use App\Exceptions\ApiException;
use Firebase\JWT\JWK;
use Firebase\JWT\JWT;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Verifies a Google ID token (docs/spec/03 §5): RS256 signature against Google's published keys, audience = our client
 * id, issuer, expiry, our one-time nonce, and a verified email.
 */
final class GoogleIdTokenVerifier
{
    /** @return array{sub: string, email: string, given_name: string, family_name: string} */
    public function verify(string $idToken, string $nonce): array
    {
        $clientId = (string) config('services.google.client_id');
        if ($clientId === '') {
            throw new ApiException(503, 'google_unavailable', 'Google sign-in is not set up yet. Please use your mobile number.');
        }
        try {
            JWT::$leeway = 60;
            $claims = (array) JWT::decode($idToken, JWK::parseKeySet($this->keys()));
        } catch (Throwable) {
            throw new ApiException(401, 'google_token_invalid', 'We couldn\'t verify your Google sign-in. Please try again.');
        }
        $aud = $claims['aud'] ?? null;
        if ((is_array($aud) ? ! in_array($clientId, $aud, true) : $aud !== $clientId)
            || ! in_array($claims['iss'] ?? null, config('services.google.issuers'), true)) {
            throw new ApiException(401, 'google_token_invalid', 'We couldn\'t verify your Google sign-in. Please try again.');
        }
        if (! hash_equals($nonce, (string) ($claims['nonce'] ?? ''))) {
            throw new ApiException(400, 'google_nonce_mismatch', 'Your Google sign-in expired. Please try again.');
        }
        if (empty($claims['email']) || ($claims['email_verified'] ?? false) !== true) {
            throw new ApiException(422, 'google_email_unverified', 'Your Google account email is not verified. Verify it with Google, or use your mobile number.');
        }

        return [
            'sub' => (string) $claims['sub'],
            'email' => strtolower((string) $claims['email']),
            'given_name' => (string) ($claims['given_name'] ?? ''),
            'family_name' => (string) ($claims['family_name'] ?? ''),
        ];
    }

    /** @return array<string, mixed> Google's JWKS, cached for the time Google allows. */
    private function keys(): array
    {
        return Cache::remember('google:jwks', 3600, function () {
            $res = Http::timeout(5)->retry(2, 200)->get(config('services.google.jwks_url'));
            $res->throw();

            return $res->json();
        });
    }
}
