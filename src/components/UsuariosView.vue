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
              <div v-if="u.org" style="font-size:11px;color:var(--al-ink-3);margin-top:2px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span>IA mes: <span data-testid="ia-mes">{{ iaMes(u) }}</span></span>
                <label style="display:inline-flex;align-items:center;gap:4px;">Tope IA
                  <input type="number" min="0" max="10000" step="1" class="field-input" data-testid="tope-ia"
                    placeholder="defecto" style="width:80px;padding:3px 6px;font-size:11px;"
                    :aria-label="'Tope IA de ' + (u.nombre || '')"
                    v-model="topeIn[u.org.id]" @change="guardarTope(u)" />
                </label>
              </div>
              <div v-if="u.org && u.org.suscripcion" style="font-size:11px;color:var(--al-ink-3);margin-top:2px;">
                Origen: {{ u.org.suscripcion.origen || 'manual' }}<template v-if="vencimiento(u)"> · Vence: {{ vencimiento(u) }}</template>
              </div>
              <div v-if="u.org" style="font-size:11px;color:var(--al-ink-3);margin-top:2px;">
                Registro: {{ u.registro === 'propio' ? 'propio' : 'admin' }}<template v-if="finPrueba(u)"> · Fin de prueba: {{ finPrueba(u) }}</template>
              </div>
              <div v-if="u.org && u.org.eliminacion" data-testid="eliminacion" style="font-size:12px;font-weight:600;color:var(--al-on-action-soft);margin-top:4px;">
                Eliminación programada para {{ fechaPE(u.org.eliminacion.borrarEn) }}
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span data-testid="estado-badge" :style="badgeStyle(estadoDe(u))">
                {{ u.org ? ETIQUETAS[estadoDe(u)] : 'Sin organización' }}
              </span>
              <button v-if="u.org && u.org.eliminacion" class="btn sm primary"
                @click="restaurarCuenta(u.org.id, u.nombre)">Restaurar</button>
              <template v-if="u.org && !u.org.eliminacion">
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
              <button v-if="!(u.org && u.org.eliminacion)" class="btn sm danger" @click="deleteUser(u.id, u.nombre)">Eliminar</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, watch } from 'vue';
import { state } from '../../assets/admin-state.js';
import { createUser, cambiarEstadoSuscripcion, restaurarCuenta, deleteUser, resendInvite } from '../../assets/admin-api.js';
import { fns } from '../firebase-compat.js';
import { toast } from '../../assets/admin-toast.js';
import { estadoEfectivo } from '../lib/suscripcion-ui.js';
import { fechaPE } from '../lib/fecha.js';

const ETIQUETAS = { activa: 'Activa', prueba: 'Prueba', vencida: 'Vencida', suspendida: 'Suspendida' };
const pruebaHasta = reactive({});
const uso = reactive({});     // orgId -> { usados, tope } | null (error)
const topeIn = reactive({});  // orgId -> valor del input

async function leerUso(orgId, payload = {}) {
  try {
    const r = await fns.httpsCallable('fijarLimiteIA')({ orgId, ...payload });
    const d = (r && r.data) || {};
    uso[orgId] = typeof d.usados === 'number' ? { usados: d.usados, tope: typeof d.tope === 'number' ? d.tope : null } : null;
    topeIn[orgId] = uso[orgId] && uso[orgId].tope != null ? uso[orgId].tope : '';
    return true;
  } catch (e) {
    uso[orgId] = null;
    return false;
  }
}

// Carga perezosa por fila: no bloquea el listado.
watch(() => state.users, (us) => {
  for (const u of us || []) if (u.org && !(u.org.id in uso)) { uso[u.org.id] = null; leerUso(u.org.id); }
}, { immediate: true });

function iaMes(u) {
  const x = u.org && uso[u.org.id];
  if (!x) return '—';
  return `${x.usados} / ${x.tope == null ? 'sin tope' : x.tope}`;
}

async function guardarTope(u) {
  const raw = topeIn[u.org.id];
  const vacio = raw === '' || raw == null;
  const n = vacio ? null : Number(raw);
  if (!vacio && (!Number.isInteger(n) || n < 0 || n > 10000)) {
    toast('El tope debe ser un entero entre 0 y 10000');
    return;
  }
  if (!(await leerUso(u.org.id, { iaMensual: n }))) toast('No se pudo guardar el tope de IA');
}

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

// Fin de la prueba del registro propio (también durante la gracia de borrado, con la suscripción previa).
function finPrueba(u) {
  const s = u.org && u.org.suscripcion;
  const previa = u.org && u.org.eliminacion && u.org.eliminacion.estadoPrevio;
  const base = previa || s;
  if (!base || base.estado !== 'prueba') return '';
  const v = base.venceEn;
  const ms = typeof v === 'number' ? v : v && v.toMillis ? v.toMillis() : null;
  return ms == null ? '' : fechaPE(ms);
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
