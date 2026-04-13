import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { useNavigate } from 'react-router-dom';
import { uploadVideo } from '../api/video.api';
import { useSocket } from '../context/SocketContext';
import { ACCEPTED_VIDEO_TYPES, MAX_FILE_SIZE } from '../utils/constants';
import { formatFileSize } from '../utils/formatters';
import ProgressBar from '../components/ProgressBar';
import toast from 'react-hot-toast';

export default function Upload() {
  const navigate = useNavigate();
  const socket = useSocket();
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoriesInput, setCategoriesInput] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [processingStage, setProcessingStage] = useState('');
  const [phase, setPhase] = useState('idle'); // idle | uploading | processing | done | error

  const onDrop = useCallback((acceptedFiles, rejectedFiles) => {
    if (rejectedFiles.length > 0) {
      const err = rejectedFiles[0].errors[0];
      toast.error(err.code === 'file-too-large' ? `File too large. Max ${formatFileSize(MAX_FILE_SIZE)}` : err.message);
      return;
    }
    if (acceptedFiles.length > 0) {
      const f = acceptedFiles[0];
      setFile(f);
      setTitle(f.name.replace(/\.[^.]+$/, ''));
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: ACCEPTED_VIDEO_TYPES,
    maxSize: MAX_FILE_SIZE,
    multiple: false,
  });

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return toast.error('Please select a video file');

    const formData = new FormData();
    formData.append('video', file);
    formData.append('title', title);
    formData.append('description', description);
    const tags = categoriesInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15);
    if (tags.length) formData.append('categories', JSON.stringify(tags));

    setPhase('uploading');
    try {
      const { data } = await uploadVideo(formData, setUploadProgress);
      const videoId = data.video._id;

      setPhase('processing');

      if (socket) {
        socket.on('video:processing-progress', (payload) => {
          if (payload.videoId === videoId) {
            setProcessingProgress(payload.progress);
            setProcessingStage(payload.stage);
          }
        });

        socket.on('video:processing-complete', (payload) => {
          if (payload.videoId === videoId) {
            setPhase('done');
            toast.success('Video processed successfully!');
            setTimeout(() => navigate(`/videos/${videoId}`), 1500);
          }
        });

        socket.on('video:processing-error', (payload) => {
          if (payload.videoId === videoId) {
            setPhase('error');
            toast.error('Processing failed');
          }
        });
      } else {
        toast.success('Video uploaded! Processing in background.');
        navigate('/videos');
      }
    } catch (err) {
      setPhase('error');
      toast.error(err.response?.data?.message || 'Upload failed');
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Upload Video</h1>

      <form onSubmit={handleUpload} className="space-y-6">
        <div
          {...getRootProps()}
          className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
            isDragActive ? 'border-indigo-500 bg-indigo-50' : file ? 'border-green-400 bg-green-50' : 'border-gray-300 hover:border-indigo-400'
          }`}
        >
          <input {...getInputProps()} />
          {file ? (
            <div>
              <svg className="mx-auto h-12 w-12 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              <p className="mt-2 text-sm font-medium text-gray-900">{file.name}</p>
              <p className="text-xs text-gray-500">{formatFileSize(file.size)}</p>
              <p className="text-xs text-indigo-600 mt-1">Click or drag to replace</p>
            </div>
          ) : (
            <div>
              <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              <p className="mt-2 text-sm text-gray-600">
                <span className="font-medium text-indigo-600">Click to browse</span> or drag & drop
              </p>
              <p className="text-xs text-gray-500 mt-1">MP4, WebM, MOV, AVI up to {formatFileSize(MAX_FILE_SIZE)}</p>
            </div>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none resize-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Categories (comma-separated)</label>
          <input
            type="text"
            value={categoriesInput}
            onChange={(e) => setCategoriesInput(e.target.value)}
            placeholder="e.g. tutorial, demo, internal"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-sm"
          />
          <p className="text-xs text-gray-500 mt-1">Up to 15 tags.</p>
        </div>

        {phase === 'uploading' && <ProgressBar progress={uploadProgress} label="Uploading..." />}
        {phase === 'processing' && <ProgressBar progress={processingProgress} label={processingStage || 'Processing...'} />}
        {phase === 'done' && (
          <div className="text-center py-4">
            <p className="text-green-600 font-medium">Processing complete! Redirecting...</p>
          </div>
        )}
        {phase === 'error' && (
          <div className="text-center py-4">
            <p className="text-red-600 font-medium">Something went wrong.</p>
            <button type="button" onClick={() => setPhase('idle')} className="text-indigo-600 text-sm mt-1">
              Try again
            </button>
          </div>
        )}

        {phase === 'idle' && (
          <button
            type="submit"
            disabled={!file}
            className="w-full bg-indigo-600 text-white py-2.5 rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Upload & Process
          </button>
        )}
      </form>
    </div>
  );
}
