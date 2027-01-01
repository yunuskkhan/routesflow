<?php

namespace App\Http\Controllers;

use App\Models\RouteProject;
use Illuminate\Http\Request;

class RouteProjectController extends Controller
{
    public function index()
    {
        return response()->json(
            RouteProject::select('id', 'title', 'updated_at')->orderBy('updated_at', 'desc')->get()
        );
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'title'      => 'required|string|max:255',
            'route_code' => 'required|string',
        ]);

        $project = RouteProject::create([
            'title'      => $validated['title'],
            'framework'  => 'laravel',
            'route_code' => $validated['route_code'],
        ]);

        return response()->json(['message' => 'Saved successfully', 'data' => $project], 201);
    }

    public function show($id)
    {
        return response()->json(RouteProject::findOrFail($id));
    }

    public function update(Request $request, $id)
    {
        $project = RouteProject::findOrFail($id);
        $project->update($request->only(['title', 'route_code']));
        return response()->json(['message' => 'Updated successfully', 'data' => $project]);
    }
}
