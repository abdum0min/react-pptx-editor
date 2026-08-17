import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App';
// The playground plays the part of a consumer: it imports the editor's
// stylesheet explicitly, exactly as an installing app would.
import './editor/ui/styles.css';
import './index.css';

const container = document.getElementById('root');
if (!container) throw new Error('#root not found');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
