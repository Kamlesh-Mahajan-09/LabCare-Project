// ============================================================
// LabCare - Agent download controller (Cross-platform ZIP)
// ============================================================
const fs = require('fs');
const os = require('os');
const path = require('path');
const AdmZip = require('adm-zip');
const audit = require('../services/audit.service');
const config = require('../config/config');

const UPLOADS_DIR = path.resolve(__dirname, '..', 'uploads');
const AGENT_FILE = 'LabCareAgent.exe';
const AGENT_PATH = path.join(UPLOADS_DIR, AGENT_FILE);
const ZIP_FILE = 'LabCareClient.zip';

function getAgentSize() {
  try {
    const stat = fs.statSync(AGENT_PATH);
    return stat.isFile() ? stat.size : null;
  } catch (e) {
    return null;
  }
}

function getServerLanUrl(req) {
  const hostHeader = req.get('host');
  if (hostHeader && !hostHeader.startsWith('localhost') && !hostHeader.startsWith('127.0.0.1')) {
    const proto = req.headers['x-forwarded-proto'] || req.protocol;
    return `${proto}://${hostHeader}`;
  }

  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return `http://${iface.address}:${config.port}`;
      }
    }
  }
  return `http://127.0.0.1:${config.port}`;
}

// GET /api/agent-download
function download(req, res) {
  if (getAgentSize() === null) {
    return res.status(404).json({
      ok: false,
      error: 'LabCareAgent.exe is not on the server yet. Copy it into backend/uploads/ and try again.'
    });
  }

  try {
    const zip = new AdmZip();
    const folderName = 'LabCareClient/';

    // 1. Add compiled Windows agent executable
    zip.addLocalFile(AGENT_PATH, folderName);

    // 2. Add config.json with detected server URL
    const serverUrl = getServerLanUrl(req);
    const defaultConfig = {
      pcId: 'LAB-PC-01',
      serverUrl: serverUrl,
      primaryServerUrl: serverUrl,
      backupServerUrl: '',
      agentToken: 'PASTE_YOUR_AGENT_TOKEN_HERE',
      requestTimeoutMs: 8000,
      logFile: 'logs/agent.log',
      stateDir: 'state'
    };
    zip.addFile(folderName + 'config.json', Buffer.from(JSON.stringify(defaultConfig, null, 2), 'utf8'));

    // 3. Add run-silent.vbs for hidden background execution
    const vbsContent = [
      'Set fso = CreateObject("Scripting.FileSystemObject")',
      'Set shell = CreateObject("WScript.Shell")',
      'currentDir = fso.GetParentFolderName(WScript.ScriptFullName)',
      'shell.CurrentDirectory = currentDir',
      'shell.Run """" & currentDir & "\\LabCareAgent.exe"" --force", 0, False'
    ].join('\r\n');
    zip.addFile(folderName + 'run-silent.vbs', Buffer.from(vbsContent, 'utf8'));

    // 4. Add install-background-agent.bat for 1-click startup setup
    const batContent = [
      '@echo off',
      'title LabCare Silent Background Agent Installer',
      '',
      'net session >nul 2>&1',
      'if %errorlevel% neq 0 (',
      '    echo Please right-click this file and select "Run as administrator".',
      '    pause',
      '    exit /b 1',
      ')',
      '',
      'set "TARGET_DIR=C:\\LabCareClient"',
      'echo Installing LabCare Agent to %TARGET_DIR% ...',
      '',
      'if not exist "%TARGET_DIR%" mkdir "%TARGET_DIR%"',
      'copy /y "%~dp0LabCareAgent.exe" "%TARGET_DIR%\\" >nul',
      'copy /y "%~dp0config.json" "%TARGET_DIR%\\" >nul',
      'copy /y "%~dp0run-silent.vbs" "%TARGET_DIR%\\" >nul',
      '',
      'schtasks /create /tn "LabCareBackgroundAgent" /tr "wscript.exe \\"%TARGET_DIR%\\run-silent.vbs\\"" /sc onlogon /rl highest /f >nul',
      '',
      'echo Running initial background scan ...',
      'wscript.exe "%TARGET_DIR%\\run-silent.vbs"',
      '',
      'echo.',
      'echo Setup complete! LabCare Agent will now run silently in the background every time this PC starts.',
      'pause'
    ].join('\r\n');
    zip.addFile(folderName + 'install-background-agent.bat', Buffer.from(batContent, 'utf8'));

    const zipBuffer = zip.toBuffer();

    audit.log({
      userId: req.user.id,
      username: req.user.username,
      action: 'AGENT_DOWNLOAD',
      result: 'SUCCESS'
    });

    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${ZIP_FILE}"`,
      'Content-Length': zipBuffer.length
    });
    res.send(zipBuffer);
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({ ok: false, error: 'Failed to create zip package: ' + err.message });
    }
  }
}

// GET /api/agent-download/check
function check(req, res) {
  const size = getAgentSize();
  res.json({ ok: true, available: size !== null, fileName: ZIP_FILE, sizeBytes: size });
}

module.exports = { download, check, AGENT_PATH };
