<?php

use App\Http\Controllers\Api\RekonController;
use Illuminate\Support\Facades\Route;

// Baca (publik)
Route::get('/summary', [RekonController::class, 'summary']);
Route::get('/reconciliation/{rekonId}', [RekonController::class, 'show'])->where('rekonId', 'RK-[A-Za-z0-9_-]+');
Route::get('/{layer}', [RekonController::class, 'layer'])
    ->whereIn('layer', ['reconciliation', 'gis-assets', 'detections', 'network-lines']);

// Tulis (petugas, Bearer token)
Route::middleware(['review.token', 'throttle:60,1'])->group(function () {
    Route::post('/reconciliation/{rekonId}/review', [RekonController::class, 'review']);
    Route::post('/detections', [RekonController::class, 'uploadDetections']);
});
