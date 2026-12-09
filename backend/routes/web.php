<?php

use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json([
    'nama' => 'Rekon Aset GeoAI API',
    'endpoint' => [
        'GET /api/summary', 'GET /api/reconciliation?status=&kelas=&review=&bbox=', 'GET /api/reconciliation/{rekon_id}',
        'GET /api/gis-assets', 'GET /api/detections', 'GET /api/network-lines',
        'POST /api/reconciliation/{rekon_id}/review (Bearer token)', 'POST /api/detections (Bearer token)',
    ],
]));
