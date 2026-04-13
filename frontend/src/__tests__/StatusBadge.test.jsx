import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import StatusBadge from '../components/StatusBadge';

describe('StatusBadge', () => {
  it('renders the status text', () => {
    render(<StatusBadge status="safe" />);
    expect(screen.getByText('safe')).toBeTruthy();
  });

  it('applies green styling for safe status', () => {
    const { container } = render(<StatusBadge status="safe" />);
    expect(container.firstChild.className).toContain('bg-green-100');
  });

  it('applies red styling for flagged status', () => {
    const { container } = render(<StatusBadge status="flagged" />);
    expect(container.firstChild.className).toContain('bg-red-100');
  });

  it('applies yellow styling for processing status', () => {
    const { container } = render(<StatusBadge status="processing" />);
    expect(container.firstChild.className).toContain('bg-yellow-100');
  });
});
