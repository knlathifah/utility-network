<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Endpoint tulis hanya untuk petugas: header "Authorization: Bearer <REKON_REVIEW_TOKEN>".
 */
class RequireReviewToken
{
    public function handle(Request $request, Closure $next): Response
    {
        $expected = (string) config('rekon.review_token');
        if ($expected === '') {
            return response()->json(['message' => 'REKON_REVIEW_TOKEN belum diatur di server; endpoint tulis dimatikan.'], 503);
        }
        if (! hash_equals($expected, (string) $request->bearerToken())) {
            return response()->json(['message' => 'Token tidak valid.'], 401);
        }

        return $next($request);
    }
}
