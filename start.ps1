# Start THREATINTEL Backend and Frontend dev servers
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd V:\UM2.0; python -m uvicorn backend.main:app --host 127.0.0.1 --port 8010 --reload"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd V:\UM2.0\frontend; npm run dev"
Write-Host "THREATINTEL servers starting: Frontend http://localhost:5173 | Backend http://127.0.0.1:8010"
