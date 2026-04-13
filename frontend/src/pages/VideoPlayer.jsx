import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getVideo, deleteVideo, createStreamToken, reviewVideo, retryProcessing } from '../api/video.api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import { formatFileSize, formatDuration, formatDate } from '../utils/formatters';
import toast from 'react-hot-toast';

export default function VideoPlayer() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [video, setVideo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [streamSrc, setStreamSrc] = useState('');
  const [quality, setQuality] = useState('source');

  useEffect(() => {
    getVideo(id)
      .then(({ data }) => setVideo(data.video))
      .catch(() => toast.error('Video not found'))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!video?.streamReady) {
      setStreamSrc('');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data } = await createStreamToken(id);
        let url = data.url;
        if (quality === '720p') {
          url += url.includes('?') ? '&' : '?';
          url += 'quality=720p';
        }
        if (!cancelled) setStreamSrc(url);
      } catch {
        if (!cancelled) toast.error('Could not prepare playback');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, video?.streamReady, quality]);

  const handleDelete = async () => {
    if (!window.confirm('Delete this video permanently?')) return;
    try {
      await deleteVideo(id);
      toast.success('Video deleted');
      navigate('/videos');
    } catch {
      toast.error('Failed to delete video');
    }
  };

  const handleReview = async (action, classification) => {
    try {
      const { data } = await reviewVideo(id, { action, classification });
      if (action === 'reject') {
        toast.success('Video removed');
        navigate('/videos');
        return;
      }
      setVideo(data.video);
      toast.success('Review saved');
    } catch (e) {
      toast.error(e.response?.data?.message || 'Review failed');
    }
  };

  const handleRetry = async () => {
    try {
      const { data } = await retryProcessing(id);
      setVideo(data.video);
      toast.success('Processing restarted');
    } catch (e) {
      toast.error(e.response?.data?.message || 'Retry failed');
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto animate-pulse">
        <div className="aspect-video bg-gray-200 rounded-xl" />
        <div className="mt-4 space-y-2">
          <div className="h-6 bg-gray-200 rounded w-1/2" />
          <div className="h-4 bg-gray-200 rounded w-1/4" />
        </div>
      </div>
    );
  }

  if (!video) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Video not found.</p>
        <button type="button" onClick={() => navigate('/videos')} className="text-indigo-600 text-sm mt-2">
          Back to library
        </button>
      </div>
    );
  }

  const ownerId = video.uploadedBy?._id || video.uploadedBy;
  const canDelete = user?.role === 'admin' || String(ownerId) === String(user?._id);
  const canReview =
    (user?.role === 'admin' || (user?.role === 'editor' && String(ownerId) === String(user?._id))) &&
    video.sensitivity?.classification === 'flagged' &&
    video.review?.state === 'pending_review';
  const has720 = Array.isArray(video.variants) && video.variants.some((v) => v.label === '720p');

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <button type="button" onClick={() => navigate('/videos')} className="text-sm text-gray-500 hover:text-gray-700">
        ← Back to library
      </button>

      {video.streamReady ? (
        <div className="space-y-2">
          {has720 && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-gray-600">Quality:</span>
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
                className="border border-gray-300 rounded-lg px-2 py-1"
              >
                <option value="source">Source</option>
                <option value="720p">720p</option>
              </select>
            </div>
          )}
          <div className="rounded-xl overflow-hidden bg-black">
            <video controls className="w-full aspect-video" src={streamSrc} preload="metadata">
              Your browser does not support the video tag.
            </video>
          </div>
        </div>
      ) : (
        <div className="aspect-video bg-gray-900 rounded-xl flex items-center justify-center">
          <div className="text-center text-gray-400">
            <p className="text-lg">Video not ready for streaming</p>
            <p className="text-sm mt-1">Status: {video.status}</p>
            {video.status === 'failed' && canDelete && (
              <button
                type="button"
                onClick={handleRetry}
                className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700"
              >
                Retry processing
              </button>
            )}
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{video.title}</h1>
            {video.description && <p className="text-gray-600 mt-1">{video.description}</p>}
            {video.categories?.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {video.categories.map((c) => (
                  <span key={c} className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">
                    {c}
                  </span>
                ))}
              </div>
            )}
          </div>
          {canDelete && (
            <button
              type="button"
              onClick={handleDelete}
              className="text-red-600 hover:text-red-700 text-sm font-medium"
            >
              Delete
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2 mt-4">
          <StatusBadge status={video.status} />
          {video.sensitivity?.classification && <StatusBadge status={video.sensitivity.classification} />}
          {video.review?.state && video.review.state !== 'none' && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Review: {video.review.state}</span>
          )}
        </div>

        {canReview && (
          <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
            <p className="text-sm font-medium text-amber-900">Content review</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleReview('approve')}
                className="px-3 py-1.5 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700"
              >
                Approve (mark safe)
              </button>
              <button
                type="button"
                onClick={() => handleReview('reject')}
                className="px-3 py-1.5 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700"
              >
                Reject (delete)
              </button>
              {user?.role === 'admin' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleReview('override', 'safe')}
                    className="px-3 py-1.5 bg-white border border-gray-300 text-sm rounded-lg hover:bg-gray-50"
                  >
                    Override: safe
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReview('override', 'flagged')}
                    className="px-3 py-1.5 bg-white border border-gray-300 text-sm rounded-lg hover:bg-gray-50"
                  >
                    Override: flagged
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6">
          <div>
            <p className="text-xs text-gray-500">Duration</p>
            <p className="text-sm font-medium">{formatDuration(video.duration)}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Size</p>
            <p className="text-sm font-medium">{formatFileSize(video.size)}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Uploaded</p>
            <p className="text-sm font-medium">{formatDate(video.createdAt)}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Format</p>
            <p className="text-sm font-medium">{video.mimetype}</p>
          </div>
        </div>

        {video.processingLogs?.length > 0 && (
          <div className="mt-6 p-4 bg-gray-50 rounded-lg max-h-48 overflow-y-auto">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Processing log</h3>
            <ul className="text-xs text-gray-600 space-y-1">
              {video.processingLogs.map((log, i) => (
                <li key={i}>
                  <span className="font-mono text-gray-400">{log.progress ?? '—'}%</span> {log.stage}: {log.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {video.sensitivity?.score !== undefined && (
          <div className="mt-6 p-4 bg-gray-50 rounded-lg">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Sensitivity Analysis</h3>
            <div className="flex items-center gap-4">
              <div>
                <p className="text-xs text-gray-500">Score</p>
                <p className="text-lg font-bold">{(video.sensitivity.score * 100).toFixed(1)}%</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Classification</p>
                <StatusBadge status={video.sensitivity.classification} className="text-sm" />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
