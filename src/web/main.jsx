import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import './stil.css';
import { saatDilimiKur } from '../cekirdek/saat-dilimi.mjs';
import { sayiAlaniKoru } from './ortak-arayuz.mjs';

// Projeler yalnız bu tarayıcıda durur: "bugün" kişinin cihazının günüdür.
saatDilimiKur(Intl.DateTimeFormat().resolvedOptions().timeZone);

sayiAlaniKoru(); // odaktaki süre alanı sayfa kaydırılırken değişmesin

createRoot(document.getElementById('kok')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
