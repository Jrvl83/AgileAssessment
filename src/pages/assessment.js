import { createApp } from 'vue';
import '../../shared/base.css';
import { initTheme } from '../../shared/theme.js';
import AssessmentApp from '../components/AssessmentApp.vue';

initTheme();
createApp(AssessmentApp).mount('#app');
