// Sincroniza la verificación de email con el token: tras verificar, el ID token conserva
// email_verified=false hasta refrescarlo, y las reglas/funciones leen el token.
export async function asegurarVerificacion(user) {
  await user.reload();
  if (user.emailVerified) {
    const r = await user.getIdTokenResult();
    if (r.claims.email_verified !== true) await user.getIdToken(true);
  }
  return !!user.emailVerified;
}
