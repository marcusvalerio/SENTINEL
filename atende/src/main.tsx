import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
// Fontes servidas pelo próprio Atende (sem Google Fonts): funciona offline e não manda o IP de quem usa para terceiros.
import './styles.css';
// Marca Piatã (fontes locais + paleta) por cima das variáveis do design system.
import './brand-piata.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
