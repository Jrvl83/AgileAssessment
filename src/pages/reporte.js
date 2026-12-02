import { createApp } from 'vue';
import '../../shared/base.css';
import { initTheme } from '../../shared/theme.js';
import ReporteApp from '../components/ReporteApp.vue';

initTheme();
createApp(ReporteApp).mount('#app');
