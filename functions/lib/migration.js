// Funciones puras de la migración de seguridad (runSecurityMigration).
// Cada una devuelve null cuando el documento ya está migrado (idempotencia).

/**
 * Recalcula puntajes por dimensión normalizados a DIMS.max.
 * Duplica la lógica de packages/domain (calcResults)#calcResults porque las Cloud Functions
 * (CommonJS, desplegadas aparte) no pueden importar ese módulo ESM.
 */
function recalcDims(answers, { sections, dims, overrides = {}, nonSoftware = false }) {
  const out = {};
  sections.forEach((s) => {
    let wSum = 0;
    let wMax = 0;
    const qs = s.id === 'tecnico' && nonSoftware && s.altQuestions ? s.altQuestions : s.questions;
    qs.forEach((q, qi) => {
      if ((overrides[`${s.id}_${qi}`] || {}).disabled) return;
      const w = q.weight || 1;
      wMax += 3 * w;
      wSum += ((answers || {})[`${s.id}_${qi}`] || 0) * w;
    });
    const dim = dims.find((d) => d.key === s.id);
    if (!dim) return;
    out[dim.storeKey] = wMax > 0 ? Math.round((wSum / wMax) * dim.max) : 0;
  });
  return out;
}

/**
 * @param {object} resp       datos del documento respuestas
 * @param {string|undefined} teamOwner  ownerId del equipo (undefined si el equipo no existe)
 * @param {{sections, dims, overrides}} cfg
 * @returns {{set: object, remove: string[]}|null}
 */
function responsePatch(resp, teamOwner, cfg) {
  const set = {};
  const remove = [];
  if (!resp.ownerId && teamOwner) set.ownerId = teamOwner;

  const misnamed = cfg.dims.filter((d) => d.key in resp).map((d) => d.key);
  if (misnamed.length) {
    const recalced = recalcDims(resp.answers, { ...cfg, nonSoftware: resp.teamType === 'knowledge' });
    cfg.dims.forEach((d) => {
      if (!(d.storeKey in resp) && d.storeKey in recalced) set[d.storeKey] = recalced[d.storeKey];
    });
    remove.push(...misnamed);
  }
  return Object.keys(set).length || remove.length ? { set, remove } : null;
}

/** analisis_ia: id = `${teamId}_${ciclo}`; los IDs automáticos de Firestore no contienen '_'. */
function analysisPatch(docId, data, teamOwners) {
  const teamId = docId.split('_')[0];
  const owner = teamOwners.get(teamId);
  if (!owner) return null;
  const set = {};
  if (!data.ownerId) set.ownerId = owner;
  if (!data.teamId) set.teamId = teamId;
  return Object.keys(set).length ? { set } : null;
}

/** planes: añade ownerId (del equipo) si falta o está vacío. */
function planPatch(plan, teamOwner) {
  if (plan.ownerId || !teamOwner) return null;
  return { set: { ownerId: teamOwner } };
}

function webhookPatch(ws) {
  if (!('webhookUrl' in ws)) return null;
  return { privateSet: ws.webhookUrl ? { webhookUrl: ws.webhookUrl } : null, removeFromPublic: true };
}

/** Añade orgId desde ownerId si el owner es un usuario migrado (orgId = uid). */
function orgPatch(doc, ownerToOrg) {
  if (doc.orgId) return null;
  const org = doc.ownerId && ownerToOrg[doc.ownerId];
  return org ? { set: { orgId: org } } : null;
}

/** Cada coach existente se convierte en su propia organización (orgId = uid). */
function orgParaUsuario(uid, usuario) {
  return { orgId: uid, estado: usuario && usuario.activo === false ? 'suspendida' : 'activa' };
}

// Campos que las reglas permiten en workspaces/{orgId} (hasOnly).
const WORKSPACE_ALLOWED = [
  'briefingTexto', 'aiEnabled', 'teamHealthEnabled', 'guidanceText', 'anonymityMode',
  'assessmentCadenceWeeks', 'marca', 'logoUrl', 'colorAcento',
];

function workspaceCleanPatch(ws) {
  const remove = Object.keys(ws || {}).filter((k) => !WORKSPACE_ALLOWED.includes(k));
  return remove.length ? { remove } : null;
}

module.exports = {
  recalcDims, responsePatch, analysisPatch, planPatch, webhookPatch,
  orgPatch, orgParaUsuario, workspaceCleanPatch,
};
