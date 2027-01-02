import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './bourse.css';
import BourseApp from './BourseApp';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BourseApp />
  </StrictMode>
);
