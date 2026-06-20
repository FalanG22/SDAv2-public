import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:3001/api/social',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const empresaId = localStorage.getItem('empresaId');
  if (empresaId) {
    config.headers['x-empresa-id'] = empresaId;
  }
  return config;
});

export const getAccounts = async () => {
    const response = await api.get('/accounts');
    return response.data;
};

export const connectAccount = async (payload: any) => {
    const response = await api.post('/accounts', payload);
    return response.data;
};

export const getCampaigns = async () => {
    const response = await api.get('/campaign');
    return response.data;
};

export const createCampaign = async (payload: any) => {
    const response = await api.post('/campaign', payload);
    return response.data;
};

export const getAuthUrl = async () => {
    const response = await api.get('/auth/url');
    return response.data;
};

export const deleteAccount = async (id: string) => {
    const response = await api.delete(`/accounts/${id}`);
    return response.data;
};

export const deleteCampaign = async (id: string) => {
    const response = await api.delete(`/campaign/${id}`);
    return response.data;
};

export const updateCampaign = async (id: string, payload: any) => {
    const response = await api.put(`/campaign/${id}`, payload);
    return response.data;
};
