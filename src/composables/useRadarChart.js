import { watch, onUnmounted } from 'vue';
import {
  Chart,
  RadarController,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
} from 'chart.js';
import { chartColors, radarScale, shortDimLabel, useThemedChart, chartAnimation } from './chartTheme.js';

Chart.register(RadarController, RadialLinearScale, PointElement, LineElement, Filler, Tooltip);

export function useRadarChart(canvasRef, dataRef) {
  let chart = null;

  function create(canvas, data) {
    if (chart) { chart.destroy(); chart = null; }
    if (!canvas || !data?.radarValues?.length) return;
    const c = chartColors();
    chart = new Chart(canvas, {
      type: 'radar',
      data: {
        labels: data.radarLabels.map(shortDimLabel),
        datasets: [{
          data: data.radarValues,
          backgroundColor: c.dataFill,
          borderColor: c.dataLine,
          borderWidth: 2,
          pointBackgroundColor: c.dataLine,
          pointBorderColor: c.card,
          pointBorderWidth: 1.5,
          pointRadius: 4,
          pointHoverRadius: 5,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        scales: { r: radarScale(c, 10) },
        layout: { padding: 6 },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (ctx) => ' ' + ctx.raw + '%' } },
        },
        animation: chartAnimation(),
      },
    });
  }

  watch([canvasRef, dataRef], ([canvas, data]) => create(canvas, data), { flush: 'post' });
  useThemedChart(() => create(canvasRef.value, dataRef.value));

  onUnmounted(() => { if (chart) { chart.destroy(); chart = null; } });
}
