import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge';
import { formatFileSize, formatDuration, formatDate } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';
import { reviewVideo } from '../api/video.api';
import toast from 'react-hot-toast';

export default function VideoCard({ video, onChanged }) {
  const { user } = useAuth();
  const thumbnailUrl = video.thumbnail ? `/thumbnails/${video.thumbnail}` : null;

  const ownerId = String(video.uploadedBy?._id || video.uploadedBy || '');
  const isOwner = ownerId === user?._id;
  const canReview =
    (user?.role === 'admin' || (user?.role === 'editor' && isOwner)) &&
    video.sensitivity?.classification === 'flagged' &&
    video.review?.state === 'pending_review';

  const handleReview = async (e, action, classification) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await reviewVideo(video._id, { action, classification });
      toast.success(action === 'reject' ? 'Video removed' : 'Review saved');
      onChanged?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Review failed');
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden hover:shadow-md transition-shadow">
      <Link to={`/videos/${video._id}`} className="block group">
        <div className="aspect-video bg-gray-900 flex items-center justify-center relative">
          {thumbnailUrl ? (
            <img src={thumbnailUrl} alt={video.title} className="w-full h-full object-cover" />
          ) : (
            <svg className="w-12 h-12 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
              />
            </svg>
          )}
          {video.duration > 0 && (
            <span className="absolute bottom-2 right-2 bg-black/75 text-white text-xs px-1.5 py-0.5 rounded">
              {formatDuration(video.duration)}
            </span>
          )}
        </div>
        <div className="p-3">
          <h3 className="font-medium text-gray-900 truncate group-hover:text-indigo-600">{video.title}</h3>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <StatusBadge status={video.status} />
            {video.sensitivity?.classification && video.sensitivity.classification !== 'pending' && (
              <StatusBadge status={video.sensitivity.classification} />
            )}
            {video.categories?.slice(0, 2).map((c) => (
              <span key={c} className="text-[10px] bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">
                {c}
              </span>
            ))}
          </div>
          <div className="flex items-center justify-between mt-2 text-xs text-gray-500">
            <span>{formatFileSize(video.size)}</span>
            <span>{formatDate(video.createdAt)}</span>
          </div>
        </div>
      </Link>
      {canReview && (
        <div className="px-3 pb-3 flex flex-wrap gap-1" onClick={(e) => e.preventDefault()}>
          <button
            type="button"
            onClick={(e) => handleReview(e, 'approve')}
            className="text-xs px-2 py-1 bg-green-600 text-white rounded hover:bg-green-700"
          >
            Approve
          </button>
          <button
            type="button"
            onClick={(e) => handleReview(e, 'reject')}
            className="text-xs px-2 py-1 bg-red-600 text-white rounded hover:bg-red-700"
          >
            Reject
          </button>
        </div>
      )}
    </div>
  );
}
