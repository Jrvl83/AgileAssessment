import { createApp } from 'vue';
import '../../shared/base.css';
import { initTheme } from '../../shared/theme.js';
import LegalPage from '../components/LegalPage.vue';

initTheme();
createApp(LegalPage, { tipo: document.body.dataset.tipo }).mount('#app');
