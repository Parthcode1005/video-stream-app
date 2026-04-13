import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ProgressBar from '../components/ProgressBar';

describe('ProgressBar', () => {
  it('renders with label and percentage', () => {
    render(<ProgressBar progress={45} label="Uploading..." />);
    expect(screen.getByText('Uploading...')).toBeTruthy();
    expect(screen.getByText('45%')).toBeTruthy();
  });

  it('clamps progress bar width between 0 and 100', () => {
    const { container } = render(<ProgressBar progress={150} />);
    const bar = container.querySelector('[style]');
    expect(bar.style.width).toBe('100%');
  });

  it('renders without label', () => {
    const { container } = render(<ProgressBar progress={50} />);
    expect(container.querySelector('.bg-indigo-600')).toBeTruthy();
  });
});
