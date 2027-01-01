import dagre from 'dagre';

export function parseShorthandToFlow(shorthandText) {
  const nodes = [];
  const edges = [];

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
  const scopeStack = ['root'];
  const lines = shorthandText.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (!line || line.startsWith('//')) continue;

    // A. Detect Group
    const groupMatch = line.match(/^group\s*\(([^)]+)\)\s*\{/i);
    if (groupMatch) {
      const rawArgs = groupMatch[1].split(',').map((s) => s.trim());
      const middleware = rawArgs.length > 1 ? rawArgs[0] : null;
      const prefix = rawArgs.length > 1 ? rawArgs[1] : rawArgs[0];

      const groupId = `group-${nodeIndex++}`;
      const parentId = scopeStack[scopeStack.length - 1];

      const label = middleware 
        ? `🔒 [${middleware}] /${prefix.replace(/^\/+/, '')}`
        : `📂 /${prefix.replace(/^\/+/, '')}`;

      nodes.push({
        id: groupId,
        type: 'default',
        data: { label, isGroup: true, middleware, prefix },
        style: {
          background: '#1e1b4b',
          color: '#e0e7ff',
          border: '1px solid #818cf8',
          borderRadius: '8px',
          padding: '8px 12px',
          fontSize: '12px',
          fontWeight: '600',
        },
      });

      edges.push({
        id: `e-${parentId}-${groupId}`,
        source: parentId,
        target: groupId,
        style: { stroke: '#818cf8', strokeDasharray: '4' },
      });

      scopeStack.push(groupId);
      continue;
    }

    // B. Detect Resource Route
    const resourceMatch = line.match(/^RESOURCE\s+([A-Za-z0-9_\\]+)\s*,\s*([^\s,]+)(?:\s*,\s*\[([^\]]+)\])?/i);
    if (resourceMatch) {
      const controller = resourceMatch[1];
      const path = resourceMatch[2];
      const name = resourceMatch[3] ? `\nName: [${resourceMatch[3]}]` : '';

      const nodeId = `route-${nodeIndex++}`;
      const parentId = scopeStack[scopeStack.length - 1];
      const purpleColor = '#a855f7';

      nodes.push({
        id: nodeId,
        type: 'default',
        data: {
          label: `📦 RESOURCE ${path}\n${controller}::class (7 CRUD Routes)${name}\n⚡ Click to Test Mock`,
          path,
          method: 'GET',
          controller,
          isEndpoint: true,
        },
        style: {
          background: '#1e1b4b',
          color: purpleColor,
          border: `1.5px solid ${purpleColor}`,
          borderRadius: '6px',
          padding: '8px 10px',
          fontSize: '11px',
          fontFamily: 'monospace',
          whiteSpace: 'pre-wrap',
          textAlign: 'left',
          cursor: 'pointer',
        },
      });

      edges.push({
        id: `e-${parentId}-${nodeId}`,
        source: parentId,
        target: nodeId,
        style: { stroke: purpleColor },
      });

      continue;
    }

    // C. Detect Standard Endpoint
    const endpointMatch = line.match(/^(?:(GET|POST|PUT|PATCH|DELETE|DEL)\s+)?([A-Za-z0-9_\\]+)\s*->\s*([A-Za-z0-9_]+)\(([^)]*)\)\s*,\s*([^\s,]+)(?:\s*,\s*\[([^\]]+)\])?/i);

    if (endpointMatch) {
      const explicitVerb = endpointMatch[1] ? endpointMatch[1].toUpperCase() : null;
      const controller = endpointMatch[2];
      const method = endpointMatch[3];
      const path = endpointMatch[5];
      const routeName = endpointMatch[6] || '';

      let httpVerb = explicitVerb;
      if (!httpVerb) {
        const m = method.toLowerCase();
        if (m.startsWith('store') || m.startsWith('post') || m.startsWith('create')) httpVerb = 'POST';
        else if (m.startsWith('update') || m.startsWith('put') || m.startsWith('patch')) httpVerb = 'PUT';
        else if (m.startsWith('destroy') || m.startsWith('delete') || m.startsWith('remove')) httpVerb = 'DELETE';
        else httpVerb = 'GET';
      }

      if (httpVerb === 'DEL') httpVerb = 'DELETE';

      const nodeId = `route-${nodeIndex++}`;
      const parentId = scopeStack[scopeStack.length - 1];

      let methodEmoji = '🟢';
      let methodColor = '#22c55e';

      if (httpVerb === 'POST') {
        methodEmoji = '🟡';
        methodColor = '#eab308';
      } else if (httpVerb === 'PUT' || httpVerb === 'PATCH') {
        methodEmoji = '🔵';
        methodColor = '#3b82f6';
      } else if (httpVerb === 'DELETE') {
        methodEmoji = '🔴';
        methodColor = '#ef4444';
      }

      const label = `${methodEmoji} ${httpVerb} ${path}\n${controller}::class, '${method}'` + (routeName ? `\n[${routeName}]` : '') + `\n⚡ Click to Test Mock`;

      nodes.push({
        id: nodeId,
        type: 'default',
        data: {
          label,
          path,
          method: httpVerb,
          controller,
          actionMethod: method,
          isEndpoint: true,
        },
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
          cursor: 'pointer',
        },
      });

      edges.push({
        id: `e-${parentId}-${nodeId}`,
        source: parentId,
        target: nodeId,
        style: { stroke: methodColor },
      });

      continue;
    }

    if (line === '}' && scopeStack.length > 1) {
      scopeStack.pop();
    }
  }

  return getLayoutedElements(nodes, edges);
}

function getLayoutedElements(nodes, edges) {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({ rankdir: 'TB', nodesep: 30, ranksep: 100 });

  nodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: 240, height: 70 });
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
        x: nodeWithPosition.x - 120,
        y: nodeWithPosition.y - 35,
      },
    };
  });

  return { nodes: layoutedNodes, edges };
}