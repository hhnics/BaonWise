# BaonWise Final Sprint Plan & Team Task Guide

Final 6-sprint plan for **BaonWise**, the personal budgeting tracker built for students and working students. The tasks below are the work each person owns. The file list, math, and database match the finished app.

**Status:** Final. The running app is ASP.NET Core MVC on .NET 10, with EF Core and SQL Server Express. Open it at `http://localhost:5155`. In SSMS, connect to `localhost\SQLEXPRESS` and open the database `BaonWise`.

**Team:** Jonard B. Roldan · Jamila Lei F. Dela Peña · Hanah Nicole G. Poliquit · Jenelle S. Villanueva

**Team split:** Frontend is handled by **Jamila** and **Jenelle**. Backend is handled by **Jonard** (backend lead: controllers, services, background jobs) and **Hanah** (database and data logic). Jamila also owns QA.

**Starting point:** The ASP.NET Core MVC (.NET 10) project already has the frontend prototype: Home, Budget Plan, Transactions, Budgets & Goals, Analytics, Settings, Login, and Register. These first run on `MockFinanceService` and browser state. The sprints below keep that layout, colors, and pages, and replace the mock layer with SQL Server, cookie authentication, and the real budget rules.

### What the finished app delivers

| Sprint | Delivered outcome |
| :--- | :--- |
| 1 | Cookie login, PBKDF2 passwords, lockout, and `ApplicationDbContext` on SQL Server |
| 2 | Profile, weekly allowance, school days, and income/expense add, edit, and delete |
| 3 | Daily guidance, budget status, and in-app alerts with a dedup key |
| 4 | Weekly, monthly, and annual totals on Analytics |
| 5 | Planned savings percent (0–80) and the Home math explanations |
| 6 | Gmail reset link, Continue with Google, daily reminder, Twilio SMS, and browser push |

Migrations, in order: `InitialCreate`, `EnforceFinanceChecks`, `PasswordResetEmail`, `NotificationDeliveryAndPush`, `YearlyBudgetLimit`, `SavingsDefaultZero`.

Tables: `Users`, `Transactions`, `BudgetNotifications`, `PushSubscriptions`.

NUnit covers auth, transaction create/update/delete, and the guidance rules. Tests use SQLite in memory. The app database stays on SQL Server.

**Left outside the app on purpose:** `appsettings.json` is not committed. SMS sends only after a paid Twilio account is configured. A localhost reset link opens only on this computer. Category budgets and named savings goals on Budgets & Goals stay in the browser. The monthly limit and the savings percent are stored on the user.

---

## Anti-Conflict Golden Rules for the Team

1. **Single Database Shepherd (Hanah):** Only Hanah creates and edits entity classes and `ApplicationDbContext`, and runs `dotnet ef migrations add`. Teammates pull migrations. The app applies pending migrations when it starts, so a separate `database update` is only needed when someone wants the schema before launching the site.
2. **Contract-First ViewModels and Interfaces:** ViewModels in `Models/ViewModels/` and `IFinanceService` must be agreed before the frontend and backend code against them. The existing `DashboardViewModel` is the baseline contract. Extend it. Do not rename or break existing properties without telling Jenelle and Jamila.
3. **No Cross-File Collisions:**
   - **Jonard (Backend Lead):** `Controllers/`, `Services/` core logic, `Program.cs`, background jobs
   - **Hanah (Database & Data Logic):** `Data/`, `Models/` entities, `Models/ViewModels/`, `Services/Finance/EfFinanceService.cs`, `Migrations/`
   - **Jenelle (Frontend & UI/UX):** `Views/Home/Index.cshtml`, `Views/Home/WeeklyBudget.cshtml`, `Views/Home/Analytics.cshtml`, `Views/Shared/`, `wwwroot/css/`
   - **Jamila (Frontend & QA):** `Views/Home/Transactions.cshtml`, `Views/Home/BudgetsGoals.cshtml`, `Views/Home/Settings.cshtml`, `Views/Home/Login.cshtml`, `Views/Home/Register.cshtml`, `wwwroot/js/`, QA docs
   - Pages stay in `Views/Home/`. Do not split them into new view folders. If two people must edit the same file, agree on who goes first and pull before starting.
4. **Computed Rules, Not Stored Flags:** Budget status is computed by `FinanceGuidanceCalculator`. `Healthy` is under 80% used, `Approaching Limit` is 80% to 99%, `Limit Reached` is exactly 100%, and `Over Budget` is above 100%. Weekly remaining is `Weekly allowance − planned savings − expenses this week`. The safe daily limit is `(Weekly allowance − planned savings) / selected school-day count`. Spendable Today is `weekly remaining / selected school-day count`. A savings percent of 0 reserves nothing, and Spendable Today still uses that split. Remaining Today is the safe daily limit minus today's expenses.
5. **Money Is Always `decimal`:** Never use `double` or `float` for amounts. Store money with `HasPrecision(18, 2)`. Store timestamps in UTC. Show them in the user's time zone, which defaults to Asia/Manila.
6. **Pinned Versions:** Use the .NET 10 SDK with EF Core 10.0.x and SQL Server. The app database is SQL Server Express (`localhost\SQLEXPRESS`, Windows authentication). NUnit tests may use SQLite in memory. Do not switch the app database to SQLite, and do not install EF Core 11.
7. **Branching:** Never commit directly to `main`. Branch off `develop` as `feature/<name>-<task>`, open a PR, and get one teammate review before merging to `develop`. Merge `develop` to `main` only at the end of each sprint.
8. **Keep the existing page scripts:** The prototype already uses `baonwise.js`, `baonwise-complete.js`, `baonwise-final-fix.js`, `baonwise-buttons-fix.js`, and `baonwise-dark-fix.css`. Jamila and Jenelle do not add another overlapping fix file. If a behavior already lives in one of those files, change that file. Do not redesign the cards, colors, or navigation.

---

## Roadmap Overview

```text
Sprints/
├── Sprint 1/    # Setup, cookie auth, EF Core schema on SQL Server, role-aware layout
├── Sprint 2/    # Profiles, weekly allowance, income and expense CRUD
├── Sprint 3/    # Daily guidance, budget status, in-app spending alerts
├── Sprint 4/    # Weekly, monthly, and annual spending summaries
├── Sprint 5/    # Planned savings and rule-based financial advice
└── Sprint 6/    # Daily reminders, Gmail reset, Google sign-in, SMS and browser push, QA
```

### Feature-to-Sprint Map

| Feature | Sprint |
| :--- | :--- |
| Accounts (register, login, logout, lockout, remember me; Student, Working Student, and other account types) | 1, 2 |
| Weekly allowance and selected school days | 2 |
| Expense and income entry | 2 |
| Budget calculations and daily guidance | 3 |
| In-app spending alerts | 3 |
| Weekly, monthly, and annual spending summary | 4 |
| Planned savings (a percent held back from the weekly allowance, not a bank deposit) | 5 |
| Financial advice | 5 |
| Password reset email, Continue with Google, SMS, browser push, and the daily reminder | 6 |

---

## Sprint 1: Setup, Auth & Database Foundation

**Goal:** Everyone can clone, run the app on SQL Server Express, register and log in, and see the existing responsive layout. The EF Core schema is in place.

| Owner | Task Summary | Deliverable |
| :--- | :--- | :--- |
| **Jonard** | Cookie authentication, `Program.cs`, and the auth endpoints | A runnable project on `develop` with login and register |
| **Hanah** | `User`, `Transaction`, `ApplicationDbContext`, and the initial migration | A migrated `BaonWise` database on `localhost\SQLEXPRESS` |
| **Jenelle** | Auth-aware layout without changing the existing design | Logged-in and logged-out navigation on the current sidebar |
| **Jamila** | Login and Register wired to the auth endpoints, plus the QA checklist | Working onboarding forms and the first QA cases |

### Sprint 1 Detailed Task Cards

#### Task 1.1: Jonard (Backend Lead)
- **Task:** Add cookie authentication and wire the app to SQL Server. Do not add ASP.NET Identity.
- **Files to touch:** `BaonWise.csproj`, `Program.cs`, `appsettings.Example.json`, `Controllers/AuthController.cs`, `Controllers/HomeController.cs`, `Services/Auth/AuthService.cs`, `Services/Security/Pbkdf2PasswordHasher.cs`.
- **What to do:**
  1. Add `Microsoft.EntityFrameworkCore.SqlServer` and `Microsoft.EntityFrameworkCore.Design` at 10.0.x. Register `ApplicationDbContext` with `ConnectionStrings:DefaultConnection`. If that string is missing, fall back to `Server=localhost\SQLEXPRESS;Database=BaonWise;Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=true`.
  2. On startup, call `Database.Migrate()` when migrations exist.
  3. Use cookie authentication. `LoginPath` and `AccessDeniedPath` are `/Home/Login`. The auth cookie is `BaonWise.Auth`, HttpOnly, `SameSite=Lax`. In Development, `SecurePolicy` follows the request because the site is HTTP on localhost. Outside Development, use `SecurePolicy.Always`, HSTS, and HTTPS redirection.
  4. Hash passwords with PBKDF2. Register creates the user and signs them in. Login checks the hash, counts failed attempts, and locks the account for 10 minutes after 5 failures. Logout clears the cookie.
  5. Put `[Authorize]` on the dashboard actions in `HomeController`: Index, WeeklyBudget, Transactions, BudgetsGoals, Analytics, and Settings. Login and Register stay public. Opening Login while already signed in signs the user out, so the login page does not reuse another session.
  6. Rate-limit auth posts to 12 requests per 15 minutes per IP.
  7. Keep `appsettings.json` off git. Commit `appsettings.Example.json` with empty secrets. `.gitignore` must ignore `bin/`, `obj/`, `*.db`, and `appsettings.json`.
- **Definition of Done:** `dotnet run` listens on `http://localhost:5155`. A logged-out visit to Home redirects to Login. A valid registration lands on the dashboard.

#### Task 1.2: Hanah (Database & Data Logic)
- **Task:** Create the account and transaction model, `ApplicationDbContext`, and `InitialCreate`.
- **Files to touch:** `Models/Entities/User.cs`, `Models/Entities/Transaction.cs`, `Models/Entities/BaseEntity.cs`, `Data/ApplicationDbContext.cs`, `Migrations/`.
- **What to do:**
  1. Pull Jonard's scaffold from `develop`.
  2. `User` stores the account, not a separate profile table. Include email (unique), password hash, failed-login count, lockout end, first and last name, mobile number, account type, school, course, year level, occupation, income source, income frequency, currency code, weekly allowance, monthly budget limit, yearly budget limit, school days as CSV, guaranteed savings percent, reminder settings, and the Google subject columns (those columns can be empty until Sprint 6).
  3. Account types are `Student`, `Working Student`, `Employed`, `Freelancer / Self-employed`, `Business Owner`, `Other`, and `Prefer not to say`.
  4. `Transaction` is one table for income and expense. Store user, kind, amount, category, description, date, and notes. Delete a user's rows when the user is deleted.
  5. Configure `HasPrecision(18, 2)` on every money column. Add check constraints so allowance and limits cannot be negative, and so savings percent is from 0 to 80. Index `Users.Email` as unique, and index transactions by user and date.
  6. Run `dotnet ef migrations add InitialCreate` and check the snapshot. Do not seed old test accounts. Each teammate registers their own user.
- **Definition of Done:** Starting the app creates or updates `BaonWise` on `localhost\SQLEXPRESS`. SSMS shows `Users`, `Transactions`, and `__EFMigrationsHistory`.

#### Task 1.3: Jenelle (Frontend & UI/UX)
- **Task:** Make the existing layout follow the signed-in user.
- **Files to touch:** `Views/Shared/_Layout.cshtml`, `Views/Shared/_AuthLayout.cshtml`, `wwwroot/css/baonwise.css`.
- **What to do:**
  1. Show the signed-in user's name and initials in the sidebar and header. Logout posts to `Auth/Logout`. Do not hardcode a name.
  2. Logged-out visitors see Login and Create Profile. Logged-in users see Home, Budget Plan, Transactions, Budgets & Goals, Analytics, and Settings.
  3. Leave a bell in the header for the unread in-app count. Sprint 3 fills the number. Hide the badge when the count is 0.
  4. Keep the current cocoa, blush, and gold palette, including the logo override at the end of `baonwise.css`. Dark mode stays available. Do not merge or delete `baonwise-dark-fix.css` unless Jenelle first proves every dark-mode rule still works from `baonwise.css`.
- **Definition of Done:** The mobile menu opens and closes. Light and dark mode both show the correct nav for a logged-in user and a logged-out visitor.

#### Task 1.4: Jamila (Frontend & QA)
- **Task:** Connect Login and Register to the auth API, and start the QA checklist.
- **Files to touch:** `Views/Home/Login.cshtml`, `Views/Home/Register.cshtml`, `wwwroot/js/baonwise.js`, `docs/qa_test_matrix.md`.
- **What to do:**
  1. Keep Login and Register under `Views/Home/`. Post JSON to `Auth/Login` and `Auth/Register` with the antiforgery header `RequestVerificationToken`.
  2. Register collects first name, email, password and confirmation, account type, and the profile fields that match that type (school, course, and year level for students; occupation for other types). Mobile number is optional and is used later for SMS. Require a password that meets the existing rule, including a number.
  3. Show the server's validation message on the form. Do not add a new JS file.
  4. Draft `docs/qa_test_matrix.md` for registration, login, logout, lockout, and the logged-out redirect.
- **Definition of Done:** A valid registration signs the user in and opens Home. A wrong password shows the error and does not create a session.

---

## Sprint 2: Profiles, Weekly Allowance & Expense Entry

**Goal:** Users edit their profile, set a weekly allowance and school days, and add, edit, and delete income and expenses. Those records live in SQL Server.

| Owner | Task Summary | Deliverable |
| :--- | :--- | :--- |
| **Hanah** | `EfFinanceService` queries for profile, allowance, and transactions | Data methods that only return the signed-in user's rows |
| **Jonard** | Home and Auth actions for budget, transactions, and profile | Secure endpoints that read the user id from the cookie |
| **Jenelle** | Home and Budget Plan on real data | Live KPI cards and the weekly allowance form |
| **Jamila** | Transactions page, Add Transaction modal, and Settings profile | Expense entry and profile editing |

### Sprint 2 Detailed Task Cards

#### Task 2.1: Hanah (Database & Data Logic)
- **Task:** Replace mock reads with database queries. Leave `MockFinanceService` in the project until every page uses `IFinanceService`.
- **Files to touch:** `Services/Finance/IFinanceService.cs`, `Services/Finance/EfFinanceService.cs`, `Services/Finance/DashboardBuilder.cs`, `Models/ViewModels/DashboardViewModel.cs`.
- **What to do:**
  1. Every method takes the signed-in `userId`. `GetDashboardAsync` returns weekly allowance, weekly spent, weekly remaining, days left, today's transactions, and the recent list.
  2. Add, update, and delete transactions only when the row belongs to that user. Reject a non-positive amount and an empty description.
  3. Save the weekly allowance, monthly limit, and selected school days on `User`. At least one school day is required when a budget is saved.
  4. `GetProfileAsync` and `UpdateProfileAsync` persist name, email, mobile number, account type, school fields or occupation, income source, and income frequency.
  5. Project into view models. Do not return another user's entity.
- **Definition of Done:** A query for user A never returns user B's transactions. SSMS shows the new expense in `dbo.Transactions` after a refresh.

#### Task 2.2: Jonard (Backend Lead)
- **Task:** Expose the finance methods from the existing controllers.
- **Files to touch:** `Controllers/HomeController.cs`, `Controllers/AuthController.cs`, `Program.cs`.
- **What to do:**
  1. Register `IFinanceService` as `EfFinanceService` with `AddScoped`.
  2. Keep transaction actions on `HomeController`: `AddTransaction`, `UpdateTransaction`, `DeleteTransaction`, and `SaveWeeklyBudget`. Keep `[ValidateAntiForgeryToken]` on every POST.
  3. Profile update stays on `AuthController.UpdateProfile`. Read the user id from the cookie, never from the request body.
  4. Return a 400 with the validation message for bad input, and 404 when the transaction id is missing or belongs to someone else.
- **Definition of Done:** Add, edit, and delete survive an app restart. A second account cannot open the first account's transaction.

#### Task 2.3: Jenelle (Frontend & UI/UX)
- **Task:** Home and Budget Plan read the server model.
- **Files to touch:** `Views/Home/Index.cshtml`, `Views/Home/WeeklyBudget.cshtml`, `wwwroot/css/baonwise.css`.
- **What to do:**
  1. The four Home cards show Weekly Allowance, Weekly Remaining Balance, Spendable Today, and Today's Expenses. A new account shows the allowance the user typed. Spendable Today is the weekly remaining divided by the selected day count, including when the savings percent is 0.
  2. Budget Plan edits the weekly allowance and the selected days, then shows the remaining balance.
  3. Show a success toast after a save, and show the server's validation text for a bad amount or an empty day selection.
- **Definition of Done:** After saving a weekly allowance, Home shows that amount without a manual database edit.

#### Task 2.4: Jamila (Frontend & QA)
- **Task:** Transactions, the add modal, and the Settings profile form.
- **Files to touch:** `Views/Home/Transactions.cshtml`, `Views/Shared/_AddTransactionModal.cshtml`, `Views/Home/Settings.cshtml`, `wwwroot/js/baonwise.js`, `docs/qa_test_matrix.md`.
- **What to do:**
  1. The Transactions page lists the signed-in user's income and expenses, with edit and delete. Delete asks for confirmation.
  2. The Add Transaction modal requires an amount greater than 0 and a description. The user chooses Expense or Income and a category.
  3. Settings shows the fields that match the account type: school, course, and year level for Student and Working Student; occupation for the other types. Also edit name, email, mobile number, income source, and income frequency.
  4. Add QA cases for a negative amount, zero, an empty description, and a user trying to edit another user's row.
- **Definition of Done:** Adding an expense updates today's list and Today's Expenses. Deleting asks for confirmation before the row disappears.

---

## Sprint 3: Budget Calculations, Daily Guidance & Spending Alerts

**Goal:** The app shows how much is safe to spend today, labels the budget status, and stores an in-app alert when spending crosses a threshold.

| Owner | Task Summary | Deliverable |
| :--- | :--- | :--- |
| **Jonard** | Guidance rules and alert creation after spending changes | One alert per threshold per period |
| **Hanah** | `BudgetNotification` storage, unread queries, and the dashboard guidance fields | Alert rows that cannot be duplicated |
| **Jenelle** | Financial Advice card, status badges, and the header bell | Budget health that can be read without relying on color alone |
| **Jamila** | Notification list behavior and the monthly limit on Budgets & Goals | Alerts the user can mark read or delete |

### Sprint 3 Detailed Task Cards

#### Task 3.1: Jonard (Backend Lead)
- **Task:** Calculate guidance and plan alerts.
- **Files to touch:** `Services/FinanceGuidanceCalculator.cs`, `Services/Finance/SpendingAlertPlanner.cs`, `Services/Notifications/BudgetMonitor.cs`, `BaonWise.Tests/FinanceRulesTests.cs`.
- **What to do:**
  1. `EvaluateBudgetStatus` returns Healthy, Approaching Limit, Limit Reached, or Over Budget using the 80% and 100% rules. A zero limit returns No Active Budget.
  2. The safe daily limit divides the allowance after planned savings by the count of selected school days. It does not divide by the number of days still left, and it does not subtract expenses again. Off-day guidance for today is 0.
  3. `SpendingAlertPlanner` creates an in-app row when today exceeds the safe daily limit, when weekly spending reaches 80% of the allowance, and when monthly spending reaches 80% of the monthly limit. Use a stable `DedupKey` so the same day or week is not inserted twice.
  4. `BudgetMonitor.SyncAsync` runs when Home loads. Add NUnit cases for the 80% boundary and for a ₱1,000 allowance with ₱100 planned savings across 5 school days, which must produce a ₱180 safe daily limit.
- **Definition of Done:** Crossing 80% creates one alert. Saving another expense the same day does not create a second copy of that same alert.

#### Task 3.2: Hanah (Database & Data Logic)
- **Task:** Persist alerts and fill the guidance view model.
- **Files to touch:** `Models/Entities/BudgetNotification.cs`, `Data/ApplicationDbContext.cs`, `Migrations/`, `Services/Finance/EfFinanceService.cs`.
- **What to do:**
  1. `BudgetNotification` stores user, channel, category, title, message, dedup key, read flag, and delivery status. The first channel is `InApp`.
  2. Add a unique index on `(UserId, DedupKey)`. Cascade delete with the user.
  3. `GetUnreadCount`, `MarkRead`, `MarkAllRead`, and `Delete` all check ownership.
  4. `SpendingGuidanceViewModel` on the dashboard carries the safe daily limit, spent today, remaining today, remaining days, status badge, and tip.
- **Definition of Done:** The unread count matches the unread `BudgetNotifications` rows. Marking another user's alert as read is rejected.

#### Task 3.3: Jenelle (Frontend & UI/UX)
- **Task:** Show the guidance card and the bell.
- **Files to touch:** `Views/Home/Index.cshtml`, `Views/Shared/_Layout.cshtml`, `wwwroot/css/baonwise.css`.
- **What to do:**
  1. The Financial Advice card shows the status badge, the sentence, and one amount: Remaining Today, or Overspent Today when the user is over the daily guidance. Use success, warning, and danger colors, and always include the words.
  2. The header bell lists the latest alerts. The badge is the unread count and is hidden at 0.
  3. The coin icon on Weekly Remaining Balance toggles this breakdown: allowance, minus planned savings, minus expenses this week, equals weekly remaining.
- **Definition of Done:** At 79% the badge is Healthy. At 80% it is Approaching Limit. Over the daily limit, the card shows the overspent amount.

#### Task 3.4: Jamila (Frontend & QA)
- **Task:** Monthly limit and the alert actions.
- **Files to touch:** `Views/Home/BudgetsGoals.cshtml`, `wwwroot/js/baonwise.js`, `docs/qa_test_matrix.md`.
- **What to do:**
  1. Budgets & Goals can save the monthly spending limit. That limit is stored on `User.MonthlyBudgetLimit`. Category budgets and named savings goals on this page stay in the browser; do not pretend they are SQL rows.
  2. Each alert can be marked read or deleted. Marking read lowers the badge by one. Deleting removes the row.
  3. Add QA cases for 79%, 80%, 100%, and 101%, for the dedup key, and for a day that is not a selected school day.
- **Definition of Done:** Marking an alert read removes the unread highlight and lowers the badge.

---

## Sprint 4: Weekly, Monthly & Annual Spending Summaries

**Goal:** Users can see income, expenses, and where the money went for the week, month, and year.

| Owner | Task Summary | Deliverable |
| :--- | :--- | :--- |
| **Hanah** | Period totals from the user's transactions | Week, month, and year summaries that match the ledger |
| **Jonard** | Analytics action and the summary call | Home and Analytics receive the same user's totals |
| **Jenelle** | Analytics charts and the Home insights panel | Charts in the existing palette |
| **Jamila** | Chart data on the pages, plus a hand check of the totals | QA notes that the numbers match the transactions |

### Sprint 4 Detailed Task Cards

#### Task 4.1: Hanah (Database & Data Logic)
- **Task:** Summarize one user's transactions by period.
- **Files to touch:** `Services/Finance/SpendingSummaryCalculator.cs`, `Models/ViewModels/DashboardViewModel.cs`, `Services/Finance/DashboardBuilder.cs`.
- **What to do:**
  1. A period summary has a label, date range, total income, total expenses, and the expense count.
  2. Build the current week, current month, and current year from `Transactions`, filtered by `UserId` and date. Income and expense are separate sums.
  3. Also build the category breakdown and the daily spending series used by the charts. Days with no spending are zero so the line has no gaps.
  4. Add the yearly budget limit column if the Analytics page needs a yearly cap, with a non-negative check constraint.
- **Definition of Done:** For a chosen week, the summary income and expenses equal the sum of that user's transactions in that week.

#### Task 4.2: Jonard (Backend Lead)
- **Task:** Pass the summaries to the existing pages.
- **Files to touch:** `Controllers/HomeController.cs`, `Services/Finance/EfFinanceService.cs`.
- **What to do:**
  1. `Home/Analytics` and the Home insights panel use the signed-in user's summaries. Do not add a separate analytics controller.
  2. Reject a request that is not authenticated. Do not accept a user id from the query string.
  3. Keep the page on the existing route `/Home/Analytics`.
- **Definition of Done:** Two accounts with different expenses see different Analytics totals.

#### Task 4.3: Jenelle (Frontend & UI/UX)
- **Task:** Draw the summaries with the current chart style.
- **Files to touch:** `Views/Home/Analytics.cshtml`, `Views/Home/Index.cshtml`, `wwwroot/css/baonwise.css`.
- **What to do:**
  1. Analytics shows the weekly, monthly, and annual totals, the category breakdown, and the spending trend.
  2. Chart colors stay gold, blush, cocoa, and terracotta, matching the logo.
  3. Home keeps Charts & Detailed Insights collapsed until the user opens it.
  4. The page must fit a phone width without a horizontal page scroll.
- **Definition of Done:** A week with no transactions shows zero totals and an empty chart state, not an error.

#### Task 4.4: Jamila (Frontend & QA)
- **Task:** Confirm the figures and record the check.
- **Files to touch:** `wwwroot/js/baonwise.js`, `docs/qa_test_matrix.md`.
- **What to do:**
  1. After a transaction is added, the open charts and the Transactions list show the new amount.
  2. Hand-check one week, one month, and one year: add the rows in SSMS or on the Transactions page and compare them with Analytics.
  3. Include a case that crosses a month boundary and a case with no transactions.
- **Definition of Done:** The hand-calculated totals match the page. The QA matrix records the numbers that were checked.

---

## Sprint 5: Planned Savings & Financial Advice

**Goal:** Users can hold back a percent of the weekly allowance before the daily limit is calculated, and the Home page explains that choice in plain language.

| Owner | Task Summary | Deliverable |
| :--- | :--- | :--- |
| **Hanah** | Savings percent on `User`, clamped and stored | A value from 0 to 80 that reloads with the account |
| **Jonard** | Reservation math and the advice rules | Daily limit calculated after savings |
| **Jenelle** | Savings explanation on Home and Budget Plan | The math toggle and the advice card |
| **Jamila** | Savings control on Budgets & Goals, plus QA | A preview of the pesos held back this week |

### Sprint 5 Detailed Task Cards

#### Task 5.1: Hanah (Database & Data Logic)
- **Task:** Store planned savings on the user.
- **Files to touch:** `Models/Entities/User.cs`, `Data/ApplicationDbContext.cs`, `Migrations/`, `Services/Finance/EfFinanceService.cs`.
- **What to do:**
  1. `GuaranteedSavingsPercent` is a `decimal` from 0 to 80. The default for a new account is 0. Add the check constraint and the migration `SavingsDefaultZero`.
  2. `SaveGuaranteedSavings` writes that percent for the signed-in user only.
  3. The reserved amount is calculated, not stored: `weekly allowance × percent / 100`, rounded to centavos. It is not a transaction and it is not a bank transfer.
- **Definition of Done:** Saving 5 on a ₱500 allowance returns ₱25.00. A value above 80 is rejected or clamped to 80, and the database constraint matches that rule.

#### Task 5.2: Jonard (Backend Lead)
- **Task:** Apply the reserved amount before daily guidance, and choose the advice text.
- **Files to touch:** `Services/Finance/GuaranteedSavingsCalculator.cs`, `Services/FinanceGuidanceCalculator.cs`, `Controllers/HomeController.cs`, `BaonWise.Tests/FinanceRulesTests.cs`.
- **What to do:**
  1. `GuaranteedSavingsCalculator.Reserve` is the only place that turns the percent into pesos. A zero allowance or a zero percent reserves nothing.
  2. Weekly remaining subtracts that reserved amount and then subtracts this week's expenses. The safe daily limit uses the allowance after savings, divided by the selected day count.
  3. Financial advice is rule-based. The title stays "Financial Advice". The badge and sentence change with the status. Student and Working Student copy says school days. Other account types say budget days.
  4. Add a unit test for the 10% case: ₱1,000 allowance, 10% savings, 5 school days, safe daily limit ₱180.00.
- **Definition of Done:** With ₱500, 5% savings, and no expenses, weekly remaining is ₱475.00. If two school days are selected, Spendable Today is ₱237.50.

#### Task 5.3: Jenelle (Frontend & UI/UX)
- **Task:** Explain the pesos on the cards.
- **Files to touch:** `Views/Home/Index.cshtml`, `Views/Home/WeeklyBudget.cshtml`, `wwwroot/css/baonwise.css`.
- **What to do:**
  1. The Weekly Remaining coin icon toggles a short calculation: allowance, minus planned savings, minus expenses this week, equals what is left.
  2. The Spendable Today icon toggles weekly remaining divided by the selected day count. The Today's Expenses icon lists each expense logged today and the total. Income is not included in that total.
  3. The advice sentence states today's limit, what was spent today, and what is left today. Keep the existing card layout.
- **Definition of Done:** Opening and closing each icon does not change the amounts. The words match the pesos on the card.

#### Task 5.4: Jamila (Frontend & QA)
- **Task:** Savings control and the test cases.
- **Files to touch:** `Views/Home/BudgetsGoals.cshtml`, `wwwroot/js/baonwise.js`, `docs/qa_test_matrix.md`.
- **What to do:**
  1. The smart budget plan control sets the savings percent and shows "You will set aside ₱X this week."
  2. At 0%, planned savings is ₱0.00 and Spendable Today still shows the weekly split. Remaining Today is today's limit minus today's expenses. After a percent is saved, both amounts use the allowance after savings.
  3. Test 0%, 5%, 80%, a value above 80%, and a change made after an expense already exists.
- **Definition of Done:** Changing the percent updates the Home remaining balance on the next load. The QA sheet records the ₱500 example.

---

## Sprint 6: Reminders, Email, Google, SMS, Push, QA & Demo

**Goal:** The account can reset a password by email, sign in with Google, store a daily reminder, and send budget alerts through the channels the user turned on. Jamila runs the full test pass.

| Owner | Task Summary | Deliverable |
| :--- | :--- | :--- |
| **Jonard** | Reminder worker, Gmail, Google sign-in, Twilio, and Web Push | Delivery that records a skip when a provider is not configured |
| **Hanah** | Reset-token columns, push subscriptions, and delivery fields | Schema for Sprint 6 without putting secrets in git |
| **Jenelle** | Settings notification section and the service worker | A settings screen that matches the current layout |
| **Jamila** | Full QA matrix and the demo script | A test report and a walkthrough that does not throw |

### Sprint 6 Detailed Task Cards

#### Task 6.1: Jonard (Backend Lead)
- **Task:** Deliver reminders and optional channels.
- **Files to touch:** `Services/Notifications/DailyReminderWorker.cs`, `Services/Notifications/NotificationDispatcher.cs`, `Services/Notifications/TwilioSmsSender.cs`, `Services/Notifications/WebPushSender.cs`, `Services/Notifications/PhoneNumberFormatter.cs`, `Services/Email/GmailEmailSender.cs`, `Controllers/AuthController.cs`, `Program.cs`.
- **What to do:**
  1. `DailyReminderWorker` scans on an interval. A user is due when the reminder is enabled and the current time in their time zone is inside the two hours after the reminder time (default 08:00 Asia/Manila). The dedup key allows one reminder that day.
  2. `NotificationDispatcher` writes an in-app row, and a Push or SMS row only when that channel is enabled. If Twilio or Web Push is not configured, store the attempt as skipped. A failed channel must not break the page or the other channels.
  3. Forgot password creates a single-use token, stores only its SHA-256 hash, and expires it after 30 minutes. A second request invalidates the first. The email is sent through Gmail SMTP on port 587. The message contains a link, not a numeric code. The link uses the current site address, so a localhost link opens only on that computer.
  4. Continue with Google uses the configured client id and secret and the callback `/signin-google`. Match an existing Google subject, otherwise link the same email, otherwise create a user. The Google redirect URI for this machine is `http://localhost:5155/signin-google`.
  5. Normalize mobile numbers: `09XXXXXXXXX` becomes `+639XXXXXXXXX`. Philippine Twilio trial accounts cannot send SMS; say so in the UI when the provider is not configured.
  6. Secrets stay in `appsettings.json` or environment variables: Gmail app password, Google client secret, Twilio auth token, and the Web Push private key. Never commit them.
- **Definition of Done:** With email configured, forgot password returns the inbox message and does not return the reset link in the JSON. A reminder scan does not insert a second daily row.

#### Task 6.2: Hanah (Database & Data Logic)
- **Task:** Store reset tokens, push subscriptions, and delivery status.
- **Files to touch:** `Models/Entities/User.cs`, `Models/Entities/PushSubscription.cs`, `Models/Entities/BudgetNotification.cs`, `Data/ApplicationDbContext.cs`, `Migrations/`.
- **What to do:**
  1. Add `PasswordResetTokenHash` and `PasswordResetTokenExpiresUtc` in migration `PasswordResetEmail`.
  2. Add `ExternalProvider` and `ExternalSubject`, with a unique filtered index on the pair. Migrations that touch that index must run with quoted identifiers on.
  3. `PushSubscription` stores the endpoint and keys for one user, and is deleted with the user. `SavePushSubscription` replaces an existing endpoint.
  4. `BudgetNotification` gains channel, delivery status, attempts, and error text in migration `NotificationDeliveryAndPush`.
  5. `GetUsersDueForReminder` returns only users who are inside the reminder window and do not already have today's reminder key.
- **Definition of Done:** Preferences reload after a restart. The due-user query skips anyone who already has today's reminder.

#### Task 6.3: Jenelle (Frontend & UI/UX)
- **Task:** Notification settings and the push prompt.
- **Files to touch:** `Views/Home/Settings.cshtml`, `Views/Shared/_Layout.cshtml`, `wwwroot/sw.js`, `wwwroot/js/baonwise-push.js`, `wwwroot/css/baonwise.css`.
- **What to do:**
  1. Settings includes the daily reminder time, in-app alerts, the SMS consent checkbox, the mobile number, and the browser push control.
  2. Push registration uses the CSRF token, fetches the public key, and shows the real error on the status pill. A denied permission says Blocked. A browser that cannot reach the push service must not be reported as a successful subscription.
  3. Final pass: empty states, error text, and the mobile layout stay consistent with the current design. Do not restyle the app.
- **Definition of Done:** Turning push on asks for permission. If permission is denied, the settings pill says so and no subscription row is stored.

#### Task 6.4: Jamila (Frontend & QA)
- **Task:** Run the matrix and write the demo script.
- **Files to touch:** `docs/qa_test_matrix.md`, `docs/demo_script.md`.
- **What to do:**
  1. Execute the cases for register, login, logout, lockout, forgot password, Google sign-in, weekly allowance, school days, add, edit, delete, the 80% and daily-limit alerts, planned savings math, week and month totals, the daily reminder, and a skipped SMS when Twilio is empty.
  2. Log bugs with Jonard and Hanah and retest the fix.
  3. Demo script: register a new student, set a ₱500 weekly allowance and a 5% savings plan, show ₱475 remaining, add an expense, open the three math toggles, show the alert bell, then open the same expense in SSMS `dbo.Transactions`.
- **Definition of Done:** The demo walkthrough finishes without an unhandled exception. The QA sheet says which cases passed.

---

## Final Demo Close-out

1. Start the site with `dotnet run` from the project folder and leave that window open.
2. Register a student, set a weekly allowance of ₱500, and set planned savings to 5%.
3. On Home, confirm weekly remaining is ₱475.00. With 2 selected school days, Spendable Today is ₱237.50.
4. Click the Weekly Remaining, Spendable Today, and Today's Expenses icons and read the calculation.
5. Add one expense, then press F5 on `dbo.Transactions` in SSMS and show the new row.
6. Open the bell, then show Settings for the reminder, SMS consent, and browser push.
7. Say clearly that planned savings is held back from the allowance and is not moved to a bank, and that SMS stays skipped until Twilio is configured.

## Sprint Review Checklist (end of every sprint)

- [ ] All PRs reviewed and merged into `develop`; `develop` merged into `main`
- [ ] `dotnet build` succeeds on a fresh clone after copying `appsettings.Example.json` to `appsettings.json`
- [ ] Any new migration is committed, and starting the app updates `BaonWise` on `localhost\SQLEXPRESS`
- [ ] New test cases are in `docs/qa_test_matrix.md`
- [ ] No `appsettings.json`, Gmail password, Google client secret, Twilio token, Web Push private key, `.db` file, or `bin/` / `obj/` folder is committed
- [ ] The team sees a short demo of that sprint's feature on `http://localhost:5155`
