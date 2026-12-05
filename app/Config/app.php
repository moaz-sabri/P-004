<?php
declare(strict_types=1);

return [
    'name' => 'Daftar',
    'security' => [
        // Push goes from the server; the page talks only to its own origin.
        'csp' => "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
    ],
];
