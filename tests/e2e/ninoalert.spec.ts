import { expect, test, type Page } from '@playwright/test';

const ADMIN = { correo: 'admin@ninoalert.ec', contrasena: 'Admin123!' };
const CIUDADANO = { correo: 'ciudadano@ninoalert.ec', contrasena: 'Ciudadano123!' };

// Cache de tokens para no agotar el rate limit de /api/auth/login al ejecutar la suite.
const tokens: Record<string, string> = {};

async function iniciarSesion(page: Page, credenciales = ADMIN, opciones: { ui?: boolean } = {}) {
  if (opciones.ui) {
    await page.goto('/login');
    await page.getByLabel('Correo electrónico').fill(credenciales.correo);
    await page.getByLabel('Contraseña', { exact: true }).fill(credenciales.contrasena);
    await page.getByRole('button', { name: /Ingresar a NiñoAlert/i }).click();
  } else {
    const clave = credenciales.correo;
    if (!tokens[clave]) {
      const respuesta = await page.request.post('http://localhost:4000/api/auth/login', {
        data: credenciales,
      });
      expect(respuesta.ok()).toBeTruthy();
      tokens[clave] = (await respuesta.json()).token;
    }
    await page.addInitScript(
      ([token]) => window.localStorage.setItem('ninoalert_token', token),
      [tokens[clave]]
    );
    await page.goto('/dashboard');
  }
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
  await expect(page.getByRole('heading', { name: /Hola,/ })).toBeVisible();

  if (opciones.ui) {
    const token = await page.evaluate(() => window.localStorage.getItem('ninoalert_token'));
    if (token) tokens[credenciales.correo] = token;
  }
}

async function irA(page: Page, texto: string) {
  const drawer = page.locator('.MuiDrawer-root');
  await drawer.getByText(texto, { exact: true }).click();
}

async function captura(page: Page, nombre: string, fullPage = true) {
  await page.waitForTimeout(900);
  await page.screenshot({ path: `docs/screenshots/${nombre}.png`, fullPage });
}

test.describe('NiñoAlert · flujo completo', () => {
  test('1. La API y el frontend responden', async ({ page, request }) => {
    const salud = await request.get('http://localhost:4000/api/salud');
    expect(salud.ok()).toBeTruthy();
    const cuerpo = await salud.json();
    expect(cuerpo.estado).toBe('ok');
    expect(cuerpo.baseDatos).toBe('conectada');

    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible();
    await expect(page.getByText('Anticípate a los riesgos.')).toBeVisible();
    await captura(page, '01-login', false);
  });

  test('2. Inicio de sesión y dashboard con datos reales', async ({ page }) => {
    await iniciarSesion(page, ADMIN, { ui: true });
    await expect(page.getByText('Nivel de riesgo general')).toBeVisible();
    await expect(page.getByText('Estado de las zonas')).toBeVisible();
    await expect(page.getByText('Lluvia acumulada por hora')).toBeVisible();
    await expect(page.getByText('Datos de demostración · no oficiales')).toBeVisible();
    await expect(page.locator('text=Guayaquil · Zona Norte').first()).toBeVisible();
    await expect(page.locator('.recharts-responsive-container').first()).toBeVisible();

    // Tarjeta de proyección (Fase 1) y endpoint asociado.
    await expect(page.getByText('Proyección', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/tendencia de las últimas 6 h/i).first()).toBeVisible();
    await expect(page.getByText(/No es un pronóstico oficial/i).first()).toBeVisible();

    const token = await page.evaluate(() => window.localStorage.getItem('ninoalert_token'));
    const prediccionesRes = await page.request.get(
      'http://localhost:4000/api/riesgo/predicciones',
      { headers: { Authorization: `Bearer ${token}` } }
    );
    expect(prediccionesRes.ok()).toBeTruthy();
    const { predicciones } = (await prediccionesRes.json()) as {
      predicciones: Array<{
        zona_id: string;
        confianza: string;
        proyeccion: unknown[];
        serie: unknown[];
        explicacion: string;
      }>;
    };
    expect(Array.isArray(predicciones)).toBeTruthy();
    expect(predicciones.length).toBeGreaterThan(0);
    expect(['ALTA', 'MEDIA', 'BAJA']).toContain(predicciones[0].confianza);
    expect(predicciones[0].proyeccion).toHaveLength(3);
    expect(predicciones[0].serie.length).toBeGreaterThan(0);
    expect(predicciones[0].explicacion.length).toBeGreaterThan(10);

    await captura(page, '02-dashboard');
  });

  test('3. Ejecutar el simulador IoT y actualizar métricas', async ({ page }) => {
    await iniciarSesion(page);
    await page.getByRole('button', { name: /Simular lectura IoT/i }).click();
    await expect(page.getByText(/Ciclo simulado:/)).toBeVisible({ timeout: 30_000 });
    await captura(page, '03-simulador', false);
  });

  test('4. Monitoreo: sensores, gráfico y mediciones', async ({ page }) => {
    await iniciarSesion(page);
    await irA(page, 'Monitoreo');
    await expect(page.getByRole('heading', { name: 'Monitoreo ambiental' })).toBeVisible();
    await expect(page.getByText('Registro de mediciones')).toBeVisible();
    await expect(page.getByText('Fecha y hora').first()).toBeVisible();
    await expect(page.getByText('Sensores').first()).toBeVisible();
    await expect(page.locator('.recharts-responsive-container').first()).toBeVisible();
    await captura(page, '04-monitoreo');

    await page.getByRole('button', { name: 'Medición manual' }).click();
    await expect(page.getByRole('heading', { name: 'Registrar medición manual' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar' }).click();
  });

  test('5. Mapa interactivo con zonas, sensores y capas', async ({ page }) => {
    await iniciarSesion(page);
    await irA(page, 'Mapa interactivo');
    await expect(page.getByRole('heading', { name: 'Mapa interactivo' })).toBeVisible();
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Capas del mapa')).toBeVisible();
    await expect(page.getByText('Puntos de atención', { exact: true })).toBeVisible();
    await expect(page.locator('.leaflet-interactive').first()).toBeVisible({ timeout: 20_000 });

    // Tarjeta de proyección sincronizada con la zona activa.
    await expect(page.getByText('Proyección', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/tendencia de las últimas 6 h/i).first()).toBeVisible();
    await expect(page.getByText(/No es un pronóstico oficial/i).first()).toBeVisible();

    await captura(page, '05-mapa', false);
  });

  test('6. Centro de alertas y detalle del motor de riesgo', async ({ page }) => {
    await iniciarSesion(page);
    await irA(page, 'Alertas');
    await expect(page.getByRole('heading', { name: 'Centro de alertas' })).toBeVisible();
    await expect(page.getByText('Título').first()).toBeVisible();
    const filas = page.locator('tbody tr');
    await expect(filas.first()).toBeVisible();
    await page.getByRole('button', { name: 'Ver' }).first().click();
    await expect(page.getByText('Recomendación preventiva')).toBeVisible();
    await captura(page, '06-alerta-detalle', false);
    await page.getByRole('button', { name: 'Cerrar' }).click();

    // Regresión: Reconocer y Resolver deben cambiar el estado de la alerta.
    const token = await page.evaluate(() => window.localStorage.getItem('ninoalert_token'));
    const respuesta = await page.request.get('http://localhost:4000/api/alertas?limite=200', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const { alertas } = (await respuesta.json()) as {
      alertas: Array<{ id: string; titulo: string; estado: string }>;
    };
    const activa = alertas.find((a) => a.estado === 'ACTIVA');
    expect(activa).toBeTruthy();
    const fila = page.locator('tbody tr').filter({ hasText: activa!.titulo }).first();
    await fila.getByRole('button', { name: 'Reconocer' }).click();
    await expect(fila).toContainText('RECONOCIDA');
    await fila.getByRole('button', { name: 'Resolver' }).click();
    await expect(fila).toContainText('RESUELTA');
    await page.request.patch(`http://localhost:4000/api/alertas/${activa!.id}/estado`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { estado: 'ACTIVA' },
    });

    await captura(page, '07-alertas');
  });

  test('7. Reporte ciudadano creado y validado', async ({ page }) => {
    await iniciarSesion(page);
    await irA(page, 'Reportes ciudadanos');
    await expect(page.getByRole('heading', { name: 'Reportes ciudadanos' })).toBeVisible();

    const descripcion = `Prueba automatizada de reporte ${Date.now()}: acumulación de agua en la vía de demostración.`;
    await page.getByRole('button', { name: 'Nuevo reporte' }).click();
    await expect(page.getByRole('heading', { name: 'Nuevo reporte ciudadano' })).toBeVisible();
    await page.getByLabel('Descripción del evento').fill(descripcion);
    await page.getByRole('button', { name: 'Enviar reporte' }).click();
    await expect(page.getByText(/Reporte enviado/)).toBeVisible({ timeout: 20_000 });

    const tarjeta = page.locator('.MuiCard-root', { hasText: descripcion });
    await expect(tarjeta).toBeVisible();
    await tarjeta.getByRole('button', { name: 'Validar' }).click();
    await expect(page.getByText('Reporte validado.')).toBeVisible({ timeout: 20_000 });
    await captura(page, '08-reportes');
  });

  test('8. Asistente NiñoAlert AI responde con datos del sistema', async ({ page }) => {
    await iniciarSesion(page);
    await irA(page, 'NiñoAlert AI');
    await expect(page.getByRole('heading', { name: 'NiñoAlert AI' })).toBeVisible();
    await expect(page.getByText(/Soy NiñoAlert AI/i)).toBeVisible();

    // Asegura una conversación nueva para que se muestren las sugerencias.
    await page.getByRole('button', { name: 'Nueva conversación' }).click();
    await page.getByRole('button', { name: '¿Cuál es la zona con mayor riesgo ahora?' }).click();
    await expect(
      page.getByText(/Riesgo (NARANJA|AMARILLO|ROJO|VERDE)|Resumen de riesgo por zona|zona con mayor/i).last()
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/No emito órdenes de evacuación|no ordena evacuaciones/i).first()).toBeVisible();
    await captura(page, '09-chat');
  });

  test('9. Panel de administración completo', async ({ page }) => {
    await iniciarSesion(page);
    await irA(page, 'Administración');
    await expect(page.getByRole('heading', { name: 'Administración' })).toBeVisible();
    await expect(page.getByText('Distribución del sistema')).toBeVisible();
    await captura(page, '10-admin');

    await page.getByRole('tab', { name: 'Usuarios' }).click();
    await expect(page.getByText('admin@ninoalert.ec')).toBeVisible();
    await expect(page.getByText('operador@ninoalert.ec')).toBeVisible();
    await captura(page, '11-admin-usuarios', false);

    await page.getByRole('tab', { name: 'Auditoría' }).click();
    await expect(page.getByText('Registro de auditoría')).toBeVisible();
    await expect(page.getByRole('cell', { name: 'APLICAR_SEED_DEMO' }).first()).toBeVisible();
    await captura(page, '12-admin-auditoria', false);

    await page.getByRole('tab', { name: 'Configuración' }).click();
    await expect(page.getByText('Configuración visible', { exact: true })).toBeVisible();
    await expect(page.getByText('demo_seed_aplicado')).toBeVisible();
  });

  test('10. Acceso ciudadano y vista móvil', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Inicia sesión' })).toBeVisible();
    await captura(page, '13-login-movil', false);

    await iniciarSesion(page, CIUDADANO, { ui: true });
    await expect(page.getByText('Nivel de riesgo general')).toBeVisible();
    await captura(page, '14-dashboard-movil', false);

    await page.locator('header button').first().click();
    await expect(page.getByText('OPERACIÓN')).toBeVisible();
    await page.getByText('Reportes ciudadanos', { exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Reportes ciudadanos' })).toBeVisible();
    await captura(page, '15-reportes-movil', false);
  });
});
