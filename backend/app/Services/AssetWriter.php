<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Menulis aset yang disetujui petugas ke sistem GIS.
 *
 * - "database": menambah baris ke tabel gis_assets (default, untuk demo).
 * - "arcgis":   mengirim applyEdits ke layer feature service (mis. layer tiang
 *               pada Utility Network yang dipublikasikan di ArcGIS Enterprise).
 *               Endpoint dan token diatur lewat .env; uji dulu di versi cabang
 *               (ARCGIS_GDB_VERSION) sebelum ke Default.
 */
class AssetWriter
{
    /** @return string ID aset yang dibuat */
    public function addFromDetection(object $detection, string $reviewer): string
    {
        return match (config('rekon.writer')) {
            'arcgis' => $this->addArcGis($detection, $reviewer),
            default => $this->addDatabase($detection, $reviewer),
        };
    }

    private function addDatabase(object $d, string $reviewer): string
    {
        $assetId = 'REV-'.$d->detection_id;
        DB::insert(<<<'SQL'
            INSERT INTO gis_assets (asset_id, kelas, material, source, attributes, geom, created_at, updated_at)
            SELECT ?, kelas, material, 'review', jsonb_build_object('detection_id', detection_id, 'reviewer', ?::text),
                   geom, now(), now()
            FROM detections WHERE detection_id = ?
            ON CONFLICT (asset_id) DO NOTHING
        SQL, [$assetId, $reviewer, $d->detection_id]);

        return $assetId;
    }

    private function addArcGis(object $d, string $reviewer): string
    {
        $cfg = config('rekon.arcgis');
        if (! $cfg['feature_layer_url']) {
            throw new RuntimeException('ARCGIS_FEATURE_LAYER_URL belum diisi.');
        }
        $geom = json_decode(DB::scalar('SELECT ST_AsGeoJSON(geom) FROM detections WHERE detection_id = ?', [$d->detection_id]), true);
        $feature = [
            'geometry' => ['x' => $geom['coordinates'][0], 'y' => $geom['coordinates'][1], 'spatialReference' => ['wkid' => 4326]],
            // Sesuaikan nama field dengan skema layer Utility Network Anda.
            'attributes' => ['assetgroup' => $d->kelas, 'material' => $d->material, 'comments' => "GeoAI {$d->detection_id}, disetujui {$reviewer}"],
        ];
        $payload = array_filter([
            'f' => 'json',
            'adds' => json_encode([$feature]),
            'gdbVersion' => $cfg['gdb_version'],
            'token' => $cfg['token'],
        ], fn ($v) => $v !== null && $v !== '');

        $res = Http::asForm()->timeout(60)->post(rtrim($cfg['feature_layer_url'], '/').'/applyEdits', $payload)->throw()->json();
        $add = $res['addResults'][0] ?? null;
        if (! ($add['success'] ?? false)) {
            throw new RuntimeException('applyEdits gagal: '.json_encode($res));
        }

        return 'UN-'.($add['globalId'] ?? $add['objectId']);
    }
}
