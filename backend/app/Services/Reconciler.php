<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

/**
 * Rekonsiliasi deteksi lapangan vs aset GIS dengan PostGIS.
 *
 * Aturan sama persis dengan pipeline/reconcile.py:
 * 1. Kandidat = pasangan (deteksi, aset) berkelas sepadan dengan ST_DWithin <= radius (meter, geography).
 * 2. Kandidat diurutkan dari jarak terdekat lalu dipasangkan satu-satu (greedy).
 * 3. Material berbeda (keduanya terisi) -> atribut_beda, selain itu -> cocok.
 * 4. Deteksi tanpa pasangan -> baru; aset GIS tanpa pasangan -> hilang.
 *
 * Keputusan review yang sudah ada dipertahankan untuk rekon_id yang sama.
 */
class Reconciler
{
    /** @return array<string, int> jumlah per status */
    public function run(?float $radius = null): array
    {
        $radius ??= (float) config('rekon.radius_m');
        $compatible = config('rekon.compatible');

        $pairs = [];
        foreach ($compatible as $detKelas => $gisKelas) {
            $in = implode(',', array_fill(0, count($gisKelas), '?'));
            $rows = DB::select(<<<SQL
                SELECT d.detection_id, g.asset_id, d.material AS md, g.material AS mg,
                       ST_Distance(d.geom::geography, g.geom::geography) AS dist
                FROM detections d
                JOIN gis_assets g
                  ON g.kelas IN ($in)
                 AND ST_DWithin(d.geom::geography, g.geom::geography, ?)
                WHERE d.kelas = ?
            SQL, [...$gisKelas, $radius, $detKelas]);
            array_push($pairs, ...$rows);
        }
        usort($pairs, fn ($a, $b) => [$a->dist, $a->detection_id, $a->asset_id] <=> [$b->dist, $b->detection_id, $b->asset_id]);

        $usedDet = [];
        $usedGis = [];
        $results = [];
        foreach ($pairs as $p) {
            if (isset($usedDet[$p->detection_id]) || isset($usedGis[$p->asset_id])) {
                continue;
            }
            $usedDet[$p->detection_id] = true;
            $usedGis[$p->asset_id] = true;
            $status = ($p->md && $p->mg && $p->md !== $p->mg) ? 'atribut_beda' : 'cocok';
            $results[] = ['rekon_id' => "RK-{$p->asset_id}", 'status' => $status, 'detection_id' => $p->detection_id,
                'asset_id' => $p->asset_id, 'jarak_m' => round((float) $p->dist, 2), 'from' => 'det'];
        }

        foreach (DB::table('detections')->select('detection_id')->orderBy('id')->cursor() as $d) {
            if (! isset($usedDet[$d->detection_id])) {
                $results[] = ['rekon_id' => "RK-{$d->detection_id}", 'status' => 'baru', 'detection_id' => $d->detection_id,
                    'asset_id' => null, 'jarak_m' => null, 'from' => 'det'];
            }
        }
        $kelasList = array_values(array_unique(array_merge(...array_values($compatible))));
        foreach (DB::table('gis_assets')->select('asset_id')->whereIn('kelas', $kelasList)->orderBy('id')->cursor() as $g) {
            if (! isset($usedGis[$g->asset_id])) {
                $results[] = ['rekon_id' => "RK-{$g->asset_id}", 'status' => 'hilang', 'detection_id' => null,
                    'asset_id' => $g->asset_id, 'jarak_m' => null, 'from' => 'gis'];
            }
        }

        DB::transaction(function () use ($results) {
            $previous = DB::table('reconciliations')
                ->whereIn('review', ['disetujui', 'ditolak'])
                ->get(['rekon_id', 'status', 'review', 'reviewer', 'reviewed_at', 'catatan'])
                ->keyBy('rekon_id');

            DB::table('reconciliations')->delete();
            $now = now();
            foreach (array_chunk($results, 500) as $chunk) {
                $values = [];
                $bindings = [];
                foreach ($chunk as $r) {
                    $prev = $previous->get($r['rekon_id']);
                    $keep = $prev && $prev->status === $r['status'];
                    $review = $keep ? $prev->review : ($r['status'] === 'cocok' ? 'otomatis' : 'menunggu');
                    // Geometri & kelas diambil dari deteksi (jika ada) atau aset GIS.
                    $values[] = $r['from'] === 'det'
                        ? '(?, ?, (SELECT kelas FROM detections WHERE detection_id = ?), ?, ?, ?, ?, ?, ?, ?, (SELECT geom FROM detections WHERE detection_id = ?), ?, ?)'
                        : '(?, ?, (SELECT kelas FROM gis_assets WHERE asset_id = ?), ?, ?, ?, ?, ?, ?, ?, (SELECT geom FROM gis_assets WHERE asset_id = ?), ?, ?)';
                    $key = $r['from'] === 'det' ? $r['detection_id'] : $r['asset_id'];
                    array_push($bindings, $r['rekon_id'], $r['status'], $key, $r['detection_id'], $r['asset_id'],
                        $r['jarak_m'], $review, $keep ? $prev->reviewer : null, $keep ? $prev->reviewed_at : null,
                        $keep ? $prev->catatan : null, $key, $now, $now);
                }
                DB::insert('INSERT INTO reconciliations (rekon_id, status, kelas, detection_id, asset_id, jarak_m, review, reviewer, reviewed_at, catatan, geom, created_at, updated_at) VALUES '
                    .implode(',', $values), $bindings);
            }
        });

        $counts = array_fill_keys(array_keys(config('rekon.status_label')), 0);
        foreach ($results as $r) {
            $counts[$r['status']]++;
        }

        return $counts;
    }
}
