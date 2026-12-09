<?php

use App\Services\GeoJson;
use App\Services\Importer;
use App\Services\Reconciler;
use Illuminate\Support\Facades\Artisan;

Artisan::command('rekon:import {dir? : Folder keluaran pipeline (default: ../data)}', function (Importer $importer) {
    $dir = $this->argument('dir') ?? base_path('../data');
    $counts = $importer->importDirectory($dir);
    foreach ($counts as $table => $n) {
        $this->line(sprintf('%-15s %6d baris', $table, $n));
    }
})->purpose('Muat GeoJSON hasil pipeline (OSM + deteksi) ke PostGIS');

Artisan::command('rekon:reconcile {--radius= : Radius pencocokan dalam meter}', function (Reconciler $reconciler) {
    $radius = $this->option('radius') !== null ? (float) $this->option('radius') : null;
    $counts = $reconciler->run($radius);
    $this->table(['Status', 'Jumlah'], collect($counts)->map(fn ($n, $s) => [$s, $n])->values());
})->purpose('Rekonsiliasi deteksi vs aset GIS dengan PostGIS ST_DWithin');

Artisan::command('rekon:export {dir : Folder tujuan, mis. ../web/public/data}', function (GeoJson $geojson) {
    $dir = rtrim($this->argument('dir'), '/');
    @mkdir($dir, 0775, true);
    $fc = $geojson->reconciliationDetailed();
    file_put_contents("{$dir}/reconciliation.geojson", json_encode($fc, JSON_UNESCAPED_UNICODE));
    $this->info(count($fc['features'])." fitur ditulis ke {$dir}/reconciliation.geojson");
})->purpose('Ekspor hasil rekonsiliasi (termasuk status review) untuk situs statis');
