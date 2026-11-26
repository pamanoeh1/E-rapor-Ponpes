import JSZip from 'jszip';
import type { ClassRecord, SchoolSettings, TataTertibContent } from '../types/rapor';

function sqlEscape(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  return `'${String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '')}'`;
}

export function generateMysqlDump(
  settings: SchoolSettings,
  tataTertib: TataTertibContent,
  classes: ClassRecord[]
): string {
  const lines: string[] = [
    '-- ====================================================================',
    '-- Database Export: E-Rapor Pondok Pesantren & Panti Yatama Nurul Muhibbin',
    '-- Target: MySQL / MariaDB (InfinityFree / phpMyAdmin)',
    '-- ====================================================================',
    '',
    'SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";',
    'SET time_zone = "+08:00";',
    '',
    'CREATE TABLE IF NOT EXISTS `settings` (',
    '  `id` INT PRIMARY KEY DEFAULT 1,',
    '  `school_name` VARCHAR(255) NOT NULL,',
    '  `academic_year` VARCHAR(100) NOT NULL,',
    '  `headmaster_name` VARCHAR(255) NOT NULL,',
    '  `headmaster_title` VARCHAR(150) NOT NULL,',
    '  `location` VARCHAR(150) NOT NULL,',
    '  `admin_pin_hash` VARCHAR(255) DEFAULT NULL,',
    '  `tata_tertib_json` LONGTEXT NOT NULL',
    ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;',
    '',
    'CREATE TABLE IF NOT EXISTS `classes` (',
    '  `id` VARCHAR(64) PRIMARY KEY,',
    '  `name` VARCHAR(100) NOT NULL,',
    '  `tingkat` VARCHAR(50) NOT NULL,',
    '  `academic_year` VARCHAR(100) NOT NULL,',
    '  `wali_kelas` VARCHAR(255) NOT NULL,',
    '  `pin_hash` VARCHAR(255) DEFAULT NULL',
    ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;',
    '',
    'CREATE TABLE IF NOT EXISTS `subjects` (',
    '  `id` VARCHAR(64) PRIMARY KEY,',
    '  `class_id` VARCHAR(64) NOT NULL,',
    '  `name` VARCHAR(150) NOT NULL,',
    '  `sort_order` INT NOT NULL DEFAULT 1,',
    '  `baca_percent` DECIMAL(5,2) NOT NULL DEFAULT 50.00,',
    '  `tulis_percent` DECIMAL(5,2) NOT NULL DEFAULT 50.00,',
    '  `absensi_percent` DECIMAL(5,2) NOT NULL DEFAULT 0.00,',
    '  `component_weights_json` TEXT NOT NULL,',
    '  FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE CASCADE',
    ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;',
    '',
    'CREATE TABLE IF NOT EXISTS `students` (',
    '  `id` VARCHAR(64) PRIMARY KEY,',
    '  `class_id` VARCHAR(64) NOT NULL,',
    '  `no_induk` VARCHAR(64) NOT NULL,',
    '  `nama_lengkap` VARCHAR(255) NOT NULL,',
    '  `status_aktif` VARCHAR(20) NOT NULL DEFAULT "aktif",',
    '  `jenis_kelamin` VARCHAR(50) DEFAULT "Laki-laki",',
    '  `tempat_lahir` VARCHAR(120) DEFAULT "",',
    '  `tanggal_lahir` VARCHAR(120) DEFAULT "",',
    '  `agama` VARCHAR(50) DEFAULT "Islam",',
    '  `anak_ke` VARCHAR(30) DEFAULT "",',
    '  `status_keluarga` VARCHAR(100) DEFAULT "",',
    '  `alamat_santri` TEXT,',
    '  `diterima_kelas` VARCHAR(50) DEFAULT "",',
    '  `diterima_tanggal` VARCHAR(100) DEFAULT "",',
    '  `sekolah_asal_nama` VARCHAR(200) DEFAULT "",',
    '  `sekolah_asal_alamat` TEXT,',
    '  `no_sttb` VARCHAR(120) DEFAULT "",',
    '  `nama_ayah` VARCHAR(200) DEFAULT "",',
    '  `nama_ibu` VARCHAR(200) DEFAULT "",',
    '  `alamat_ortu` TEXT,',
    '  `pekerjaan_ortu` VARCHAR(150) DEFAULT "",',
    '  `nama_wali` VARCHAR(200) DEFAULT "",',
    '  `alamat_wali` TEXT,',
    '  `pekerjaan_wali` VARCHAR(150) DEFAULT "",',
    '  FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE CASCADE',
    ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;',
    '',
    'CREATE TABLE IF NOT EXISTS `grades` (',
    '  `student_id` VARCHAR(64) NOT NULL,',
    '  `subject_id` VARCHAR(64) NOT NULL,',
    '  `semester` TINYINT NOT NULL,',
    '  `baca_angka` DECIMAL(6,2) DEFAULT NULL,',
    '  `baca_huruf` VARCHAR(255) DEFAULT "",',
    '  `tulis_angka` DECIMAL(6,2) DEFAULT NULL,',
    '  `tulis_huruf` VARCHAR(255) DEFAULT "",',
    '  `tugas` DECIMAL(6,2) DEFAULT NULL,',
    '  `ulangan` DECIMAL(6,2) DEFAULT NULL,',
    '  `ujian` DECIMAL(6,2) DEFAULT NULL,',
    '  PRIMARY KEY (`student_id`, `subject_id`, `semester`),',
    '  FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE,',
    '  FOREIGN KEY (`subject_id`) REFERENCES `subjects`(`id`) ON DELETE CASCADE',
    ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;',
    '',
    'CREATE TABLE IF NOT EXISTS `semester_extras` (',
    '  `student_id` VARCHAR(64) NOT NULL,',
    '  `semester` TINYINT NOT NULL,',
    '  `sakit` INT NOT NULL DEFAULT 0,',
    '  `izin` INT NOT NULL DEFAULT 0,',
    '  `tanpa_keterangan` INT NOT NULL DEFAULT 0,',
    '  `akhlaq` VARCHAR(20) DEFAULT "",',
    '  `catatan_wali_kelas` TEXT,',
    '  `kenaikan_status` VARCHAR(20) DEFAULT "",',
    '  `kenaikan_kelas` VARCHAR(50) DEFAULT "",',
    '  PRIMARY KEY (`student_id`, `semester`),',
    '  FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE',
    ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;',
    '',
    'CREATE TABLE IF NOT EXISTS `daily_attendance` (',
    '  `class_id` VARCHAR(64) NOT NULL,',
    '  `semester` TINYINT NOT NULL,',
    '  `att_date` DATE NOT NULL,',
    '  `absent_statuses_json` LONGTEXT NOT NULL,',
    '  PRIMARY KEY (`class_id`, `semester`, `att_date`),',
    '  FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE CASCADE',
    ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;',
    '',
    `REPLACE INTO \`settings\` (\`id\`, \`school_name\`, \`academic_year\`, \`headmaster_name\`, \`headmaster_title\`, \`location\`, \`tata_tertib_json\`) VALUES (1, ${sqlEscape(settings.schoolName)}, ${sqlEscape(settings.academicYear)}, ${sqlEscape(settings.headmasterName)}, ${sqlEscape(settings.headmasterTitle)}, ${sqlEscape(settings.location)}, ${sqlEscape(JSON.stringify(tataTertib))});`,
    '',
  ];

  for (const cls of classes) {
    lines.push(
      `REPLACE INTO \`classes\` (\`id\`, \`name\`, \`tingkat\`, \`academic_year\`, \`wali_kelas\`) VALUES (${sqlEscape(cls.id)}, ${sqlEscape(cls.name)}, ${sqlEscape(cls.tingkat)}, ${sqlEscape(cls.academicYear)}, ${sqlEscape(cls.waliKelas)});`
    );
    for (const sub of cls.subjects) {
      lines.push(
        `REPLACE INTO \`subjects\` (\`id\`, \`class_id\`, \`name\`, \`sort_order\`, \`baca_percent\`, \`tulis_percent\`, \`absensi_percent\`, \`component_weights_json\`) VALUES (${sqlEscape(sub.id)}, ${sqlEscape(cls.id)}, ${sqlEscape(sub.name)}, ${sub.order}, ${sub.bacaPercent}, ${sub.tulisPercent}, ${sub.absensiPercent ?? 0}, ${sqlEscape(JSON.stringify(sub.componentWeights))});`
      );
    }
    for (const st of cls.students) {
      lines.push(
        `REPLACE INTO \`students\` (\`id\`, \`class_id\`, \`no_induk\`, \`nama_lengkap\`, \`status_aktif\`, \`jenis_kelamin\`, \`tempat_lahir\`, \`tanggal_lahir\`, \`agama\`, \`anak_ke\`, \`status_keluarga\`, \`alamat_santri\`, \`diterima_kelas\`, \`diterima_tanggal\`, \`sekolah_asal_nama\`, \`sekolah_asal_alamat\`, \`no_sttb\`, \`nama_ayah\`, \`nama_ibu\`, \`alamat_ortu\`, \`pekerjaan_ortu\`, \`nama_wali\`, \`alamat_wali\`, \`pekerjaan_wali\`) VALUES (${sqlEscape(st.id)}, ${sqlEscape(cls.id)}, ${sqlEscape(st.noInduk)}, ${sqlEscape(st.namaLengkap)}, ${sqlEscape(st.statusAktif || 'aktif')}, ${sqlEscape(st.jenisKelamin)}, ${sqlEscape(st.tempatLahir)}, ${sqlEscape(st.tanggalLahir)}, ${sqlEscape(st.agama)}, ${sqlEscape(st.anakKe)}, ${sqlEscape(st.statusKeluarga)}, ${sqlEscape(st.alamatSantri)}, ${sqlEscape(st.diterimaKelas)}, ${sqlEscape(st.diterimaTanggal)}, ${sqlEscape(st.sekolahAsalNama)}, ${sqlEscape(st.sekolahAsalAlamat)}, ${sqlEscape(st.noSttb)}, ${sqlEscape(st.namaAyah)}, ${sqlEscape(st.namaIbu)}, ${sqlEscape(st.alamatOrtu)}, ${sqlEscape(st.pekerjaanOrtu)}, ${sqlEscape(st.namaWali)}, ${sqlEscape(st.alamatWali)}, ${sqlEscape(st.pekerjaanWali)});`
      );
    }
    for (const g of cls.grades) {
      lines.push(
        `REPLACE INTO \`grades\` (\`student_id\`, \`subject_id\`, \`semester\`, \`baca_angka\`, \`baca_huruf\`, \`tulis_angka\`, \`tulis_huruf\`, \`tugas\`, \`ulangan\`, \`ujian\`) VALUES (${sqlEscape(g.studentId)}, ${sqlEscape(g.subjectId)}, ${g.semester}, ${sqlEscape(g.bacaAngka)}, ${sqlEscape(g.bacaHuruf)}, ${sqlEscape(g.tulisAngka)}, ${sqlEscape(g.tulisHuruf)}, ${sqlEscape(g.tugas)}, ${sqlEscape(g.ulangan)}, ${sqlEscape(g.ujian)});`
      );
    }
    for (const ex of cls.extras) {
      lines.push(
        `REPLACE INTO \`semester_extras\` (\`student_id\`, \`semester\`, \`sakit\`, \`izin\`, \`tanpa_keterangan\`, \`akhlaq\`, \`catatan_wali_kelas\`, \`kenaikan_status\`, \`kenaikan_kelas\`) VALUES (${sqlEscape(ex.studentId)}, ${ex.semester}, ${ex.sakit}, ${ex.izin}, ${ex.tanpaKeterangan}, ${sqlEscape(ex.akhlaq)}, ${sqlEscape(ex.catatanWaliKelas)}, ${sqlEscape(ex.kenaikanStatus)}, ${sqlEscape(ex.kenaikanKelas)});`
      );
    }
    for (const att of cls.dailyAttendance || []) {
      lines.push(
        `REPLACE INTO \`daily_attendance\` (\`class_id\`, \`semester\`, \`att_date\`, \`absent_statuses_json\`) VALUES (${sqlEscape(cls.id)}, ${att.semester}, ${sqlEscape(att.date)}, ${sqlEscape(JSON.stringify(att.absentStatuses || {}))});`
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

export async function downloadInfinityFreePhpPackage(
  settings: SchoolSettings,
  tataTertib: TataTertibContent,
  classes: ClassRecord[]
): Promise<void> {
  const zip = new JSZip();

  zip.file('schema.sql', generateMysqlDump(settings, tataTertib, classes));

  zip.file(
    'config.php',
    `<?php
// Konfigurasi Database MySQL InfinityFree
// Sesuaikan host, dbname, username, dan password dari Control Panel InfinityFree Anda.

define('DB_HOST', getenv('DB_HOST') ?: 'sqlXXX.infinityfree.com');
define('DB_NAME', getenv('DB_NAME') ?: 'if0_XXXXXXXX_rapor');
define('DB_USER', getenv('DB_USER') ?: 'if0_XXXXXXXX');
define('DB_PASS', getenv('DB_PASS') ?: 'MASUKKAN_PASSWORD_DB');
define('SESSION_SECRET', getenv('SESSION_SECRET') ?: hash('sha256', __FILE__ . DB_PASS));

function getDB(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4';
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    }
    return $pdo;
}
`
  );

  zip.file(
    'api.php',
    `<?php
require_once __DIR__ . '/config.php';
header('Content-Type: application/json; charset=utf-8');

$pdo = getDB();
$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$input = json_decode(file_get_contents('php://input'), true) ?? [];

function respond($data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function createToken(array $payload): string {
    $payload['exp'] = time() + 86400;
    $b64 = rtrim(strtr(base64_encode(json_encode($payload)), '+/', '-_'), '=');
    $sig = hash_hmac('sha256', $b64, SESSION_SECRET);
    return $b64 . '.' . $sig;
}

function getAuth(): ?array {
    $hdr = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (!preg_match('/^Bearer\\s+(.+)$/i', $hdr, $m)) return null;
    $parts = explode('.', $m[1]);
    if (count($parts) !== 2) return null;
    [$b64, $sig] = $parts;
    if (!hash_equals(hash_hmac('sha256', $b64, SESSION_SECRET), $sig)) return null;
    $data = json_decode(base64_decode(strtr($b64, '-_', '+/')), true);
    if (!$data || ($data['exp'] ?? 0) < time()) return null;
    return $data;
}

if ($action === 'portal') {
    $st = $pdo->query('SELECT school_name, academic_year, headmaster_name, headmaster_title, location, admin_pin_hash FROM settings WHERE id = 1')->fetch();
    $cls = $pdo->query('SELECT c.id, c.name, c.tingkat, c.academic_year, c.wali_kelas, (c.pin_hash IS NOT NULL) AS pin_configured, (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count FROM classes c ORDER BY c.name ASC')->fetchAll();
    respond([
        'settings' => [
            'schoolName' => $st['school_name'],
            'academicYear' => $st['academic_year'],
            'headmasterName' => $st['headmaster_name'],
            'headmasterTitle' => $st['headmaster_title'],
            'location' => $st['location'],
        ],
        'adminNeedsSetup' => empty($st['admin_pin_hash']),
        'classes' => array_map(fn($r) => [
            'id' => $r['id'],
            'name' => $r['name'],
            'tingkat' => $r['tingkat'],
            'academicYear' => $r['academic_year'],
            'waliKelas' => $r['wali_kelas'],
            'studentCount' => (int)$r['student_count'],
            'pinConfigured' => (bool)$r['pin_configured'],
        ], $cls),
    ]);
}

if ($action === 'admin_setup' && $method === 'POST') {
    $pin = trim($input['pin'] ?? '');
    if (strlen($pin) < 4) respond(['error' => 'PIN minimal 4 karakter'], 400);
    $st = $pdo->query('SELECT admin_pin_hash FROM settings WHERE id = 1')->fetch();
    if (!empty($st['admin_pin_hash'])) respond(['error' => 'Admin sudah dikonfigurasi'], 403);
    $hash = password_hash($pin, PASSWORD_DEFAULT);
    $pdo->prepare('UPDATE settings SET admin_pin_hash = ? WHERE id = 1')->execute([$hash]);
    respond(['token' => createToken(['role' => 'admin']), 'role' => 'admin']);
}

if ($action === 'admin_login' && $method === 'POST') {
    $pin = trim($input['pin'] ?? '');
    $st = $pdo->query('SELECT admin_pin_hash FROM settings WHERE id = 1')->fetch();
    if (empty($st['admin_pin_hash']) || !password_verify($pin, $st['admin_pin_hash'])) {
        respond(['error' => 'Kode akses Admin salah'], 401);
    }
    respond(['token' => createToken(['role' => 'admin']), 'role' => 'admin']);
}

if ($action === 'class_login' && $method === 'POST') {
    $classId = $input['classId'] ?? '';
    $pin = trim($input['pin'] ?? '');
    $stmt = $pdo->prepare('SELECT id, pin_hash FROM classes WHERE id = ?');
    $stmt->execute([$classId]);
    $cls = $stmt->fetch();
    if (!$cls) respond(['error' => 'Kelas tidak ditemukan'], 404);
    if (empty($cls['pin_hash'])) {
        if (strlen($pin) < 4) respond(['error' => 'PIN minimal 4 karakter'], 400);
        $pdo->prepare('UPDATE classes SET pin_hash = ? WHERE id = ?')->execute([password_hash($pin, PASSWORD_DEFAULT), $classId]);
    } elseif (!password_verify($pin, $cls['pin_hash'])) {
        respond(['error' => 'Kode akses kelas salah'], 401);
    }
    respond(['token' => createToken(['role' => 'wali_kelas', 'classId' => $classId]), 'role' => 'wali_kelas', 'classId' => $classId]);
}

if ($action === 'workspace') {
    $auth = getAuth();
    $classId = $_GET['classId'] ?? '';
    if (!$auth || ($auth['role'] !== 'admin' && ($auth['classId'] ?? '') !== $classId)) {
        respond(['error' => 'Unauthorized'], 401);
    }
    $st = $pdo->query('SELECT * FROM settings WHERE id = 1')->fetch();
    $stmt = $pdo->prepare('SELECT * FROM classes WHERE id = ?');
    $stmt->execute([$classId]);
    $cls = $stmt->fetch();
    $subs = $pdo->prepare('SELECT * FROM subjects WHERE class_id = ? ORDER BY sort_order ASC');
    $subs->execute([$classId]);
    $studs = $pdo->prepare('SELECT * FROM students WHERE class_id = ? ORDER BY no_induk ASC, nama_lengkap ASC');
    $studs->execute([$classId]);
    $gr = $pdo->prepare('SELECT g.* FROM grades g INNER JOIN students s ON s.id = g.student_id WHERE s.class_id = ?');
    $gr->execute([$classId]);
    $ex = $pdo->prepare('SELECT e.* FROM semester_extras e INNER JOIN students s ON s.id = e.student_id WHERE s.class_id = ?');
    $ex->execute([$classId]);
    respond([
        'classInfo' => $cls,
        'settings' => $st,
        'tataTertib' => json_decode($st['tata_tertib_json'], true),
        'subjects' => $subs->fetchAll(),
        'students' => $studs->fetchAll(),
        'grades' => $gr->fetchAll(),
        'extras' => $ex->fetchAll(),
    ]);
}

respond(['error' => 'Endpoint tidak dikenali'], 404);
`
  );

  zip.file(
    'index.php',
    `<?php require_once __DIR__ . '/config.php'; ?>
<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>E-Rapor Pondok Pesantren &amp; Panti Yatama Nurul Muhibbin</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js"></script>
  <style>
    @page { size: 215mm 330mm; margin: 12mm; }
    .f4-sheet { width: 215mm; min-height: 330mm; padding: 12mm; margin: 0 auto 24px; background: #fff; font-family: "Times New Roman", serif; font-size: 11pt; }
    @media print {
      .no-print { display: none !important; }
      .f4-sheet { width: 100%; padding: 0; margin: 0; page-break-after: always; }
      .f4-sheet:last-child { page-break-after: auto; }
    }
  </style>
</head>
<body class="bg-slate-50 text-slate-900">
  <div id="app" class="max-w-5xl mx-auto p-6">
    <div class="bg-white border border-slate-200 rounded-xl p-8 text-center">
      <h1 class="text-2xl font-bold text-emerald-900">Pondok Pesantren &amp; Panti Yatama Nurul Muhibbin</h1>
      <p class="text-sm text-slate-600 mt-1">Portal Sinkronisasi E-Rapor PHP Native + MySQL</p>
      <div id="portal-list" class="mt-6 grid gap-3 max-w-md mx-auto"></div>
    </div>
  </div>
  <script>
    fetch('api.php?action=portal').then(r => r.json()).then(data => {
      const box = document.getElementById('portal-list');
      data.classes.forEach(c => {
        const btn = document.createElement('button');
        btn.className = 'w-full text-left px-4 py-3 rounded-lg border border-slate-200 hover:border-emerald-700 bg-white font-medium flex justify-between items-center';
        btn.innerHTML = '<span>' + c.name + ' — ' + c.waliKelas + '</span><span class="text-xs text-slate-500">' + c.studentCount + ' Santri</span>';
        btn.onclick = () => {
          const pin = prompt('Masukkan Kode Akses Kelas ' + c.name + ':');
          if (!pin) return;
          fetch('api.php?action=class_login', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({classId: c.id, pin})
          }).then(r => r.json()).then(res => {
            if (res.error) alert(res.error);
            else alert('Login berhasil! Gunakan api.php?action=workspace&classId=' + c.id);
          });
        };
        box.appendChild(btn);
      });
    });
  </script>
</body>
</html>
`
  );

  zip.file(
    'README.txt',
    `PANDUAN INSTALASI DI INFINITYFREE (PHP NATIVE + MYSQL)
======================================================
1. Buat database MySQL di panel InfinityFree.
2. Buka phpMyAdmin, lalu Import file "schema.sql" (sudah berisi seluruh struktur tabel & data santri/nilai terbaru).
3. Edit "config.php" dan isi DB_HOST, DB_NAME, DB_USER, dan DB_PASS sesuai detail MySQL InfinityFree Anda.
4. Upload semua file (config.php, api.php, index.php) ke folder htdocs/ di File Manager InfinityFree.
5. Buka domain Anda. Semua perubahan data akan tersinkronisasi ke database MySQL antar perangkat.
`
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'ERapor_Nurul_Muhibbin_InfinityFree_PHP_MySQL.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
