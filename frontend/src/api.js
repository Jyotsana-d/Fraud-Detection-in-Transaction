import axios from 'axios';

const API_URL = 'http://localhost:8000';

const api = axios.create({
  baseURL: API_URL,
});

export const signup = (username, password) => {
  return api.post('/signup', { username, password });
};

export const login = (username, password) => {
  return api.post('/login', { username, password });
};

export const predictFraud = (transactionData) => {
  return api.post('/predict', transactionData);
};

export const fetchMetrics = () => {
  return api.get('/metrics');
};

export const fetchHistory = (username) => {
  return api.get(`/history/${username}`);
};

export const uploadCsv = (formData) => {
  return api.post('/upload_csv', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
};

export const getDownloadFullUrl = (reportId) => {
  return `${API_URL}/download/full/${reportId}`;
};

export const getDownloadFraudUrl = (reportId) => {
  return `${API_URL}/download/fraud/${reportId}`;
};

export default api;
