const statusStyles = {
  uploading: 'bg-blue-100 text-blue-800',
  processing: 'bg-yellow-100 text-yellow-800',
  completed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  safe: 'bg-green-100 text-green-800',
  flagged: 'bg-red-100 text-red-800',
  pending: 'bg-gray-100 text-gray-800',
};

export default function StatusBadge({ status, className = '' }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${statusStyles[status] || 'bg-gray-100 text-gray-800'} ${className}`}>
      {status}
    </span>
  );
}
