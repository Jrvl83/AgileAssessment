<template>
  <div>
    <!-- Nuevo workspace admin -->
    <div class="section-card">
      <div class="section-title">Nuevo workspace admin</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
        <div class="field-group" style="margin-bottom:0;">
          <label>Nombre</label>
          <input class="field-input" type="text" placeholder="Nombre del cliente"
            v-model="state.newUserNombre" />
        </div>
        <div class="field-group" style="margin-bottom:0;">
          <label>Email</label>
          <input class="field-input" type="text" placeholder="cliente@empresa.com"
            v-model="state.newUserEmail" @keydown.enter="createUser" />
        </div>
      </div>
      <p style="font-size:12px;color:var(--al-ink-3);margin-bottom:12px;">
        Se creará la cuenta y se enviará automáticamente un correo con un link para que el cliente defina su contraseña.
      </p>
      <button class="btn primary"
        :disabled="!state.newUserNombre.trim() || !state.newUserEmail.trim()"
        @click="createUser">
        Crear usuario y enviar invitación
      </button>
    </div>

    <!-- Lista de workspace admins -->
    <div class="section-card">
      <div class="section-title">Workspace admins ({{ state.users.length }})</div>
      <div v-if="state.users.length === 0" class="empty-state" style="padding:24px 0;">
        Aún no has creado ningún workspace admin.
      </div>
      <div v-else style="display:flex;flex-direction:column;gap:10px;">
        <div v-for="u in state.users" :key="u.id" data-testid="usuario"
          style="background:var(--al-paper);border:1.5px solid var(--al-line);border-radius:var(--al-radius-control);padding:14px 16px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div>
              <div style="font-size:14px;font-weight:500;color:var(--al-ink);">{{ u.nombre || '—' }}</div>
              <div style="font-size:12px;color:var(--al-ink-3);">{{ u.email || '' }}</div>
              <div v-if="u.creadoEn" style="font-size:11px;color:var(--al-ink-3);margin-top:2px;">
                Creado: {{ formatDate(u.creadoEn) }}
              </div>
              <div v-if="u.org && u.org.suscripcion" style="font-size:11px;color:var(--al-ink-3);margin-top:2px;">
                Origen: {{ u.org.suscripcion.origen || 'manual' }}<template v-if="vencimiento(u)"> · Vence: {{ vencimiento(u) }}</template>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span data-testid="estado-badge" :style="badgeStyle(estadoDe(u))">
                {{ u.org ? ETIQUETAS[estadoDe(u)] : 'Sin organización' }}
              </span>
              <template v-if="u.org">
                <button v-if="estadoDe(u) !== 'activa' && estadoDe(u) !== 'suspendida'" class="btn sm"
                  @click="cambiarEstadoSuscripcion(u.org.id, 'activa', null, u.nombre)">Activar</button>
                <template v-if="estadoDe(u) !== 'suspendida'">
                  <input type="date" class="field-input" style="width:auto;padding:4px 8px;font-size:12px;"
                    :aria-label="'Fecha de fin de prueba de ' + (u.nombre || '')" v-model="pruebaHasta[u.id]" />
                  <button class="btn sm" :disabled="!pruebaHasta[u.id]" @click="ponerEnPrueba(u)">Poner en prueba hasta…</button>
                </template>
                <button v-if="estadoDe(u) !== 'vencida' && estadoDe(u) !== 'suspendida'" class="btn sm"
                  @click="cambiarEstadoSuscripcion(u.org.id, 'vencida', null, u.nombre)">Marcar vencida</button>
                <button v-if="estadoDe(u) !== 'suspendida'" class="btn sm"
                  @click="cambiarEstadoSuscripcion(u.org.id, 'suspendida', null, u.nombre)">Suspender</button>
                <button v-else class="btn sm"
                  @click="cambiarEstadoSuscripcion(u.org.id, 'activa', null, u.nombre)">Reactivar</button>
              </template>
              <button class="btn sm" @click="resendInvite(u.email, u.nombre)">Reenviar invitación</button>
              <button class="btn sm danger" @click="deleteUser(u.id, u.nombre)">Eliminar</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive } from 'vue';
import { state } from '../../assets/admin-state.js';
import { createUser, cambiarEstadoSuscripcion, deleteUser, resendInvite } from '../../assets/admin-api.js';
import { estadoEfectivo } from '../lib/suscripcion-ui.js';

const ETIQUETAS = { activa: 'Activa', prueba: 'Prueba', vencida: 'Vencida', suspendida: 'Suspendida' };
const pruebaHasta = reactive({});

const estadoDe = (u) => estadoEfectivo(u.org, Date.now());

function badgeStyle(estado) {
  const ok = estado === 'activa' || estado === 'prueba';
  return `font-size:11px;font-weight:600;padding:3px 10px;border-radius:99px;background:${ok ? 'var(--al-data-soft)' : 'var(--al-action-soft)'};color:${ok ? 'var(--al-data-strong)' : 'var(--al-on-action-soft)'};`;
}

function vencimiento(u) {
  const v = u.org && u.org.suscripcion && u.org.suscripcion.venceEn;
  if (v == null) return '';
  const ms = typeof v === 'number' ? v : v.toMillis ? v.toMillis() : null;
  return ms == null ? '' : new Date(ms).toLocaleDateString('es');
}

// Fin del día elegido en hora local.
function ponerEnPrueba(u) {
  const [y, m, d] = pruebaHasta[u.id].split('-').map(Number);
  const venceEn = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
  cambiarEstadoSuscripcion(u.org.id, 'prueba', venceEn, u.nombre);
}

function formatDate(val) {
  if (!val) return '';
  return val.toDate ? val.toDate().toLocaleDateString('es') : '';
}
</script>
