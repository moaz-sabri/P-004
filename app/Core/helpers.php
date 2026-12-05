<?php
// Managed by Foundation (kit/full-stack/app/Core) — do not edit in the project.
declare(strict_types=1);

use App\Core\Config;
use App\Core\Lang;

function e(mixed $v): string
{
    return htmlspecialchars((string) $v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function base_path(string $p = ''): string
{
    return dirname(__DIR__, 2) . ($p !== '' ? '/' . ltrim($p, '/') : '');
}

function env(string $key, mixed $default = null): mixed
{
    $v = $_ENV[$key] ?? getenv($key);
    return ($v === false || $v === null || $v === '') ? $default : $v;
}

function config(string $key, mixed $default = null): mixed
{
    return Config::get($key, $default);
}

function url(string $path = ''): string
{
    $base = rtrim((string) env('APP_BASE_PATH', ''), '/');
    return $base . '/' . ltrim($path, '/');
}

/** URL of a built asset (public/assets/*) with the build version, or of any file under public/. */
function asset(string $path): string
{
    static $tag = null;
    if ($tag === null) {
        $meta = @json_decode((string) @file_get_contents(base_path('public/assets/version.json')), true);
        $tag = (string) ($meta['tag'] ?? '');
    }
    $path = ltrim($path, '/');
    if (str_starts_with($path, 'assets/') || $path === 'manifest.webmanifest') {
        return url($path) . ($tag !== '' ? '?v=' . $tag : '');
    }
    $file = base_path('public/' . $path);
    return url($path) . (is_file($file) ? '?v=' . filemtime($file) : '');
}

function t(string $key, array $params = []): string
{
    return Lang::t($key, $params);
}
