<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AssetWriter;
use App\Services\GeoJson;
use App\Services\Importer;
use App\Services\Reconciler;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

class RekonController extends Controller
{
    public function __construct(private GeoJson $geojson) {}

    /** GET /api/summary */
    public function summary(): JsonResponse
    {
        $status = DB::table('reconciliations')->selectRaw('status, count(*) n')->groupBy('status')->pluck('n', 'status');
        $review = DB::table('reconciliations')->selectRaw('review, count(*) n')->groupBy('review')->pluck('n', 'review');
        $perKelas = DB::table('reconciliations')->selectRaw('kelas, status, count(*) n')->groupBy('kelas', 'status')->get();
        $labels = config('rekon.status_label');

        $byKelas = [];
        foreach ($perKelas as $r) {
            $byKelas[$r->kelas] ??= array_fill_keys(array_keys($labels), 0);
            $byKelas[$r->kelas][$r->status] = (int) $r->n;
        }

        return response()->json([
            'total' => (int) $status->sum(),
            'radius_m' => (float) config('rekon.radius_m'),
            'status' => collect($labels)->map(fn ($_, $k) => (int) ($status[$k] ?? 0)),
            'review' => $review->map(fn ($n) => (int) $n),
            'per_kelas' => $byKelas,
            'jumlah_aset_gis' => DB::table('gis_assets')->selectRaw('kelas, count(*) n')->groupBy('kelas')->pluck('n', 'kelas')->map(fn ($n) => (int) $n),
            'jumlah_jaringan' => DB::table('network_lines')->count(),
            'jumlah_deteksi' => DB::table('detections')->count(),
        ]);
    }

    /** GET /api/{layer}?bbox=&status=&kelas=&review=&limit=&offset= */
    public function layer(Request $request, string $layer): JsonResponse
    {
        $table = [
            'reconciliation' => 'reconciliations', 'gis-assets' => 'gis_assets',
            'detections' => 'detections', 'network-lines' => 'network_lines',
        ][$layer] ?? abort(404);

        $data = $request->validate([
            'limit' => 'integer|min:1|max:20000', 'offset' => 'integer|min:0',
            'status' => [Rule::in(array_keys(config('rekon.status_label')))],
            'review' => [Rule::in(['menunggu', 'otomatis', 'disetujui', 'ditolak'])],
            'kelas' => [Rule::in(['tiang', 'menara', 'trafo', 'gardu'])],
            'bbox' => 'string',
        ]);
        try {
            $bbox = GeoJson::parseBbox($data['bbox'] ?? null);
        } catch (InvalidArgumentException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json($this->geojson->collection(
            $table,
            array_intersect_key($data, array_flip(['status', 'review', 'kelas'])),
            $bbox,
            (int) ($data['limit'] ?? 5000),
            (int) ($data['offset'] ?? 0),
        ));
    }

    /** GET /api/reconciliation/{rekonId} */
    public function show(string $rekonId): JsonResponse
    {
        $row = DB::table('reconciliations as r')
            ->leftJoin('detections as d', 'd.detection_id', '=', 'r.detection_id')
            ->leftJoin('gis_assets as g', 'g.asset_id', '=', 'r.asset_id')
            ->where('r.rekon_id', $rekonId)
            ->select('r.rekon_id', 'r.status', 'r.kelas', 'r.detection_id', 'r.asset_id', 'r.jarak_m', 'r.review',
                'r.reviewer', 'r.reviewed_at', 'r.catatan', 'd.confidence', 'd.foto', 'd.simulated',
                'd.material as material_deteksi', 'g.material as material_gis', 'g.osm_id')
            ->selectRaw('ST_AsGeoJSON(r.geom, 7) AS geometry')
            ->first() ?? abort(404);

        $props = (array) $row;
        $geometry = json_decode($props['geometry'], true);
        unset($props['geometry']);
        $props['status_label'] = config("rekon.status_label.{$props['status']}");

        return response()->json(['type' => 'Feature', 'properties' => $props, 'geometry' => $geometry]);
    }

    /** POST /api/reconciliation/{rekonId}/review  {keputusan, reviewer, catatan?} */
    public function review(Request $request, string $rekonId, AssetWriter $writer): JsonResponse
    {
        $data = $request->validate([
            'keputusan' => ['required', Rule::in(['disetujui', 'ditolak'])],
            'reviewer' => 'required|string|max:255',
            'catatan' => 'nullable|string|max:2000',
        ]);
        $rekon = DB::table('reconciliations')->where('rekon_id', $rekonId)->first() ?? abort(404);
        if ($rekon->status === 'cocok') {
            return response()->json(['message' => 'Temuan berstatus cocok tidak perlu direview.'], 422);
        }
        if ($rekon->review === 'disetujui') {
            return response()->json(['message' => 'Temuan ini sudah disetujui.'], 409);
        }

        $createdAsset = null;
        if ($data['keputusan'] === 'disetujui' && $rekon->status === 'baru') {
            $det = DB::table('detections')->where('detection_id', $rekon->detection_id)->first();
            $createdAsset = $writer->addFromDetection($det, $data['reviewer']);
        }
        DB::table('reconciliations')->where('rekon_id', $rekonId)->update([
            'review' => $data['keputusan'], 'reviewer' => $data['reviewer'],
            'catatan' => $data['catatan'] ?? null, 'reviewed_at' => now(), 'updated_at' => now(),
        ]);

        return response()->json(['rekon_id' => $rekonId, 'review' => $data['keputusan'], 'aset_baru' => $createdAsset]);
    }

    /** POST /api/detections  (FeatureCollection dari pipeline/detect.py), lalu rekonsiliasi ulang */
    public function uploadDetections(Request $request, Importer $importer, Reconciler $reconciler): JsonResponse
    {
        $request->validate([
            'type' => 'required|in:FeatureCollection',
            'features' => 'required|array|max:20000',
            'features.*.geometry.type' => 'required|in:Point',
            'features.*.geometry.coordinates' => 'required|array|size:2',
            'features.*.geometry.coordinates.*' => 'numeric',
            'features.*.properties.detection_id' => 'required|string|max:64',
            'features.*.properties.kelas' => ['required', Rule::in(array_keys(config('rekon.compatible')))],
            'features.*.properties.confidence' => 'nullable|numeric|between:0,1',
        ]);
        $n = $importer->loadDetections($request->only('type', 'features'));

        return response()->json(['diterima' => $n, 'status' => $reconciler->run()]);
    }
}
