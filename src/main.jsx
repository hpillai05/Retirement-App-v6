import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '../assets/meridian-template.jsx';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '../assets/base.css';
import '../assets/refinement.css';
createRoot(document.getElementById('root')).render(<App />);
