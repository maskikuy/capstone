import axios from 'axios';

const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
const protocol = typeof window !== 'undefined' ? window.location.protocol : 'http:';

const trimTrailingSlash = (url) => String(url || '').replace(/\/+$/, '');

const resolvedApiUrl = process.env.REACT_APP_API_URL
  ? trimTrailingSlash(process.env.REACT_APP_API_URL)
  : `${protocol}//${hostname}:5000/api`;

export const API_IMAGE_URL = process.env.REACT_APP_API_IMAGE_URL
  ? trimTrailingSlash(process.env.REACT_APP_API_IMAGE_URL)
  : `${protocol}//${hostname}:5000/uploads`;

export const getCustomerOrderHeaders = (orderId) => {
  if (orderId === null || orderId === undefined || String(orderId).trim() === '') return {};
  try {
    const token = sessionStorage.getItem(`billion_order_access_${String(orderId)}`);
    return token ? { 'X-Order-Access-Token': token } : {};
  } catch (error) {
    return {};
  }
};

const api = axios.create({
  baseURL: resolvedApiUrl,
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = String(error.config?.url || '');
    const pathname = window.location.pathname;
    const isLoginRequest = requestUrl.includes('/auth/login');
    const isLoginPage = pathname === '/login';
    const hasSession = Boolean(localStorage.getItem('token'));

    if (status === 401 && hasSession && !isLoginRequest && !isLoginPage) {
      localStorage.removeItem('token');
      localStorage.removeItem('role');
      localStorage.removeItem('username');
      localStorage.removeItem('userId');
      window.location.replace('/login');
    }

    return Promise.reject(error);
  }
);

export default api;
