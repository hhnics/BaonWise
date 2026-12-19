# BaonWise Feature Walkthrough

Use this when the panel asks how a feature was built. Open the file named in each step. Speak the explanation under that step.

The sprint plan splits the work. Hanah owns the database and data logic. Jonard owns the controllers, services, and background jobs. Jenelle owns Home, Budget Plan, and Analytics. Jamila owns Transactions, Budgets and Goals, Settings, and the page scripts. If the panel asks who wrote a file, use that split.

---

## 1. Home dashboard

**What the user sees:** Weekly Allowance, Weekly Remaining Balance, Spendable Today, Today's Expenses, Financial Advice, and Today's Budget.

### Step 1. Store the numbers on the user

**File:** `Models/Entities/User.cs`

The weekly allowance, monthly limit, yearly limit, school days, and savings percent are columns on `User`. School days are stored as text in `SchoolDaysCsv`, for example `1,2,3,4,5`.

**Say:** The dashboard does not keep its own copy of the allowance. It reads the signed-in user's row.

### Step 2. Load only that user's records

**File:** `Controllers/HomeController.cs`  
**Action:** `Index`

Home requires a signed-in user. `DashboardPage` calls `GetDashboardAsync` with the user id from the cookie.

**File:** `Services/Finance/EfFinanceService.cs`  
**Method:** `GetDashboardAsync`

The service loads that user, that user's transactions, and the latest notifications. It does not accept a user id from the page.

**Say:** A student cannot open another student's dashboard by changing a number in the address.

### Step 3. Compute the dashboard

**File:** `Services/Finance/DashboardBuilder.cs`  
**Method:** `Build`

This method sums this week's expenses, today's expenses, and the reserved savings. It then calls `FinanceGuidanceCalculator` for the daily guidance and the advice text.

**File:** `Models/ViewModels/DashboardViewModel.cs`

Weekly remaining is:

`Weekly allowance − planned savings − expenses this week`

**File:** `Services/Finance/GuaranteedSavingsCalculator.cs`

Planned savings in pesos is the weekly allowance times the savings percent, divided by 100.

**File:** `Services/FinanceGuidanceCalculator.cs`

The safe daily limit is the allowance after savings, divided by the number of selected school days.

### Step 4. Show the cards

**File:** `Views/Home/Index.cshtml`

- Weekly Allowance shows `Model.WeeklyAllowance`. The label links to Budget Plan.
- Weekly Remaining Balance shows `Model.WeeklyRemainingBalance`. The coin icon shows allowance, minus planned savings, minus this week's expenses.
- Spendable Today divides weekly remaining by the selected day count.
- Today's Expenses adds only today's expenses. Income is not included.
- Financial Advice shows the status and the advice sentence from `SpendingGuidance`.
- Today's Budget compares today's spending with today's limit.

**File:** `wwwroot/js/baonwise.js`  
**Function:** `renderHomePage`

After a save, the page script refreshes the same cards from the latest server data.

**Demo:** Open Home. Click each math icon. Then open `Index.cshtml` and point to the matching card.

---

## 2. Budget planning for weekly, monthly, and annual amounts, with school days

**What the user sees:** Budget Plan, with Weekly, Monthly, and Yearly tabs, an amount field, and school-day selection.

### Step 1. Show the form

**File:** `Views/Home/WeeklyBudget.cshtml`

The page has the period tabs, the amount input `wbAllowanceInput`, and the school-day choices. The Weekly Allowance label jumps to that input.

**File:** `Controllers/HomeController.cs`  
**Action:** `WeeklyBudget`

The action loads the same dashboard model, so the form starts with the saved allowance and limits.

### Step 2. Save from the page

**File:** `wwwroot/js/baonwise.js`

The form submit reads the amount and the checked school days, then posts to `/Home/SaveWeeklyBudget`.

### Step 3. Accept the save on the server

**File:** `Controllers/HomeController.cs`  
**Action:** `SaveWeeklyBudget`

The controller checks the antiforgery token and the input. It uses the signed-in user id. It does not take the user id from the form.

**File:** `Services/Finance/EfFinanceService.cs`  
**Method:** `UpdateBudgetAsync`

The service loads that user and calls `UpdateBudget`.

**File:** `Models/Entities/User.cs`  
**Method:** `UpdateBudget`

Negative amounts are rejected. School days are kept only when the value is from 0 to 6, duplicates are removed, and the days are stored in `SchoolDaysCsv`.

### Step 4. Keep the database rule

**File:** `Data/ApplicationDbContext.cs`

The user table has check constraints so the weekly allowance, monthly limit, and yearly limit cannot be negative.

**File:** `Migrations/20261218121310_YearlyBudgetLimit.cs`

This migration added the yearly limit.

**Say:** Weekly, monthly, and yearly amounts are saved on the user. The school days decide how the weekly amount is split into a daily amount.

**Demo:** Save a weekly allowance and Monday to Friday. Refresh Home. The Weekly Allowance card shows the saved amount. In SSMS, database `BaonWise`:

```sql
SELECT WeeklyAllowance, MonthlyBudgetLimit, YearlyBudgetLimit, SchoolDaysCsv
FROM dbo.Users
WHERE Email = 'your-demo-email';
```

---

## 3. Income and expense management, with filters and search

**What the user sees:** Transactions, Add, Edit, Delete, search, type filter, category filter, date range, and sort.

### Step 1. Show the ledger

**File:** `Views/Home/Transactions.cshtml`

The page contains the search box, the filters, and the transaction table.

**File:** `Controllers/HomeController.cs`  
**Action:** `Transactions`

The action loads the signed-in user's dashboard, including `AllTransactions`.

### Step 2. Create

**File:** `Views/Shared/_AddTransactionModal.cshtml`

The modal collects type, description, amount, category, date, and notes.

**File:** `wwwroot/js/baonwise-complete.js`  
**Function:** `initAddTransactionSystem`

A new row posts to `/Home/AddTransaction`. An edit posts to `/Home/UpdateTransaction/{id}`.

**File:** `Controllers/HomeController.cs`  
**Actions:** `AddTransaction`, `UpdateTransaction`

Invalid input returns a message. A valid save returns the updated dashboard.

**File:** `Services/Finance/EfFinanceService.cs`  
**Method:** `AddTransactionAsync`

The service creates an income or expense for the signed-in user and saves it.

**File:** `Models/Entities/Transaction.cs`

The amount must be greater than zero, and the description cannot be empty. `IncomeTransaction` and `ExpenseTransaction` share the `Transactions` table. The `Kind` column stores `income` or `expense`.

### Step 3. Update and delete

**File:** `Services/Finance/EfFinanceService.cs`  
**Methods:** `UpdateTransactionAsync`, `DeleteTransactionAsync`

Both methods look up the row by transaction id **and** user id. If the row belongs to someone else, the result is not found.

**File:** `wwwroot/js/baonwise.js`

Delete asks for confirmation, then posts to `/Home/DeleteTransaction/{id}`.

**File:** `Controllers/HomeController.cs`  
**Action:** `DeleteTransaction`

### Step 4. Filter and search

**File:** `wwwroot/js/baonwise.js`  
**Function:** `renderTransactionsPage`

Search, type, category, date from, date to, and sort run in the browser on the transactions already loaded for that user. Search checks the description and the notes. The summary totals follow the filtered list.

**Say:** Create, edit, and delete are saved in SQL Server. Search and filters only change which of those saved rows are shown. They do not delete anything.

**Demo:** Add an expense, search for its description, filter by Expense, then edit the amount, then delete it. After the add, show the row in SSMS:

```sql
SELECT Description, Amount, Category, Date, Kind
FROM dbo.Transactions
ORDER BY CreatedAtUtc DESC;
```

---

## 4. Planned savings from 0% to 80%

**What the user sees:** A savings percent on Budgets and Goals. Home then holds that percent back before the daily amount is calculated.

### Step 1. Store the percent

**File:** `Models/Entities/User.cs`  
**Property and method:** `GuaranteedSavingsPercent`, `SetGuaranteedSavingsPercent`

The method rejects a value below 0 or above 80. A new account starts at 0.

**File:** `Data/ApplicationDbContext.cs`

The check constraint keeps the percent from 0 to 80.

**File:** `Migrations/20261218122430_SavingsDefaultZero.cs`

This migration set the default to 0.

### Step 2. Save the percent

**File:** `Views/Home/BudgetsGoals.cshtml`

This page shows the planned-savings explanation. Named savings goals on the same page stay in the browser. They are separate from the percent stored on the user.

**File:** `wwwroot/js/baonwise.js`

The save converts the choice to a percent, caps it at 80, and posts to `/Home/SaveGuaranteedSavings`.

**File:** `Controllers/HomeController.cs`  
**Action:** `SaveGuaranteedSavings`

A percent outside 0 to 80 is rejected.

**File:** `Services/Finance/EfFinanceService.cs`  
**Method:** `SetGuaranteedSavingsAsync`

The service saves the percent on the signed-in user only.

### Step 3. Use the percent in the math

**File:** `Services/Finance/GuaranteedSavingsCalculator.cs`  
**Method:** `Reserve`

Example: a ₱1,000 allowance at 10% reserves ₱100.00. A percent of 0 reserves nothing.

**File:** `Services/Finance/DashboardBuilder.cs`

Weekly remaining subtracts the reserved amount. The daily guidance uses the allowance after that reservation.

**Say:** Planned savings is a reservation in the budget math. BaonWise does not move money to a bank.

**Demo:** Set 10% on a ₱1,000 allowance and 5 school days. Weekly remaining before expenses is ₱900.00. The safe daily limit is ₱180.00.

---

## 5. Analytics for cash flow, category spending, and weekly and monthly trends

**What the user sees:** Net cash flow, highest spending category, spending by category, weekly spending trend, and monthly spending trend.

### Step 1. Open the page

**File:** `Controllers/HomeController.cs`  
**Action:** `Analytics`

The action uses the signed-in user's dashboard. There is no separate analytics controller, and the user id is not taken from the query string.

**File:** `Views/Home/Analytics.cshtml`

The page contains the cash-flow card, the category chart, the weekly trend chart, and the monthly trend chart.

### Step 2. Build the totals

**File:** `Services/Finance/SpendingSummaryCalculator.cs`  
**Method:** `Summarize`

For a date range, it adds income and expenses separately and counts the expense rows.

**File:** `Services/Finance/DashboardBuilder.cs`

The builder creates:

- weekly, monthly, and annual summaries
- category slices from this month's expenses
- monthly cash flow, with income and expenses for each month
- a 7-day spending series, with zero on days that have no expense
- net cash flow: this month's income compared with this month's expenses

**File:** `Models/ViewModels/DashboardViewModel.cs`

These lists are passed to the page as `CashFlowSeries`, `ExpenseBreakdown`, `DailySpendingTrajectory`, `NetCashFlow`, and `SpendingSummaries`.

### Step 3. Draw the charts

**File:** `wwwroot/js/baonwise.js`  
**Functions:** `renderAnalyticsPage`, `renderPageCharts`

The script draws the category chart and the weekly and monthly trend charts from the loaded transactions. A range with no transactions shows an empty state.

**Say:** Analytics uses the same transactions as the Transactions page. If the ledger total and the chart total differ, the chart is wrong. They should match.

**Demo:** Add two expenses in different categories. Open Analytics and show the category chart and the trend. Then add those two amounts by hand and compare.

---

## 6. In-app spending alerts and daily reminders, with optional browser push

**What the user sees:** The bell list, unread count, daily reminder setting, and the browser push control.

### Step 1. Store the alert

**File:** `Models/Entities/BudgetNotification.cs`

An alert stores the user, channel, category, title, message, dedup key, read flag, and delivery status.

**File:** `Data/ApplicationDbContext.cs`

`(UserId, DedupKey)` is unique, so the same alert is not inserted twice.

**File:** `Migrations/20261218103523_NotificationDeliveryAndPush.cs`

This migration added delivery fields and push subscriptions.

**File:** `Models/Entities/PushSubscription.cs`

A push subscription stores the browser endpoint and keys for one user.

### Step 2. Decide which alerts to create

**File:** `Services/Finance/SpendingAlertPlanner.cs`  
**Method:** `Plan`

The planner creates an alert when:

- today's spending is above the safe daily limit
- weekly spending reaches 80% of the weekly allowance
- monthly spending reaches 80% of the monthly limit
- planned savings is greater than zero
- the daily reminder is enabled and the reminder window is open

Each alert gets a stable key, such as `over-today:2026-12-19`. If push is enabled, the planner also prepares a push row.

### Step 3. Save and deliver

**File:** `Services/Notifications/BudgetMonitor.cs`  
**Method:** `SyncAsync`

Home loads the dashboard, and the monitor checks the user's balances. Existing dedup keys are skipped. New alerts are saved, then `NotificationDispatcher` sends push when that channel is on.

**File:** `Services/Notifications/NotificationDispatcher.cs`

Delivery records whether the push was sent, skipped, or failed. A failed push does not stop the in-app alert.

**File:** `Services/Notifications/DailyReminderWorker.cs`

While the app is running, this background service scans users on an interval. The default reminder time is 08:00 Asia/Manila. One reminder key is allowed per day.

**File:** `Program.cs`

`DailyReminderWorker` is registered as a hosted service, so it starts with the app.

### Step 4. Let the user read, delete, and turn push on

**File:** `Views/Shared/_Layout.cshtml`

The header bell shows the unread count.

**File:** `wwwroot/js/baonwise.js`  
**Function:** `renderNotifications`

The list can mark an alert read or delete it.

**File:** `Controllers/HomeController.cs`  
**Actions:** `MarkNotificationRead`, `MarkAllNotificationsRead`, `DeleteNotification`, `SaveAlertSettings`, `PushPublicKey`, `PushSubscribe`

Each action uses the signed-in user id.

**File:** `Views/Home/Settings.cshtml`

Settings has the daily reminder switch and the browser push control.

**File:** `wwwroot/js/baonwise-push.js`  
**File:** `wwwroot/sw.js`

The page asks for notification permission, gets the public key, and saves the browser subscription. The private push key stays on the server.

**File:** `Services/Notifications/WebPushSender.cs`

This sends the browser notification when push is configured.

**Say:** The in-app alert is saved even if the browser blocks push. SMS is not part of the finished app. The server turns SMS off when alert settings are saved.

**Demo:** Open the bell and show one alert. In SSMS:

```sql
SELECT Title, Channel, DedupKey, IsRead, DeliveryStatus
FROM dbo.BudgetNotifications
ORDER BY CreatedAtUtc DESC;
```

Then open Settings and show the reminder and push controls. Do not show the push private key.

---

## Short close

Each feature follows the same path. The page collects the input. The controller checks the signed-in user. The service applies the rule and saves through Entity Framework. SQL Server keeps the row. The dashboard is computed again from that saved data.
