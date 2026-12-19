(function () {
    "use strict";

    const STORAGE_KEY = "baonwise_state_v2";

    const CURRENCIES = {
        PHP: { symbol: "₱" },
        USD: { symbol: "$" },
        EUR: { symbol: "€" },
        GBP: { symbol: "£" },
        JPY: { symbol: "¥" },
        CAD: { symbol: "C$" },
        AUD: { symbol: "A$" }
    };

    const DEFAULT_CATEGORIES = {
        expense: [
            { name: "Food & Groceries", color: "#C47B5A", archived: false },
            { name: "Transportation", color: "#8A4B32", archived: false },
            { name: "Education", color: "#E7A08A", archived: false },
            { name: "Housing & Rent", color: "#B68D6A", archived: false },
            { name: "Bills & Utilities", color: "#4D9470", archived: false },
            { name: "Health & Wellness", color: "#D6A04B", archived: false },
            { name: "Shopping", color: "#827568", archived: false },
            { name: "Entertainment", color: "#D98A73", archived: false },
            { name: "Personal Expenses", color: "#7B5E4E", archived: false },
            { name: "Others", color: "#B08968", archived: false }
        ],
        income: [
            { name: "Allowance", color: "#4D9470", archived: false },
            { name: "Salary", color: "#C47A22", archived: false },
            { name: "Freelance Income", color: "#E2B13C", archived: false },
            { name: "Business Income", color: "#604536", archived: false },
            { name: "Gifts & Other Income", color: "#D6A04B", archived: false }
        ]
    };

    const CHART_PALETTE = ["#C47B5A", "#C47A22", "#8A4B32", "#E7A08A", "#3F8262", "#E2B13C", "#B84A4A"];

    const app = {
        state: null,
        charts: {},
        weekOffset: 0,
        monthOffset: 0,
        yearOffset: 0,
        notifFilter: "all",
        confirmCallback: null
    };

    /* ================= UTILITIES ================= */
    function escapeHtml(text) {
        if (text == null) return "";
        return String(text)
            .replace(/&/g, "&")
            .replace(/</g, "<")
            .replace(/>/g, ">")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "'");
    }

    function toIsoDate(dateObj) {
        const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
        if (Number.isNaN(d.getTime())) return "2026-01-01";
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }

    function parseLocalDate(str) {
        if (!str) return new Date();
        const [y, m, d] = String(str).slice(0, 10).split("-").map(Number);
        return new Date(y || 2026, (m || 1) - 1, d || 1);
    }

    function formatDisplayDate(isoStr) {
        const d = parseLocalDate(isoStr);
        const fmt = app.state?.preferences?.dateFormat || "MMM dd, yyyy";
        if (fmt === "yyyy-MM-dd") return toIsoDate(d);
        if (fmt === "dd/MM/yyyy") {
            return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
        }
        return d.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
    }

    function getCurrencyMeta() {
        const code = app.state?.currencyCode || "PHP";
        return CURRENCIES[code] || CURRENCIES.PHP;
    }

    function formatMoney(amount, withPlus = false, maskIfHidden = true) {
        if (maskIfHidden && app.state?.preferences?.hideBalances) {
            return `${getCurrencyMeta().symbol}••••`;
        }
        const meta = getCurrencyMeta();
        const code = app.state?.currencyCode || "PHP";
        const num = Number(amount || 0);
        const decimals = code === "JPY" ? 0 : 2;
        const absFormatted = Math.abs(num).toLocaleString("en-US", {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
        });
        if (num < 0) return `-${meta.symbol}${absFormatted}`;
        if (withPlus && num > 0) return `+${meta.symbol}${absFormatted}`;
        return `${meta.symbol}${absFormatted}`;
    }

    function isStudentAccount(accountType) {
        return accountType === "Student" || accountType === "Working Student";
    }

    function showToast(message, tone = "info") {
        let container = document.getElementById("bwToastContainer");
        if (!container) {
            container = document.createElement("div");
            container.id = "bwToastContainer";
            container.className = "bw-toast-container";
            container.setAttribute("aria-live", "polite");
            document.body.appendChild(container);
        }
        const toast = document.createElement("div");
        toast.className = `bw-toast is-${tone}`;
        toast.textContent = message;
        container.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = "0";
            toast.style.transition = "opacity 0.25s ease";
            setTimeout(() => toast.remove(), 250);
        }, 3200);
    }

    function openModal(id) {
        const el = document.getElementById(id);
        if (!el) return;
        el.hidden = false;
        el.classList.add("is-open");
        el.setAttribute("aria-hidden", "false");
    }

    function closeModal(id) {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.remove("is-open");
        el.hidden = true;
        el.setAttribute("aria-hidden", "true");
    }

    function initConfirmModal() {
        const okBtn = document.getElementById("bwConfirmOkBtn");
        if (!okBtn || okBtn.dataset.bound) return;
        okBtn.dataset.bound = "1";
        const dismiss = () => {
            app.confirmCallback = null;
            closeModal("bwConfirmModalBackdrop");
        };
        okBtn.addEventListener("click", () => {
            const action = app.confirmCallback;
            app.confirmCallback = null;
            closeModal("bwConfirmModalBackdrop");
            if (typeof action === "function") action();
        });
        document.getElementById("bwConfirmCancelBtn")?.addEventListener("click", dismiss);
        document.getElementById("bwConfirmCloseBtn")?.addEventListener("click", dismiss);
        document.getElementById("bwConfirmModalBackdrop")?.addEventListener("click", (event) => {
            if (event.target.id === "bwConfirmModalBackdrop") dismiss();
        });
    }

    function ensureBudgetCollections() {
        if (!app.state) return;
        if (!Array.isArray(app.state.savingsGoals)) app.state.savingsGoals = [];
        if (!Array.isArray(app.state.categoryBudgets)) app.state.categoryBudgets = [];
    }

    function initModalDismiss() {
        if (document.body.dataset.modalDismissBound) return;
        document.body.dataset.modalDismissBound = "1";
        document.addEventListener("click", (event) => {
            const closer = event.target.closest(".js-close-modal");
            if (closer) {
                event.preventDefault();
                const modalId = closer.getAttribute("data-modal");
                if (modalId) closeModal(modalId);
                return;
            }
            if (event.target.classList && event.target.classList.contains("bw-modal-backdrop")) {
                closeModal(event.target.id);
            }
        });
        document.addEventListener("keydown", (event) => {
            if (event.key !== "Escape") return;
            document.querySelectorAll(".bw-modal-backdrop.is-open").forEach((modal) => closeModal(modal.id));
        });
    }

    function closeAllModals() {
        document.querySelectorAll(".bw-modal-backdrop.is-open").forEach((m) => {
            m.classList.remove("is-open");
            m.setAttribute("aria-hidden", "true");
        });
    }

    function openConfirmModal(title, message, onConfirm) {
        const titleEl = document.getElementById("bwConfirmTitle");
        const msgEl = document.getElementById("bwConfirmMessage");
        if (titleEl) titleEl.textContent = title;
        if (msgEl) msgEl.textContent = message;
        app.confirmCallback = onConfirm;
        if (document.getElementById("bwConfirmModalBackdrop")) {
            openModal("bwConfirmModalBackdrop");
        } else if (window.confirm(`${title}\n\n${message}`)) {
            if (typeof onConfirm === "function") onConfirm();
        }
    }

    function getBudgetStatus(spent, limit) {
        if (!limit || limit <= 0) return { pct: 0, exactPct: 0, label: "No Active Budget", tone: "slate" };
        const exactPct = (spent / limit) * 100;
        const pct = Math.round(exactPct);
        if (exactPct > 100) return { pct, exactPct, label: "Over Budget", tone: "danger" };
        if (exactPct === 100) return { pct: 100, exactPct, label: "Limit Reached", tone: "danger" };
        if (exactPct >= 80) return { pct, exactPct, label: "Approaching Limit", tone: "warning" };
        return { pct, exactPct, label: "Healthy", tone: "success" };
    }

    /* ================= PASSWORD EYE TOGGLE ================= */
    function applyEyeToggleState(btn, showText) {
        const targetId = btn.getAttribute("data-target");
        const input = targetId ? document.getElementById(targetId) : null;
        if (!input) return;

        input.disabled = false;
        input.readOnly = false;
        input.type = showText ? "text" : "password";
        input.setAttribute("type", showText ? "text" : "password");

        btn.setAttribute("data-visible", String(showText));
        btn.setAttribute("aria-pressed", String(showText));
        btn.setAttribute("aria-label", showText ? "Hide password" : "Show password");
        btn.setAttribute("title", showText ? "Hide password" : "Show password");

        const slashIcon = btn.querySelector(".bw-eye-off");
        const openIcon = btn.querySelector(".bw-eye-open");
        if (slashIcon) {
            slashIcon.hidden = showText;
            slashIcon.style.display = showText ? "none" : "inline-flex";
        }
        if (openIcon) {
            openIcon.hidden = !showText;
            openIcon.style.display = showText ? "inline-flex" : "none";
        }
    }

    function initPasswordToggles() {
        document.querySelectorAll(".js-toggle-password").forEach((btn) => {
            const targetId = btn.getAttribute("data-target");
            const input = targetId ? document.getElementById(targetId) : null;
            applyEyeToggleState(btn, input ? input.type === "text" : false);
        });

        document.addEventListener("click", (e) => {
            const btn = e.target.closest(".js-toggle-password");
            if (!btn) return;
            const targetId = btn.getAttribute("data-target");
            const input = targetId ? document.getElementById(targetId) : null;
            if (!input) return;
            const nextShow = input.type === "password";
            applyEyeToggleState(btn, nextShow);
        });
    }

    /* ================= STATE MANAGEMENT ================= */
    function readInitialServerState() {
        const el = document.getElementById("baonwiseInitialState");
        if (!el) return null;
        try { return JSON.parse(el.textContent); } catch { return null; }
    }

    function cloneDefaultCategories() {
        return {
            expense: DEFAULT_CATEGORIES.expense.map((c) => ({ ...c })),
            income: DEFAULT_CATEGORIES.income.map((c) => ({ ...c }))
        };
    }

    function normalizeCategoryList(list, type) {
        if (!Array.isArray(list)) return DEFAULT_CATEGORIES[type].map((c) => ({ ...c }));
        if (list.length === 0) return [];
        return list.map((item, idx) => typeof item === "string"
            ? { name: item, color: CHART_PALETTE[idx % CHART_PALETTE.length], archived: false }
            : { name: item.name, color: item.color || CHART_PALETTE[idx % CHART_PALETTE.length], archived: Boolean(item.archived) });
    }

    function createDefaultStateFromServer(serverData) {
        const student = serverData?.student || {};
        const txs = (serverData?.allTransactions || []).map((t) => ({
            id: t.id,
            description: t.description,
            category: t.category === "Food & Baon" ? "Food & Groceries" : (t.category === "School Supplies" ? "Education" : t.category),
            date: String(t.date).slice(0, 10),
            type: t.type,
            amount: Number(t.amount),
            notes: t.notes || ""
        }));

        return {
            isCustomProfile: false,
            student: {
                fullName: student.fullName || "J",
                preferredName: student.firstName || "J",
                email: student.email || "student@baonwise.ph",
                mobileNumber: student.mobileNumber || "",
                accountType: student.accountType || "Student",
                school: student.school || "State University",
                course: student.course || "BS Computer Science",
                yearLevel: student.yearLevel || "2nd Year",
                occupation: "",
                incomeSource: "Allowance",
                incomeFrequency: "weekly",
                avatarDataUrl: ""
            },
            budgetConfig: {
                period: "weekly",
                customDays: 14,
                weekStartDay: 1,
                autoRenew: true,
                carryUnused: false
            },
            weeklyAllowance: Number(serverData?.weeklyAllowance ?? 0),
            monthlyLimit: Number(serverData?.monthlyBudgetLimit?.limitAmount ?? 0),
            yearlyBudget: Number(serverData?.yearlyBudgetLimit ?? 0),
            schoolDays: Array.isArray(serverData?.schoolDays) ? serverData.schoolDays : [],
            currencyCode: localStorage.getItem("baonwise_currency") || "PHP",
            themePreference: localStorage.getItem("baonwise_theme_pref") || "light",
            preferences: {
                dateFormat: "MMM dd, yyyy",
                timezone: "Asia/Manila",
                reducedMotion: false,
                hideBalances: false
            },
            savingsPlan: {
                enabled: true,
                paused: false,
                mode: "percentage",
                value: Number(serverData?.guaranteedSavings?.percent ?? 0),
                emergencyTarget: 5000,
                contributionFrequency: "weekly",
                suggestUnusedTransfer: true,
                showOnDashboard: true
            },
            categories: cloneDefaultCategories(),
            transactions: txs,
            categoryBudgets: [
                { id: "cb-1", category: "Food & Groceries", limit: 3500 },
                { id: "cb-2", category: "Transportation", limit: 1500 }
            ],
            savingsGoals: [
                {
                    id: "sg-1",
                    name: "Emergency Fund",
                    targetAmount: 5000,
                    currentAmount: 1800,
                    plannedContribution: 250,
                    targetDate: "",
                    isEmergency: true,
                    archived: false,
                    history: [
                        { date: toIsoDate(new Date()), type: "deposit", amount: 1800, note: "Initial balance" }
                    ]
                }
            ],
            notifPrefs: {
                inApp: true,
                daily: true,
                weekly: true,
                budget: true,
                bills: true,
                goals: true,
                summaries: false,
                hideAmounts: false,
                preferredTime: "08:00",
                quietHours: "22:00 – 07:00",
                smsOptIn: false
            },
            notifications: []
        };
    }

    function isDefaultSeedGoals(list) {
        return Array.isArray(list) && list.length === 1 && list[0].id === "sg-1" && Number(list[0].currentAmount) === 1800;
    }

    function isDefaultSeedBudgets(list) {
        return Array.isArray(list) && list.length === 2 && list[0].id === "cb-1" && list[1].id === "cb-2";
    }

    function saveState() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(app.state));
        } catch (err) {
            console.error("Could not save state:", err);
        }
    }

    function loadState() {
        const serverData = readInitialServerState();
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                const serverEmail = (serverData?.student?.email || "").trim().toLowerCase();
                const savedEmail = (parsed?.student?.email || "").trim().toLowerCase();
                const sameAccount = !serverEmail || !savedEmail || serverEmail === savedEmail;
                    if (parsed && parsed.student && sameAccount) {
                    const def = createDefaultStateFromServer(serverData);
                    app.state = {
                        ...def,
                        ...parsed,
                        student: { ...def.student, ...parsed.student, email: def.student.email, preferredName: def.student.preferredName, fullName: def.student.fullName, mobileNumber: def.student.mobileNumber },
                        budgetConfig: { ...def.budgetConfig, ...(parsed.budgetConfig || {}) },
                        preferences: { ...def.preferences, ...(parsed.preferences || {}) },
                        savingsPlan: { ...def.savingsPlan, ...(parsed.savingsPlan || {}), value: def.savingsPlan.value, mode: "percentage" },
                        notifPrefs: { ...def.notifPrefs, ...(parsed.notifPrefs || {}) },
                        categories: {
                            expense: normalizeCategoryList(parsed.categories?.expense, "expense"),
                            income: normalizeCategoryList(parsed.categories?.income, "income")
                        },
                        transactions: def.transactions,
                        weeklyAllowance: def.weeklyAllowance,
                        monthlyLimit: def.monthlyLimit,
                        yearlyBudget: def.yearlyBudget,
                        schoolDays: def.schoolDays
                    };
                    if (serverData && isDefaultSeedGoals(app.state.savingsGoals)) app.state.savingsGoals = [];
                    if (serverData && isDefaultSeedBudgets(app.state.categoryBudgets)) app.state.categoryBudgets = [];
                    const liveTheme = localStorage.getItem("baonwise_theme_pref");
                    if (liveTheme) app.state.themePreference = liveTheme;
                    return;
                }
            }
        } catch {
            // Fallback
        }
        app.state = createDefaultStateFromServer(serverData);
        saveState();
    }

    /* ================= THEME & CHROME SYNC ================= */
    function resolveEffectiveTheme(pref) {
        if (pref === "system") {
            return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        }
        return pref === "dark" ? "dark" : "light";
    }

    function paintTheme(pref) {
        const choice = pref || "light";
        const effective = resolveEffectiveTheme(choice);
        try {
            localStorage.setItem("baonwise_theme_pref", choice);
            localStorage.setItem("baonwise_persistent_theme", effective);
        } catch (err) {
            console.error("Could not save theme:", err);
        }
        if (app.state) {
            app.state.themePreference = choice;
            if (app.state.preferences) app.state.preferences.theme = choice;
            saveState();
        }
        document.documentElement.setAttribute("data-theme", effective);
        document.documentElement.setAttribute("data-bw-mode", effective);
        document.documentElement.style.colorScheme = effective;
        if (document.body) {
            document.body.setAttribute("data-theme", effective);
            document.body.classList.toggle("bw-force-dark", effective === "dark");
            document.body.classList.toggle("bw-force-light", effective !== "dark");
            document.body.classList.toggle("dark-mode", effective === "dark");
            document.body.classList.toggle("bw-dark", effective === "dark");
        }
        document.querySelectorAll('input[name="setThemeMode"]').forEach((radio) => {
            radio.checked = radio.value === choice;
        });
        const themeBtn = document.getElementById("themeToggleBtn");
        if (themeBtn) {
            themeBtn.setAttribute("aria-pressed", effective === "dark" ? "true" : "false");
            const sunSpan = themeBtn.querySelector(".bw-theme-icon-sun");
            const moonSpan = themeBtn.querySelector(".bw-theme-icon-moon");
            if (!sunSpan && !moonSpan) {
                themeBtn.innerHTML = effective === "dark"
                    ? '<svg class="bw-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/></svg>'
                    : '<svg class="bw-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';
            }
        }
        if (document.body) {
            try { renderPageCharts(); } catch (err) { /* charts are optional on this page */ }
        }
        return effective;
    }

    window.BaonWiseTheme = {
        apply: paintTheme,
        resolve: resolveEffectiveTheme
    };

    function applyTheme(pref) {
        paintTheme(pref);
        document.documentElement.setAttribute("data-reduced-motion", String(Boolean(app.state?.preferences?.reducedMotion)));
    }

    function syncProfileChrome() {
        const s = app.state?.student || { preferredName: "J", accountType: "Student" };
        const name = (s.preferredName || "J").trim();
        const initials = name.slice(0, 2).toUpperCase();
        const subtitle = isStudentAccount(s.accountType)
            ? ([s.course, s.yearLevel].filter(Boolean).join(" • ") || s.accountType)
            : (s.occupation || s.accountType || "Personal Account");

        document.querySelectorAll(".js-student-name").forEach((el) => { el.textContent = name; });
        document.querySelectorAll(".js-student-program").forEach((el) => { el.textContent = subtitle; });
        document.querySelectorAll(".js-student-role").forEach((el) => {
            el.textContent = s.accountType || "Student";
        });

        document.querySelectorAll(".js-student-avatar").forEach((el) => {
            if (s.avatarDataUrl) {
                el.innerHTML = `<img src="${s.avatarDataUrl}" alt="${escapeHtml(name)}" />`;
            } else {
                el.textContent = initials;
            }
        });

        const meta = getCurrencyMeta();
        document.querySelectorAll(".js-currency-symbol").forEach((el) => { el.textContent = meta.symbol; });
        const curSel = document.getElementById("globalCurrencySelect");
        if (curSel) curSel.value = app.state?.currencyCode || "PHP";
    }

    /* ================= CALCULATIONS ================= */
    function computePlannedSavings(baseAmount) {
        const sp = app.state?.savingsPlan;
        if (!sp || !sp.enabled || sp.paused || baseAmount <= 0 || sp.value <= 0) return 0;
        if (sp.mode === "percentage") {
            return Number((baseAmount * (Math.min(80, sp.value) / 100)).toFixed(2));
        }
        return Math.min(baseAmount, Number(sp.value));
    }

    function getWeekBounds(offsetWeeks = 0) {
        const today = new Date();
        const todayZero = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        const weekStartDay = Number(app.state?.budgetConfig?.weekStartDay ?? 1);
        const diff = (todayZero.getDay() - weekStartDay + 7) % 7;
        const start = new Date(todayZero);
        start.setDate(todayZero.getDate() - diff + offsetWeeks * 7);
        const end = new Date(start);
        end.setDate(start.getDate() + 6);
        return { start, end, todayZero };
    }

    function computeWeeklyMetrics(offsetWeeks = 0) {
        const { start, end, todayZero } = getWeekBounds(offsetWeeks);
        const startIso = toIsoDate(start);
        const endIso = toIsoDate(end);
        const todayIso = toIsoDate(todayZero);

        const txIso = (t) => String(t.date || "").slice(0, 10);
        const isIncomeTx = (t) => {
            const type = String(t.type || "").toLowerCase();
            return type === "income" || type === "inflow";
        };
        const weekTxs = (app.state?.transactions || []).filter((t) => {
            const iso = txIso(t);
            return iso >= startIso && iso <= endIso;
        });
        const weekExpenses = weekTxs.filter((t) => !isIncomeTx(t));
        const weekIncomeTxs = weekTxs.filter(isIncomeTx);
        const weeklyIncome = weekIncomeTxs.reduce((sum, t) => sum + Number(t.amount), 0);
        const weeklySpent = weekExpenses.reduce((sum, t) => sum + t.amount, 0);
        const spentToday = weekExpenses.filter((t) => txIso(t) === todayIso).reduce((sum, t) => sum + t.amount, 0);
        const baseWeeklyAllowance = Number(app.state?.weeklyAllowance || 0);
        const weeklyAllowance = baseWeeklyAllowance + weeklyIncome;
        const plannedSavings = computePlannedSavings(weeklyAllowance);
        const spendableBudget = Math.max(0, weeklyAllowance - plannedSavings);
        const weeklyRemaining = spendableBudget - weeklySpent;

        const schoolDays = app.state?.schoolDays || [];
        const days = Array.from({ length: 7 }, (_, idx) => {
            const d = new Date(start);
            d.setDate(start.getDate() + idx);
            const iso = toIsoDate(d);
            const dow = d.getDay();
            const isSchoolDay = schoolDays.includes(dow);
            const isToday = iso === todayIso;
            const isPast = d < todayZero;
            const daySpent = weekExpenses.filter((t) => txIso(t) === iso).reduce((sum, t) => sum + t.amount, 0);
            return { date: d, iso, dow, isSchoolDay, isToday, isPast, daySpent };
        });

        const remainingApplicableDays = days.filter((d) => d.isSchoolDay && !d.isPast).length;
        const isApplicableToday = schoolDays.includes(todayZero.getDay());
        const isStudent = isStudentAccount(app.state?.student?.accountType);
        const dayNoun = isStudent ? "school days" : "budget days";

        const equalDaily = schoolDays.length > 0
            ? Math.round((spendableBudget / schoolDays.length) * 100) / 100
            : 0;

        let dailyAllowance = 0;
        let remainingToday = 0;
        let statusNote = "";
        let badge = "On Pace";
        let adviceTone = "slate";
        let headline = "";
        let tip = "";

        if (weeklyAllowance <= 0) {
            statusNote = "No active budget set";
            badge = "No Active Budget";
            headline = "Set a budget to unlock daily guidance";
            tip = "Configure your budget amount in Budget Plan or Settings to calculate your daily target.";
        } else if (schoolDays.length === 0) {
            statusNote = `No applicable ${dayNoun} selected`;
            badge = "Setup Needed";
            headline = `Select your active ${isStudent ? "school" : "budget"} days`;
            tip = "Choose at least one active day so the weekly allowance can be divided equally.";
        } else {
            dailyAllowance = equalDaily;
            remainingToday = isApplicableToday ? Math.round((dailyAllowance - spentToday) * 100) / 100 : 0;
            if (offsetWeeks === 0 && dailyAllowance > 0 && spentToday > dailyAllowance) {
                const high = spentToday >= dailyAllowance * 2;
                adviceTone = "danger";
                badge = high ? "Unusually high spending" : "Over today's limit";
                headline = badge;
                tip = `You have spent ${formatMoney(spentToday)} today, above the ${formatMoney(dailyAllowance)} guidance.`;
            } else if (weeklyRemaining < 0) {
                statusNote = "Budget exceeded";
                adviceTone = "danger";
                badge = "Over Budget";
                headline = "Budget limit exceeded";
                tip = `You are over your spendable budget by ${formatMoney(Math.abs(weeklyRemaining), false, false)}. Each school day is still ${formatMoney(dailyAllowance, false, false)}.`;
            } else if (offsetWeeks === 0 && !isApplicableToday) {
                badge = "Off Day";
                headline = `${formatMoney(dailyAllowance, false, false)} per remaining day`;
                tip = `Today is marked as a non-${isStudent ? "school" : "working"} day. Keep spending minimal to protect your ${formatMoney(weeklyRemaining, false, false)} balance.`;
            } else if (app.state?.student?.incomeFrequency === "irregular") {
                badge = "Irregular Income";
                headline = `${formatMoney(dailyAllowance, false, false)} recommended today`;
                tip = `With irregular income, keeping a buffer is key. You have ${formatMoney(remainingToday, false, false)} left in today's suggested limit.`;
            } else {
                badge = "On Pace";
                headline = `${formatMoney(dailyAllowance, false, false)} recommended today`;
                const splitNoun = schoolDays.length === 1 ? dayNoun.replace("days", "day") : dayNoun;
                tip = `Today's limit is ${formatMoney(dailyAllowance, false, false)}, the allowance after savings split across ${schoolDays.length} ${splitNoun}. You spent ${formatMoney(spentToday, false, false)}, so ${formatMoney(remainingToday, false, false)} is left today.`;
            }
            statusNote = `Equal share across ${schoolDays.length} ${schoolDays.length === 1 ? dayNoun.replace("days", "day") : dayNoun}`;
        }

        return {
            start, end, days, weeklyAllowance, baseWeeklyAllowance, plannedSavings, spendableBudget,
            weeklyIncome, weeklyIncomeCount: weekIncomeTxs.length,
            weeklySpent, weeklyRemaining, spentToday, remainingToday,
            remainingSchoolDays: remainingApplicableDays, dailyAllowance,
            expenseCount: weekExpenses.length, statusNote, badge, adviceTone, headline, tip
        };
    }

    function computeMonthlyMetrics() {
        const now = new Date();
        const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
        const monthlyTxs = (app.state?.transactions || []).filter((t) => String(t.date || "").slice(0, 7) === ym);
        const incomeTxs = monthlyTxs.filter((t) => {
            const type = String(t.type || "").toLowerCase();
            return type === "income" || type === "inflow";
        });
        const expenseTxs = monthlyTxs.filter((t) => !incomeTxs.includes(t));
        const monthlyIncome = incomeTxs.reduce((s, t) => s + t.amount, 0);
        const monthlyExpenses = expenseTxs.reduce((s, t) => s + t.amount, 0);
        return {
            monthlyTxs, incomeTxs, expenseTxs,
            monthlyIncome, monthlyExpenses,
            incomeCount: incomeTxs.length,
            expenseCount: expenseTxs.length,
            budgetStatus: getBudgetStatus(monthlyExpenses, app.state?.monthlyLimit)
        };
    }

    /* ================= RULE-BASED ADVICE & NOTIFICATIONS ================= */
    function generateDailyAdvice() {
        const weekly = computeWeeklyMetrics(0);
        const monthly = computeMonthlyMetrics();
        const s = app.state?.student || {};
        const name = s.preferredName || "J";
        const txs = app.state?.transactions || [];

        if (txs.length === 0) {
            return { tag: "Getting Started", text: `Hi, ${name}! Record your first income or expense and set a budget to receive tailored financial guidance.` };
        }
        if (app.state.monthlyLimit > 0 && monthly.budgetStatus.exactPct >= 100) {
            return { tag: "Budget Alert", text: `Hi, ${name}! You've reached ${Math.round(monthly.budgetStatus.exactPct)}% of your monthly budget. Pause optional purchases and review upcoming bills.` };
        }
        if (app.state.monthlyLimit > 0 && monthly.budgetStatus.exactPct >= 80) {
            return { tag: "Approaching Limit", text: `Hi, ${name}! You've used ${Math.round(monthly.budgetStatus.exactPct)}% of your budget. Review your upcoming expenses before making optional purchases.` };
        }
        if (s.incomeFrequency === "irregular") {
            return { tag: "Irregular Income", text: "Your recorded income is currently irregular. Consider keeping a portion available in your emergency fund for future essential expenses." };
        }

        const cats = {};
        if (weekly.expenseCount > 0) {
            txs.filter((t) => t.type === "expense" && t.date >= toIsoDate(weekly.start) && t.date <= toIsoDate(weekly.end))
                .forEach((t) => { cats[t.category] = (cats[t.category] || 0) + t.amount; });
        }
        const topCat = Object.entries(cats).sort((a, b) => b[1] - a[1])[0];
        if (topCat && weekly.weeklySpent > 0 && (topCat[1] / weekly.weeklySpent) >= 0.45) {
            return { tag: "Category Insight", text: `Your ${topCat[0].toLowerCase()} expenses are your largest spending category this week.` };
        }

        if (isStudentAccount(s.accountType)) {
            if (weekly.remainingSchoolDays > 0 && weekly.weeklyRemaining > 0 && weekly.weeklyRemaining < weekly.weeklyAllowance * 0.3) {
                return { tag: "School-Day Pacing", text: `You still have ${weekly.remainingSchoolDays} school day(s) remaining. Make sure to reserve enough money for transportation and meals.` };
            }
            return {
                tag: s.accountType === "Working Student" ? "Work & Study Balance" : "Allowance Habit",
                text: s.accountType === "Working Student"
                    ? "Separate your essential school and commute costs from work income, and set aside a steady share for savings."
                    : "Setting aside your transportation fare first helps protect your daily meal budget and leaves room for savings."
            };
        }

        return { tag: "Smart Habit", text: "Review your top spending categories weekly and move unused budget into a savings goal." };
    }

    function evaluateNotifications() {
        if (!app.state) return;
        const prefs = app.state.notifPrefs || {};
        if (prefs.inApp === false) {
            app.state.notifications = [];
            renderNotifications();
            return;
        }

        const monthly = computeMonthlyMetrics();
        const weekly = computeWeeklyMetrics(0);
        const existingMap = new Map((app.state.notifications || []).map((n) => [n.key, n]));
        const nowTime = new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
        const amtText = (val) => formatMoney(val, false, false);

        const candidates = [];
        const ymKey = `${new Date().getFullYear()}-${new Date().getMonth() + 1}`;

        if (prefs.weekly && weekly.weeklyAllowance <= 0) {
            candidates.push({
                key: "weekly-not-set",
                category: "reminders",
                title: "Budget not configured",
                message: "Set your budget amount in Budget Plan or Settings to unlock daily pacing.",
                href: "/Home/WeeklyBudget",
                time: nowTime
            });
        }

        if (prefs.daily && weekly.dailyAllowance > 0 && weekly.spentToday > weekly.dailyAllowance) {
            candidates.push({
                key: `daily-exceeded-${toIsoDate(new Date())}`,
                category: "budget",
                title: "Daily target exceeded",
                message: `Today's spend (${amtText(weekly.spentToday)}) passed your ${amtText(weekly.dailyAllowance)} target.`,
                href: "/Home/WeeklyBudget",
                time: nowTime
            });
        }

        if (prefs.budget && app.state.monthlyLimit > 0) {
            const exact = monthly.budgetStatus.exactPct;
            if (exact > 100) {
                candidates.push({
                    key: `monthly-over-${ymKey}`,
                    category: "budget",
                    title: "Over Monthly Budget",
                    message: `You've used ${Math.round(exact)}% of your ${amtText(app.state.monthlyLimit)} monthly limit.`,
                    href: "/Home/BudgetsGoals",
                    time: nowTime
                });
            } else if (exact === 100) {
                candidates.push({
                    key: `monthly-reached-${ymKey}`,
                    category: "budget",
                    title: "Monthly Limit Reached",
                    message: `You've reached 100% of your ${amtText(app.state.monthlyLimit)} monthly limit.`,
                    href: "/Home/BudgetsGoals",
                    time: nowTime
                });
            } else if (exact >= 80) {
                candidates.push({
                    key: `monthly-approaching-${ymKey}`,
                    category: "budget",
                    title: "Approaching Budget Limit",
                    message: `You've used ${Math.round(exact)}% of your monthly limit. Review upcoming expenses.`,
                    href: "/Home/BudgetsGoals",
                    time: nowTime
                });
            }
        }

        if (prefs.goals) {
            (app.state.savingsGoals || []).filter((g) => !g.archived).forEach((g) => {
                if (g.targetAmount > 0) {
                    const pct = (g.currentAmount / g.targetAmount) * 100;
                    [100, 75, 50, 25].some((m) => {
                        if (pct >= m) {
                            candidates.push({
                                key: `goal-milestone-${g.id}-${m}`,
                                category: "savings",
                                title: m === 100 ? "Savings goal completed!" : `${m}% Savings Milestone`,
                                message: `"${g.name}" reached ${m}% (${amtText(g.currentAmount)} of ${amtText(g.targetAmount)}).`,
                                href: "/Home/BudgetsGoals",
                                time: nowTime
                            });
                            return true;
                        }
                        return false;
                    });
                }
            });
        }

        if (app.state.isCustomProfile) {
            candidates.push({
                key: "account-session-active",
                category: "account",
                title: "Personalized workspace active",
                message: `Signed in as ${app.state.student.preferredName} (${app.state.student.accountType}).`,
                href: "/Home/Settings",
                time: nowTime
            });
        }

        app.state.notifications = candidates.map((c) => {
            const prev = existingMap.get(c.key);
            return prev ? { ...c, read: prev.read, dismissed: prev.dismissed, time: prev.time || c.time } : { ...c, read: false, dismissed: false };
        });
        saveState();
        renderNotifications();
    }

    function renderNotifications() {
        const listEl = document.getElementById("notificationList");
        const badgeEl = document.getElementById("notifUnreadBadge");
        const countEl = document.getElementById("notifCountText");
        if (!listEl) return;

        const allVisible = (app.state?.notifications || []).filter((n) => !n.dismissed);
        const unreadCount = allVisible.filter((n) => !n.read).length;

        if (badgeEl) {
            badgeEl.textContent = String(unreadCount);
            badgeEl.hidden = unreadCount === 0;
        }
        if (countEl) {
            countEl.textContent = `${unreadCount} unread`;
        }

        const filtered = allVisible.filter((n) => {
            if (app.notifFilter === "unread") return !n.read;
            if (app.notifFilter !== "all") return n.category === app.notifFilter;
            return true;
        });

        if (filtered.length === 0) {
            listEl.innerHTML = `<div class="bw-notif-empty">No notifications in this view.</div>`;
            return;
        }

        listEl.innerHTML = filtered.map((n) => `
            <div class="bw-notif-item ${n.read ? "" : "is-unread"}" data-href="${escapeHtml(n.href || "/")}" data-key="${escapeHtml(n.key)}">
                <div class="bw-notif-item-body">
                    <div class="bw-notif-item-title">${escapeHtml(n.title)}</div>
                    <div class="bw-notif-item-msg">${escapeHtml(n.message)}</div>
                    <div class="bw-notif-time">${escapeHtml(n.time || "")} • ${escapeHtml(n.category)}</div>
                </div>
                <div class="bw-notif-item-actions">
                    ${!n.read ? `<button type="button" class="bw-notif-mini-btn js-notif-read" data-key="${escapeHtml(n.key)}" title="Mark as read" aria-label="Mark as read">✓</button>` : ""}
                    <button type="button" class="bw-notif-mini-btn js-notif-dismiss" data-key="${escapeHtml(n.key)}" title="Dismiss" aria-label="Dismiss">×</button>
                </div>
            </div>
        `).join("");
    }

    /* ================= CHARTS HELPER ================= */
    function getChartColors() {
        const isDark = document.documentElement.getAttribute("data-theme") === "dark";
        return {
            text: isDark ? "#f3f0ea" : "#28343E",
            muted: isDark ? "#b0a497" : "#827568",
            grid: isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(40, 52, 62, 0.07)",
            slate: "#C47A22",
            dusty: "#E7A08A",
            espresso: "#8A4B32",
            cardBg: isDark ? "#261D19" : "#FBF6F0"
        };
    }

    function destroyChart(key) {
        if (app.charts[key]) {
            app.charts[key].destroy();
            app.charts[key] = null;
        }
    }

    function renderAnalyticsPage() {
        if (!document.getElementById("anNetCashFlow") || !app.state) return;
        const range = document.getElementById("analyticsRangeSelect")?.value || "this-month";
        const customWrap = document.getElementById("analyticsCustomDates");
        if (customWrap) customWrap.hidden = range !== "custom";

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        let start = new Date(today);
        let end = new Date(today);
        if (range === "this-month") start = new Date(today.getFullYear(), today.getMonth(), 1);
        else if (range === "last-30") start.setDate(start.getDate() - 29);
        else if (range === "last-7") start.setDate(start.getDate() - 6);
        else if (range === "all-time") start = new Date(2000, 0, 1);
        else {
            const fromVal = document.getElementById("analyticsFromDate")?.value;
            const toVal = document.getElementById("analyticsToDate")?.value;
            if (fromVal) start = parseLocalDate(fromVal);
            if (toVal) end = parseLocalDate(toVal);
            if (start > end) { const swap = start; start = end; end = swap; }
        }

        const startIso = toIsoDate(start);
        const endIso = toIsoDate(end);
        const txs = (app.state.transactions || []).filter((t) => String(t.date).slice(0, 10) >= startIso && String(t.date).slice(0, 10) <= endIso);
        const income = txs.filter((t) => t.type === "income").reduce((sum, t) => sum + Number(t.amount), 0);
        const expenseTx = txs.filter((t) => t.type !== "income");
        const expenses = expenseTx.reduce((sum, t) => sum + Number(t.amount), 0);
        const setText = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
        setText("anNetCashFlow", formatMoney(income - expenses));
        setText("anInOutSummary", `In ${formatMoney(income, false, false)} • Out ${formatMoney(expenses, false, false)}`);
        setText("anSavingsRate", income > 0 ? `${Math.max(0, Math.round(((income - expenses) / income) * 100))}%` : "0%");
        const catTotals = {};
        expenseTx.forEach((t) => { catTotals[t.category || "Other"] = (catTotals[t.category || "Other"] || 0) + Number(t.amount); });
        const top = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0];
        setText("anTopCategory", top ? top[0] : "—");
        setText("anTopCategoryAmount", top ? formatMoney(top[1]) : "No expenses in range");
        const dayCount = Math.max(1, Math.round((end - start) / 86400000) + 1);
        setText("anDailyAverage", formatMoney(expenses / dayCount));

        if (typeof Chart === "undefined") return;
        const colors = getChartColors();
        const meta = getCurrencyMeta();
        const axis = {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { labels: { color: colors.text } } },
            scales: {
                x: { ticks: { color: colors.muted }, grid: { display: false } },
                y: { ticks: { color: colors.muted, callback: (v) => `${meta.symbol}${v}` }, grid: { color: colors.grid } }
            }
        };
        const showChart = (canvasId, emptyId, key, hasData, build) => {
            const canvas = document.getElementById(canvasId);
            const empty = document.getElementById(emptyId);
            if (!canvas) return;
            destroyChart(key);
            if (!hasData) { if (empty) empty.hidden = false; return; }
            if (empty) empty.hidden = true;
            app.charts[key] = build(canvas);
        };

        const byMonth = {};
        txs.forEach((t) => {
            const ym = String(t.date).slice(0, 7);
            if (!byMonth[ym]) byMonth[ym] = { income: 0, expenses: 0 };
            if (t.type === "income") byMonth[ym].income += Number(t.amount);
            else byMonth[ym].expenses += Number(t.amount);
        });
        const monthKeys = Object.keys(byMonth).sort();
        const monthLabel = (key) => {
            const [y, m] = key.split("-").map(Number);
            return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" });
        };
        showChart("anIncomeExpenseChart", "anIncomeExpenseEmpty", "anBar", monthKeys.length > 0, (canvas) => new Chart(canvas, {
            type: "bar",
            data: {
                labels: monthKeys.map(monthLabel),
                datasets: [
                    { label: "Income", data: monthKeys.map((k) => byMonth[k].income), backgroundColor: colors.slate, borderRadius: 6 },
                    { label: "Expenses", data: monthKeys.map((k) => byMonth[k].expenses), backgroundColor: colors.dusty, borderRadius: 6 }
                ]
            },
            options: axis
        }));

        const entries = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
        const legend = document.getElementById("anCategoryLegend");
        showChart("anCategoryChart", "anCategoryEmpty", "anDonut", entries.length > 0, (canvas) => new Chart(canvas, {
            type: "doughnut",
            data: {
                labels: entries.map((e) => e[0]),
                datasets: [{ data: entries.map((e) => e[1]), backgroundColor: entries.map((_, i) => CHART_PALETTE[i % CHART_PALETTE.length]), borderColor: colors.cardBg, borderWidth: 2 }]
            },
            options: { responsive: true, maintainAspectRatio: false, cutout: "68%", plugins: { legend: { display: false } } }
        }));
        if (legend) {
            const total = entries.reduce((sum, entry) => sum + entry[1], 0);
            legend.innerHTML = entries.map(([cat, amt], i) => {
                const pct = total > 0 ? Math.round((amt / total) * 100) : 0;
                return `<div class="bw-legend-row"><span class="bw-legend-label"><span class="bw-legend-dot" style="background-color:${CHART_PALETTE[i % CHART_PALETTE.length]};"></span><span>${escapeHtml(cat)}</span></span><span><strong>${formatMoney(amt)}</strong> <span class="bw-muted-xs">(${pct}%)</span></span></div>`;
            }).join("");
        }

        const byWeek = {};
        expenseTx.forEach((t) => {
            const date = parseLocalDate(t.date);
            const monday = new Date(date);
            monday.setDate(date.getDate() - ((date.getDay() + 6) % 7));
            const key = toIsoDate(monday);
            byWeek[key] = (byWeek[key] || 0) + Number(t.amount);
        });
        const weekKeys = Object.keys(byWeek).sort();
        const lineOptions = { ...axis, plugins: { legend: { display: false } } };
        showChart("anWeeklyTrendChart", "anWeeklyTrendEmpty", "anWeek", weekKeys.length > 0, (canvas) => new Chart(canvas, {
            type: "line",
            data: { labels: weekKeys.map((k) => formatDisplayDate(k)), datasets: [{ data: weekKeys.map((k) => byWeek[k]), borderColor: colors.slate, tension: 0.3 }] },
            options: lineOptions
        }));
        showChart("anMonthlyTrendChart", "anMonthlyTrendEmpty", "anMonth", expenses > 0 && monthKeys.length > 0, (canvas) => new Chart(canvas, {
            type: "line",
            data: { labels: monthKeys.map((k) => monthLabel(k)), datasets: [{ data: monthKeys.map((k) => byMonth[k].expenses), borderColor: colors.espresso, tension: 0.3 }] },
            options: lineOptions
        }));
    }

    function initAnalyticsEvents() {
        const select = document.getElementById("analyticsRangeSelect");
        if (!select || select.dataset.bound) return;
        select.dataset.bound = "1";
        select.addEventListener("change", renderAnalyticsPage);
        document.getElementById("analyticsFromDate")?.addEventListener("change", renderAnalyticsPage);
        document.getElementById("analyticsToDate")?.addEventListener("change", renderAnalyticsPage);
    }

    function renderPageCharts() {
        if (typeof Chart === "undefined") return;
        const page = document.body.getAttribute("data-page");
        if (page === "Home") renderHomeCharts();
        if (page === "Analytics" && typeof renderAnalyticsPage === "function") renderAnalyticsPage();
    }

    /* ================= HOME PAGE ================= */
    function renderHomePage() {
        document.querySelectorAll(".bw-dashboard .bw-grid-kpi").forEach((row, index) => {
            if (index > 0) row.remove();
        });
        const panel = document.getElementById("homeInsightsPanel");
        const toggle = document.getElementById("toggleHomeInsightsBtn");
        if (panel && toggle && toggle.getAttribute("aria-expanded") !== "true") panel.hidden = true;
        const s = app.state.student;
        const greetingEl = document.getElementById("welcomeGreeting");
        if (greetingEl) greetingEl.textContent = `Hi, ${s.preferredName || "J"}!`;

        const weekly = computeWeeklyMetrics(0);
        const monthly = computeMonthlyMetrics();
        const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
        const dayWord = isStudentAccount(s.accountType) ? "school days" : "budget days";
        const daysLeftWord = weekly.remainingSchoolDays === 1 ? dayWord.replace("days", "day") : dayWord;

        setTxt("kpiBudgetPeriodPill", `Active ${app.state.budgetConfig.period} budget`.replace(/^\w/, (c) => c.toUpperCase()));
        setTxt("kpiWeeklyAllowance", formatMoney(weekly.weeklyAllowance));
        setTxt("kpiWeeklyRemaining", formatMoney(weekly.weeklyRemaining));
        setTxt("kpiRemainingMathAllowance", formatMoney(weekly.baseWeeklyAllowance));
        setTxt("kpiRemainingMathIncome", `+ ${formatMoney(weekly.weeklyIncome)}`);
        setTxt("kpiRemainingMathSavings", `− ${formatMoney(weekly.plannedSavings)}`);
        setTxt("kpiBudgetPeriodPill", weekly.weeklyIncome > 0
            ? `Includes ${formatMoney(weekly.weeklyIncome)} income this week`
            : "Active Weekly Budget");
        setTxt("kpiRemainingMathSpent", `− ${formatMoney(weekly.weeklySpent)}`);
        setTxt("kpiRemainingMathTotal", `= ${formatMoney(weekly.weeklyRemaining)}`);
        setTxt("kpiDaysLeftText", `${weekly.remainingSchoolDays} ${daysLeftWord} left this week`);
        const todayIso = toIsoDate(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()));
        const todayTxs = (app.state.transactions || []).filter((tx) => String(tx.date || "").slice(0, 10) === todayIso);
        const todayExpenseTxs = todayTxs.filter((tx) => String(tx.type || "").toLowerCase() !== "income");
        const todayExpenses = todayExpenseTxs.reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

        paintSpendableToday(weekly, setTxt, dayWord);
        setTxt("kpiMonthlyExpenses", formatMoney(todayExpenses));
        setTxt("kpiExpenseCount", `${todayExpenseTxs.length} expense log(s) today`);
        renderTodayExpensesMath(todayExpenseTxs, todayExpenses);

        setTxt("guidanceHeadline", "Financial Advice");
        setTxt("guidanceTipText", weekly.tip);
        const adviceBadge = document.getElementById("guidanceStatusBadge");
        if (adviceBadge) {
            adviceBadge.textContent = weekly.badge;
            adviceBadge.className = `bw-status-badge is-${weekly.adviceTone || "slate"}`;
        }
        const adviceCard = document.querySelector(".bw-guidance-card");
        if (adviceCard) adviceCard.classList.toggle("is-alert", weekly.adviceTone === "danger");
        const adviceCopy = document.getElementById("guidanceTipText");
        if (adviceCopy) adviceCopy.setAttribute("role", weekly.adviceTone === "danger" ? "alert" : "status");
        const overspent = weekly.remainingToday < 0;
        setTxt("guidanceRemainingLabel", overspent ? "Overspent Today" : "Remaining Today");
        const remainEl = document.getElementById("guidanceRemainingToday");
        if (remainEl) {
            const shownRemaining = overspent ? Math.abs(weekly.remainingToday) : weekly.remainingToday;
            remainEl.textContent = formatMoney(shownRemaining);
            remainEl.classList.toggle("is-negative", overspent);
        }

        const todayLimit = Number(weekly.dailyAllowance || 0);
        const todaySpent = Number(weekly.spentToday || 0);
        const todayHasLimit = todayLimit > 0;
        const todayPct = todayHasLimit ? Math.round((todaySpent / todayLimit) * 100) : 0;
        const todayRem = todayLimit - todaySpent;
        const todayTone = !todayHasLimit ? "slate" : todaySpent > todayLimit ? "danger" : todayPct >= 80 ? "warning" : "success";
        setTxt("budgetLimitSpent", formatMoney(todaySpent));
        setTxt("budgetLimitCap", formatMoney(todayLimit));
        setTxt("budgetLimitPercentText", todayHasLimit ? `${todayPct}% of today's limit used` : "No daily limit set");
        setTxt("budgetLimitRemainingText", !todayHasLimit
            ? "Set a weekly budget to get a daily limit"
            : todayRem >= 0 ? `Remaining: ${formatMoney(todayRem)}` : `Over by: ${formatMoney(Math.abs(todayRem))}`);
        const fill = document.getElementById("budgetLimitProgressFill");
        if (fill) { fill.style.width = `${Math.min(100, todayPct)}%`; fill.className = `bw-progress-fill is-${todayTone}`; }
        const badge = document.getElementById("budgetLimitStatusBadge");
        if (badge) {
            badge.textContent = !todayHasLimit ? "No daily limit" : todaySpent > todayLimit ? "Over today" : "On pace";
            badge.className = `bw-status-badge is-${todayTone}`;
        }

        const advice = generateDailyAdvice();
        setTxt("dailyAdviceTag", advice.tag);
        setTxt("dailyAdviceText", advice.text);

        const spCard = document.getElementById("homeSavingsPlanCard");
        if (spCard) {
            spCard.hidden = !app.state.savingsPlan.showOnDashboard;
            if (!spCard.hidden) {
                const totalSaved = (app.state.savingsGoals || []).filter((g) => !g.archived).reduce((sum, g) => sum + g.currentAmount, 0);
                setTxt("homePlannedSavingsVal", formatMoney(weekly.plannedSavings));
                setTxt("homeSpendableBudgetVal", formatMoney(weekly.spendableBudget));
                setTxt("homeTotalSavedVal", formatMoney(totalSaved));
            }
        }

        const net = monthly.monthlyIncome - monthly.monthlyExpenses;
        const rate = monthly.monthlyIncome > 0 ? ((net / monthly.monthlyIncome) * 100).toFixed(1) : "0";
        const netEl = document.getElementById("netCashFlowAmount");
        if (netEl) {
            netEl.textContent = formatMoney(net, true);
            netEl.className = `bw-netflow-amount ${net >= 0 ? "is-positive" : "is-negative"}`;
        }
        const netBadge = document.getElementById("netCashFlowBadge");
        if (netBadge) {
            netBadge.textContent = net >= 0 ? "Healthy Surplus" : "Monthly Deficit";
            netBadge.className = `bw-status-badge ${net >= 0 ? "is-success" : "is-danger"}`;
        }
        setTxt("netCashFlowInflow", formatMoney(monthly.monthlyIncome));
        setTxt("netCashFlowOutflow", formatMoney(monthly.monthlyExpenses));
        setTxt("netCashFlowSavingsRate", `${rate}%`);

        const recent = todayTxs.slice().sort((a, b2) => String(b2.date).localeCompare(String(a.date)));
        const tbody = document.getElementById("recentTransactionsTbody");
        const wrap = document.getElementById("recentTransactionsTableWrap");
        const empty = document.getElementById("recentTransactionsEmpty");
        if (tbody && wrap && empty) {
            if (recent.length === 0) {
                wrap.hidden = true;
                empty.hidden = false;
            } else {
                wrap.hidden = false;
                empty.hidden = true;
                tbody.innerHTML = recent.map((tx) => {
                    const isInc = tx.type === "income";
                    return `
                        <tr>
                            <td><div class="bw-tx-title">${escapeHtml(tx.description)}</div>${tx.notes ? `<div class="bw-tx-note">${escapeHtml(tx.notes)}</div>` : ""}</td>
                            <td><span class="bw-cat-chip">${escapeHtml(tx.category)}</span></td>
                            <td class="bw-muted-sm">${formatDisplayDate(tx.date)}</td>
                            <td><span class="bw-type-badge ${isInc ? "is-income" : "is-expense"}">${isInc ? "Income" : "Expense"}</span></td>
                            <td class="bw-text-right bw-tx-amount ${isInc ? "is-positive" : "is-negative"}">${formatMoney(isInc ? tx.amount : -tx.amount, true)}</td>
                        </tr>
                    `;
                }).join("");
            }
        }

        renderHomeCharts();
        evaluateNotifications();
    }

    function renderHomeCharts() {
        if (typeof Chart === "undefined") return;
        const colors = getChartColors();
        const meta = getCurrencyMeta();
        const txs = app.state?.transactions || [];

        const barCanvas = document.getElementById("incomeExpenseBarChart");
        const barEmpty = document.getElementById("incomeExpenseEmpty");
        if (barCanvas && barEmpty) {
            destroyChart("homeBar");
            if (txs.length === 0) { barEmpty.hidden = false; }
            else {
                barEmpty.hidden = true;
                const byMonth = {};
                txs.forEach((t) => {
                    const ym = t.date.slice(0, 7);
                    if (!byMonth[ym]) byMonth[ym] = { income: 0, expenses: 0 };
                    if (t.type === "income") byMonth[ym].income += t.amount;
                    else byMonth[ym].expenses += t.amount;
                });
                const keys = Object.keys(byMonth).sort();
                const labels = keys.map((k) => {
                    const [y, m] = k.split("-").map(Number);
                    return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" });
                });
                app.charts.homeBar = new Chart(barCanvas, {
                    type: "bar",
                    data: {
                        labels,
                        datasets: [
                            { label: "Income", data: keys.map((k) => Number(byMonth[k].income.toFixed(2))), backgroundColor: colors.slate, borderRadius: 6 },
                            { label: "Expenses", data: keys.map((k) => Number(byMonth[k].expenses.toFixed(2))), backgroundColor: colors.dusty, borderRadius: 6 }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { position: "top", align: "end", labels: { color: colors.text, font: { family: "DM Sans", weight: "600" } } } },
                        scales: {
                            x: { grid: { display: false }, ticks: { color: colors.muted } },
                            y: { grid: { color: colors.grid }, ticks: { color: colors.muted, callback: (v) => `${meta.symbol}${v}` } }
                        }
                    }
                });
            }
        }

        const donutCanvas = document.getElementById("expenseBreakdownDonutChart");
        const donutEmpty = document.getElementById("expenseDonutEmpty");
        const legendEl = document.getElementById("expenseBreakdownLegend");
        if (donutCanvas && donutEmpty && legendEl) {
            destroyChart("homeDonut");
            const monthly = computeMonthlyMetrics();
            const catTotals = {};
            monthly.expenseTxs.forEach((t) => { catTotals[t.category] = (catTotals[t.category] || 0) + t.amount; });
            const entries = Object.entries(catTotals).sort((a, b2) => b2[1] - a[1]);
            if (entries.length === 0) { donutEmpty.hidden = false; legendEl.innerHTML = ""; }
            else {
                donutEmpty.hidden = true;
                const total = entries.reduce((s, e) => s + e[1], 0);
                app.charts.homeDonut = new Chart(donutCanvas, {
                    type: "doughnut",
                    data: {
                        labels: entries.map((e) => e[0]),
                        datasets: [{ data: entries.map((e) => e[1]), backgroundColor: entries.map((_, i) => CHART_PALETTE[i % CHART_PALETTE.length]), borderColor: colors.cardBg, borderWidth: 2 }]
                    },
                    options: { responsive: true, maintainAspectRatio: false, cutout: "70%", plugins: { legend: { display: false } } }
                });
                legendEl.innerHTML = entries.map(([cat, amt], i) => {
                    const pct = total > 0 ? Math.round((amt / total) * 100) : 0;
                    return `<div class="bw-legend-row"><span class="bw-legend-label"><span class="bw-legend-dot" style="background-color:${CHART_PALETTE[i % CHART_PALETTE.length]};"></span><span>${escapeHtml(cat)}</span></span><span class="bw-legend-val"><strong>${formatMoney(amt)}</strong><span class="bw-muted-xs">(${pct}%)</span></span></div>`;
                }).join("");
            }
        }

        const lineCanvas = document.getElementById("dailyTrajectoryLineChart");
        const lineEmpty = document.getElementById("dailyTrendEmpty");
        if (lineCanvas && lineEmpty) {
            destroyChart("homeLine");
            const today = new Date();
            const days = Array.from({ length: 7 }, (_, i) => {
                const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i);
                const iso = toIsoDate(d);
                return { label: d.toLocaleDateString("en-US", { month: "short", day: "2-digit" }), sum: txs.filter((t) => t.type === "expense" && t.date === iso).reduce((s, t) => s + t.amount, 0) };
            });
            if (days.every((d) => d.sum === 0)) { lineEmpty.hidden = false; }
            else {
                lineEmpty.hidden = true;
                app.charts.homeLine = new Chart(lineCanvas, {
                    type: "line",
                    data: {
                        labels: days.map((d) => d.label),
                        datasets: [{ label: "Daily Expenses", data: days.map((d) => d.sum), borderColor: colors.slate, backgroundColor: "rgba(196, 122, 34, 0.22)", fill: true, tension: 0.35, pointRadius: 4, pointBackgroundColor: colors.espresso }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: {
                            x: { grid: { display: false }, ticks: { color: colors.muted, font: { size: 11 } } },
                            y: { grid: { color: colors.grid }, ticks: { color: colors.muted, callback: (v) => `${meta.symbol}${v}` } }
                        }
                    }
                });
            }
        }
    }

    /* ================= BUDGET PLAN PAGE ================= */
    function planView() {
        const saved = app.state?.budgetConfig?.planView;
        if (saved === "weekly" || saved === "monthly" || saved === "yearly") return saved;
        const period = app.state?.budgetConfig?.period;
        return period === "monthly" || period === "yearly" ? period : "weekly";
    }

    function isIncomeRow(t) {
        const type = String(t.type || "").toLowerCase();
        return type === "income" || type === "inflow";
    }

    function rowsBetween(start, end) {
        const startIso = toIsoDate(start);
        const endIso = toIsoDate(end);
        return (app.state?.transactions || []).filter((t) => {
            const iso = String(t.date || "").slice(0, 10);
            return iso >= startIso && iso <= endIso;
        });
    }

    function paintBreakdown(rows, emptyLabel) {
        const bdEl = document.getElementById("wbBreakdownList");
        if (!bdEl) return;
        const expenseCats = {};
        const incomeCats = {};
        rows.forEach((t) => {
            const income = isIncomeRow(t);
            const name = t.category || (income ? "Allowance" : "Other");
            const bucket = income ? incomeCats : expenseCats;
            bucket[name] = (bucket[name] || 0) + Number(t.amount);
        });
        const entries = [
            ...Object.entries(incomeCats).map(([cat, amt]) => ({ cat, amt, income: true })),
            ...Object.entries(expenseCats).map(([cat, amt]) => ({ cat, amt, income: false }))
        ].sort((a, b) => b.amt - a.amt);
        bdEl.innerHTML = entries.length === 0
            ? `<div class="bw-empty-state">${emptyLabel}</div>`
            : entries.map((row) => `<div class="bw-breakdown-row"><strong>${escapeHtml(row.cat)}</strong><span class="${row.income ? "is-positive" : "is-negative"}"><strong>${row.income ? "+" : ""}${formatMoney(row.amt)}</strong></span></div>`).join("");
    }

    function renderWeeklyBudgetPage() {
        const view = planView();
        const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
        const symbol = document.querySelector(".js-currency-symbol")?.textContent || "₱";
        document.querySelectorAll("#wbPeriodSwitch [data-period]").forEach((btn) => {
            const on = btn.getAttribute("data-period") === view;
            btn.classList.toggle("bw-btn-primary", on);
            btn.classList.toggle("bw-btn-secondary", !on);
            btn.setAttribute("aria-pressed", on ? "true" : "false");
        });
        const schoolBlock = document.getElementById("wbSchoolDaysBlock");
        if (schoolBlock) schoolBlock.hidden = view !== "weekly";
        document.querySelector(".bw-grid-monitoring")?.classList.toggle("is-single-field", view !== "weekly");
        const periodWord = view === "monthly" ? "month" : view === "yearly" ? "year" : "week";
        document.getElementById("wbPrevWeekBtn")?.setAttribute("aria-label", `Previous ${periodWord}`);
        document.getElementById("wbNextWeekBtn")?.setAttribute("aria-label", `Next ${periodWord}`);
        const grid = document.getElementById("wbCalendarGrid");
        if (grid) grid.classList.toggle("is-months", view === "yearly");

        if (view === "weekly") {
            const m = computeWeeklyMetrics(app.weekOffset);
            const dayWord = isStudentAccount(app.state.student.accountType) ? "school day(s)" : "budget day(s)";
            setTxt("wbAllowancePill", "Weekly Target");
            setTxt("wbAllowanceKpiLabel", "Weekly Allowance");
            setTxt("wbSpentKpiLabel", "Total Weekly Expenses");
            setTxt("wbRemainingKpiLabel", "Weekly Remaining Balance");
            setTxt("wbPaceKpiLabel", "Daily School-Day Allowance");
            setTxt("wbConfigTitle", "Weekly Allowance & School Days");
            setTxt("wbAllowanceFieldLabel", `Weekly budget (${symbol})`);
            setTxt("wbSpentStatLabel", "Spent Today");
            setTxt("wbDaysStatLabel", "Selected School Days");
            setTxt("wbCalendarNote", "Toggle school days directly on the calendar to recalculate your daily baon allocation.");
            setTxt("wbBreakdownTitle", "Weekly Spending Breakdown");
            setTxt("wbBreakdownNote", "Category totals for the selected week");
            setTxt("wbThisWeekBtn", "This Week");
            setTxt("wbWeeklyAllowanceVal", formatMoney(m.weeklyAllowance));
            setTxt("wbWeeklySpentVal", formatMoney(m.weeklySpent));
            setTxt("wbWeekTxCount", `${m.expenseCount} expense(s) this week`);
            setTxt("wbWeeklyRemainingVal", formatMoney(m.weeklyRemaining));
            setTxt("wbRemainingSchoolDaysText", `${m.remainingSchoolDays} ${dayWord} remaining`);
            setTxt("wbDailyAllowanceVal", formatMoney(m.dailyAllowance));
            setTxt("wbDailyStatusNote", m.statusNote);
            setTxt("wbGuidanceTitle", m.headline);
            setTxt("wbGuidanceCopy", m.tip);
            setTxt("wbGuidanceBadge", m.badge);
            setTxt("wbSpentTodayVal", formatMoney(m.spentToday));
            setTxt("wbSelectedDaysCount", `${(app.state.schoolDays || []).length} day(s)`);
            const allowInput = document.getElementById("wbAllowanceInput");
            if (allowInput && document.activeElement !== allowInput) allowInput.value = m.baseWeeklyAllowance;
            document.querySelectorAll("#wbSchoolDaysChips input").forEach((cb) => {
                cb.checked = (app.state.schoolDays || []).includes(Number(cb.value));
            });
            const rangeTitle = document.getElementById("wbCalendarRangeTitle");
            if (rangeTitle) {
                const fmt = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
                rangeTitle.textContent = `${fmt(m.start)} – ${fmt(m.end)}, ${m.end.getFullYear()}`;
            }
            if (grid) {
                grid.innerHTML = m.days.map((d) => {
                    const dayName = d.date.toLocaleDateString("en-US", { weekday: "short" });
                    const dayDate = d.date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
                    const allocText = d.isSchoolDay && !d.isPast && m.dailyAllowance > 0 ? formatMoney(m.dailyAllowance) : "—";
                    return `
                        <div class="bw-day-card ${d.isSchoolDay ? "is-school-day" : ""} ${d.isToday ? "is-today" : ""}">
                            <div class="bw-day-card-top">
                                <div>
                                    <div class="bw-day-name">${dayName} ${d.isToday ? '<span class="bw-pill bw-pill-soft">Today</span>' : ""}</div>
                                    <div class="bw-day-date">${dayDate}</div>
                                </div>
                            </div>
                            <button type="button" class="bw-day-toggle-btn js-toggle-school-day" data-dow="${d.dow}">
                                ${d.isSchoolDay ? (isStudentAccount(app.state.student.accountType) ? "School Day" : "Active Day") : "Off Day"}
                            </button>
                            <div class="bw-day-metrics">
                                <div><span class="bw-muted-xs">Target:</span> <strong>${allocText}</strong></div>
                                <div><span class="bw-muted-xs">Spent:</span> <strong>${formatMoney(d.daySpent)}</strong></div>
                            </div>
                        </div>
                    `;
                }).join("");
            }
            paintBreakdown(rowsBetween(m.start, m.end), "No expenses recorded for this week yet.");
            return;
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayIso = toIsoDate(today);
        let start;
        let end;
        let budget;
        let noun;
        if (view === "monthly") {
            const base = new Date(today.getFullYear(), today.getMonth() + (app.monthOffset || 0), 1);
            start = new Date(base.getFullYear(), base.getMonth(), 1);
            end = new Date(base.getFullYear(), base.getMonth() + 1, 0);
            budget = Number(app.state.monthlyLimit) || 0;
            noun = "month";
        } else {
            const year = today.getFullYear() + (app.yearOffset || 0);
            start = new Date(year, 0, 1);
            end = new Date(year, 11, 31);
            budget = Number(app.state.yearlyBudget) || 0;
            noun = "year";
        }
        const periodRows = rowsBetween(start, end);
        const expenses = periodRows.filter((t) => !isIncomeRow(t));
        const spent = expenses.reduce((sum, t) => sum + Number(t.amount), 0);
        const budgetIsSet = budget > 0;
        const shownSpent = budgetIsSet ? spent : 0;
        const remaining = budgetIsSet ? budget - spent : 0;
        const spentToday = expenses.filter((t) => String(t.date || "").slice(0, 10) === todayIso).reduce((sum, t) => sum + Number(t.amount), 0);
        const currentPeriod = view === "monthly" ? app.monthOffset === 0 : app.yearOffset === 0;

        setTxt("wbWeeklyAllowanceVal", formatMoney(budget));
        setTxt("wbWeeklySpentVal", formatMoney(shownSpent));
        setTxt("wbWeekTxCount", budgetIsSet ? `${expenses.length} expense(s) this ${noun}` : `No ${noun}ly budget set`);
        setTxt("wbWeeklyRemainingVal", formatMoney(remaining));
        setTxt("wbBreakdownTitle", view === "monthly" ? "Monthly Spending Breakdown" : "Yearly Spending Breakdown");
        setTxt("wbBreakdownNote", `Category totals for the selected ${noun}`);
        setTxt("wbAllowanceFieldLabel", `${view === "monthly" ? "Monthly" : "Yearly"} budget (${symbol})`);
        const allowInput = document.getElementById("wbAllowanceInput");
        if (allowInput && document.activeElement !== allowInput) allowInput.value = budget;

        if (view === "monthly") {
            const daysInMonth = end.getDate();
            const daysLeft = currentPeriod ? Math.max(1, daysInMonth - today.getDate() + 1) : daysInMonth;
            const daily = budget > 0 ? Math.max(0, (currentPeriod ? budget - (spent - spentToday) : budget) / daysLeft) : 0;
            setTxt("wbAllowancePill", "Monthly Target");
            setTxt("wbAllowanceKpiLabel", "Monthly Budget");
            setTxt("wbSpentKpiLabel", "Total Monthly Expenses");
            setTxt("wbRemainingKpiLabel", "Monthly Remaining Balance");
            setTxt("wbPaceKpiLabel", "Daily Budget");
            setTxt("wbConfigTitle", "Monthly Budget");
            setTxt("wbDailyAllowanceVal", formatMoney(daily));
            setTxt("wbDailyStatusNote", currentPeriod ? `Across ${daysLeft} day(s) left` : `Across ${daysInMonth} days`);
            setTxt("wbRemainingSchoolDaysText", budget > 0 ? `${Math.round((spent / budget) * 100)}% of this month used` : "No monthly budget set");
            setTxt("wbSpentStatLabel", "Spent Today");
            setTxt("wbDaysStatLabel", "Days Left");
            setTxt("wbSpentTodayVal", formatMoney(currentPeriod ? spentToday : spent));
            setTxt("wbSelectedDaysCount", `${currentPeriod ? daysLeft : daysInMonth} day(s)`);
            setTxt("wbCalendarNote", "Each day shows that day's spending against an even share of the monthly budget.");
            setTxt("wbThisWeekBtn", "This Month");
            const rangeTitle = document.getElementById("wbCalendarRangeTitle");
            if (rangeTitle) rangeTitle.textContent = start.toLocaleDateString("en-US", { month: "long", year: "numeric" });
            const weekStart = Number(app.state?.budgetConfig?.weekStartDay ?? 1);
            const lead = (start.getDay() - weekStart + 7) % 7;
            const cells = Array.from({ length: lead }, () => null);
            for (let day = 1; day <= daysInMonth; day++) cells.push(new Date(start.getFullYear(), start.getMonth(), day));
            if (grid) {
                grid.innerHTML = cells.map((date) => {
                    if (!date) return `<div class="bw-day-card" aria-hidden="true" style="visibility:hidden"></div>`;
                    const iso = toIsoDate(date);
                    const daySpent = expenses.filter((t) => String(t.date || "").slice(0, 10) === iso).reduce((sum, t) => sum + Number(t.amount), 0);
                    return `
                        <div class="bw-day-card ${iso === todayIso ? "is-today" : ""}">
                            <div class="bw-day-card-top">
                                <div>
                                    <div class="bw-day-name">${date.toLocaleDateString("en-US", { weekday: "short" })} ${iso === todayIso ? '<span class="bw-pill bw-pill-soft">Today</span>' : ""}</div>
                                    <div class="bw-day-date">${date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</div>
                                </div>
                            </div>
                            <div class="bw-day-metrics">
                                <div><span class="bw-muted-xs">Target:</span> <strong>${budget > 0 ? formatMoney(budget / daysInMonth) : "—"}</strong></div>
                                <div><span class="bw-muted-xs">Spent:</span> <strong>${budgetIsSet ? formatMoney(daySpent) : "—"}</strong></div>
                            </div>
                        </div>
                    `;
                }).join("");
            }
        } else {
            const monthsLeft = currentPeriod ? Math.max(1, 12 - today.getMonth()) : 12;
            const monthlyShare = budget > 0 ? budget / 12 : 0;
            setTxt("wbAllowancePill", "Yearly Target");
            setTxt("wbAllowanceKpiLabel", "Yearly Budget");
            setTxt("wbSpentKpiLabel", "Total Yearly Expenses");
            setTxt("wbRemainingKpiLabel", "Yearly Remaining Balance");
            setTxt("wbPaceKpiLabel", "Monthly Share");
            setTxt("wbConfigTitle", "Yearly Budget");
            setTxt("wbDailyAllowanceVal", formatMoney(monthlyShare));
            setTxt("wbDailyStatusNote", "Even share across 12 months");
            setTxt("wbRemainingSchoolDaysText", budget > 0 ? `${Math.round((spent / budget) * 100)}% of this year used` : "No yearly budget set");
            setTxt("wbSpentStatLabel", "Spent This Year");
            setTxt("wbDaysStatLabel", "Months Left");
            setTxt("wbSpentTodayVal", formatMoney(shownSpent));
            setTxt("wbSelectedDaysCount", `${monthsLeft} month(s)`);
            setTxt("wbCalendarNote", "Each month shows spending against an even share of the yearly budget.");
            setTxt("wbThisWeekBtn", "This Year");
            const rangeTitle = document.getElementById("wbCalendarRangeTitle");
            if (rangeTitle) rangeTitle.textContent = String(start.getFullYear());
            if (grid) {
                grid.innerHTML = Array.from({ length: 12 }, (_, month) => {
                    const monthStart = new Date(start.getFullYear(), month, 1);
                    const monthEnd = new Date(start.getFullYear(), month + 1, 0);
                    const monthSpent = expenses.filter((t) => {
                        const iso = String(t.date || "").slice(0, 10);
                        return iso >= toIsoDate(monthStart) && iso <= toIsoDate(monthEnd);
                    }).reduce((sum, t) => sum + Number(t.amount), 0);
                    const isNow = currentPeriod && month === today.getMonth();
                    return `
                        <div class="bw-day-card ${isNow ? "is-today" : ""}">
                            <div class="bw-day-card-top">
                                <div>
                                    <div class="bw-day-name">${monthStart.toLocaleDateString("en-US", { month: "long" })} ${isNow ? '<span class="bw-pill bw-pill-soft">Now</span>' : ""}</div>
                                    <div class="bw-day-date">${start.getFullYear()}</div>
                                </div>
                            </div>
                            <div class="bw-day-metrics">
                                <div><span class="bw-muted-xs">Target:</span> <strong>${budget > 0 ? formatMoney(monthlyShare) : "—"}</strong></div>
                                <div><span class="bw-muted-xs">Spent:</span> <strong>${budgetIsSet ? formatMoney(monthSpent) : "—"}</strong></div>
                            </div>
                        </div>
                    `;
                }).join("");
            }
        }

        if (budget <= 0) {
            setTxt("wbGuidanceBadge", "No Active Budget");
            setTxt("wbGuidanceTitle", `Set a ${noun}ly budget`);
            setTxt("wbGuidanceCopy", `Enter a ${noun}ly amount and save it. Home still uses the weekly allowance for daily pacing.`);
        } else if (remaining < 0) {
            setTxt("wbGuidanceBadge", "Over Budget");
            setTxt("wbGuidanceTitle", `${formatMoney(Math.abs(remaining))} over this ${noun}`);
            setTxt("wbGuidanceCopy", `You've spent ${formatMoney(spent)} of your ${formatMoney(budget)} ${noun}ly budget.`);
        } else {
            setTxt("wbGuidanceBadge", spent / budget >= 0.8 ? "Watch Spending" : "On Pace");
            setTxt("wbGuidanceTitle", `${formatMoney(remaining)} left this ${noun}`);
            setTxt("wbGuidanceCopy", `You've spent ${formatMoney(spent)} of your ${formatMoney(budget)} ${noun}ly budget.`);
        }
        paintBreakdown(budgetIsSet ? periodRows : periodRows.filter((t) => isIncomeRow(t)), budgetIsSet ? `No expenses recorded for this ${noun} yet.` : `Save a ${noun}ly budget to track spending here.`);
    }

    function saveBudgetToServer() {
        const token = document.querySelector('#addTransactionForm input[name="__RequestVerificationToken"]')?.value || "";
        if (!token) return;
        const server = readInitialServerState();
        const monthly = Number(app.state.monthlyLimit ?? server?.monthlyBudgetLimit?.limitAmount ?? 0);
        const yearly = Number(app.state.yearlyBudget ?? server?.yearlyBudgetLimit ?? 0);
        fetch("/Home/SaveWeeklyBudget", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json", "RequestVerificationToken": token },
            body: JSON.stringify({
                weeklyAllowance: Number(app.state.weeklyAllowance) || 0,
                monthlyBudgetLimit: monthly,
                yearlyBudgetLimit: yearly,
                schoolDays: app.state.schoolDays || []
            })
        }).catch(() => { /* the on-screen budget still updated */ });
    }

    function shiftPlan(direction) {
        const view = planView();
        if (view === "monthly") app.monthOffset = direction === 0 ? 0 : (app.monthOffset || 0) + direction;
        else if (view === "yearly") app.yearOffset = direction === 0 ? 0 : (app.yearOffset || 0) + direction;
        else app.weekOffset = direction === 0 ? 0 : (app.weekOffset || 0) + direction;
        renderWeeklyBudgetPage();
    }

    function focusWeeklyAllowanceEditor(forceWeekly) {
        const input = document.getElementById("wbAllowanceInput");
        if (!input || !app.state) return;
        if (forceWeekly && planView() !== "weekly") {
            app.state.budgetConfig = app.state.budgetConfig || {};
            app.state.budgetConfig.planView = "weekly";
            saveState();
            renderWeeklyBudgetPage();
        }
        const view = planView();
        if (view === "monthly") input.value = app.state.monthlyLimit ?? "";
        else if (view === "yearly") input.value = app.state.yearlyBudget ?? "";
        else input.value = app.state.weeklyAllowance ?? "";
        const card = input.closest(".bw-card") || input;
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        input.focus();
        input.select();
        input.classList.add("is-edit-target");
        window.setTimeout(() => input.classList.remove("is-edit-target"), 1800);
    }

    function initWeeklyBudgetEvents() {
        document.getElementById("wbAllowanceKpiLabel")?.addEventListener("click", (e) => {
            e.preventDefault();
            focusWeeklyAllowanceEditor(planView() === "weekly");
        });
        if (window.location.hash === "#wbAllowanceInput") {
            window.setTimeout(() => focusWeeklyAllowanceEditor(true), 60);
        }
        document.getElementById("wbPeriodSwitch")?.addEventListener("click", (e) => {
            const btn = e.target.closest("[data-period]");
            if (!btn || !app.state) return;
            app.state.budgetConfig = app.state.budgetConfig || {};
            app.state.budgetConfig.planView = btn.getAttribute("data-period");
            saveState();
            renderWeeklyBudgetPage();
        });
        document.getElementById("wbAllowanceForm")?.addEventListener("submit", (e) => {
            e.preventDefault();
            const val = parseFloat(document.getElementById("wbAllowanceInput")?.value || "0");
            if (Number.isNaN(val) || val < 0) { showToast("Enter a valid non-negative budget.", "danger"); return; }
            const view = planView();
            if (view === "monthly") app.state.monthlyLimit = val;
            else if (view === "yearly") app.state.yearlyBudget = val;
            else app.state.weeklyAllowance = val;
            saveState();
            saveBudgetToServer();
            evaluateNotifications();
            renderWeeklyBudgetPage();
            const label = view === "monthly" ? "Monthly" : view === "yearly" ? "Yearly" : "Weekly";
            showToast(`${label} budget updated.`, "success");
        });
        document.querySelectorAll("#wbSchoolDaysChips input").forEach((cb) => {
            cb.addEventListener("change", () => {
                app.state.schoolDays = Array.from(document.querySelectorAll("#wbSchoolDaysChips input:checked")).map((i) => Number(i.value));
                saveState();
                saveBudgetToServer();
                renderWeeklyBudgetPage();
            });
        });
        document.getElementById("wbCalendarGrid")?.addEventListener("click", (e) => {
            if (planView() !== "weekly") return;
            const btn = e.target.closest(".js-toggle-school-day");
            if (!btn) return;
            const dow = Number(btn.getAttribute("data-dow"));
            const set = new Set(app.state.schoolDays || []);
            if (set.has(dow)) set.delete(dow); else set.add(dow);
            app.state.schoolDays = Array.from(set);
            saveState();
            saveBudgetToServer();
            renderWeeklyBudgetPage();
        });
        document.getElementById("wbPrevWeekBtn")?.addEventListener("click", () => shiftPlan(-1));
        document.getElementById("wbNextWeekBtn")?.addEventListener("click", () => shiftPlan(1));
        document.getElementById("wbThisWeekBtn")?.addEventListener("click", () => shiftPlan(0));
    }

    /* ================= TRANSACTIONS PAGE ================= */
    function populateTransactionCategoryFilter() {
        const sel = document.getElementById("txCategoryFilter");
        if (!sel) return;
        const allCats = [...new Set([...app.state.categories.expense.map((c) => c.name), ...app.state.categories.income.map((c) => c.name)])];
        const current = sel.value || "all";
        sel.innerHTML = `<option value="all">All Categories</option>` + allCats.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
        if (allCats.includes(current)) sel.value = current;
    }

    function renderTransactionsPage() {
        populateTransactionCategoryFilter();
        const search = (document.getElementById("txSearchInput")?.value || "").trim().toLowerCase();
        const type = document.getElementById("txTypeFilter")?.value || "all";
        const cat = document.getElementById("txCategoryFilter")?.value || "all";
        const from = document.getElementById("txDateFromFilter")?.value || "";
        const to = document.getElementById("txDateToFilter")?.value || "";
        const sort = document.getElementById("txSortSelect")?.value || "date-desc";

        const list = [...app.state.transactions].filter((t) => {
            if (type !== "all" && t.type !== type) return false;
            if (cat !== "all" && t.category !== cat) return false;
            if (from && t.date < from) return false;
            if (to && t.date > to) return false;
            if (search && !t.description.toLowerCase().includes(search) && !(t.notes || "").toLowerCase().includes(search)) return false;
            return true;
        }).sort((a, b2) => {
            if (sort === "date-asc") return a.date.localeCompare(b2.date);
            if (sort === "amount-desc") return b2.amount - a.amount;
            if (sort === "amount-asc") return a.amount - b2.amount;
            return b2.date.localeCompare(a.date);
        });

        const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
        setTxt("txSummaryIncome", formatMoney(list.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0)));
        setTxt("txSummaryExpenses", formatMoney(list.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0)));
        setTxt("txSummaryCount", String(list.length));

        const tbody = document.getElementById("txLedgerTbody");
        const wrap = document.getElementById("txLedgerTableWrap");
        const empty = document.getElementById("txLedgerEmpty");
        if (!tbody || !wrap || !empty) return;

        if (list.length === 0) {
            wrap.hidden = true;
            empty.hidden = false;
            return;
        }
        wrap.hidden = false;
        empty.hidden = true;

        tbody.innerHTML = list.map((tx) => {
            const isInc = tx.type === "income";
            return `
                <tr>
                    <td><div class="bw-tx-title">${escapeHtml(tx.description)}</div>${tx.notes ? `<div class="bw-tx-note">${escapeHtml(tx.notes)}</div>` : ""}</td>
                    <td><span class="bw-cat-chip">${escapeHtml(tx.category)}</span></td>
                    <td class="bw-muted-sm">${formatDisplayDate(tx.date)}</td>
                    <td><span class="bw-type-badge ${isInc ? "is-income" : "is-expense"}">${isInc ? "Income" : "Expense"}</span></td>
                    <td class="bw-text-right bw-tx-amount ${isInc ? "is-positive" : "is-negative"}">${formatMoney(isInc ? tx.amount : -tx.amount, true)}</td>
                    <td class="bw-text-right">
                        <div class="bw-row-menu-wrap">
                            <button type="button" class="bw-icon-btn js-row-menu-btn" aria-label="Transaction actions" aria-expanded="false">⋮</button>
                            <div class="bw-row-menu" hidden>
                                <button type="button" class="bw-dropdown-item js-tx-edit" data-id="${escapeHtml(tx.id)}">Edit</button>
                                <button type="button" class="bw-dropdown-item is-danger js-tx-delete" data-id="${escapeHtml(tx.id)}">Delete</button>
                            </div>
                        </div>
                    </td>
                </tr>
            `;
        }).join("");
    }

    function openTransactionModalForEdit(tx) {
        const form = document.getElementById("addTransactionForm");
        const idEl = document.getElementById("txEditIdInput");
        if (!form || !idEl || !tx) return;
        idEl.value = tx.id;
        const title = document.getElementById("addTxModalTitle");
        const label = document.getElementById("submitAddTxLabel");
        if (title) title.textContent = "Edit Transaction";
        if (label) label.textContent = "Save Changes";
        const type = tx.type === "income" ? "income" : "expense";
        const radio = form.querySelector(`input[name="Type"][value="${type}"]`);
        if (radio) radio.checked = true;
        const desc = document.getElementById("txDescriptionInput");
        const amt = document.getElementById("txAmountInput");
        const date = document.getElementById("txDateInput");
        const notes = document.getElementById("txNotesInput");
        if (desc) desc.value = tx.description || "";
        if (amt) amt.value = tx.amount;
        if (date) date.value = String(tx.date || "").slice(0, 10);
        if (notes) notes.value = tx.notes || "";
        const select = document.getElementById("txCategorySelect");
        if (select) {
            const list = (app.state.categories?.[type] || []).filter((c) => !c.archived);
            const names = list.map((c) => c.name);
            if (tx.category && !names.includes(tx.category)) names.push(tx.category);
            select.innerHTML = names.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("");
            select.value = tx.category || names[0] || "";
        }
        ["txDescriptionError", "txAmountError", "txDateError"].forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.textContent = "";
        });
        openModal("addTxModalBackdrop");
    }

    function initTransactionsEvents() {
        ["txSearchInput", "txTypeFilter", "txCategoryFilter", "txDateFromFilter", "txDateToFilter", "txSortSelect"].forEach((id) => {
            document.getElementById(id)?.addEventListener("input", renderTransactionsPage);
            document.getElementById(id)?.addEventListener("change", renderTransactionsPage);
        });
        document.getElementById("txResetFiltersBtn")?.addEventListener("click", () => {
            ["txSearchInput", "txDateFromFilter", "txDateToFilter"].forEach((id) => { const el = document.getElementById(id); if (el) el.value = ""; });
            const typeEl = document.getElementById("txTypeFilter"); if (typeEl) typeEl.value = "all";
            const catEl = document.getElementById("txCategoryFilter"); if (catEl) catEl.value = "all";
            const sortEl = document.getElementById("txSortSelect"); if (sortEl) sortEl.value = "date-desc";
            renderTransactionsPage();
        });
        document.getElementById("txLedgerTbody")?.addEventListener("click", (e) => {
            const menuBtn = e.target.closest(".js-row-menu-btn");
            if (menuBtn) {
                e.stopPropagation();
                const menu = menuBtn.nextElementSibling;
                if (!menu) return;
                const isHidden = menu.hidden;
                document.querySelectorAll(".bw-row-menu").forEach((m) => { m.hidden = true; });
                menu.hidden = !isHidden;
                return;
            }
            const editBtn = e.target.closest(".js-tx-edit");
            if (editBtn) {
                const tx = app.state.transactions.find((t) => t.id === editBtn.getAttribute("data-id"));
                if (tx) openTransactionModalForEdit(tx);
                return;
            }
            const delBtn = e.target.closest(".js-tx-delete");
            if (delBtn) {
                const id = delBtn.getAttribute("data-id");
                const tx = app.state.transactions.find((t) => t.id === id);
                if (!tx) return;
                openConfirmModal("Delete Transaction", `Remove "${tx.description}" (${formatMoney(tx.amount, false, false)}) from your ledger?`, () => {
                    const token = document.querySelector('#addTransactionForm input[name="__RequestVerificationToken"]')?.value || "";
                    const isGuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || "");
                    if (isGuid && token) {
                        fetch("/Home/DeleteTransaction/" + id, {
                            method: "POST",
                            credentials: "same-origin",
                            headers: { "RequestVerificationToken": token }
                        }).then(() => window.location.reload());
                        return;
                    }
                    app.state.transactions = app.state.transactions.filter((t) => t.id !== id);
                    saveState();
                    evaluateNotifications();
                    renderTransactionsPage();
                    showToast("Transaction deleted.", "info");
                });
            }
        });
        document.addEventListener("click", () => { document.querySelectorAll(".bw-row-menu").forEach((m) => { m.hidden = true; }); });
    }

    /* ================= BUDGETS & SMART SAVINGS PLAN PAGE ================= */
    function renderBudgetsGoalsPage() {
        const monthly = computeMonthlyMetrics();
        const weekly = computeWeeklyMetrics(0);
        const b = monthly.budgetStatus;
        const sp = app.state.savingsPlan;
        const setTxt = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };

        setTxt("bgOverallSpent", formatMoney(monthly.monthlyExpenses));
        const rem = app.state.monthlyLimit - monthly.monthlyExpenses;
        setTxt("bgOverallRemaining", rem >= 0 ? formatMoney(rem) : `-${formatMoney(Math.abs(rem))}`);
        setTxt("bgOverallPercentText", `${b.pct}% used`);
        setTxt("bgOverallLimitDisplay", `Limit: ${formatMoney(app.state.monthlyLimit)}`);
        const badge = document.getElementById("bgOverallStatusBadge");
        if (badge) { badge.textContent = b.label; badge.className = `bw-status-badge is-${b.tone}`; }
        const fill = document.getElementById("bgOverallProgressFill");
        if (fill) { fill.style.width = `${Math.min(100, b.pct)}%`; fill.className = `bw-progress-fill is-${b.tone}`; }
        const limitInput = document.getElementById("bgMonthlyLimitInput");
        if (limitInput) limitInput.value = app.state.monthlyLimit;

        const sspStatus = document.getElementById("sspStatusBadge");
        const sspPauseBtn = document.getElementById("sspPauseToggleBtn");
        if (sspStatus && sspPauseBtn) {
            if (!sp.enabled) { sspStatus.textContent = "Disabled"; sspPauseBtn.textContent = "Enable Plan"; }
            else if (sp.paused) { sspStatus.textContent = "Paused"; sspPauseBtn.textContent = "Resume Plan"; }
            else { sspStatus.textContent = "Active"; sspPauseBtn.textContent = "Pause Plan"; }
        }
        const modeSel = document.getElementById("sspModeSelect");
        const valInput = document.getElementById("sspValueInput");
        const valLabel = document.getElementById("sspValueLabel");
        if (modeSel && valInput && valLabel) {
            modeSel.value = sp.mode;
            valInput.value = sp.value;
            valLabel.textContent = sp.mode === "percentage" ? "Savings Percentage (%)" : "Fixed Savings Amount";
        }
        const planBase = Number(weekly.weeklyAllowance) || 0;
        const plannedFromBudget = computePlannedSavings(planBase);
        setTxt("sspPeriodBaseVal", formatMoney(planBase));
        setTxt("sspPlannedSavingsVal", formatMoney(plannedFromBudget));
        setTxt("sspSpendableVal", formatMoney(Math.max(0, planBase - plannedFromBudget)));

        const unusedBanner = document.getElementById("sspUnusedSuggestionBanner");
        const unusedTxt = document.getElementById("sspUnusedSuggestionText");
        if (unusedBanner && unusedTxt) {
            if (sp.suggestUnusedTransfer && weekly.remainingSchoolDays === 0 && weekly.weeklyRemaining > 0) {
                unusedBanner.hidden = false;
                unusedTxt.textContent = `Period surplus available: You have ${formatMoney(weekly.weeklyRemaining, false, false)} unused in this week's budget. Consider recording a contribution to one of your savings goals below.`;
            } else {
                unusedBanner.hidden = true;
            }
        }

        const catGrid = document.getElementById("bgCategoryBudgetsGrid");
        const catEmpty = document.getElementById("bgCategoryBudgetsEmpty");
        const budgets = app.state.categoryBudgets || [];
        if (catGrid && catEmpty) {
            if (budgets.length === 0) { catGrid.innerHTML = ""; catEmpty.hidden = false; }
            else {
                catEmpty.hidden = true;
                catGrid.innerHTML = budgets.map((cb) => {
                    const spent = monthly.expenseTxs.filter((t) => t.category === cb.category).reduce((s, t) => s + t.amount, 0);
                    const st = getBudgetStatus(spent, cb.limit);
                    const catRem = cb.limit - spent;
                    return `
                        <article class="bw-card">
                            <div class="bw-card-head">
                                <div><h3 class="bw-card-title">${escapeHtml(cb.category)}</h3><span class="bw-muted-xs">Monthly Cap: ${formatMoney(cb.limit)}</span></div>
                                <div class="bw-card-actions">
                                    <span class="bw-status-badge is-${st.tone}">${st.label}</span>
                                    <button type="button" class="bw-icon-btn js-edit-budget" data-id="${escapeHtml(cb.id)}" title="Edit">✎</button>
                                    <button type="button" class="bw-icon-btn js-delete-budget" data-id="${escapeHtml(cb.id)}" title="Delete">×</button>
                                </div>
                            </div>
                            <div class="bw-progress-track"><div class="bw-progress-fill is-${st.tone}" style="width: ${Math.min(100, st.pct)}%;"></div></div>
                            <div class="bw-progress-meta"><span>${st.pct}% used (${formatMoney(spent)})</span><span>${catRem >= 0 ? `Left: ${formatMoney(catRem)}` : `Over: ${formatMoney(Math.abs(catRem))}`}</span></div>
                        </article>
                    `;
                }).join("");
            }
        }

        const showArchived = Boolean(document.getElementById("bgShowArchivedGoalsToggle")?.checked);
        const goalsGrid = document.getElementById("bgSavingsGoalsGrid");
        const goalsEmpty = document.getElementById("bgSavingsGoalsEmpty");
        const goals = (app.state.savingsGoals || []).filter((g) => showArchived || !g.archived);
        if (goalsGrid && goalsEmpty) {
            if (goals.length === 0) { goalsGrid.innerHTML = ""; goalsEmpty.hidden = false; }
            else {
                goalsEmpty.hidden = true;
                goalsGrid.innerHTML = goals.map((g) => {
                    const pct = g.targetAmount > 0 ? Math.round((g.currentAmount / g.targetAmount) * 100) : 0;
                    const remGoal = Math.max(0, g.targetAmount - g.currentAmount);
                    const done = pct >= 100;
                    const estPeriods = (!done && g.plannedContribution > 0) ? Math.ceil(remGoal / g.plannedContribution) : 0;
                    const estText = done ? "Goal reached" : (estPeriods > 0 ? `~${estPeriods} period(s) at ${formatMoney(g.plannedContribution, false, false)}` : "Set planned contribution");
                    const milestones = [25, 50, 75, 100].map((m) => `<span class="bw-milestone-chip ${pct >= m ? "is-reached" : ""}">${m}%</span>`).join("");
                    const hist = (g.history || []).slice(0, 3).map((h) => `<div class="bw-history-item"><span>${escapeHtml(h.date)} (${h.type === "withdraw" ? "Withdrawal" : "Saved"})</span><strong>${h.type === "withdraw" ? "-" : "+"}${formatMoney(h.amount)}</strong></div>`).join("");
                    return `
                        <article class="bw-card">
                            <div class="bw-card-head">
                                <div>
                                    <h3 class="bw-card-title">${escapeHtml(g.name)} ${g.isEmergency ? '<span class="bw-pill bw-pill-soft">Emergency</span>' : ""} ${g.archived ? '<span class="bw-pill bw-pill-soft">Archived</span>' : ""}</h3>
                                    <span class="bw-muted-xs">${g.targetDate ? `Target: ${escapeHtml(g.targetDate)}` : "Flexible target"} • ${estText}</span>
                                </div>
                                <div class="bw-card-actions">
                                    <span class="bw-status-badge ${done ? "is-success" : "is-slate"}">${pct}%</span>
                                    <button type="button" class="bw-icon-btn js-edit-goal" data-id="${escapeHtml(g.id)}" title="Edit goal">✎</button>
                                    <button type="button" class="bw-icon-btn js-archive-goal" data-id="${escapeHtml(g.id)}" title="${g.archived ? "Restore" : "Archive"}">${g.archived ? "↺" : "🗃"}</button>
                                    <button type="button" class="bw-icon-btn js-delete-goal" data-id="${escapeHtml(g.id)}" title="Delete goal">×</button>
                                </div>
                            </div>
                            <div class="bw-progress-track"><div class="bw-progress-fill ${done ? "is-success" : ""}" style="width: ${Math.min(100, pct)}%;"></div></div>
                            <div class="bw-progress-meta">
                                <span>Saved: <strong>${formatMoney(g.currentAmount)}</strong></span>
                                <span>Remaining: <strong>${formatMoney(remGoal)}</strong> / ${formatMoney(g.targetAmount)}</span>
                            </div>
                            <div class="bw-milestone-row">${milestones}</div>
                            <div class="bw-action-btn-row">
                                <button type="button" class="bw-btn bw-btn-secondary bw-btn-sm js-add-contrib" data-id="${escapeHtml(g.id)}">+ Add Contribution</button>
                                <button type="button" class="bw-btn bw-btn-ghost bw-btn-sm js-withdraw-goal" data-id="${escapeHtml(g.id)}">Withdraw</button>
                            </div>
                            ${hist ? `<div class="bw-history-list">${hist}</div>` : ""}
                        </article>
                    `;
                }).join("");
            }
        }
    }

    function initBudgetsGoalsEvents() {
        ensureBudgetCollections();
        document.getElementById("bgMonthlyLimitForm")?.addEventListener("submit", (e) => {
            e.preventDefault();
            const val = parseFloat(document.getElementById("bgMonthlyLimitInput")?.value || "0");
            if (Number.isNaN(val) || val < 0) { showToast("Enter a valid monthly limit.", "danger"); return; }
            app.state.monthlyLimit = val;
            saveState();
            saveBudgetToServer();
            evaluateNotifications();
            renderBudgetsGoalsPage();
            showToast("Monthly spending limit updated.", "success");
        });
        document.getElementById("sspModeSelect")?.addEventListener("change", (e) => {
            const lbl = document.getElementById("sspValueLabel");
            if (lbl) lbl.textContent = e.target.value === "percentage" ? "Savings Percentage (%)" : "Fixed Savings Amount";
        });
        document.getElementById("sspConfigForm")?.addEventListener("submit", (e) => {
            e.preventDefault();
            const mode = document.getElementById("sspModeSelect")?.value || "percentage";
            const val = parseFloat(document.getElementById("sspValueInput")?.value || "0");
            if (Number.isNaN(val) || val < 0 || (mode === "percentage" && val > 80)) {
                showToast("Enter a savings percentage from 0 to 80, or a positive fixed amount.", "danger");
                return;
            }
            app.state.savingsPlan.mode = mode;
            app.state.savingsPlan.value = val;
            saveState();
            const token = document.querySelector('#addTransactionForm input[name="__RequestVerificationToken"]')?.value || "";
            const weeklyBudget = Number(computeWeeklyMetrics(0).weeklyAllowance) || 0;
            let percent = mode === "percentage" ? val : 0;
            if (mode !== "percentage") {
                percent = weeklyBudget > 0 ? Math.min(80, (val / weeklyBudget) * 100) : 0;
            }
            if (token) {
                fetch("/Home/SaveGuaranteedSavings", {
                    method: "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json", "RequestVerificationToken": token },
                    body: JSON.stringify({ percent: Math.round(percent * 100) / 100 })
                }).catch(() => { /* the on-screen plan still updated */ });
            }
            renderBudgetsGoalsPage();
            const reservedNow = computePlannedSavings(weeklyBudget);
            showToast(`Planned savings updated. ${formatMoney(reservedNow, false, false)} is set aside from the ${formatMoney(weeklyBudget, false, false)} weekly budget.`, "success");
        });
        document.getElementById("sspPauseToggleBtn")?.addEventListener("click", () => {
            if (!app.state.savingsPlan.enabled) { app.state.savingsPlan.enabled = true; app.state.savingsPlan.paused = false; }
            else { app.state.savingsPlan.paused = !app.state.savingsPlan.paused; }
            saveState();
            renderBudgetsGoalsPage();
            showToast(app.state.savingsPlan.paused ? "Savings allocation paused." : "Savings allocation active.", "info");
        });
        document.getElementById("bgShowArchivedGoalsToggle")?.addEventListener("change", renderBudgetsGoalsPage);

        const populateBudgetCats = () => {
            const sel = document.getElementById("bgBudgetCategorySelect");
            if (!sel) return;
            sel.innerHTML = app.state.categories.expense.filter((c) => !c.archived).map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join("");
        };

        document.getElementById("openAddBudgetModalBtn")?.addEventListener("click", () => {
            populateBudgetCats();
            const editIdEl = document.getElementById("bgBudgetEditId");
            const amtEl = document.getElementById("bgBudgetAmountInput");
            const titleEl = document.getElementById("bgBudgetModalTitle");
            if (editIdEl) editIdEl.value = "";
            if (amtEl) amtEl.value = "";
            if (titleEl) titleEl.textContent = "Add Category Budget";
            openModal("bgBudgetModalBackdrop");
        });

        document.getElementById("bgBudgetForm")?.addEventListener("submit", (e) => {
            e.preventDefault();
            const editId = document.getElementById("bgBudgetEditId")?.value || "";
            const category = document.getElementById("bgBudgetCategorySelect")?.value || "Others";
            const limit = parseFloat(document.getElementById("bgBudgetAmountInput")?.value || "0");
            const errEl = document.getElementById("bgBudgetAmountError");
            if (Number.isNaN(limit) || limit <= 0) { if (errEl) errEl.textContent = "Enter an amount above 0."; return; }
            if (errEl) errEl.textContent = "";
            ensureBudgetCollections();
            if (editId) {
                const item = app.state.categoryBudgets.find((b) => b.id === editId);
                if (item) { item.category = category; item.limit = limit; }
            } else {
                const existing = app.state.categoryBudgets.find((b) => b.category === category);
                if (existing) existing.limit = limit;
                else app.state.categoryBudgets.push({ id: `cb-${Date.now()}`, category, limit });
            }
            saveState();
            closeModal("bgBudgetModalBackdrop");
            renderBudgetsGoalsPage();
            showToast("Category budget saved.", "success");
        });

        document.getElementById("bgCategoryBudgetsGrid")?.addEventListener("click", (e) => {
            const editBtn = e.target.closest(".js-edit-budget");
            if (editBtn) {
                const item = app.state.categoryBudgets.find((b) => b.id === editBtn.getAttribute("data-id"));
                if (!item) return;
                populateBudgetCats();
                document.getElementById("bgBudgetEditId").value = item.id;
                document.getElementById("bgBudgetCategorySelect").value = item.category;
                document.getElementById("bgBudgetAmountInput").value = item.limit;
                document.getElementById("bgBudgetModalTitle").textContent = "Edit Category Budget";
                openModal("bgBudgetModalBackdrop");
                return;
            }
            const delBtn = e.target.closest(".js-delete-budget");
            if (delBtn) {
                const id = delBtn.getAttribute("data-id");
                openConfirmModal("Remove Category Budget", "Remove this category spending cap?", () => {
                    app.state.categoryBudgets = app.state.categoryBudgets.filter((b) => b.id !== id);
                    saveState();
                    renderBudgetsGoalsPage();
                });
            }
        });

        document.getElementById("openAddGoalModalBtn")?.addEventListener("click", () => {
            const editIdEl = document.getElementById("bgGoalEditId");
            const formEl = document.getElementById("bgGoalForm");
            const curEl = document.getElementById("bgGoalCurrentInput");
            const planEl = document.getElementById("bgGoalPlannedInput");
            const titleEl = document.getElementById("bgGoalModalTitle");
            if (editIdEl) editIdEl.value = "";
            if (formEl) formEl.reset();
            if (curEl) curEl.value = "0";
            if (planEl) planEl.value = "250";
            if (titleEl) titleEl.textContent = "Add Savings Goal";
            openModal("bgGoalModalBackdrop");
        });

        document.getElementById("bgGoalForm")?.addEventListener("submit", (e) => {
            e.preventDefault();
            const editId = document.getElementById("bgGoalEditId")?.value || "";
            const name = document.getElementById("bgGoalNameInput")?.value.trim() || "";
            const targetAmount = parseFloat(document.getElementById("bgGoalTargetInput")?.value || "0");
            const currentAmount = parseFloat(document.getElementById("bgGoalCurrentInput")?.value || "0");
            const plannedContribution = parseFloat(document.getElementById("bgGoalPlannedInput")?.value || "0");
            const targetDate = document.getElementById("bgGoalDateInput")?.value || "";
            const isEmergency = Boolean(document.getElementById("bgGoalIsEmergency")?.checked);
            const nameErr = document.getElementById("bgGoalNameError");
            const tgtErr = document.getElementById("bgGoalTargetError");
            if (nameErr) nameErr.textContent = name ? "" : "Goal name is required.";
            if (tgtErr) tgtErr.textContent = targetAmount > 0 ? "" : "Enter a target above 0.";
            if (!name || Number.isNaN(targetAmount) || targetAmount <= 0) return;
            ensureBudgetCollections();
            if (editId) {
                const g = app.state.savingsGoals.find((x) => x.id === editId);
                if (g) { g.name = name; g.targetAmount = targetAmount; g.currentAmount = Math.max(0, currentAmount); g.plannedContribution = Math.max(0, plannedContribution); g.targetDate = targetDate; g.isEmergency = isEmergency; }
            } else {
                app.state.savingsGoals.push({
                    id: `sg-${Date.now()}`, name, targetAmount,
                    currentAmount: Math.max(0, currentAmount),
                    plannedContribution: Math.max(0, plannedContribution),
                    targetDate, isEmergency, archived: false, history: []
                });
            }
            saveState();
            evaluateNotifications();
            closeModal("bgGoalModalBackdrop");
            renderBudgetsGoalsPage();
            showToast("Savings goal saved.", "success");
        });

        document.getElementById("bgSavingsGoalsGrid")?.addEventListener("click", (e) => {
            const contribBtn = e.target.closest(".js-add-contrib");
            const withdrawBtn = e.target.closest(".js-withdraw-goal");
            if (contribBtn || withdrawBtn) {
                const isWithdraw = Boolean(withdrawBtn);
                const id = (contribBtn || withdrawBtn).getAttribute("data-id");
                const g = app.state.savingsGoals.find((x) => x.id === id);
                if (!g) return;
                document.getElementById("bgContribGoalId").value = g.id;
                document.getElementById("bgContribMode").value = isWithdraw ? "withdraw" : "deposit";
                document.getElementById("bgContribModalTitle").textContent = isWithdraw ? "Withdraw from Savings" : "Record Savings Contribution";
                document.getElementById("bgContribGoalLabel").textContent = g.name;
                document.getElementById("bgContribAmountInput").value = "";
                document.getElementById("bgContribNoteInput").value = "";
                document.getElementById("bgContribAmountError").textContent = "";
                openModal("bgContribModalBackdrop");
                return;
            }
            const editBtn = e.target.closest(".js-edit-goal");
            if (editBtn) {
                const g = app.state.savingsGoals.find((x) => x.id === editBtn.getAttribute("data-id"));
                if (!g) return;
                document.getElementById("bgGoalEditId").value = g.id;
                document.getElementById("bgGoalNameInput").value = g.name;
                document.getElementById("bgGoalTargetInput").value = g.targetAmount;
                document.getElementById("bgGoalCurrentInput").value = g.currentAmount;
                document.getElementById("bgGoalPlannedInput").value = g.plannedContribution || 0;
                document.getElementById("bgGoalDateInput").value = g.targetDate || "";
                document.getElementById("bgGoalIsEmergency").checked = Boolean(g.isEmergency);
                document.getElementById("bgGoalModalTitle").textContent = "Edit Savings Goal";
                openModal("bgGoalModalBackdrop");
                return;
            }
            const archBtn = e.target.closest(".js-archive-goal");
            if (archBtn) {
                const g = app.state.savingsGoals.find((x) => x.id === archBtn.getAttribute("data-id"));
                if (g) { g.archived = !g.archived; saveState(); renderBudgetsGoalsPage(); showToast(g.archived ? "Goal archived." : "Goal restored.", "info"); }
                return;
            }
            const delBtn = e.target.closest(".js-delete-goal");
            if (delBtn) {
                const id = delBtn.getAttribute("data-id");
                openConfirmModal("Delete Savings Goal", "Permanently delete this savings goal and its contribution history?", () => {
                    app.state.savingsGoals = app.state.savingsGoals.filter((x) => x.id !== id);
                    saveState();
                    evaluateNotifications();
                    renderBudgetsGoalsPage();
                });
            }
        });

        document.getElementById("bgContribForm")?.addEventListener("submit", (e) => {
            e.preventDefault();
            const id = document.getElementById("bgContribGoalId")?.value || "";
            const mode = document.getElementById("bgContribMode")?.value || "deposit";
            const amt = parseFloat(document.getElementById("bgContribAmountInput")?.value || "0");
            const note = document.getElementById("bgContribNoteInput")?.value.trim() || "";
            const errEl = document.getElementById("bgContribAmountError");
            const g = app.state.savingsGoals.find((x) => x.id === id);
            if (!g || Number.isNaN(amt) || amt <= 0) { if (errEl) errEl.textContent = "Enter a valid positive amount."; return; }
            if (mode === "withdraw" && amt > g.currentAmount) { if (errEl) errEl.textContent = "Withdrawal cannot exceed current saved balance."; return; }
            if (errEl) errEl.textContent = "";
            closeModal("bgContribModalBackdrop");
            openConfirmModal(
                mode === "withdraw" ? "Confirm Savings Withdrawal" : "Confirm Savings Contribution",
                `${mode === "withdraw" ? "Withdraw" : "Record"} ${formatMoney(amt, false, false)} ${mode === "withdraw" ? "from" : "to"} "${g.name}"?`,
                () => {
                    if (mode === "withdraw") g.currentAmount -= amt;
                    else g.currentAmount += amt;
                    g.history = g.history || [];
                    g.history.unshift({ date: toIsoDate(new Date()), type: mode, amount: amt, note: note });
                    saveState();
                    evaluateNotifications();
                    renderBudgetsGoalsPage();
                    showToast(mode === "withdraw" ? "Withdrawal recorded." : "Contribution recorded.", "success");
                }
            );
        });
    }

    function applySignedInAccount() {
        const serverData = readInitialServerState();
        if (!serverData || !app.state || !serverData.student) return;
        const fresh = createDefaultStateFromServer(serverData);
        const student = serverData.student;
        app.state.student = {
            ...fresh.student,
            school: student.school || "",
            course: student.course || "",
            yearLevel: student.yearLevel || "",
            preferredName: student.firstName || fresh.student.preferredName,
            fullName: student.fullName || fresh.student.fullName,
            email: student.email || fresh.student.email
        };
        app.state.weeklyAllowance = fresh.weeklyAllowance;
        app.state.monthlyLimit = fresh.monthlyLimit;
        app.state.schoolDays = fresh.schoolDays;
        app.state.transactions = fresh.transactions;
    }

    function categoryIcon(kind) {
        if (kind === "edit") return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
        if (kind === "save") return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12.5 9.5 17 19 7"/></svg>';
        if (kind === "archive") return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 7h18"/><path d="M5 7l1.2-3h11.6L19 7"/><path d="M5 7v12h14V7"/><path d="M10 12h4"/></svg>';
        return '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    }

    function mirrorCategoriesForTransactionForm() {
        try {
            const active = {
                expense: (app.state.categories.expense || []).filter((c) => !c.archived),
                income: (app.state.categories.income || []).filter((c) => !c.archived)
            };
            localStorage.setItem("baonwise_categories_v1", JSON.stringify(active));
        } catch {
            // The settings list still saves in the main app state.
        }
    }

    function renderSettingsCategories() {
        ["expense", "income"].forEach((type) => {
            const listEl = document.getElementById(type === "expense" ? "setExpenseCategoryList" : "setIncomeCategoryList");
            if (!listEl || !app.state?.categories) return;
            const items = [...(app.state.categories[type] || [])].sort((a, b) => a.name.localeCompare(b.name));
            if (!items.length) {
                listEl.innerHTML = '<li class="bw-category-empty">No categories yet.</li>';
                return;
            }
            listEl.innerHTML = items.map((cat) => `
                <li class="bw-category-item${cat.archived ? " is-archived" : ""}" data-type="${type}" data-name="${escapeHtml(cat.name)}">
                    <span class="bw-cat-main">
                        <span class="bw-cat-dot" style="background:${escapeHtml(cat.color)}"></span>
                        <span class="bw-cat-name">${escapeHtml(cat.name)}</span>
                    </span>
                    <span class="bw-cat-actions">
                        <button type="button" class="bw-icon-btn js-edit-cat" title="Edit" aria-label="Edit ${escapeHtml(cat.name)}">${categoryIcon("edit")}</button>
                        <button type="button" class="bw-icon-btn js-archive-cat" title="${cat.archived ? "Restore" : "Archive"}" aria-label="${cat.archived ? "Restore" : "Archive"} ${escapeHtml(cat.name)}">${categoryIcon("archive")}</button>
                        <button type="button" class="bw-icon-btn js-delete-cat" title="Delete" aria-label="Delete ${escapeHtml(cat.name)}">${categoryIcon("delete")}</button>
                    </span>
                </li>`).join("");
        });
    }

    function beginCategoryEdit(row, cat) {
        const main = row.querySelector(".bw-cat-main");
        const editBtn = row.querySelector(".js-edit-cat");
        if (!main || !editBtn) return;
        main.innerHTML = `
            <input type="color" class="bw-color-input js-cat-color" value="${escapeHtml(cat.color || "#C47B5A")}" aria-label="Category color" />
            <input type="text" class="bw-input js-cat-rename" maxlength="40" value="${escapeHtml(cat.name)}" aria-label="Category name" />`;
        editBtn.classList.remove("js-edit-cat");
        editBtn.classList.add("js-save-cat");
        editBtn.title = "Save";
        editBtn.setAttribute("aria-label", "Save category");
        editBtn.innerHTML = categoryIcon("save");
        main.querySelector(".js-cat-rename")?.focus();
    }

    function initSettingsCategories() {
        const expenseList = document.getElementById("setExpenseCategoryList");
        const incomeList = document.getElementById("setIncomeCategoryList");
        if (!expenseList || !incomeList || !app.state?.categories) return;
        renderSettingsCategories();
        mirrorCategoriesForTransactionForm();

        const columns = expenseList.closest(".bw-category-columns");
        if (columns && !columns.dataset.bound) {
            columns.dataset.bound = "1";
            columns.addEventListener("click", (event) => {
                const button = event.target.closest("button");
                const row = button?.closest(".bw-category-item");
                if (!button || !row) return;
                const type = row.getAttribute("data-type");
                const currentName = row.getAttribute("data-name");
                const list = app.state.categories[type] || [];
                const cat = list.find((item) => item.name === currentName);
                if (!cat) return;

                if (button.classList.contains("js-edit-cat")) {
                    beginCategoryEdit(row, cat);
                    return;
                }

                if (button.classList.contains("js-save-cat")) {
                    const nextName = row.querySelector(".js-cat-rename")?.value.trim() || "";
                    const nextColor = row.querySelector(".js-cat-color")?.value || cat.color;
                    if (!nextName) {
                        showToast("Enter a category name.", "info");
                        return;
                    }
                    const duplicate = list.some((item) => item !== cat && item.name.toLowerCase() === nextName.toLowerCase());
                    if (duplicate) {
                        showToast("That category already exists.", "info");
                        return;
                    }
                    cat.name = nextName;
                    cat.color = nextColor;
                    saveState();
                    mirrorCategoriesForTransactionForm();
                    renderSettingsCategories();
                    showToast("Category updated.", "success");
                    return;
                }

                if (button.classList.contains("js-archive-cat")) {
                    cat.archived = !cat.archived;
                    saveState();
                    mirrorCategoriesForTransactionForm();
                    renderSettingsCategories();
                    showToast(cat.archived ? "Category archived. It stays off new transactions." : "Category restored.", "info");
                    return;
                }

                if (button.classList.contains("js-delete-cat")) {
                    openConfirmModal("Delete category", `Remove “${cat.name}” from your lists? Transactions already logged keep their category label.`, () => {
                        app.state.categories[type] = list.filter((item) => item !== cat);
                        saveState();
                        mirrorCategoriesForTransactionForm();
                        renderSettingsCategories();
                        showToast("Category deleted.", "success");
                    });
                }
            });
        }

        const form = document.getElementById("setAddCategoryForm");
        if (form && !form.dataset.bound) {
            form.dataset.bound = "1";
            form.addEventListener("submit", (event) => {
                event.preventDefault();
                const type = document.getElementById("setNewCategoryType")?.value === "income" ? "income" : "expense";
                const name = document.getElementById("setNewCategoryName")?.value.trim() || "";
                const color = document.getElementById("setNewCategoryColor")?.value || "#C47B5A";
                if (!name) {
                    showToast("Enter a category name.", "info");
                    return;
                }
                const list = app.state.categories[type];
                if (list.some((item) => item.name.toLowerCase() === name.toLowerCase())) {
                    showToast("That category already exists.", "info");
                    return;
                }
                list.push({ name, color, archived: false });
                saveState();
                mirrorCategoriesForTransactionForm();
                renderSettingsCategories();
                form.reset();
                const colorInput = document.getElementById("setNewCategoryColor");
                if (colorInput) colorInput.value = "#C47B5A";
                showToast("Category added.", "success");
            });
        }

        const restoreBtn = document.getElementById("setRestoreDefaultCatsBtn");
        if (restoreBtn && !restoreBtn.dataset.bound) {
            restoreBtn.dataset.bound = "1";
            restoreBtn.addEventListener("click", () => {
                openConfirmModal("Restore default categories", "Replace your expense and income categories with the original lists?", () => {
                    app.state.categories = cloneDefaultCategories();
                    saveState();
                    mirrorCategoriesForTransactionForm();
                    renderSettingsCategories();
                    showToast("Default categories restored.", "success");
                });
            });
        }
    }

    function pendingWeekExpense(weekly) {
        const modal = document.getElementById("addTxModalBackdrop");
        if (!modal || modal.hidden || !modal.classList.contains("is-open")) return 0;
        const form = document.getElementById("addTransactionForm");
        if (!form) return 0;
        const type = form.querySelector('input[name="Type"]:checked')?.value || "expense";
        if (String(type).toLowerCase() === "income") return 0;
        const date = String(document.getElementById("txDateInput")?.value || "").slice(0, 10);
        const startIso = toIsoDate(weekly.start);
        const endIso = toIsoDate(weekly.end);
        if (!date || date < startIso || date > endIso) return 0;
        const typed = Number(document.getElementById("txAmountInput")?.value || 0);
        if (!(typed > 0)) return 0;
        let delta = typed;
        const editId = String(document.getElementById("txEditIdInput")?.value || "");
        const existing = (app.state.transactions || []).find((tx) => String(tx.id) === editId);
        if (existing && String(existing.type || "").toLowerCase() !== "income") {
            const oldIso = String(existing.date || "").slice(0, 10);
            if (oldIso >= startIso && oldIso <= endIso) delta -= Number(existing.amount || 0);
        }
        return delta;
    }

    function paintSpendableToday(weekly, setTxt, dayWord) {
        const metrics = weekly || computeWeeklyMetrics(0);
        const write = setTxt || ((id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; });
        const noun = dayWord || (isStudentAccount(app.state?.student?.accountType) ? "school days" : "budget days");
        const dayCount = (app.state.schoolDays || []).length;
        const splitNoun = dayCount === 1 ? noun.replace("days", "day") : noun;
        const remaining = Number(metrics.weeklyRemaining || 0) - pendingWeekExpense(metrics);
        const amount = dayCount > 0 ? Math.round((remaining / dayCount) * 100) / 100 : 0;
        write("kpiMonthlyIncome", formatMoney(amount));
        write("kpiIncomeCount", dayCount > 0 ? `Weekly remaining split across ${dayCount} ${splitNoun}` : "Select days to split the weekly remaining");
        renderSpendableMath(metrics, noun);
    }

    function mathRow(amountText, labelText, isTotal) {
        const row = document.createElement("div");
        row.className = isTotal ? "bw-kpi-math-row is-total" : "bw-kpi-math-row";
        const amount = document.createElement("strong");
        amount.textContent = amountText;
        const label = document.createElement("span");
        label.textContent = labelText;
        row.append(amount, label);
        return row;
    }

    function renderSpendableMath(weekly, dayWord) {
        const lead = document.getElementById("kpiSpendableMathLead");
        const rows = document.getElementById("kpiSpendableMathRows");
        if (!lead || !rows) return;
        const metrics = weekly || computeWeeklyMetrics(0);
        const dayCount = (app.state.schoolDays || []).length;
        const studentDays = String(dayWord || "").includes("school");
        const dayLabel = dayCount === 1
            ? (studentDays ? "school day" : "budget day")
            : (studentDays ? "school days" : "budget days");
        rows.replaceChildren();
        if (dayCount <= 0) {
            lead.textContent = "Select at least one day before the weekly remaining can be split.";
            rows.append(mathRow(`= ${formatMoney(0)}`, "spendable today", true));
            return;
        }
        const pending = pendingWeekExpense(metrics);
        const remaining = Number(metrics.weeklyRemaining || 0) - pending;
        const amount = Math.round((remaining / dayCount) * 100) / 100;
        lead.textContent = "Split the weekly remaining evenly across the selected days.";
        if (pending) {
            rows.append(mathRow(formatMoney(metrics.weeklyRemaining), "weekly remaining", false));
            rows.append(mathRow(`− ${formatMoney(pending)}`, "expense being added", false));
            rows.append(mathRow(formatMoney(remaining), "remaining after that expense", false));
        } else {
            rows.append(mathRow(formatMoney(remaining), "weekly remaining", false));
        }
        rows.append(mathRow(`÷ ${dayCount}`, dayLabel, false));
        rows.append(mathRow(`= ${formatMoney(amount)}`, "spendable today", true));
    }

    function renderTodayExpensesMath(expenseTxs, total) {
        const lead = document.getElementById("kpiExpensesMathLead");
        const rows = document.getElementById("kpiExpensesMathRows");
        if (!lead || !rows) return;
        const items = expenseTxs || [];
        lead.textContent = items.length === 0
            ? "No expenses are logged for today."
            : "Add every expense logged today. Income is not included.";
        rows.replaceChildren();
        items.forEach((tx) => {
            const name = String(tx.description || "").trim() || "Expense";
            rows.append(mathRow(formatMoney(tx.amount), name, false));
        });
        rows.append(mathRow(`= ${formatMoney(total)}`, "today's expenses", true));
    }

    function initSpendableTodayPreview() {
        const refresh = () => {
            if (document.getElementById("kpiMonthlyIncome")) paintSpendableToday();
        };
        document.getElementById("txAmountInput")?.addEventListener("input", refresh);
        document.getElementById("txDateInput")?.addEventListener("input", refresh);
        document.getElementById("addTransactionForm")?.addEventListener("change", (event) => {
            if (event.target?.name === "Type" || event.target?.id === "txDateInput") refresh();
        });
        const resetPreview = () => setTimeout(refresh, 0);
        document.getElementById("cancelAddTxBtn")?.addEventListener("click", resetPreview);
        document.getElementById("closeAddTxModalBtn")?.addEventListener("click", resetPreview);
        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape") resetPreview();
        });
    }

    function renderCurrentPage() {
        const page = document.body?.getAttribute("data-page") || "";
        if (page === "Home") renderHomePage();
        else if (page === "WeeklyBudget") renderWeeklyBudgetPage();
        else if (page === "Transactions") renderTransactionsPage();
        else if (page === "BudgetsGoals") renderBudgetsGoalsPage();
        renderPageCharts();
    }

    function syncStickyOffset() {
        const topbar = document.querySelector(".bw-topbar");
        if (!topbar) return;
        document.documentElement.style.setProperty("--bw-sticky-top", `${Math.ceil(topbar.getBoundingClientRect().height)}px`);
    }

    function boot() {
        loadState();
        applySignedInAccount();
        applyTheme(localStorage.getItem("baonwise_theme_pref") || app.state?.themePreference || "light");
        syncStickyOffset();
        window.addEventListener("resize", syncStickyOffset);
        syncProfileChrome();
        initPasswordToggles();
        initWeeklyBudgetEvents();
        initTransactionsEvents();
        initBudgetsGoalsEvents();
        initConfirmModal();
        initModalDismiss();
        initAnalyticsEvents();
        initSettingsCategories();
        initSpendableTodayPreview();
        document.querySelectorAll(".bw-kpi-math-toggle").forEach((btn) => {
            const panel = document.getElementById(btn.getAttribute("aria-controls") || "");
            if (!panel) return;
            btn.addEventListener("click", () => {
                const open = panel.hasAttribute("hidden");
                panel.toggleAttribute("hidden", !open);
                btn.setAttribute("aria-expanded", open ? "true" : "false");
                btn.title = open ? "Hide how this amount is calculated" : "Show how this amount is calculated";
                btn.setAttribute("aria-label", btn.title);
            });
        });
        renderCurrentPage();
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
})();