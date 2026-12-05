LabCare agent downloads folder
------------------------------
Place the compiled Windows agent here with this exact name:

    LabCareAgent.exe

The dashboard "Download Agent" button serves this file through
GET /api/agent-download (login required). This folder is NOT
served as static content, so the file can only be fetched through
that protected route.

scripts\build-agent.bat copies a fresh build here automatically.
