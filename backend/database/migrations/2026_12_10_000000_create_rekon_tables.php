<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Tabel inti Rekon Aset GeoAI. Memakai PostgreSQL + PostGIS, geometri SRID 4326.
 * Ditulis dengan SQL langsung supaya tipe geometri PostGIS jelas.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE EXTENSION IF NOT EXISTS postgis');

        DB::statement(<<<'SQL'
            CREATE TABLE network_lines (
                id bigserial PRIMARY KEY,
                line_id varchar(64) NOT NULL UNIQUE,
                osm_id varchar(32),
                power varchar(32),
                jenis varchar(64),
                voltage varchar(64),
                operator varchar(255),
                attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
                geom geometry(LineString, 4326) NOT NULL,
                created_at timestamptz, updated_at timestamptz
            )
        SQL);

        DB::statement(<<<'SQL'
            CREATE TABLE gis_assets (
                id bigserial PRIMARY KEY,
                asset_id varchar(64) NOT NULL UNIQUE,
                osm_id varchar(32),
                kelas varchar(16) NOT NULL,
                material varchar(32),
                operator varchar(255),
                ref varchar(64),
                source varchar(16) NOT NULL DEFAULT 'osm',
                attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
                geom geometry(Point, 4326) NOT NULL,
                created_at timestamptz, updated_at timestamptz
            )
        SQL);

        DB::statement(<<<'SQL'
            CREATE TABLE detections (
                id bigserial PRIMARY KEY,
                detection_id varchar(64) NOT NULL UNIQUE,
                kelas varchar(16) NOT NULL,
                material varchar(32),
                confidence numeric(4, 3),
                foto varchar(255),
                bbox jsonb,
                simulated boolean NOT NULL DEFAULT false,
                geom geometry(Point, 4326) NOT NULL,
                created_at timestamptz, updated_at timestamptz
            )
        SQL);

        DB::statement(<<<'SQL'
            CREATE TABLE reconciliations (
                id bigserial PRIMARY KEY,
                rekon_id varchar(80) NOT NULL UNIQUE,
                status varchar(16) NOT NULL CHECK (status IN ('cocok', 'baru', 'hilang', 'atribut_beda')),
                kelas varchar(16) NOT NULL,
                detection_id varchar(64) REFERENCES detections(detection_id) ON DELETE CASCADE,
                asset_id varchar(64) REFERENCES gis_assets(asset_id) ON DELETE CASCADE,
                jarak_m numeric(8, 2),
                review varchar(16) NOT NULL DEFAULT 'menunggu'
                    CHECK (review IN ('menunggu', 'otomatis', 'disetujui', 'ditolak')),
                reviewer varchar(255),
                reviewed_at timestamptz,
                catatan text,
                geom geometry(Point, 4326) NOT NULL,
                created_at timestamptz, updated_at timestamptz
            )
        SQL);

        foreach (['network_lines', 'gis_assets', 'detections', 'reconciliations'] as $table) {
            DB::statement("CREATE INDEX {$table}_geom_gix ON {$table} USING GIST (geom)");
        }
        DB::statement('CREATE INDEX reconciliations_status_idx ON reconciliations (status, review)');
    }

    public function down(): void
    {
        foreach (['reconciliations', 'detections', 'gis_assets', 'network_lines'] as $table) {
            DB::statement("DROP TABLE IF EXISTS {$table}");
        }
    }
};
