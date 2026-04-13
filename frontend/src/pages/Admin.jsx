import { useEffect, useState } from 'react';
import {
  getAdminUsers,
  updateUserRole,
  getAdminVideos,
  deleteAdminVideo,
  getSettings,
  updateSettings,
  reviewVideo,
} from '../api/video.api';
import StatusBadge from '../components/StatusBadge';
import { formatFileSize, formatDate } from '../utils/formatters';
import toast from 'react-hot-toast';

export default function Admin() {
  const [tab, setTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [videos, setVideos] = useState([]);
  const [settings, setSettingsState] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchUsers = async () => {
    try {
      const { data } = await getAdminUsers();
      setUsers(data.users);
    } catch {
      toast.error('Failed to load users');
    }
  };

  const fetchVideos = async () => {
    try {
      const { data } = await getAdminVideos();
      setVideos(data.videos);
    } catch {
      toast.error('Failed to load videos');
    }
  };

  const fetchSettings = async () => {
    try {
      const { data } = await getSettings();
      setSettingsState(data.settings);
    } catch {
      /* settings may not exist yet */
    }
  };

  useEffect(() => {
    Promise.all([fetchUsers(), fetchVideos(), fetchSettings()]).finally(() => setLoading(false));
  }, []);

  const handleRoleChange = async (userId, role) => {
    try {
      await updateUserRole(userId, role);
      setUsers((prev) => prev.map((u) => (u._id === userId ? { ...u, role } : u)));
      toast.success('Role updated');
    } catch {
      toast.error('Failed to update role');
    }
  };

  const handleDeleteVideo = async (videoId) => {
    if (!window.confirm('Delete this video?')) return;
    try {
      await deleteAdminVideo(videoId);
      setVideos((prev) => prev.filter((v) => v._id !== videoId));
      toast.success('Video deleted');
    } catch {
      toast.error('Failed to delete video');
    }
  };

  const handleReviewVideo = async (videoId, action, classification) => {
    try {
      await reviewVideo(videoId, { action, classification });
      if (action === 'reject') {
        setVideos((prev) => prev.filter((v) => v._id !== videoId));
      } else {
        await fetchVideos();
      }
      toast.success('Review saved');
    } catch {
      toast.error('Review failed');
    }
  };

  const handleSaveSettings = async () => {
    try {
      await updateSettings(settings);
      toast.success('Settings saved');
    } catch {
      toast.error('Failed to save settings');
    }
  };

  const tabs = [
    { id: 'users', label: 'Users' },
    { id: 'videos', label: 'All Videos' },
    { id: 'settings', label: 'Settings' },
  ];

  if (loading) {
    return <div className="animate-pulse"><div className="h-8 bg-gray-200 rounded w-48 mb-6" /><div className="h-64 bg-gray-200 rounded" /></div>;
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Admin Panel</h1>

      <div className="flex gap-2 border-b border-gray-200">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === t.id ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'users' && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Email</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Organisation</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Role</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {users.map((u) => (
                <tr key={u._id}>
                  <td className="px-6 py-4 text-sm text-gray-900">{u.name}</td>
                  <td className="px-6 py-4 text-sm text-gray-500">{u.email}</td>
                  <td className="px-6 py-4 text-sm text-gray-500">{u.organisation || '—'}</td>
                  <td className="px-6 py-4">
                    <select
                      value={u.role}
                      onChange={(e) => handleRoleChange(u._id, e.target.value)}
                      className="text-sm border border-gray-300 rounded px-2 py-1"
                    >
                      <option value="viewer">Viewer</option>
                      <option value="editor">Editor</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500">{formatDate(u.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'videos' && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Title</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Uploader</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Classification</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Size</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Review</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {videos.map((v) => (
                <tr key={v._id}>
                  <td className="px-6 py-4 text-sm text-gray-900">{v.title}</td>
                  <td className="px-6 py-4 text-sm text-gray-500">{v.uploadedBy?.name || 'Unknown'}</td>
                  <td className="px-6 py-4"><StatusBadge status={v.status} /></td>
                  <td className="px-6 py-4"><StatusBadge status={v.sensitivity?.classification || 'pending'} /></td>
                  <td className="px-6 py-4 text-sm text-gray-500">{formatFileSize(v.size)}</td>
                  <td className="px-6 py-4">
                    {v.sensitivity?.classification === 'flagged' && v.review?.state === 'pending_review' ? (
                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => handleReviewVideo(v._id, 'approve')}
                          className="text-xs px-2 py-1 bg-green-600 text-white rounded hover:bg-green-700"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewVideo(v._id, 'reject')}
                          className="text-xs px-2 py-1 bg-red-600 text-white rounded hover:bg-red-700"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <button type="button" onClick={() => handleDeleteVideo(v._id)} className="text-red-600 hover:text-red-800 text-sm">
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'settings' && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 max-w-lg">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">System Settings</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Max Upload Size (bytes)</label>
              <input
                type="number"
                value={settings?.maxFileSize || 524288000}
                onChange={(e) => setSettingsState((prev) => ({ ...prev, maxFileSize: Number(e.target.value) }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Sensitivity threshold (per-frame max)</label>
              <p className="text-xs text-gray-500 mb-1">
                Flag if any frame’s combined unsafe score (porn + sexy + hentai) exceeds this (default 0.6).
              </p>
              <input
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={settings?.sensitivityThreshold ?? 0.6}
                onChange={(e) => setSettingsState((prev) => ({ ...prev, sensitivityThreshold: Number(e.target.value) }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Average unsafe threshold</label>
              <p className="text-xs text-gray-500 mb-1">
                Flag if the average combined unsafe score across sampled frames exceeds this (default 0.4).
              </p>
              <input
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={settings?.averageThreshold ?? 0.4}
                onChange={(e) => setSettingsState((prev) => ({ ...prev, averageThreshold: Number(e.target.value) }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
              />
            </div>
            <button
              onClick={handleSaveSettings}
              className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700"
            >
              Save Settings
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
