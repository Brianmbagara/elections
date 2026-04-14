$ErrorActionPreference = "Stop"

Write-Host "Starting locally without Docker..." -ForegroundColor Green

# 1. Start Backend API
Write-Host "Starting FastAPI Backend..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd backend; .\.venv\Scripts\activate; uvicorn app.main:app --reload --host 0.0.0.0 --port 8000"

# 2. Define Frontend Apps
$apps = @(
    "registration-officer",
    "iebc-admin",
    "audit-observer",
    "candidate-registration",
    "voting-booth",
    "audit-dispute",
    "presiding-officer"
)

# 3. Start Frontend Apps
foreach ($app in $apps) {
    if (Test-Path "frontend\apps\$app") {
        Write-Host "Starting frontend: $app..."
        Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd `"frontend\apps\$app`"; npm install; npm run dev"
    }
}

Write-Host "All services have been issued start commands!" -ForegroundColor Cyan
Write-Host "Please check the individual popup windows for status."
