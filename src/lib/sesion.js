// Garantiza que el token del usuario lleve los claims de organización.
// Si faltan (coach existente recién migrado), llama a sincronizarSesion y refresca el token.
// Los errores (p. ej. failed-precondition) se propagan para que el llamador muestre el mensaje.
export async function asegurarClaims(user, callSincronizar) {
  const r = await user.getIdTokenResult();
  if (r.claims.orgId || r.claims.superAdmin) return r.claims;
  await callSincronizar();
  const r2 = await user.getIdTokenResult(true);
  return r2.claims;
}
