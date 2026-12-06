import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CoverImage } from './CoverImage';

describe('CoverImage', () => {
  it('falls back to a title block when the image fails', () => {
    render(<CoverImage src="http://broken/x.png" title="Joy of Minimalism" />);
    fireEvent.error(screen.getByRole('img'));
    expect(screen.getByTestId('cover-fallback')).toHaveTextContent('Joy of Minimalism');
  });
});
