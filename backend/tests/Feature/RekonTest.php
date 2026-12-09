<?php

namespace Tests\Feature;

use App\Services\Reconciler;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Butuh PostgreSQL + PostGIS (lihat phpunit.xml: DB rekon_test).
 * Kasus sama dengan pipeline/tests/test_pipeline.py::test_reconcile_exact_cases.
 */
class RekonTest extends TestCase
{
    use RefreshDatabase;

    private const LON0 = 110.3650;
    private const LAT0 = -7.8010;

    /** Titik x,y meter dari titik acuan -> lon,lat */
    private function at(float $x, float $y): array
    {
        $r = 6371008.8;

        return [self::LON0 + rad2deg($x / ($r * cos(deg2rad(self::LAT0)))), self::LAT0 + rad2deg($y / $r)];
    }

    private function point(string $table, array $row, float $x, float $y): void
    {
        [$lon, $lat] = $this->at($x, $y);
        $cols = implode(',', array_keys($row));
        $q = implode(',', array_fill(0, count($row), '?'));
        DB::insert("INSERT INTO {$table} ({$cols}, geom) VALUES ({$q}, ST_SetSRID(ST_MakePoint(?, ?), 4326))", [...array_values($row), $lon, $lat]);
    }

    protected function setUp(): void
    {
        parent::setUp();
        config(['rekon.review_token' => 'rahasia', 'rekon.writer' => 'database']);
        $this->point('gis_assets', ['asset_id' => 'A', 'kelas' => 'tiang', 'material' => 'concrete'], 0, 0);
        $this->point('gis_assets', ['asset_id' => 'B', 'kelas' => 'tiang', 'material' => 'concrete'], 100, 0);
        $this->point('gis_assets', ['asset_id' => 'C', 'kelas' => 'trafo'], 200, 0);
        $this->point('detections', ['detection_id' => '1', 'kelas' => 'tiang', 'material' => 'concrete', 'simulated' => true], 2, 0);
        $this->point('detections', ['detection_id' => '2', 'kelas' => 'tiang', 'material' => 'steel', 'simulated' => true], 103, 1);
        $this->point('detections', ['detection_id' => '3', 'kelas' => 'tiang', 'simulated' => true], 203, 0);
        $this->point('detections', ['detection_id' => '4', 'kelas' => 'tiang', 'simulated' => true], 50, 0);
        app(Reconciler::class)->run(5);
    }

    public function test_reconcile_matches_python_pipeline(): void
    {
        $status = DB::table('reconciliations')->orderBy('rekon_id')->pluck('status', 'rekon_id')->all();
        $this->assertSame([
            'RK-3' => 'baru', 'RK-4' => 'baru',
            'RK-A' => 'cocok', 'RK-B' => 'atribut_beda', 'RK-C' => 'hilang',
        ], $status);
        $this->assertEqualsWithDelta(2.0, (float) DB::table('reconciliations')->where('rekon_id', 'RK-A')->value('jarak_m'), 0.05);
    }

    public function test_summary_and_layers(): void
    {
        $this->getJson('/api/summary')
            ->assertOk()
            ->assertJsonPath('total', 5)
            ->assertJsonPath('status.baru', 2)
            ->assertJsonPath('status.hilang', 1);

        $this->getJson('/api/reconciliation?status=baru')
            ->assertOk()
            ->assertJsonPath('type', 'FeatureCollection')
            ->assertJsonCount(2, 'features');

        [$lon, $lat] = $this->at(-10, -10);
        [$lon2, $lat2] = $this->at(10, 10);
        $this->getJson("/api/gis-assets?bbox={$lon},{$lat},{$lon2},{$lat2}")
            ->assertOk()->assertJsonCount(1, 'features')->assertJsonPath('features.0.properties.asset_id', 'A');

        $this->getJson('/api/reconciliation?bbox=1,2,3')->assertStatus(422);
        $this->getJson('/api/reconciliation/RK-A')->assertOk()->assertJsonPath('properties.material_gis', 'concrete');
    }

    public function test_review_requires_token(): void
    {
        $this->postJson('/api/reconciliation/RK-4/review', ['keputusan' => 'disetujui', 'reviewer' => 'Nurul'])
            ->assertStatus(401);
    }

    public function test_approving_new_asset_adds_it_to_gis_and_survives_rerun(): void
    {
        $id = DB::table('reconciliations')->where('detection_id', '4')->value('rekon_id');
        $this->withToken('rahasia')
            ->postJson("/api/reconciliation/{$id}/review", ['keputusan' => 'disetujui', 'reviewer' => 'Nurul'])
            ->assertOk()
            ->assertJsonPath('aset_baru', 'REV-4');

        $this->assertDatabaseHas('gis_assets', ['asset_id' => 'REV-4', 'source' => 'review']);

        // Setelah rekonsiliasi ulang, deteksi 4 kini cocok dengan aset hasil review.
        app(Reconciler::class)->run(5);
        $this->assertSame('cocok', DB::table('reconciliations')->where('detection_id', '4')->value('status'));
    }

    public function test_rejection_is_kept_after_rerun(): void
    {
        $this->withToken('rahasia')
            ->postJson('/api/reconciliation/RK-C/review', ['keputusan' => 'ditolak', 'reviewer' => 'Nurul', 'catatan' => 'trafo masih ada'])
            ->assertOk();
        app(Reconciler::class)->run(5);
        $this->assertDatabaseHas('reconciliations', ['rekon_id' => 'RK-C', 'review' => 'ditolak', 'catatan' => 'trafo masih ada']);
    }

    public function test_upload_detections_validates_and_reconciles(): void
    {
        [$lon, $lat] = $this->at(201, 0);
        $this->withToken('rahasia')->postJson('/api/detections', [
            'type' => 'FeatureCollection',
            'features' => [['type' => 'Feature', 'geometry' => ['type' => 'Point', 'coordinates' => [$lon, $lat]],
                'properties' => ['detection_id' => 'T-1', 'kelas' => 'trafo', 'confidence' => 0.9]]],
        ])->assertOk()->assertJsonPath('diterima', 1)->assertJsonPath('status.hilang', 0);

        $this->withToken('rahasia')->postJson('/api/detections', [
            'type' => 'FeatureCollection',
            'features' => [['geometry' => ['type' => 'Point', 'coordinates' => [1, 2]], 'properties' => ['detection_id' => 'x', 'kelas' => 'kucing']]],
        ])->assertStatus(422);
    }
}
