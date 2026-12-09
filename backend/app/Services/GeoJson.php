<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Membaca tabel spasial sebagai GeoJSON FeatureCollection langsung dari PostGIS.
 */
class GeoJson
{
    /** Kolom atribut per tabel yang boleh dikirim ke klien. */
    public const COLUMNS = [
        'network_lines' => ['line_id', 'osm_id', 'power', 'jenis', 'voltage', 'operator'],
        'gis_assets' => ['asset_id', 'osm_id', 'kelas', 'material', 'operator', 'ref', 'source'],
        'detections' => ['detection_id', 'kelas', 'material', 'confidence', 'foto', 'simulated'],
        'reconciliations' => ['rekon_id', 'status', 'kelas', 'detection_id', 'asset_id', 'jarak_m',
            'review', 'reviewer', 'reviewed_at', 'catatan'],
    ];

    /**
     * @param  array<string, mixed>  $where  kolom => nilai (sama dengan)
     * @param  array{0: float, 1: float, 2: float, 3: float}|null  $bbox  minLon, minLat, maxLon, maxLat
     */
    public function collection(string $table, array $where = [], ?array $bbox = null, int $limit = 5000, int $offset = 0): array
    {
        $cols = self::COLUMNS[$table] ?? throw new InvalidArgumentException("Tabel tidak dikenal: {$table}");
        $query = DB::table($table)
            ->select($cols)
            ->selectRaw('ST_AsGeoJSON(geom, 7) AS geometry')
            ->orderBy('id')
            ->limit($limit)
            ->offset($offset);

        foreach ($where as $col => $value) {
            if (in_array($col, $cols, true) && $value !== null && $value !== '') {
                $query->where($col, $value);
            }
        }
        if ($bbox) {
            $query->whereRaw('geom && ST_MakeEnvelope(?, ?, ?, ?, 4326)', $bbox);
        }

        $features = $query->get()->map(function ($row) {
            $props = (array) $row;
            $geometry = json_decode($props['geometry'], true);
            unset($props['geometry']);
            foreach (['confidence', 'jarak_m'] as $num) {
                if (isset($props[$num])) {
                    $props[$num] = (float) $props[$num];
                }
            }
            if (array_key_exists('status', $props)) {
                $props['status_label'] = config("rekon.status_label.{$props['status']}");
            }

            return ['type' => 'Feature', 'properties' => $props, 'geometry' => $geometry];
        });

        return ['type' => 'FeatureCollection', 'features' => $features->values()->all()];
    }

    /**
     * Hasil rekonsiliasi lengkap (gabungan deteksi + aset GIS), format sama dengan
     * data/reconciliation.geojson dari pipeline, sehingga bisa dipakai situs statis.
     */
    public function reconciliationDetailed(): array
    {
        $rows = DB::table('reconciliations as r')
            ->leftJoin('detections as d', 'd.detection_id', '=', 'r.detection_id')
            ->leftJoin('gis_assets as g', 'g.asset_id', '=', 'r.asset_id')
            ->select('r.rekon_id', 'r.status', 'r.kelas', 'r.detection_id', 'r.asset_id', 'g.osm_id', 'd.confidence',
                'd.material as material_deteksi', 'g.material as material_gis', 'r.jarak_m', 'd.foto',
                'd.simulated', 'r.review', 'r.reviewer', 'r.reviewed_at', 'r.catatan')
            ->selectRaw('ST_AsGeoJSON(r.geom, 7) AS geometry')
            ->orderBy('r.rekon_id')
            ->get();

        return ['type' => 'FeatureCollection', 'features' => $rows->map(function ($row) {
            $p = (array) $row;
            $geometry = json_decode($p['geometry'], true);
            unset($p['geometry']);
            $p['status_label'] = config("rekon.status_label.{$p['status']}");
            $p['confidence'] = $p['confidence'] !== null ? (float) $p['confidence'] : null;
            $p['jarak_m'] = $p['jarak_m'] !== null ? (float) $p['jarak_m'] : null;
            $p['simulated'] = (bool) $p['simulated'];

            return ['type' => 'Feature', 'properties' => $p, 'geometry' => $geometry];
        })->all()];
    }

    /** "minLon,minLat,maxLon,maxLat" -> array angka, atau null. */
    public static function parseBbox(?string $raw): ?array
    {
        if (! $raw) {
            return null;
        }
        $parts = array_map('trim', explode(',', $raw));
        if (count($parts) !== 4 || array_filter($parts, fn ($p) => ! is_numeric($p))) {
            throw new InvalidArgumentException('bbox harus berisi 4 angka: minLon,minLat,maxLon,maxLat');
        }

        return array_map('floatval', $parts);
    }
}
