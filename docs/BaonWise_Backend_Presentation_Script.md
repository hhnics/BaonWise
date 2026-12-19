# BaonWise Backend Presentation Script

**Group No. 8**  
**Project:** BaonWise, a personal budgeting tracker for students  
**Backend presenters:** Jonard B. Roldan, backend lead, and Hanah Nicole G. Poliquit, database and data logic

Read the spoken parts aloud. Use the demo cues when the panel asks to see the code or the database. Do not open `appsettings.json` on the projector. That file holds secrets.

---

## 1. Opening

Good day. We will explain the BaonWise backend.

BaonWise is an ASP.NET Core MVC application on .NET 10. The pages the user sees are Razor views. The backend receives each request, checks who the user is, applies the budget rules, and saves the result in SQL Server.

Locally, the app runs at `http://localhost:5155` and uses SQL Server Express, database `BaonWise`. The published site is `https://baonwise-pup.azurewebsites.net`, and that site uses Azure SQL, also database `BaonWise`.

The backend work was split in two. Jonard handled the controllers, the services, `Program.cs`, and the background jobs. Hanah handled the entities, `ApplicationDbContext`, the finance data service, and the migrations.

---

## 2. What the backend is responsible for

The backend does six jobs.

First, it creates accounts and signs users in.  
Second, it keeps each user's allowance, budget, and transactions separate.  
Third, it computes the daily spending guidance from the saved records.  
Fourth, it creates in-app alerts and browser push reminders.  
Fifth, it sends a password-reset email and accepts Google sign-in when those settings are configured.  
Sixth, it creates and updates the database schema through Entity Framework Core migrations.

The browser does not decide the official balance. After a transaction is added, edited, or deleted, the server returns the updated dashboard. The page then shows those server values.

---

## 3. How one request travels

Please follow this path.

The user clicks a button, for example **Add expense**. The page script sends a request to a controller. `HomeController` handles the app pages and the budget actions. `AuthController` handles register, login, logout, password reset, Google sign-in, and profile update.

The controller does not write SQL itself. It calls a service. Finance actions call `IFinanceService`, and the real implementation is `EfFinanceService`. Account actions call `IAuthService`, and the real implementation is `AuthService`.

The service uses `ApplicationDbContext`. Entity Framework Core turns that C# code into SQL. SQL Server stores the row. The service then builds a view model, and the controller returns either a page or JSON.

`Program.cs` is where this is wired. It registers the database, cookie authentication, rate limiting, antiforgery, and the services. On startup, it applies any pending migrations, so the database schema matches the code before the site accepts requests.

**Demo:** Open `Program.cs`, then `Controllers/HomeController.cs`, then `Services/Finance/EfFinanceService.cs`, then `Data/ApplicationDbContext.cs`.

---

## 4. Project structure

These are the backend folders.

`Program.cs` starts the app and registers services.  
`Controllers` receive HTTP requests.  
`Services/Auth` handles accounts and passwords.  
`Services/Finance` saves transactions and builds the dashboard.  
`Services/Notifications` creates alerts and sends browser push.  
`Services/Email` sends the password-reset message through Gmail when email is configured.  
`Services/Security` hashes passwords.  
`Data/ApplicationDbContext.cs` maps the C# classes to SQL tables.  
`Models/Entities` contains `User`, `Transaction`, `BudgetNotification`, and `PushSubscription`.  
`Models/ViewModels` is the contract between the backend and the pages.  
`Migrations` contains the schema history.  
`BaonWise.Tests` contains the NUnit tests.

The finished database has four app tables: `Users`, `Transactions`, `BudgetNotifications`, and `PushSubscriptions`. `__EFMigrationsHistory` records which migrations have already been applied.

---

## 5. Database design

We used Entity Framework Core, code first. That means the C# entity classes are the source of the schema. A migration is a recorded change to that schema.

The migrations, in order, are:

1. `InitialCreate`  
2. `EnforceFinanceChecks`  
3. `PasswordResetEmail`  
4. `NotificationDeliveryAndPush`  
5. `YearlyBudgetLimit`  
6. `SavingsDefaultZero`

`Users` stores the account, the profile, the weekly allowance, the monthly and yearly limits, the school days, and the savings percent. A new account starts with allowance and budget limits at zero, and with no school days selected.

`Transactions` stores income and expenses. We used table-per-hierarchy. There is one table, and the `Kind` column says whether the row is `income` or `expense`. In the code, `Transaction` is the abstract parent. `IncomeTransaction` and `ExpenseTransaction` are the subclasses. Income counts as positive. Expense counts as negative. That is polymorphism: the same transaction type can report its own signed amount.

`BudgetNotifications` stores alerts. Each alert has a dedup key, so the same warning is not saved twice for the same user.

`PushSubscriptions` stores the browser push endpoint for a signed-in user.

Money is stored as `decimal`, with precision 18 and scale 2. We do not use `float` or `double` for money. Timestamps are stored in UTC. The user's time zone defaults to Asia/Manila.

The database also enforces rules, not only the C# code. Allowance and budget limits cannot be negative. The savings percent must be from 0 to 80. A transaction amount must be greater than zero. Email is unique.

Deleting a user cascades. The user's transactions, notifications, and push subscriptions are removed with the account.

**Demo:** In SSMS, open database `BaonWise`, then Tables. Show `Users` and `Transactions`. Do not show password hashes on the projector if the panel does not ask. If they ask how passwords are stored, say they are stored only as a PBKDF2 hash.

Local SSMS connection: `localhost\SQLEXPRESS`, Windows authentication, database `BaonWise`.  
Azure SSMS connection: server `baonwisepupsql.database.windows.net`, database name `BaonWise`, not `master`.

---

## 6. Object-oriented design in the entities

The entity classes use encapsulation. Properties such as email, password hash, and amount have private setters. Other code changes them only through methods, and those methods check the rules.

`BaseEntity` holds the shared `Id`, `CreatedAtUtc`, and `UpdatedAtUtc`. `User` and `Transaction` inherit that shared identity. That is inheritance.

`Transaction` is abstract. Each subclass must define its type and its signed amount. That is abstraction.

When Entity Framework saves a modified entity, `ApplicationDbContext` updates `UpdatedAtUtc`.

---

## 7. Accounts and security

Registration checks the name, the email, and the password. The password must be at least 8 characters, and it must contain at least one letter and one number. The email is trimmed and stored in lowercase. A duplicate email is rejected.

The password is never stored as plain text. `Pbkdf2PasswordHasher` creates a random salt and hashes the password with PBKDF2-SHA256, using 210,000 iterations. At login, the app hashes the typed password with the stored salt and compares the result in constant time.

After five failed logins, the account is locked for 10 minutes. A successful login clears the failed-login count.

Sign-in uses a cookie named `BaonWise.Auth`. The cookie is HTTP-only, so page scripts cannot read it. In production, the cookie is sent only over HTTPS. Pages other than login and register require `[Authorize]`. If the user is not signed in, the app sends them to the login page.

Every finance query is filtered by the signed-in user's id. One student cannot load or edit another student's transactions by changing an id in the request.

Login, register, and the other auth endpoints are rate limited to 12 attempts per IP address every 15 minutes. The forms also send an antiforgery token, so another site cannot submit those actions as the signed-in user.

Password reset creates a random token, stores only the hash of that token, and expires it after 30 minutes. If Gmail is configured, the reset link is emailed. The raw token is not saved in the database.

Google sign-in is added only when the Google client id and secret are configured. Google returns to `/signin-google`. If that Google account is new, BaonWise creates a user. If the email already exists, BaonWise links the Google login to that account.

**Demo:** Open `Services/Auth/AuthService.cs` and `Services/Security/Pbkdf2PasswordHasher.cs`. Then show the login page. Do not type a real password on a shared screen if the panel can see it. A prepared demo account is enough.

---

## 8. Budget rules

The official budget math lives on the server, in `FinanceGuidanceCalculator` and `DashboardBuilder`.

Budget status is computed from spending and the limit.

- Under 80 percent used: Healthy  
- 80 percent up to 99 percent: Approaching Limit  
- Exactly 100 percent: Limit Reached  
- Above 100 percent: Over Budget  
- No limit set: No Active Budget

Planned savings is a percent held back from the weekly allowance. It is not a bank transfer. The allowed range is 0 to 80. A savings percent of 0 reserves nothing.

The safe daily limit is the weekly allowance, minus planned savings, divided by the number of selected school days. Spendable Today uses that same split. Remaining Today is the safe daily limit minus today's expenses.

If no school day is selected, the app asks the user to choose at least one day. It does not invent a daily amount.

Weekly, monthly, and yearly views use the same saved transactions. Analytics totals come from those records.

**Demo:** Open `Services/FinanceGuidanceCalculator.cs`. Point to `EvaluateBudgetStatus` and `CalculateDailyGuidance`. Then, on the running app, show Budget Plan and the Home daily guidance.

---

## 9. Transactions

A signed-in user can add, edit, and delete a transaction. The controller checks the input, then `EfFinanceService` saves the change for that user only. After the save, the server returns the refreshed dashboard.

Clear Records deletes that user's transactions. It does not delete the account. Delete Account removes the user, and the related rows are removed by the cascade.

Each transaction belongs to one user, has a description, a positive amount, a category, a date, and optional notes.

**Demo:** Add one expense, then run this in SSMS on database `BaonWise`:

```sql
SELECT Description, Amount, Category, Date, Kind
FROM dbo.Transactions
ORDER BY Date DESC;
```

Show that the new row is in SQL Server. Then delete that demo expense from the app if it was only for the presentation.

---

## 10. Alerts, reminders, and push

When the dashboard loads, `BudgetMonitor` checks the user's real balances and creates alerts. The unique dedup key stops duplicate alert rows.

`DailyReminderWorker` is a background service. While the app is running, it scans users on an interval and asks `BudgetMonitor` to sync them. The daily reminder uses the user's chosen time and time zone.

Browser push uses the Web Push keys configured on the server. The browser saves a subscription in `PushSubscriptions`. The private key stays in server configuration. It is not placed in the page scripts.

SMS is not part of the finished app. Alerts in the running system are in-app notifications and browser push.

**Demo:** Open `Services/Notifications/BudgetMonitor.cs` and `Services/Notifications/DailyReminderWorker.cs`.

---

## 11. Tests

The backend has NUnit tests in `BaonWise.Tests`.

`AuthServiceTests` covers registration, duplicate email, password rules, and profile update.  
`TransactionCrudTests` covers create, update, and delete.  
`FinanceRulesTests` covers the guidance rules.

The tests use SQLite in memory. The real app database stays on SQL Server.

**Demo, if they ask to see tests:**

```powershell
dotnet test BaonWise.Tests/BaonWise.Tests.csproj
```

---

## 12. Local run and Azure

For the local demo, start the BaonWise profile. The site listens on `http://localhost:5155`. If that address is already in use, the app is already running, and a second start cannot bind the same port.

On Azure, the app service is `baonwise-pup`. The connection string is set on the App Service. It is not committed to GitHub. On startup, the published app applies migrations to Azure SQL the same way the local app does.

`appsettings.json` is not in the repository. Secrets such as the Google client secret and the Web Push private key stay out of Git.

---

## 13. Closing

To close, the BaonWise backend is an ASP.NET Core MVC app that uses cookie authentication, hashed passwords, and EF Core with SQL Server. Controllers receive the request. Services apply the rules. The database stores each user's own records. The dashboard numbers are computed from those records, and the same schema runs locally and on Azure.

We can show the request path in the code, the tables in SSMS, or the tests.

Thank you. We are ready for questions.

---

## Likely questions and short answers

**Where is the database?**  
Locally, SQL Server Express, `localhost\SQLEXPRESS`, database `BaonWise`. On the published site, Azure SQL server `baonwisepupsql.database.windows.net`, database `BaonWise`.

**Why did SSMS say `Invalid object name dbo.Users`?**  
The query was running on `master`. `Users` is in the `BaonWise` database.

**Do you store plain passwords?**  
No. We store a salted PBKDF2-SHA256 hash.

**How do you stop one user from seeing another user's expenses?**  
The controller uses the signed-in user id, and every finance query filters on that id.

**What is code first?**  
We wrote the entity classes first. Migrations created and updated the SQL tables from those classes.

**Why is there a `Kind` column?**  
Income and expenses share the `Transactions` table. `Kind` tells Entity Framework which subclass the row is.

**What happens if the savings percent is 0?**  
Nothing is reserved. The daily amount is still the weekly allowance divided by the selected school days.

**Are category budgets saved in SQL Server?**  
The monthly limit and the savings percent are saved on the user. Category budgets and named savings goals on Budgets and Goals stay in the browser.

**What if two people register the same email at the same time?**  
The unique email index rejects the second save, and the app returns that the email already exists.

**What if the app starts and the database is behind?**  
`Program.cs` calls `Database.Migrate()`, so pending migrations are applied on startup.

---

## Files to open during the defense

1. `Program.cs`  
2. `Controllers/AuthController.cs`  
3. `Controllers/HomeController.cs`  
4. `Services/Auth/AuthService.cs`  
5. `Services/Security/Pbkdf2PasswordHasher.cs`  
6. `Services/Finance/EfFinanceService.cs`  
7. `Services/FinanceGuidanceCalculator.cs`  
8. `Data/ApplicationDbContext.cs`  
9. `Models/Entities/User.cs`  
10. `Models/Entities/Transaction.cs`  
11. `Migrations`  
12. SSMS, database `BaonWise`

## One-sentence answer

The backend authenticates each user, saves that user's budget records in SQL Server through EF Core, and computes the dashboard from those records.
