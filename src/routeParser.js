import dagre from 'dagre';

export function parseLaravelRoutes(code) {
  const nodes = [];
  const edges = [];

  // 1. Root Node
  nodes.push({
    id: 'root',
    type: 'default',
    data: { label: '🌐 App Routes Root' },
    style: {
      background: '#0f172a',
      color: '#f8fafc',
      border: '2px solid #6366f1',
      borderRadius: '8px',
      padding: '12px 20px',
      fontWeight: 'bold',
      fontSize: '14px',
    },
  });

  let nodeIndex = 1;

  // Step 1: Clean code (strip PHP tags and comments completely to avoid breaking brace matching)
  const cleanCode = code
    .replace(/<\?php/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*/g, '');

  // Step 2: Recursive Scope-Based Block Parser
  function parseBlock(blockText, parentId) {
    // Matches ANY Route group declaration including chained methods:
    // Route::middleware(...)->prefix(...)->group(function() {
    // Route::prefix(...)->group(function() {
    const groupRegex = /Route::([\s\S]*?)->group\s*\(\s*function\s*\(\s*\)\s*\{/gi;

    let match;
    let lastIndex = 0;

    while ((match = groupRegex.exec(blockText)) !== null) {
      const matchStart = match.index;
      const groupChain = match[1]; // The chain of methods like middleware(...)->prefix(...)
        // --- REGEX DEBUG LOG START ---
  console.group(`🔍 Match Found at Index: ${matchStart}`);
  console.log(`Full Match String:`, match[0]);
  console.log(`Group Chain (Captured):`, groupChain);
  console.groupEnd();
  // --- REGEX DEBUG LOG END ---
      // Extract details from the group chain
      let label = '📂 Route Group';
      let borderColor = '#38bdf8';

      const prefixMatch = groupChain.match(/prefix\s*\(\s*['"]([^'"]+)['"]\s*\)/i);
      const middlewareMatch = groupChain.match(/middleware\s*\(\s*(\[[^\]]+\]\vert{}['"][^'"]+['"])\s*\)/i);
         // --- SUB-MATCH DEBUG LOG START ---
  console.log(`Prefix Sub-match:`, prefixMatch ? prefixMatch[0] : 'None');
  console.log(`Middleware Sub-match:`, middlewareMatch ? middlewareMatch[0] : 'None');
  // --- SUB-MATCH DEBUG LOG END ---
      if (prefixMatch && middlewareMatch) {
        const mw = middlewareMatch[1].replace(/[['"\]]/g, '').trim();
        label = `🔒 [${mw}] /${prefixMatch[1].replace(/^\/+/, '')}`;
        borderColor = '#a855f7';
      } else if (prefixMatch) {
        label = `📂 Prefix: /${prefixMatch[1].replace(/^\/+/, '')}`;
        borderColor = '#38bdf8';
      } else if (middlewareMatch) {
        const mw = middlewareMatch[1].replace(/[['"\]]/g, '').trim();
        label = `🔒 Middleware: ${mw}`;
        borderColor = '#818cf8';
      }

      const groupId = `group-${nodeIndex++}`;

      // Push Group Node
      nodes.push({
        id: groupId,
        type: 'default',
        data: { label },
        style: {
          background: '#1e1b4b',
          color: '#e0e7ff',
          border: `1px solid ${borderColor}`,
          borderRadius: '8px',
          padding: '8px 12px',
          fontSize: '12px',
          fontWeight: '600',
        },
      });

      // Connect Group to Current Parent
      edges.push({
        id: `e-${parentId}-${groupId}`,
        source: parentId,
        target: groupId,
        style: { stroke: borderColor, strokeDasharray: '4' },
      });

      // Parse standalone routes before this group block
      const beforeCode = blockText.substring(lastIndex, matchStart);
      parseRoutes(beforeCode, parentId);

      // Extract inner block content inside braces `{ ... }`
      const bodyStartIndex = matchStart + match[0].length;
      const innerContent = extractBraceBlock(blockText, bodyStartIndex);
       // --- BRACE BLOCK DEBUG LOG START ---
  console.log(`Extracted Inner Content:`, innerContent);
  // --- BRACE BLOCK DEBUG LOG END ---
      if (innerContent !== null) {
        // RECURSIVE CALL: Parse inner content under THIS group ID
        parseBlock(innerContent, groupId);
        
        lastIndex = bodyStartIndex + innerContent.length + 1;
        groupRegex.lastIndex = lastIndex;
      }
    }

    // Parse remaining routes in block
    const remainingCode = blockText.substring(lastIndex);
    parseRoutes(remainingCode, parentId);
  }

  // Parse individual endpoints inside a block scope
  function parseRoutes(codeChunk, parentId) {
    const routeRegex = /Route::(get|post|put|delete|patch|resource)\s*\(\s*['"]([^'"]+)['"]\s*,\s*([^)]+)\)/gi;
    let match;

    while ((match = routeRegex.exec(codeChunk)) !== null) {
      const method = match[1].toUpperCase();
      const rawPath = match[2];
      const action = match[3].replace(/\s+/g, ' ').replace('[', '').replace(']', '').replace(/['"]/g, '');

      const nodeId = `route-${nodeIndex++}`;

      let methodColor = '#22c55e'; // GET -> Green
      if (method === 'POST') methodColor = '#eab308'; // POST -> Yellow
      if (method === 'PUT' || method === 'PATCH') methodColor = '#3b82f6'; // PUT/PATCH -> Blue
      if (method === 'DELETE') methodColor = '#ef4444'; // DELETE -> Red
      if (method === 'RESOURCE') methodColor = '#a855f7'; // RESOURCE -> Purple

      nodes.push({
        id: nodeId,
        type: 'default',
        data: { label: `${method} ${rawPath}\n${action}` },
        style: {
          background: '#020617',
          color: methodColor,
          border: `1px solid ${methodColor}`,
          borderRadius: '6px',
          padding: '8px 10px',
          fontSize: '11px',
          fontFamily: 'monospace',
          whiteSpace: 'pre-wrap',
          textAlign: 'left',
        },
      });

      edges.push({
        id: `e-${parentId}-${nodeId}`,
        source: parentId,
        target: nodeId,
        animated: method === 'GET',
        style: { stroke: methodColor },
      });
    }
  }

  // Execute recursive parsing starting from root
  parseBlock(cleanCode, 'root');

  return getLayoutedElements(nodes, edges, 'LR');
}

// Balanced Bracket Extractor
function extractBraceBlock(str, startIndex) {
  let depth = 1;
  for (let i = startIndex; i < str.length; i++) {
    if (str[i] === '{') depth++;
    if (str[i] === '}') depth--;
    if (depth === 0) {
      return str.substring(startIndex, i);
    }
  }
  return str.substring(startIndex);
}

// Dagre Layout Engine TB:UpToDown Tree LT:LeftToRight Tree
function getLayoutedElements(nodes, edges, direction = 'LR') {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  const nodeWidth = 250;
  const nodeHeight = 70;

  dagreGraph.setGraph({ 
    rankdir: direction, 
    nodesep: 30, 
    ranksep: 100 
  });

  nodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: nodeWidth, height: nodeHeight });
  });

  edges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });

  dagre.layout(dagreGraph);

  const layoutedNodes = nodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    return {
      ...node,
      position: {
        x: nodeWithPosition.x - nodeWidth / 2,
        y: nodeWithPosition.y - nodeHeight / 2,
      },
    };
  });

  return { nodes: layoutedNodes, edges };
}