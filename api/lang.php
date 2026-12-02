<?php
/**
 * Server-side translations (ar / en / de).
 * The client stores its chosen language in the "daftar_lang" cookie, so every
 * request carries it; Accept-Language is the fallback, then English.
 */

declare(strict_types=1);

const SUPPORTED_LANGS = ['ar', 'en', 'de'];

function request_lang(): string
{
    static $lang = null;
    if ($lang !== null) {
        return $lang;
    }
    $cookie = (string)($_COOKIE['daftar_lang'] ?? '');
    if (in_array($cookie, SUPPORTED_LANGS, true)) {
        return $lang = $cookie;
    }
    foreach (explode(',', (string)($_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? '')) as $part) {
        $code = strtolower(substr(trim($part), 0, 2));
        if (in_array($code, SUPPORTED_LANGS, true)) {
            return $lang = $code;
        }
    }
    return $lang = 'en';
}

function normalize_lang(?string $lang): string
{
    return in_array($lang, SUPPORTED_LANGS, true) ? $lang : 'en';
}

/** Translates a message key; {name} placeholders are filled from $params. */
function __(string $key, array $params = [], ?string $lang = null): string
{
    static $dicts = [];
    $lang = $lang === null ? request_lang() : normalize_lang($lang);
    foreach ([$lang, 'en'] as $code) {
        $dicts[$code] ??= require __DIR__ . "/lang/{$code}.php";
        if (isset($dicts[$code][$key])) {
            $text = $dicts[$code][$key];
            foreach ($params as $name => $value) {
                $text = str_replace('{' . $name . '}', (string)$value, $text);
            }
            return $text;
        }
    }
    return $key;
}
