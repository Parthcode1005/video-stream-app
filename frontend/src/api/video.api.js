import api from './axios';

export const uploadVideo = (formData, onProgress) =>
  api.post('/videos/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (e) => onProgress?.(Math.round((e.loaded * 100) / e.total)),
  });

export const getVideos = (params) => api.get('/videos', { params });
export const getVideoStats = () => api.get('/videos/stats');
export const getVideo = (id) => api.get(`/videos/${id}`);
export const updateVideo = (id, data) => api.patch(`/videos/${id}`, data);
export const deleteVideo = (id) => api.delete(`/videos/${id}`);
export const createStreamToken = (id) => api.post(`/videos/${id}/stream-token`);
export const reviewVideo = (id, body) => api.patch(`/videos/${id}/review`, body);
export const retryProcessing = (id) => api.post(`/videos/${id}/retry`);

export const getAdminUsers = (params) => api.get('/admin/users', { params });
export const updateUserRole = (id, role) => api.patch(`/admin/users/${id}/role`, { role });
export const getAdminVideos = (params) => api.get('/admin/videos', { params });
export const deleteAdminVideo = (id) => api.delete(`/admin/videos/${id}`);
export const getSettings = () => api.get('/admin/settings');
export const updateSettings = (data) => api.patch('/admin/settings', data);
