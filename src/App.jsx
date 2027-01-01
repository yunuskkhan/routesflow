import React, { useState, useEffect, useMemo } from 'react';
import ReactFlow, { 
  Background, 
  Controls, 
  MiniMap, 
  useNodesState, 
  useEdgesState,
  useReactFlow,
  ReactFlowProvider 
} from 'reactflow';
import { toPng } from 'html-to-image';
import { parseLaravelRoutes } from './routeParser';
import { parseShorthandToFlow } from './services/shorthandParser';
import { convertLaravelCodeToShorthand } from './services/codeToShorthand';
import { executeMockRequest } from './services/mockEngine';
import { encryptPayload, decryptPayload } from './services/crypto';
import { 
  getProjects, 
  getProject, 
  createProject, 
  updateProject, 
  deleteProject,
  loginUser, 
  registerUser 
} from './services/api';

const defaultShorthand = `group(auth, api/v1) {
    GET UserController -> index(), /users, [users.index]
    POST UserController -> store(), /users, [users.store]
    
    group(role:admin) {
        GET AdminController -> dashboard(), /admin/dashboard
        RESOURCE AggregatorController, /aggregators, [superadmin.aggregators]
    }
}`;

function FlowCanvas() {
  const [code, setCode] = useState(defaultShorthand);
  const [mode, setMode] = useState('shorthand');
  const [encryptionKey, setEncryptionKey] = useState('');
  
  // Modals & Testing Drawer State
  const [showGuide, setShowGuide] = useState(false);
  const [showProjectsModal, setShowProjectsModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  
  // Mock Tester State
  const [selectedEndpoint, setSelectedEndpoint] = useState(null);
  const [authHeaderToken, setAuthHeaderToken] = useState('mock-bearer-token');
  const [mockRequestBody, setMockRequestBody] = useState('{\n  "name": "Yunus Khan"\n}');
  const [mockResponse, setMockResponse] = useState(null);

  // Auth State
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('rf_user')) || null);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');

  // Project State
  const [projects, setProjects] = useState([]);
  const [currentProjectId, setCurrentProjectId] = useState(null);
  const [projectTitle, setProjectTitle] = useState('Untitled Route Map');
  
  // Search State
  const [searchTerm, setSearchTerm] = useState('');
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [loading, setLoading] = useState(false);

  const initialData = parseShorthandToFlow(defaultShorthand);
  const [nodes, setNodes, onNodesChange] = useNodesState(initialData.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialData.edges);

  const { fitView, setCenter } = useReactFlow();

  useEffect(() => {
    if (user) fetchProjectList();
  }, [user]);

  const fetchProjectList = async () => {
    try {
      const res = await getProjects();
      setProjects(res.data);
    } catch (err) {
      console.error('Failed to load projects', err);
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    try {
      let res;
      if (authMode === 'login') {
        res = await loginUser({ email: authEmail, password: authPassword });
      } else {
        res = await registerUser({ name: authName, email: authEmail, password: authPassword });
      }
      localStorage.setItem('rf_token', res.data.token);
      localStorage.setItem('rf_user', JSON.stringify(res.data.user));
      setUser(res.data.user);
      setShowAuthModal(false);
      alert(`Welcome, ${res.data.user.name}!`);
    } catch (err) {
      alert(err.response?.data?.message || 'Authentication failed');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('rf_token');
    localStorage.removeItem('rf_user');
    setUser(null);
    setProjects([]);
  };

  const handleGenerate = (rawCode = code, currentMode = mode) => {
    const { nodes: newNodes, edges: newEdges } =
      currentMode === 'shorthand'
        ? parseShorthandToFlow(rawCode)
        : parseLaravelRoutes(rawCode);

    setNodes(newNodes);
    setEdges(newEdges);

    setTimeout(() => {
      fitView({ padding: 0.2, duration: 600 });
    }, 50);
  };

  const handleSwitchMode = (targetMode) => {
    if (targetMode === mode) return;

    if (targetMode === 'shorthand' && mode === 'php') {
      const convertedShorthand = convertLaravelCodeToShorthand(code);
      setCode(convertedShorthand);
      setMode('shorthand');
      handleGenerate(convertedShorthand, 'shorthand');
    } else {
      setMode(targetMode);
      handleGenerate(code, targetMode);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const phpContent = event.target.result;
      const shorthandContent = convertLaravelCodeToShorthand(phpContent);
      setCode(shorthandContent);
      setMode('shorthand');
      handleGenerate(shorthandContent, 'shorthand');
    };
    reader.readAsText(file);
  };

  // Node Click Event -> Opens Mock Tester Drawer
  const handleNodeClick = (event, node) => {
    if (node.data?.isEndpoint) {
      setSelectedEndpoint(node);
      setMockResponse(null);
    }
  };

  // Run Local Mock Request
  const handleRunMock = () => {
    if (!selectedEndpoint) return;

    const requestData = {
      headers: {
        Authorization: authHeaderToken ? `Bearer ${authHeaderToken}` : '',
      },
      body: mockRequestBody,
    };

    const res = executeMockRequest(selectedEndpoint, requestData);
    setMockResponse(res);
  };

  const matchedNodes = useMemo(() => {
    const cleanTerm = searchTerm.trim().toLowerCase();
    if (!cleanTerm) return [];
    return nodes.filter(
      (node) => node.id !== 'root' && node.data?.label?.toLowerCase().includes(cleanTerm)
    );
  }, [nodes, searchTerm]);

  const focusOnNode = (node) => {
    if (!node) return;
    setCenter(node.position.x + 120, node.position.y + 35, { zoom: 1.2, duration: 600 });
  };

  const handleSearchChange = (term) => {
    setSearchTerm(term);
    setCurrentMatchIndex(0);
    const cleanTerm = term.trim().toLowerCase();

    setNodes((prevNodes) =>
      prevNodes.map((node) => {
        if (!cleanTerm) {
          return { ...node, style: { ...node.style, boxShadow: 'none', opacity: 1 } };
        }
        const isMatch = node.data?.label?.toLowerCase().includes(cleanTerm);
        return {
          ...node,
          style: {
            ...node.style,
            boxShadow: isMatch ? '0 0 20px 4px #a855f7' : 'none',
            opacity: isMatch ? 1 : 0.15,
          },
        };
      })
    );

    if (cleanTerm && matchedNodes.length > 0) {
      focusOnNode(matchedNodes[0]);
    }
  };

  const handleSave = async () => {
    if (!user) {
      setShowAuthModal(true);
      return;
    }

    setLoading(true);
    try {
      const encryptedCode = await encryptPayload(code, encryptionKey);

      if (currentProjectId) {
        await updateProject(currentProjectId, { title: projectTitle, route_code: encryptedCode });
      } else {
        const res = await createProject({ title: projectTitle, route_code: encryptedCode });
        setCurrentProjectId(res.data.data.id);
      }
      await fetchProjectList();
      alert('Project saved securely!');
    } catch (err) {
      alert('Failed to save project.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectProject = async (proj) => {
    setLoading(true);
    try {
      const res = await getProject(proj.id);
      const data = res.data;
      setCurrentProjectId(data.id);
      setProjectTitle(data.title);

      const decryptedCode = await decryptPayload(data.route_code, encryptionKey);

      const finalCode = mode === 'shorthand' && decryptedCode.includes('Route::')
        ? convertLaravelCodeToShorthand(decryptedCode)
        : decryptedCode;

      setCode(finalCode);
      handleGenerate(finalCode, mode);
      setShowProjectsModal(false);
    } catch (err) {
      alert('Error loading project.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteProject = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm('Delete this project?')) return;
    try {
      await deleteProject(id);
      if (currentProjectId === id) {
        setCurrentProjectId(null);
        setProjectTitle('Untitled Route Map');
      }
      fetchProjectList();
    } catch (err) {
      alert('Failed to delete project.');
    }
  };

  const handleExportPng = () => {
    const element = document.querySelector('.react-flow__viewport');
    if (!element) return;
    toPng(element, { backgroundColor: '#0f172a', quality: 0.95 }).then((dataUrl) => {
      const link = document.createElement('a');
      link.download = `${projectTitle.toLowerCase().replace(/\s+/g, '-')}.png`;
      link.href = dataUrl;
      link.click();
    });
  };

  return (
    <div className="flex h-screen w-screen bg-slate-900 text-slate-100 overflow-hidden font-sans">
      {/* Sidebar */}
      <div className="w-1/3 bg-slate-950 border-r border-slate-800 p-4 flex flex-col justify-between z-10 shadow-2xl h-full">
        <div className="flex flex-col gap-3 h-full">
          {/* Header Bar */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <h1 className="text-2xl font-bold text-indigo-400 tracking-wide flex items-center gap-2">
              Routes<span className="text-white">.io</span> /
            </h1>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowGuide(true)}
                className="text-xs bg-slate-800 hover:bg-slate-700 text-indigo-300 px-2.5 py-1.5 rounded border border-slate-700 font-semibold"
              >
                📖 Guide
              </button>
              {user ? (
                <button
                  onClick={handleLogout}
                  className="text-xs bg-rose-950 hover:bg-rose-900 text-rose-300 px-2.5 py-1.5 rounded border border-rose-800"
                >
                  Logout
                </button>
              ) : (
                <button
                  onClick={() => setShowAuthModal(true)}
                  className="text-xs bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded font-semibold"
                >
                  Login
                </button>
              )}
            </div>
          </div>

          {/* Project Header Bar */}
          <div className="flex items-center justify-between bg-slate-900 p-2.5 rounded-lg border border-slate-800">
            <input
              type="text"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              className="bg-transparent text-sm font-semibold text-white focus:outline-none flex-grow"
            />
            <div className="flex gap-1.5">
              <button
                onClick={() => setShowProjectsModal(true)}
                className="bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 px-2.5 py-1.5 rounded border border-slate-700 font-mono"
              >
                📁 Projects ({projects.length})
              </button>
              <button
                onClick={handleSave}
                disabled={loading}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs px-3 py-1.5 rounded font-semibold"
              >
                {loading ? '...' : 'Save'}
              </button>
              <button
                onClick={handleExportPng}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs px-2.5 py-1.5 rounded border border-slate-700"
              >
                📷 PNG
              </button>
            </div>
          </div>

          {/* Mode Switcher & Import */}
          <div className="flex gap-2">
            <button
              onClick={() => handleSwitchMode('shorthand')}
              className={`flex-1 text-xs py-1.5 rounded font-semibold border ${
                mode === 'shorthand'
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-slate-900 text-slate-400 border-slate-800'
              }`}
            >
              ✍️ Shorthand
            </button>
            <button
              onClick={() => handleSwitchMode('php')}
              className={`flex-1 text-xs py-1.5 rounded font-semibold border ${
                mode === 'php'
                  ? 'bg-indigo-600 text-white border-indigo-500'
                  : 'bg-slate-900 text-slate-400 border-slate-800'
              }`}
            >
              🐘 PHP File
            </button>
            <label className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs px-3 py-1.5 rounded border border-slate-700 cursor-pointer flex items-center">
              📂 Import
              <input type="file" accept=".php,.txt" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>

          {/* Encryption Key Row */}
          <input
            type="password"
            placeholder="🔐 E2EE Encryption Key (Optional)"
            value={encryptionKey}
            onChange={(e) => setEncryptionKey(e.target.value)}
            className="w-full bg-slate-900 text-slate-200 text-xs p-2 rounded border border-slate-800 focus:outline-none"
          />

          {/* Search Input */}
          <div className="relative flex items-center">
            <input
              type="text"
              placeholder="🔍 Search routes, controllers..."
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full bg-slate-900 text-slate-200 border border-slate-800 text-xs rounded-lg p-2 pr-20 focus:outline-none"
            />
            {matchedNodes.length > 0 && (
              <div className="absolute right-2 flex items-center gap-1 bg-slate-950 p-1 rounded border border-slate-800">
                <button onClick={() => focusOnNode(matchedNodes[(currentMatchIndex - 1 + matchedNodes.length) % matchedNodes.length])} className="text-slate-400 text-xs">◄</button>
                <span className="text-[10px] font-mono text-indigo-300">{currentMatchIndex + 1}/{matchedNodes.length}</span>
                <button onClick={() => focusOnNode(matchedNodes[(currentMatchIndex + 1) % matchedNodes.length])} className="text-slate-400 text-xs">►</button>
              </div>
            )}
          </div>

          {/* Code Editor */}
          <div className="flex-grow flex flex-col">
            <textarea
              value={code}
              onChange={(e) => { setCode(e.target.value); handleGenerate(e.target.value, mode); }}
              placeholder="Type shorthand or paste web.php here..."
              className="w-full flex-grow bg-slate-900 text-emerald-400 font-mono text-xs p-3 rounded-lg border border-slate-800 focus:outline-none resize-none leading-relaxed"
            />
          </div>
        </div>

        <button
          onClick={() => handleGenerate()}
          className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-2.5 rounded-lg text-sm font-semibold cursor-pointer mt-2"
        >
          Generate Route Map 🚀
        </button>
      </div>

      {/* Right Canvas */}
      <div className="w-2/3 h-full relative">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={handleNodeClick}
          minZoom={0.01}
          maxZoom={2.5}
          fitView
        >
          <Background color="#334155" gap={24} size={1} />
          <Controls />
          <MiniMap style={{ background: '#0f172a' }} nodeColor={() => '#6366f1'} />
        </ReactFlow>

        {/* MOCK API TESTING DRAWER */}
        {selectedEndpoint && (
          <div className="absolute right-4 top-4 bottom-4 w-96 bg-slate-950/95 backdrop-blur-md border border-slate-800 rounded-xl p-4 shadow-2xl flex flex-col justify-between z-20 font-mono text-xs">
            <div>
              <div className="flex justify-between items-center pb-2 border-b border-slate-800 mb-3">
                <span className="font-bold text-indigo-400 flex items-center gap-1">
                  ⚡ API Mock Tester
                </span>
                <button
                  onClick={() => setSelectedEndpoint(null)}
                  className="text-slate-400 hover:text-white"
                >
                  ✕
                </button>
              </div>

              {/* Selected Endpoint Banner */}
              <div className="bg-slate-900 p-2.5 rounded border border-slate-800 mb-3">
                <div className="text-[11px] font-bold text-emerald-400">
                  {selectedEndpoint.data.method} {selectedEndpoint.data.path}
                </div>
                <div className="text-[10px] text-slate-400">
                  Controller: {selectedEndpoint.data.controller}
                </div>
              </div>

              {/* Request Settings */}
              <div className="space-y-3">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">
                    Authorization Header (Bearer Token):
                  </label>
                  <input
                    type="text"
                    value={authHeaderToken}
                    onChange={(e) => setAuthHeaderToken(e.target.value)}
                    placeholder="Enter bearer token..."
                    className="w-full bg-slate-900 border border-slate-800 text-slate-200 text-xs p-2 rounded focus:outline-none"
                  />
                </div>

                {selectedEndpoint.data.method !== 'GET' && (
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">
                      JSON Request Body:
                    </label>
                    <textarea
                      value={mockRequestBody}
                      onChange={(e) => setMockRequestBody(e.target.value)}
                      className="w-full h-24 bg-slate-900 border border-slate-800 text-emerald-400 text-xs p-2 rounded focus:outline-none resize-none"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Test Action & Response Output */}
            <div className="mt-3">
              <button
                onClick={handleRunMock}
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white py-2 rounded font-bold transition-all mb-3"
              >
                Send Mock Request 🚀
              </button>

              {mockResponse && (
                <div className="bg-slate-900 border border-slate-800 rounded p-2.5 max-h-48 overflow-y-auto">
                  <div className="flex justify-between items-center mb-1">
                    <span
                      className={`font-bold ${
                        mockResponse.status === 200 || mockResponse.status === 201
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {mockResponse.status} {mockResponse.statusText}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      ⏱ {mockResponse.timeMs}ms
                    </span>
                  </div>
                  <pre className="text-[10px] text-indigo-300 leading-tight">
                    {JSON.stringify(mockResponse.data, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {showProjectsModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex justify-center items-center p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-xl p-5 shadow-2xl">
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-800">
              <h3 className="font-bold text-lg text-indigo-400">📁 Your Saved Projects</h3>
              <button onClick={() => setShowProjectsModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            <div className="max-h-80 overflow-y-auto flex flex-col gap-2">
              {projects.length === 0 ? (
                <p className="text-xs text-slate-500 font-mono">No projects saved yet.</p>
              ) : (
                projects.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => handleSelectProject(p)}
                    className="flex justify-between items-center p-3 bg-slate-950 border border-slate-800 rounded-lg hover:border-indigo-500 cursor-pointer transition-all"
                  >
                    <span className="text-xs text-slate-200 font-semibold">{p.title}</span>
                    <button
                      onClick={(e) => handleDeleteProject(p.id, e)}
                      className="text-xs text-rose-400 hover:text-rose-300 p-1"
                    >
                      🗑️
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {showAuthModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex justify-center items-center p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-xl p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-800">
              <h3 className="font-bold text-lg text-white">
                {authMode === 'login' ? '🔑 Account Login' : '✨ Create Account'}
              </h3>
              <button onClick={() => setShowAuthModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={handleAuthSubmit} className="flex flex-col gap-3">
              {authMode === 'register' && (
                <input
                  type="text"
                  placeholder="Full Name"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  className="bg-slate-950 text-xs p-2.5 rounded border border-slate-800 text-white focus:outline-none"
                  required
                />
              )}
              <input
                type="email"
                placeholder="Email Address"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                className="bg-slate-950 text-xs p-2.5 rounded border border-slate-800 text-white focus:outline-none"
                required
              />
              <input
                type="password"
                placeholder="Password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                className="bg-slate-950 text-xs p-2.5 rounded border border-slate-800 text-white focus:outline-none"
                required
              />
              <button className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs py-2.5 rounded mt-2">
                {authMode === 'login' ? 'Login' : 'Register'}
              </button>
            </form>
            <div className="mt-4 text-center">
              <button
                onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
                className="text-xs text-indigo-400 hover:underline"
              >
                {authMode === 'login' ? "Don't have an account? Register" : 'Already have an account? Login'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showGuide && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex justify-center items-center p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-xl p-6 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-800">
              <h3 className="font-bold text-lg text-indigo-400">📖 RoutesFlow Platform Guide & Grammar</h3>
              <button onClick={() => setShowGuide(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <div className="space-y-5 text-xs font-mono text-slate-300">
              {/* Section 1: Shorthand Grammar */}
              <div className="border-b border-slate-800/80 pb-4">
                <h4 className="text-indigo-400 font-bold text-sm mb-2">✍️ Shorthand Syntax Guide</h4>

                <div className="space-y-3">
                  <div>
                    <span className="text-emerald-400 font-bold block mb-1">1. Middleware & Prefix Groups</span>
                    <p className="text-slate-400 mb-2">Nest route endpoints inside single-line group declarations:</p>
                    <pre className="bg-slate-950 p-2.5 rounded border border-slate-800 text-indigo-300">
      {`group(auth, api/v1) {
          // Routes inside auth middleware & api/v1 prefix
      }`}
                    </pre>
                  </div>

                  <div>
                    <span className="text-emerald-400 font-bold block mb-1">2. Endpoint Declarations & HTTP Verbs</span>
                    <p className="text-slate-400 mb-2">Prefix endpoints with explicit HTTP verbs or rely on method name auto-inference:</p>
                    <pre className="bg-slate-950 p-2.5 rounded border border-slate-800 text-emerald-400">
      {`GET UserController -> index(), /users, [users.index]
      POST UserController -> store(), /users, [users.store]
      PUT UserController -> update(id), /users/{id}, [users.update]
      DELETE UserController -> destroy(id), /users/{id}, [users.destroy]`}
                    </pre>
                  </div>

                  <div>
                    <span className="text-emerald-400 font-bold block mb-1">3. Resource Controllers</span>
                    <p className="text-slate-400 mb-2">Declare full 7-route CRUD resource sets in one line:</p>
                    <pre className="bg-slate-950 p-2.5 rounded border border-slate-800 text-purple-400">
      {`RESOURCE AggregatorController, /aggregators, [superadmin.aggregators]`}
                    </pre>
                  </div>
                </div>
              </div>

              {/* Section 2: Platform Capabilities */}
              <div>
                <h4 className="text-indigo-400 font-bold text-sm mb-2">⚡ Platform Features</h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="bg-slate-950 p-3 rounded border border-slate-800">
                    <span className="text-amber-400 font-bold block mb-1">⚡ Interactive API Mock Testing</span>
                    <p className="text-slate-400 text-[11px] leading-relaxed">
                      Click any endpoint node on the canvas to open the Postman-style test drawer. Send simulated requests, pass Bearer tokens, and test middleware rules in real time.
                    </p>
                  </div>

                  <div className="bg-slate-950 p-3 rounded border border-slate-800">
                    <span className="text-sky-400 font-bold block mb-1">🐘 PHP Reverse Compiler</span>
                    <p className="text-slate-400 text-[11px] leading-relaxed">
                      Paste legacy <code className="text-sky-300">web.php</code> or <code className="text-sky-300">api.php</code> code, or click <strong>📂 Import</strong> to instantly convert PHP declarations into shorthand syntax.
                    </p>
                  </div>

                  <div className="bg-slate-950 p-3 rounded border border-slate-800">
                    <span className="text-emerald-400 font-bold block mb-1">🔐 Zero-Knowledge E2EE</span>
                    <p className="text-slate-400 text-[11px] leading-relaxed">
                      Enter an optional secret passphrase before saving. Your project data is encrypted client-side using <strong>AES-GCM (256-bit)</strong> before reaching the database.
                    </p>
                  </div>

                  <div className="bg-slate-950 p-3 rounded border border-slate-800">
                    <span className="text-purple-400 font-bold block mb-1">🔍 Camera-Zoom Search</span>
                    <p className="text-slate-400 text-[11px] leading-relaxed">
                      Type controllers or paths in the search bar. Use <strong>◄</strong> and <strong>►</strong> controls to camera-center and zoom straight to matched nodes.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <FlowCanvas />
    </ReactFlowProvider>
  );
}