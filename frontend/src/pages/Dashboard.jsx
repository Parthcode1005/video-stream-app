import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getVideos, getVideoStats } from '../api/video.api';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import ProgressBar from '../components/ProgressBar';
import VideoCard from '../components/VideoCard';
import toast from 'react-hot-toast';

export default function Dashboard() {
  const { user } = useAuth();
  const socket = useSocket();
  const [videos, setVideos] = useState([]);
  const [stats, setStats] = useState({ total: 0, processing: 0, safe: 0, flagged: 0 });
  const [processingMap, setProcessingMap] = useState({});
  const [loading, setLoading] = useState(true);

  const fetchVideos = async () => {
    try {
      const [{ data: statsRes }, { data: listRes }] = await Promise.all([
        getVideoStats(),
        getVideos({ limit: 8, sortBy: 'createdAt:desc' }),
      ]);
      setVideos(listRes.videos);
      setStats({
        total: statsRes.stats.total,
        processing: statsRes.stats.processing,
        safe: statsRes.stats.safe,
        flagged: statsRes.stats.flagged,
      });
    } catch {
      toast.error('Failed to load videos');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVideos();
  }, []);

  useEffect(() => {
    if (!socket) return;

    socket.on('video:processing-progress', ({ videoId, progress, stage }) => {
      setProcessingMap((prev) => ({ ...prev, [videoId]: { progress, stage } }));
    });

    socket.on('video:processing-complete', ({ videoId }) => {
      setProcessingMap((prev) => {
        const next = { ...prev };
        delete next[videoId];
        return next;
      });
      fetchVideos();
    });

    socket.on('video:processing-error', ({ videoId }) => {
      setProcessingMap((prev) => {
        const next = { ...prev };
        delete next[videoId];
        return next;
      });
      fetchVideos();
    });

    return () => {
      socket.off('video:processing-progress');
      socket.off('video:processing-complete');
      socket.off('video:processing-error');
    };
  }, [socket]);

  const statCards = [
    { label: 'Total Videos', value: stats.total, color: 'bg-blue-500' },
    { label: 'Processing', value: stats.processing, color: 'bg-yellow-500' },
    { label: 'Safe', value: stats.safe, color: 'bg-green-500' },
    { label: 'Flagged', value: stats.flagged, color: 'bg-red-500' },
  ];

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-lg p-6 shadow-sm animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-20 mb-2" />
              <div className="h-8 bg-gray-200 rounded w-12" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        {['editor', 'admin'].includes(user?.role) && (
          <Link to="/upload" className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors">
            Upload Video
          </Link>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <div key={card.label} className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
            <p className="text-sm text-gray-500">{card.label}</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{card.value}</p>
            <div className={`h-1 ${card.color} rounded-full mt-3 w-12`} />
          </div>
        ))}
      </div>

      {Object.keys(processingMap).length > 0 && (
        <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Processing Now</h2>
          <div className="space-y-4">
            {Object.entries(processingMap).map(([videoId, { progress, stage }]) => (
              <div key={videoId}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm text-gray-600">{stage}</span>
                </div>
                <ProgressBar progress={progress} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Recent Uploads</h2>
          <Link to="/videos" className="text-sm text-indigo-600 hover:text-indigo-700">
            View all →
          </Link>
        </div>
        {videos.length === 0 ? (
          <div className="bg-white rounded-lg p-12 shadow-sm border border-gray-200 text-center">
            <p className="text-gray-500">No videos yet.</p>
            {['editor', 'admin'].includes(user?.role) && (
              <Link to="/upload" className="text-indigo-600 hover:text-indigo-700 text-sm mt-2 inline-block">
                Upload your first video
              </Link>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {videos.map((video) => (
              <VideoCard key={video._id} video={video} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
