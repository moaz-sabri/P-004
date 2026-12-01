<?php

declare(strict_types=1);

/**
 * Minimal Web Push: an empty, VAPID-signed message that wakes the service worker,
 * which then asks our API what to show. No payload means no payload encryption.
 */
final class WebPush
{
    /** Endpoints come from clients, so only the browsers' push services are contacted. */
    private const HOSTS = '/(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/';

    public function __construct(private PDO $pdo, private string $contact)
    {
    }

    public static function isAllowedEndpoint(string $endpoint): bool
    {
        $parts = parse_url($endpoint);

        return strlen($endpoint) <= 2000 && ($parts['scheme'] ?? '') === 'https' && !isset($parts['port'])
            && preg_match(self::HOSTS, $parts['host'] ?? '') === 1;
    }

    /** The key browsers subscribe with (base64url, uncompressed point). */
    public function publicKey(): string
    {
        return self::publicFrom($this->privateKey());
    }

    public static function publicFrom(string $pem): string
    {
        $ec = openssl_pkey_get_details(openssl_pkey_get_private($pem))['ec'];

        return self::base64url("\x04" . str_pad($ec['x'], 32, "\0", STR_PAD_LEFT) . str_pad($ec['y'], 32, "\0", STR_PAD_LEFT));
    }

    public static function token(string $pem, string $audience, string $contact, int $now): string
    {
        $data = self::base64url(json_encode(['typ' => 'JWT', 'alg' => 'ES256'])) . '.'
            . self::base64url(json_encode(['aud' => $audience, 'exp' => $now + 43200, 'sub' => $contact]));
        openssl_sign($data, $der, $pem, OPENSSL_ALGO_SHA256);

        // JWT wants the raw 64 bytes r||s, OpenSSL returns them DER-encoded.
        $offset = 2;
        $raw = '';
        for ($i = 0; $i < 2; $i++) {
            $length = ord($der[$offset + 1]);
            $raw .= str_pad(ltrim(substr($der, $offset + 2, $length), "\0"), 32, "\0", STR_PAD_LEFT);
            $offset += $length + 2;
        }

        return $data . '.' . self::base64url($raw);
    }

    /** Wakes every device of a user and forgets the ones that unsubscribed. */
    public function wake(int $userId): int
    {
        $stmt = $this->pdo->prepare('SELECT id, endpoint FROM push_subscriptions WHERE user_id = ?');
        $stmt->execute([$userId]);
        $delivered = 0;

        foreach ($stmt->fetchAll() as $device) {
            $status = $this->send($device['endpoint']);
            if ($status === 404 || $status === 410) {
                $this->pdo->prepare('DELETE FROM push_subscriptions WHERE id = ?')->execute([$device['id']]);
            } elseif ($status >= 200 && $status < 300) {
                $delivered++;
            } else {
                error_log("[Daftar] Push failed with status {$status}");
            }
        }

        return $delivered;
    }

    private function send(string $endpoint): int
    {
        if (!self::isAllowedEndpoint($endpoint)) {
            return 410;
        }
        $pem = $this->privateKey();
        $audience = 'https://' . parse_url($endpoint, PHP_URL_HOST);
        $context = stream_context_create(['http' => [
            'method' => 'POST',
            'header' => [
                'Authorization: vapid t=' . self::token($pem, $audience, $this->contact, time()) . ', k=' . self::publicFrom($pem),
                'TTL: 3600',
                'Urgency: high',
                'Content-Length: 0',
            ],
            'timeout' => 10,
            'follow_location' => 0,
            'ignore_errors' => true,
        ]]);
        $stream = @fopen($endpoint, 'r', false, $context);
        if ($stream === false) {
            return 0;
        }
        $headers = stream_get_meta_data($stream)['wrapper_data'];
        fclose($stream);

        return (int)(explode(' ', $headers[0] ?? '')[1] ?? 0);
    }

    /** Created once and kept in the database, so there is nothing to configure. */
    private function privateKey(): string
    {
        $read = fn () => $this->pdo->query("SELECT value FROM app_keys WHERE name = 'vapid'")->fetchColumn();
        $pem = $read();
        if ($pem === false) {
            $key = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
            openssl_pkey_export($key, $created);
            $this->pdo->prepare("INSERT IGNORE INTO app_keys (name, value) VALUES ('vapid', ?)")->execute([$created]);
            $pem = $read();
        }

        return $pem;
    }

    private static function base64url(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }
}
