# BaonWise

BaonWise is an ASP.NET Core MVC budgeting app for students and personal allowance tracking. Accounts, transactions, budgets, savings plans, and alerts are stored in a SQL Server database on the server. The browser never holds the database.

The pages, colors, and layout are the existing BaonWise design.

## What you need

- .NET 10 SDK
- SQL Server Express. In SSMS, connect to `localhost\SQLEXPRESS` and open the database `BaonWise`.
- For a shared or hosted database, set the connection string below. Users do not install SQL Server.

## Run

```bash
dotnet restore
dotnet build
dotnet ef database update --project BaonWise.csproj
dotnet run --project BaonWise.csproj
```

The site listens on `http://localhost:5155`. The app applies pending migrations when it starts.

## Tests

```bash
dotnet test BaonWise.sln
```

`BaonWise.Tests` is an NUnit project. Latest local run: **19 passed, 0 failed**.

## Database

Connection string key: `ConnectionStrings:DefaultConnection`.

Development default in `appsettings.json`:

```text
Server=localhost\SQLEXPRESS;Database=BaonWise;Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=true
```

Production or any other SQL Server instance (do not commit the real password):

```bash
set ConnectionStrings__DefaultConnection=Server=YOUR_SERVER;Database=BaonWise;User Id=YOUR_USER;Password=YOUR_PASSWORD;Encrypt=True;TrustServerCertificate=False;MultipleActiveResultSets=true
```

On PowerShell:

```powershell
$env:ConnectionStrings__DefaultConnection = "Server=YOUR_SERVER;Database=BaonWise;User Id=YOUR_USER;Password=YOUR_PASSWORD;Encrypt=True;TrustServerCertificate=True;MultipleActiveResultSets=true"
```

Migrations live in `Migrations/`. Add a new one with:

```bash
dotnet ef migrations add YourChange --project BaonWise.csproj
dotnet ef database update --project BaonWise.csproj
```

Tables: `Users`, `Transactions` (income and expense in one table), `BudgetNotifications`, `PushSubscriptions`.

## Secrets

Copy `appsettings.Example.json` to `appsettings.json` on your own computer and fill in the secret values there. `appsettings.json` stays off GitHub.

Leave these empty in git. Set them as environment variables or user secrets.

| Purpose | Configuration | Environment variable |
|---|---|---|
| SQL Server | `ConnectionStrings:DefaultConnection` | `ConnectionStrings__DefaultConnection` |
| Gmail SMTP for password reset | `Email:Username`, `Email:Password` | `Email__Username`, `Email__Password` |
| Google sign-in | `Authentication:Google:ClientId`, `Authentication:Google:ClientSecret` | `Authentication__Google__ClientId`, `Authentication__Google__ClientSecret` |
| Twilio SMS | `Twilio:AccountSid`, `Twilio:AuthToken`, `Twilio:FromNumber` | `Twilio__AccountSid`, `Twilio__AuthToken`, `Twilio__FromNumber` |
| Browser push | `WebPush:PublicKey`, `WebPush:PrivateKey`, `WebPush:Subject` | `WebPush__PublicKey`, `WebPush__PrivateKey`, `WebPush__Subject` |

Google redirect URI to allow: `https://YOUR-HOST/signin-google` (and `http://localhost:5155/signin-google` for local development).

Generate VAPID keys (do not commit them):

```bash
npx web-push generate-vapid-keys
```

Put the public key in `WebPush:PublicKey` and the private key in `WebPush:PrivateKey`. Set `WebPush:Subject` to a `mailto:` address you control.

Password reset mail uses Gmail SMTP on port 587. `Email:Password` must be a Gmail app password, not the normal Gmail password.

Twilio `FromNumber` must be an SMS-enabled number in E.164 form, for example `+15551234567`. Philippine mobiles entered as `09XXXXXXXXX` are sent as `+63`.

## What is wired without those secrets

- Registration, login, logout, remember-me, lockout, and PBKDF2 password hashing
- Email password reset tokens (30 minutes, single use) once Gmail is configured
- Google sign-in once the client id and secret are configured. The button stays hidden until then
- Weekly allowance, transactions, guaranteed savings percentage, and guidance from the database
- In-app alerts stored in `BudgetNotifications`, including a background scan that does not wait for the dashboard to open
- SMS and Web Push senders. Without credentials they record a skipped delivery instead of pretending the message was sent

Daily reminders use each user's time zone and preferred time (default 08:00 Asia/Manila) and stay eligible for two hours so a short outage still sends one reminder. The dedup key stops a second copy the same day.

## Notes

- Planned savings is a percentage held back from the weekly allowance. It is not a bank transfer.
- Each query is limited to the signed-in user.
- Auth endpoints are rate limited to 12 requests per 15 minutes per IP.
- `.gitignore` excludes build output, local `.db` files, and `*.env`.
