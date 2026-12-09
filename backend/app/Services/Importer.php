<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Memuat GeoJSON keluaran pipeline (data/*.geojson) ke PostGIS.
 */
class Importer
{
    public function importDirectory(string $dir): array
    {
        $dir = rtrim($dir, '/');
        $files = ['network_lines', 'gis_assets', 'detections'];
        foreach ($files as $f) {
            if (! is_file("{$dir}/{$f}.geojson")) {
                throw new RuntimeException("File {$dir}/{$f}.geojson tidak ada. Jalankan pipeline/run_all.py dulu.");
            }
        }

        return DB::transaction(function () use ($dir) {
            DB::statement('TRUNCATE reconciliations, detections, gis_assets, network_lines RESTART IDENTITY CASCADE');

            return [
                'network_lines' => $this->load("{$dir}/network_lines.geojson", 'network_lines', fn ($p) => [
                    'line_id' => $p['line_id'], 'osm_id' => $p['osm_id'] ?? null, 'power' => $p['power'] ?? null,
                    'jenis' => $p['jenis'] ?? null, 'voltage' => $p['voltage'] ?? null, 'operator' => $p['operator'] ?? null,
                ]),
                'gis_assets' => $this->load("{$dir}/gis_assets.geojson", 'gis_assets', fn ($p) => [
                    'asset_id' => $p['asset_id'], 'osm_id' => $p['osm_id'] ?? null, 'kelas' => $p['kelas'],
                    'material' => $p['material'] ?? null, 'operator' => $p['operator'] ?? null, 'ref' => $p['ref'] ?? null,
                ]),
                'detections' => $this->loadDetections(json_decode(file_get_contents("{$dir}/detections.geojson"), true), false),
            ];
        });
    }

    /** Tambah/perbarui deteksi dari FeatureCollection (dipakai juga oleh API unggah). */
    public function loadDetections(array $fc, bool $upsert = true): int
    {
        return $this->insertFeatures($fc['features'] ?? [], 'detections', fn ($p) => [
            'detection_id' => $p['detection_id'], 'kelas' => $p['kelas'], 'material' => $p['material'] ?? null,
            'confidence' => $p['confidence'] ?? null, 'foto' => $p['foto'] ?? null,
            'bbox' => isset($p['bbox']) ? json_encode($p['bbox']) : null, 'simulated' => (bool) ($p['simulated'] ?? false),
        ], $upsert ? 'detection_id' : null);
    }

    private function load(string $file, string $table, callable $map): int
    {
        $fc = json_decode(file_get_contents($file), true, flags: JSON_THROW_ON_ERROR);

        return $this->insertFeatures($fc['features'], $table, function ($p) use ($map) {
            $row = $map($p);
            $row['attributes'] = json_encode($p, JSON_UNESCAPED_UNICODE);

            return $row;
        });
    }

    private function insertFeatures(array $features, string $table, callable $map, ?string $conflictKey = null): int
    {
        $count = 0;
        foreach (array_chunk($features, 500) as $chunk) {
            $values = [];
            $bindings = [];
            $cols = null;
            foreach ($chunk as $f) {
                $row = $map($f['properties']);
                $cols ??= array_keys($row);
                $values[] = '('.implode(',', array_fill(0, count($row), '?')).', ST_SetSRID(ST_GeomFromGeoJSON(?), 4326), now(), now())';
                array_push($bindings, ...array_values($row));
                $bindings[] = json_encode($f['geometry']);
            }
            if (! $values) {
                continue;
            }
            $sql = "INSERT INTO {$table} (".implode(',', $cols).', geom, created_at, updated_at) VALUES '.implode(',', $values);
            if ($conflictKey) {
                $set = implode(',', array_map(fn ($c) => "{$c} = EXCLUDED.{$c}", array_diff($cols, [$conflictKey])));
                $sql .= " ON CONFLICT ({$conflictKey}) DO UPDATE SET {$set}, geom = EXCLUDED.geom, updated_at = now()";
            }
            DB::insert($sql, $bindings);
            $count += count($chunk);
        }

        return $count;
    }
}
