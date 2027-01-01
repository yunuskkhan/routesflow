import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:8000/api',
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('rf_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const loginUser = (data) => api.post('/login', data);
export const registerUser = (data) => api.post('/register', data);
export const logoutUser = () => api.post('/logout');

export const getProjects = () => api.get('/route-projects');
export const getProject = (id) => api.get(`/route-projects/${id}`);
export const createProject = (data) => api.post('/route-projects', data);
export const updateProject = (id, data) => api.put(`/route-projects/${id}`, data);
export const deleteProject = (id) => api.delete(`/route-projects/${id}`);

export default api;