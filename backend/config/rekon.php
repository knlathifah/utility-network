<?php

return [
    'review_token' => env('REKON_REVIEW_TOKEN'),
    'radius_m' => (float) env('REKON_RADIUS_M', 5),

    // Kelas deteksi -> kelas aset GIS yang boleh dipasangkan (sama dengan pipeline/reconcile.py).
    'compatible' => [
        'tiang' => ['tiang', 'menara'],
        'menara' => ['menara', 'tiang'],
        'trafo' => ['trafo'],
    ],

    'status_label' => [
        'cocok' => 'Cocok',
        'baru' => 'Baru, belum di GIS',
        'hilang' => 'Tidak terlihat di foto',
        'atribut_beda' => 'Atribut berbeda',
    ],

    'writer' => env('REKON_WRITER', 'database'),
    'arcgis' => [
        'feature_layer_url' => env('ARCGIS_FEATURE_LAYER_URL'),
        'token' => env('ARCGIS_TOKEN'),
        'gdb_version' => env('ARCGIS_GDB_VERSION'),
    ],
];
