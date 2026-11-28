import axios from 'axios';

const api = axios.create({
  // Frontend and API share one origin in production; Vite proxies /api during local development.
  baseURL: '/api',
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message = error.response?.data?.message || error.message || 'Something went wrong.';
    return Promise.reject(Object.assign(new Error(message), { status: error.response?.status, response: error.response, emailVerificationRequired: Boolean(error.response?.data?.emailVerificationRequired), email: error.response?.data?.email }));
  },
);

export default api;
