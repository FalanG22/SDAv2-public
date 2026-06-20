import axios from 'axios';

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || '/api'
});

// Interceptor to add JWT token to requests
api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    const user = localStorage.getItem('user');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    if (user) {
        const userData = JSON.parse(user);
        if (userData.empresa_id) {
            config.headers['x-empresa-id'] = userData.empresa_id;
        }
    }
    return config;
}, (error) => {
    return Promise.reject(error);
});

// Interceptor to handle expired tokens
api.interceptors.response.use((response) => {
    return response;
}, (error) => {
    if (error.response && error.response.status === 401) {
        // Token expired or invalid
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/login';
    }
    return Promise.reject(error);
});

/**
 * Safely extract an array from an API response.
 * Handles both paginated responses { data: [], pagination: {} } and plain arrays.
 */
const extractRows = (responseData: any): any[] => {
    if (Array.isArray(responseData)) return responseData;
    if (responseData && Array.isArray(responseData.data)) return responseData.data;
    return [];
};

export { api, extractRows };

