import axios from 'axios';
import { getToken, clearSession } from './tokenStore';

const api = axios.create({
    baseURL: '/api',
    headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
    },
});

// Request interceptor to add auth token
api.interceptors.request.use((config) => {
    const token = getToken();
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    const lng = (localStorage.getItem('i18nextLng') || 'en').slice(0, 2);
    config.headers['X-Locale'] = lng === 'sw' ? 'sw' : 'en';
    return config;
});

// Response interceptor to handle 401
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            clearSession();
            window.location.href = '/login';
        }
        return Promise.reject(error);
    }
);

export default api;
