import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Welcome from './pages/Welcome';

test('renders the Billion Cafe public landing page', () => {
  render(
    <MemoryRouter>
      <Welcome />
    </MemoryRouter>
  );
  expect(screen.getAllByText(/Billion Cafe/i).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/Masuk ke Sistem/i).length).toBeGreaterThan(0);
});
