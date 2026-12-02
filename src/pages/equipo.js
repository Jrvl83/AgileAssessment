import { createApp } from 'vue';
import '../../shared/base.css';
import { initTheme } from '../../shared/theme.js';
import EquipoApp from '../components/EquipoApp.vue';

initTheme();
createApp(EquipoApp).mount('#app');
