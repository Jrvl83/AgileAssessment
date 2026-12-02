import { createApp } from 'vue';
import '../../shared/base.css';
import { initTheme } from '../../shared/theme.js';
import FacilitarApp from '../components/FacilitarApp.vue';

initTheme();
createApp(FacilitarApp).mount('#app');
