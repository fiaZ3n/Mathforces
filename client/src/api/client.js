import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.DEV ? '/api' : (import.meta.env.VITE_API_URL || '/api'),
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
