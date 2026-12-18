# Verification and rubric notes

Checked on 18 December 2026 against the project in this folder.

## Build and tests

- `dotnet build BaonWise.sln` succeeded (0 errors). NuGet reports known vulnerabilities in transitive packages pulled in by Web Push (`System.Security.Cryptography.Pkcs`) and the test SQLite native library. They do not fail the build.
- `dotnet test BaonWise.sln`: **19 passed, 0 failed, 0 skipped.**
- `dotnet ef database update` applied `20261218103523_NotificationDeliveryAndPush` to SQL Server LocalDB database `BaonWise`.

## HTTP check against a running site

The site was started on `http://localhost:5166` (port 5155 was already taken).

- `GET /Home/Login` returned 200 and the existing login card.
- Registering `ana.smoke@student.edu` returned success and signed the browser session in.
- `GET /` then showed `Hi, Ana`.
- `POST /Home/AddTransaction` saved an expense of 85.50 ("Campus lunch"). Reloading Transactions showed that row.
- Google sign-in button was absent because no Google client id is configured.
- An anonymous request to Transactions was redirected (the auth cookie is required).

SMS, Gmail delivery, Google's token exchange, and a real browser push were not sent. Those paths are implemented and stay idle until the credentials in the README are set. Skipped deliveries are stored as `Skipped`, not marked sent.

## Feature status

| Feature | Status |
|---|---|
| Registration, login, logout, remember me, hashed passwords, duplicate email, lockout | Completed. Register/login exercised over HTTP. Password rules and token reuse covered by NUnit. |
| Forgot password email | Implemented. Needs `Email:Username` and a Gmail app password. Not delivered in this check. |
| Google sign-in | Implemented. Hidden until Client ID and Client Secret are set. Redirect path: `/signin-google`. Not exercised against Google. |
| Weekly budget, income/expense CRUD, user isolation | Completed. CRUD and cross-user delete covered by NUnit. One expense saved through the running site into SQL Server. |
| Budget math, guaranteed savings, daily guidance, weekly/monthly/annual summaries | Completed on the server from the signed-in user's rows. Formula tests passed. Planned savings is not a bank deposit. |
| In-app alerts | Completed. Stored in `BudgetNotifications`, shown from server data, mark-read and delete post back to the server. A background worker scans users without waiting for the dashboard. |
| Daily reminders | Implemented in `DailyReminderWorker`. Default 08:00 Asia/Manila, two-hour window, one row per day. Not watched across a clock boundary in this check. |
| SMS | Implemented with Twilio. Without Account SID, token, and From number the row is stored as skipped. No SMS was sent. |
| Browser push | Implemented (service worker, VAPID, subscription table). Without VAPID keys the server reports that push is not configured. No push was delivered. |
| SQL Server, EF Core migrations, server-side database | Completed for LocalDB. Production uses `ConnectionStrings__DefaultConnection` so the database stays on the host you choose. Users do not install SQL Server. |

## Rubric map

**MVC, OOP, SOLID (target 13–15).** Controllers take HTTP only. Money rules sit in `FinanceGuidanceCalculator`, `GuaranteedSavingsCalculator`, `SpendingSummaryCalculator`, `SpendingAlertPlanner`, and `BudgetMonitor`. Services are registered by interface. Transactions use inheritance. Entities change through methods.

**Database and CRUD (target 18–20).** EF Core 10 and SQL Server. Migrations are in source and were applied. Users, transactions, notifications, and push subscriptions have keys, foreign keys, checks, and unique indexes. Queries are async and filtered by user id.

**Functionality (target 13–15).** The flows above work against the existing screens. External delivery is present but cannot be called "sent" until credentials exist.

**NUnit (target 9–10).** `BaonWise.Tests` covers savings, period totals, guidance, alerts, phone formatting, reminder window, transaction create/update/delete, cross-user delete, duplicate registration, weak passwords, and one-time reset tokens.

**GitHub and UI (target 9–10).** `.gitignore` excludes build output and local database files. README lists setup, migrations, and secrets. The existing layout, type, and colors were kept. Sample notification text is no longer injected into the bell.

**Documentation (30 points).** README plus this note cover the problem, the MVC/SDLC shape (requirements, design, build, test), how the features line up with the objectives, and what was actually verified. Credentials are not invented and untested delivery is not described as working.
