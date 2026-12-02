# Hoja de ruta — AssessmentAgile como SaaS web + iOS + Android

Fecha: 2026-12-02 · Estado: acordado en conversación

## Intención
Vender AssessmentAgile a otros coaches y empresas, en web y como apps nativas
publicadas en App Store y Google Play, con un rework visual atractivo, código
mantenible/escalable y que pase auditorías de ciberseguridad.

## Usuarios
- **Coach**: app completa (iOS, Android, web). Gestiona equipos/ciclos, ve análisis e IA,
  facilita sesiones, recibe notificaciones push.
- **Miembro del equipo**: responde vía QR/link **sin instalar nada**. Si tiene la app,
  el link la abre (universal links / app links); si no, responde en web con el mismo diseño.
  La app le aporta portal del equipo (plan, evolución) y aviso de nuevo ciclo.

## Decisiones tomadas
| Decisión | Elección | Razón |
|---|---|---|
| Tecnología cliente | **Expo / React Native + TypeScript**, un código para iOS, Android y web | Nativo real (menor riesgo guideline 4.2), builds iOS en la nube con EAS (el usuario trabaja en Windows sin Mac), un solo código |
| Backend | Se mantiene Firebase (Firestore, Auth, Functions) | Funciona; el cambio es de cliente |
| Lógica de dominio | Paquete compartido (cuestionario, scoring, recomendaciones) en TypeScript | Reutilizar `assessment-config.js` y tests existentes |
| Modelo comercial | Venta a coaches y empresas | — |

### Alternativas descartadas
- **Vue + Capacitor**: más barato, pero sigue siendo web empaquetada → riesgo de rechazo 4.2, contra el requisito "nativo".
- **Flutter**: nativo, pero Dart nuevo y su web es débil para el formulario público por link.
- **Swift + Kotlin**: tres bases de código y requiere Mac.

## Proyectos y orden
1. **Seguridad urgente** sobre el sistema actual — ver `2026-12-02-seguridad-urgente-design.md`.
2. **Base SaaS**: organizaciones con varios coaches y roles, registro propio, facturación, borrado de cuenta in-app.
3. **Sistema de diseño y rediseño visual** (tokens compartidos web/móvil, mobile-first).
4. **Apps iOS/Android con Expo** y publicación en tiendas.
5. **Mejoras funcionales** (lista priorizada a partir de revisión real de funciones).

Cada proyecto pasa por su propio diseño y aprobación.

## Requisitos de tiendas a respetar (verificados 2026-12-02, revalidar antes de publicar)
- Apple 4.2 Minimum Functionality: la app debe diferenciarse de la web.
- Apple 5.1.2(i) (nov 2025): consentimiento explícito antes de enviar datos personales a IA de terceros (comentarios → Claude).
- Apple 3.1.3(c): cobro fuera de la app solo si se vende a organizaciones; venta a individuos exige In-App Purchase. **Pendiente decidir** si coaches individuales compran.
- Apple 5.1.1(v): borrado de cuenta desde la app.
- Google Play: cuentas personales nuevas requieren closed testing 12 testers × 14 días; cuenta de organización (D-U-N-S) lo evita.

## Pendientes abiertos
- ¿Coaches individuales pueden comprar? (afecta IAP).
- Dirección visual / identidad de marca.
- Estándar de seguridad objetivo (propuesta: OWASP ASVS L2 web + MASVS L1 móvil).
