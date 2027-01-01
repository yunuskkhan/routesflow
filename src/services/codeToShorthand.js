/**
 * RoutesFlow Laravel-to-Shorthand Reverse Compiler
 * Converts standard web.php / api.php files into RoutesFlow shorthand syntax.
 */

export function convertLaravelCodeToShorthand(phpCode) {
  const lines = phpCode.split('\n');
  const shorthandLines = [];
  let indentLevel = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Skip empty lines, PHP tags, imports, and standalone comments
    if (
      !line ||
      line.startsWith('<?php') ||
      line.startsWith('use ') ||
      line.startsWith('//') ||
      line.startsWith('*') ||
      line.startsWith('/*')
    ) {
      continue;
    }

    const currentIndent = '    '.repeat(indentLevel);

    // 1. Convert Group Declarations:
    // Route::prefix('vendor')->group(function () {
    // Route::middleware(['auth', 'sub'])->prefix('admin')->group(function () {
    const groupMatch = line.match(/Route::([\s\S]*?)->group\s*\(/i);
    if (groupMatch) {
      const groupChain = groupMatch[1];
      const prefixMatch = groupChain.match(/prefix\s*\(\s*['"]([^'"]+)['"]\s*\)/i);
      const middlewareMatch = groupChain.match(/middleware\s*\(\s*(\[[^\]]+\]\vert{}['"][^'"]+['"])\s*\)/i);

      let middleware = middlewareMatch ? middlewareMatch[1].replace(/[['"\]]/g, '').trim() : '';
      let prefix = prefixMatch ? prefixMatch[1].trim() : '';

      if (middleware && prefix) {
        shorthandLines.push(`${currentIndent}group(${middleware}, ${prefix}) {`);
      } else if (prefix) {
        shorthandLines.push(`${currentIndent}group(${prefix}) {`);
      } else if (middleware) {
        shorthandLines.push(`${currentIndent}group(${middleware}, /) {`);
      } else {
        shorthandLines.push(`${currentIndent}group(app) {`);
      }

      indentLevel++;
      continue;
    }

    // 2. Convert Resource Routes:
    // Route::resource('aggregators', AggregatorController::class)->names('superadmin.aggregators');
    const resourceMatch = line.match(/Route::resource\s*\(\s*['"]([^'"]+)['"]\s*,\s*([A-Za-z0-9_\\]+)::class\s*\)(?:->names?\(['"]([^'"]+)['"]\))?/i);
    if (resourceMatch) {
      const path = resourceMatch[1];
      const controller = resourceMatch[2];
      const name = resourceMatch[3] ? `, [${resourceMatch[3]}]` : '';

      shorthandLines.push(`${currentIndent}RESOURCE ${controller}, /${path.replace(/^\/+/, '')}${name}`);
      continue;
    }

    // 3. Convert Standard Routes:
    // Route::get('/users', [UserController::class, 'index'])->name('users.index');
    const routeMatch = line.match(/Route::(get|post|put|patch|delete)\s*\(\s*['"]([^'"]+)['"]\s*,\s*\[([A-Za-z0-9_\\]+)::class\s*,\s*['"]([^'"]+)['"]\]\)(?:->name\(['"]([^'"]+)['"]\))?/i);
    if (routeMatch) {
      const verb = routeMatch[1].toUpperCase();
      const path = routeMatch[2];
      const controller = routeMatch[3];
      const method = routeMatch[4];
      const name = routeMatch[5] ? `, [${routeMatch[5]}]` : '';

      shorthandLines.push(`${currentIndent}${verb} ${controller} -> ${method}(), /${path.replace(/^\/+/, '')}${name}`);
      continue;
    }

    // 4. Close Scope Brackets
    if (line.includes('});')) {
      if (indentLevel > 0) indentLevel--;
      const closeIndent = '    '.repeat(indentLevel);
      shorthandLines.push(`${closeIndent}}`);
    }
  }

  return shorthandLines.join('\n');
}