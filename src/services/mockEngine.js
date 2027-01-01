// src/services/mockEngine.js
export function executeMockRequest(endpointNode, requestData) {
  const { path, method, mockResponse, status = 200 } = endpointNode.data;

  // Check simulated middleware rules
  if (path.includes('auth') && !requestData.headers['Authorization']) {
    return {
      status: 401,
      statusText: 'Unauthorized',
      timeMs: 15,
      data: { message: 'Unauthenticated.' },
    };
  }

  return {
    status: status,
    statusText: 'OK',
    timeMs: Math.floor(Math.random() * 20) + 10, // Simulated latency
    data: mockResponse || { message: `Mocked response for ${method} ${path}` },
  };
}