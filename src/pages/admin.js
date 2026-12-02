import { createApp } from 'vue';
import '../../shared/base.css';
import { initTheme } from '../../shared/theme.js';
import AdminApp from '../components/AdminApp.vue';
import '../../assets/admin.css';

initTheme();
createApp(AdminApp).mount('#app');
