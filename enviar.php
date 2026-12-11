<?php
/**
 * enviar.php — recibe el formulario de contacto de pavinghn.com y lo entrega
 * al buzon contacto@pavinghn.com por el MTA del propio hosting.
 *
 * No usa SMTP autenticado a propósito: el correo sale de la IP del servidor
 * (65.181.111.31), que ya está cubierta por el SPF del dominio (+a +mx +ip4)
 * y firmada con DKIM por exim. Así no hay credenciales que guardar aqui.
 *
 * No depende de mbstring: si está, se usa; si no, se cae a las funciones
 * nativas. El hosting puede o no tenerla y el formulario no debe romperse.
 *
 * Responde JSON cuando el navegador lo pide y redirige al ancla #contacto
 * cuando no hay JavaScript, para que funcione en los dos casos.
 */

declare(strict_types=1);

const DESTINO  = 'contacto@pavinghn.com';
const BUZON    = 'contacto@pavinghn.com';
const MAX_HORA = 3;   // envíos por dirección IP en una hora

header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

$quiereJson = stripos((string) ($_SERVER['HTTP_ACCEPT'] ?? ''), 'application/json') !== false;
$esPost     = (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST');
$esDev      = (PHP_SAPI === 'cli-server');   // solo con `php -S`; en cPanel es litespeed/cgi

/* --- utilidades sin dependencias -------------------------------------- */

function largo(string $s): int
{
    return function_exists('mb_strlen') ? mb_strlen($s, 'UTF-8') : strlen($s);
}

function recortar(string $s, int $n): string
{
    return function_exists('mb_substr') ? mb_substr($s, 0, $n, 'UTF-8') : $s;
}

function codificarAsunto(string $s): string
{
    if (function_exists('mb_encode_mimeheader')) {
        return mb_encode_mimeheader($s, 'UTF-8', 'B');
    }
    return '=?UTF-8?B?' . base64_encode($s) . '?=';
}

function salir(bool $ok, string $mensaje, int $codigo, bool $json, bool $esPost): void
{
    if ($json) {
        http_response_code($codigo);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => $ok, 'mensaje' => $mensaje], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($esPost) {
        /* Sin JavaScript: se vuelve al formulario con el aviso en la URL. */
        $q = $ok ? 'enviado=1' : 'error=' . rawurlencode($mensaje);
        header('Location: /?' . $q . '#contacto', true, 303);
        exit;
    }

    /* Sin formulario que volver a mostrar, se responde el código que toca. */
    http_response_code($codigo);
    header('Content-Type: text/plain; charset=utf-8');
    echo $mensaje;
    exit;
}

/* --- método ------------------------------------------------------------ */

if (!$esPost) {
    salir(false, 'Este recurso solo acepta POST.', 405, $quiereJson, $esPost);
}

/* --- trampa para robots ------------------------------------------------ */

/* El campo `website` está oculto con CSS: una persona no lo ve ni lo rellena,
   un robot que completa todos los campos, sí. */
if (trim((string) ($_POST['website'] ?? '')) !== '') {
    salir(true, 'Gracias.', 200, $quiereJson, $esPost);
}

/* --- entrada ----------------------------------------------------------- */

$nombre  = trim((string) ($_POST['nombre'] ?? ''));
$correo  = trim((string) ($_POST['correo'] ?? ''));
$tipo    = trim((string) ($_POST['tipo'] ?? ''));
$mensaje = trim((string) ($_POST['mensaje'] ?? ''));

/* Un salto de línea en una cabecera permite inyectar destinatarios. */
foreach ([$nombre, $correo, $tipo] as $valor) {
    if (preg_match('/[\r\n]/', $valor)) {
        salir(false, 'Dato no válido.', 400, $quiereJson, $esPost);
    }
}

if ($nombre === '' || largo($nombre) > 80) {
    salir(false, 'Escriba su nombre.', 400, $quiereJson, $esPost);
}
if (!filter_var($correo, FILTER_VALIDATE_EMAIL) || largo($correo) > 120) {
    salir(false, 'Revise la dirección de correo.', 400, $quiereJson, $esPost);
}
if (largo($mensaje) < 10) {
    salir(false, 'Cuéntenos un poco más del proyecto.', 400, $quiereJson, $esPost);
}
$mensaje = recortar($mensaje, 4000);

$tiposValidos = ['Pavimentos', 'Modelación de tráfico', 'Geotecnia',
                 'Monitoreo estructural o geotécnico', 'Supervisión',
                 'Control de calidad', 'Otro'];
if ($tipo !== '' && !in_array($tipo, $tiposValidos, true)) {
    $tipo = 'Otro';
}

/* --- límite por IP ----------------------------------------------------- */

$ip  = (string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
$dir = rtrim(sys_get_temp_dir(), '/\\') . DIRECTORY_SEPARATOR . 'paving-form';
if (!is_dir($dir)) {
    @mkdir($dir, 0700, true);
}
$archivo = $dir . DIRECTORY_SEPARATOR . hash('sha256', $ip) . '.json';
$marcas  = [];
if (is_file($archivo)) {
    $previo = json_decode((string) @file_get_contents($archivo), true);
    if (is_array($previo)) {
        $marcas = $previo;
    }
}
$ahora  = time();
$marcas = array_values(array_filter($marcas, static fn($t) => is_int($t) && $ahora - $t < 3600));
if (count($marcas) >= MAX_HORA) {
    salir(false, 'Ya recibimos su consulta. Si necesita algo más, escríbanos a ' . DESTINO . '.', 429, $quiereJson, $esPost);
}
$marcas[] = $ahora;
@file_put_contents($archivo, json_encode($marcas), LOCK_EX);

/* --- el mensaje -------------------------------------------------------- */

$asuntoTexto = 'Consulta web · ' . ($tipo !== '' ? $tipo : 'general');

$cuerpo = "Nombre: {$nombre}\n"
        . "Correo: {$correo}\n"
        . 'Tipo:   ' . ($tipo !== '' ? $tipo : '—') . "\n"
        . 'Fecha:  ' . date('Y-m-d H:i:s') . "\n"
        . "IP:     {$ip}\n"
        . str_repeat('-', 58) . "\n\n"
        . $mensaje . "\n";

$cabeceras = [
    'From: PAVING · sitio web <' . BUZON . '>',
    'Reply-To: ' . $correo,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    'X-Mailer: PAVING-web',
];

$asunto = codificarAsunto($asuntoTexto);

if ($esDev) {
    /* Con `php -S` no hay MTA: se guarda el mensaje para poder inspeccionarlo. */
    $ok = @file_put_contents(
        __DIR__ . '/_dev_mail.log',
        "ASUNTO: {$asuntoTexto}\n" . implode("\n", $cabeceras) . "\n\n" . $cuerpo
            . str_repeat('=', 60) . "\n\n",
        FILE_APPEND
    ) !== false;
} else {
    $ok = @mail(DESTINO, $asunto, $cuerpo, implode("\r\n", $cabeceras), '-f' . BUZON);
}

if (!$ok) {
    error_log('[paving] fallo mail() para ' . $correo);
    salir(false, 'No pudimos enviar el mensaje. Escríbanos a ' . DESTINO . '.', 500, $quiereJson, $esPost);
}

salir(true, 'Recibido. Le respondemos a ' . $correo . '.', 200, $quiereJson, $esPost);
