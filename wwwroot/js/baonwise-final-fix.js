(function () {
    "use strict";

    var THEME_KEY = "baonwise_persistent_theme";
    var TX_KEY = "baonwise_transactions_v1";
    var PROFILE_KEY = "baonwise_student_profile_v1";
    var CURRENCY_KEY = "baonwise_currency_pref";
    var TX_UPDATED_EVENT = "baonwise:transactions-updated";

    var CURRENCY_META = {
        PHP: { symbol: "₱", rateFromPhp: 1, locale: "en-PH" },
        USD: { symbol: "$", rateFromPhp: 0.0172, locale: "en-US" },
        EUR: { symbol: "€", rateFromPhp: 0.0158, locale: "de-DE" },
        GBP: { symbol: "£", rateFromPhp: 0.0135, locale: "en-GB" },
        JPY: { symbol: "¥", rateFromPhp: 2.62, locale: "ja-JP" },
        CAD: { symbol: "C$", rateFromPhp: 0.0241, locale: "en-CA" },
        AUD: { symbol: "A$", rateFromPhp: 0.0265, locale: "en-AU" }
    };

    var ACCOUNT_TYPES = [
        "Student",
        "Working Student",
        "Business Owner",
        "Employee",
        "Freelancer",
        "Prefer not to say"
    ];

    var EXPENSE_CATS = [
        "Food",
        "Transportation",
        "School Supplies",
        "Coffee & Snacks",
        "Load & Bills",
        "Entertainment",
        "Shopping",
        "Health",
        "Other Expense"
    ];

    var INCOME_CATS = [
        "Weekly Baon / Allowance",
        "Monthly Allowance",
        "Part-time / Side Hustle",
        "Gift / Bonus",
        "Other Income"
    ];

    var activeNotifFilter = "all";
    var serverNotifs = null;

    function csrfToken() {
        var input = document.querySelector('#addTransactionForm input[name="__RequestVerificationToken"]');
        return input ? input.value : "";
    }

    function loadServerNotifs() {
        if (serverNotifs) return serverNotifs;
        serverNotifs = [];
        var el = document.getElementById("baonwiseInitialState");
        if (!el) return serverNotifs;
        try {
            var data = JSON.parse(el.textContent);
            var rows = Array.isArray(data.notifications) ? data.notifications : [];
            var allowance = Number(data.weeklyAllowance || 0);
            serverNotifs = rows.filter(function (n) {
                return !(allowance > 0 && /budget not configured/i.test(n.title || ""));
            }).map(function (n) {
                return {
                    id: String(n.id),
                    category: n.category || "reminders",
                    unread: !n.isRead,
                    title: n.title || "BaonWise",
                    text: n.message || "",
                    channel: n.channelLabel || n.channel || "In-app"
                };
            });
        } catch (e) { /* empty bell until the server sends alerts */ }
        return serverNotifs;
    }

    function postNotif(url) {
        return fetch(url, {
            method: "POST",
            credentials: "same-origin",
            headers: { "RequestVerificationToken": csrfToken() }
        });
    }
    var chartsMap = {};

    function getTodayIso() {
        var d = new Date();
        return (
            d.getFullYear() + "-" +
            String(d.getMonth() + 1).padStart(2, "0") + "-" +
            String(d.getDate()).padStart(2, "0")
        );
    }

    function getDefaultTransactions() {
        var today = getTodayIso();
        return [
            { id: 1001, type: "income", description: "Weekly Baon", amount: 1500, category: "Weekly Baon / Allowance", date: today, notes: "Allowance" },
            { id: 1002, type: "expense", description: "Lunch & Rice Meals", amount: 145, category: "Food", date: today, notes: "Campus food" },
            { id: 1003, type: "expense", description: "Jeepney / LRT Fare", amount: 60, category: "Transportation", date: today, notes: "Pamasahe" },
            { id: 1004, type: "expense", description: "Iced Coffee & Snacks", amount: 95, category: "Coffee & Snacks", date: today, notes: "Afternoon snack" }
        ];
    }

    function readSavedProfile() {
        try {
            return JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
        } catch (e) {
            return {};
        }
    }

    function writeSavedProfile(obj) {
        try {
            localStorage.setItem(PROFILE_KEY, JSON.stringify(obj || {}));
        } catch (e) {
            // ignore
        }
    }

    function getSavedCurrency() {
        try {
            var code = localStorage.getItem(CURRENCY_KEY) || "PHP";
            return CURRENCY_META[code] ? code : "PHP";
        } catch (e) {
            return "PHP";
        }
    }

    function convertAndFormatFromPhp(phpAmount) {
        var code = getSavedCurrency();
        var meta = CURRENCY_META[code] || CURRENCY_META.PHP;
        var num = Number(phpAmount) || 0;
        var sign = num < 0 ? "-" : "";
        var converted = Math.abs(num) * meta.rateFromPhp;
        var decimals = code === "JPY" ? 0 : 2;
        return sign + meta.symbol + converted.toLocaleString(meta.locale, {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
        });
    }

    function applyCurrencyConversionToPage() {
        var code = getSavedCurrency();
        var select = document.getElementById("globalCurrencySelect");
        if (select && select.value !== code) {
            select.value = code;
        }
        if (!document.body) return;

        var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
        var node;
        while ((node = walker.nextNode())) {
            var parent = node.parentElement;
            if (!parent || parent.tagName === "SCRIPT" || parent.tagName === "STYLE" || parent.tagName === "SELECT" || parent.tagName === "OPTION") continue;
            var raw = node.nodeValue || "";
            if (raw.indexOf("₱") === -1 && raw.indexOf("P") === -1 && !node.bwBasePesoText) continue;
            if (!node.bwBasePesoText) {
                node.bwBasePesoText = raw;
            }
            if (code === "PHP") {
                node.nodeValue = node.bwBasePesoText;
            } else {
                node.nodeValue = node.bwBasePesoText.replace(/(-?)[₱P]([\d,]+(?:\.\d+)?)/g, function (_, neg, numStr) {
                    var baseVal = parseFloat(String(numStr).replace(/,/g, "")) || 0;
                    var signed = neg === "-" ? -baseVal : baseVal;
                    return convertAndFormatFromPhp(signed);
                });
            }
        }
    }

    function getSavedTheme() {
        try {
            return localStorage.getItem("baonwise_theme_pref") || localStorage.getItem(THEME_KEY) || "light";
        } catch (e) {
            return "light";
        }
    }

    function updateThemeButtonIcon(mode) {
        var btn = document.getElementById("themeToggleBtn");
        if (!btn) return;
        var isDark = mode === "dark";
        var sunSpan = btn.querySelector(".bw-theme-icon-sun");
        var moonSpan = btn.querySelector(".bw-theme-icon-moon");
        if (sunSpan && moonSpan) {
            sunSpan.style.display = isDark ? "none" : "inline-flex";
            moonSpan.style.display = isDark ? "inline-flex" : "none";
            return;
        }
        btn.innerHTML = isDark
            ? '<svg class="bw-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/></svg>'
            : '<svg class="bw-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';
    }

    function applyPersistentTheme(mode) {
        if (window.BaonWiseTheme) {
            window.BaonWiseTheme.apply(mode || "light");
            return;
        }
        var target = mode === "dark" ? "dark" : "light";
        try {
            localStorage.setItem(THEME_KEY, target);
        } catch (e) {
            // ignore
        }
        document.documentElement.setAttribute("data-theme", target);
        document.documentElement.setAttribute("data-bw-mode", target);
        if (document.body) {
            document.body.setAttribute("data-theme", target);
            document.body.classList.toggle("bw-force-dark", target === "dark");
            document.body.classList.toggle("bw-force-light", target === "light");
        }
        updateThemeButtonIcon(target);
    }

    function renderEyeWithoutSlash(btnEl, isRevealed) {
        if (!btnEl) return;
        var active = Boolean(isRevealed);
        var strokeW = active ? "3" : "2";
        btnEl.setAttribute("aria-pressed", String(active));
        btnEl.setAttribute("data-visible", String(active));
        btnEl.setAttribute("aria-label", active ? "Hide password" : "Show password");
        btnEl.title = active ? "Hide password" : "Show password";
        btnEl.classList.toggle("is-revealed", active);
        btnEl.style.opacity = active ? "1" : "0.85";
        btnEl.style.fontWeight = active ? "700" : "400";
        btnEl.innerHTML =
            '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="' + strokeW + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/>' +
            '<circle cx="12" cy="12" r="3"' + (active ? ' fill="currentColor"' : "") + "/>" +
            "</svg>";
    }

    function findPasswordInputForEyeBtn(btnEl) {
        if (!btnEl) return null;
        var targetId = btnEl.getAttribute("data-target") || btnEl.getAttribute("aria-controls") || btnEl.getAttribute("data-input");
        if (targetId) {
            var byId = document.getElementById(targetId);
            if (byId) return byId;
        }
        if (btnEl.previousElementSibling && btnEl.previousElementSibling.tagName === "INPUT") {
            return btnEl.previousElementSibling;
        }
        if (btnEl.parentElement) {
            var inParent = btnEl.parentElement.querySelector('input[type="password"], input[type="text"][data-bw-was-password="1"], input');
            if (inParent) return inParent;
        }
        var group = btnEl.closest(".bw-form-group, .form-group, .bw-input-wrap, .input-group, div");
        if (group) {
            var inGroup = group.querySelector('input[type="password"], input[type="text"][data-bw-was-password="1"]');
            if (inGroup) return inGroup;
        }
        return null;
    }

    function syncAllEyeButtons() {
        document.querySelectorAll(".js-toggle-password, .bw-password-eye-btn, .bw-input-action-btn, [data-toggle='password'], button[aria-label*='password' i], button[title*='password' i]").forEach(function (btn) {
            var inp = findPasswordInputForEyeBtn(btn);
            if (inp && inp.type === "password") {
                inp.dataset.bwWasPassword = "1";
            }
            var isShown = inp ? (inp.type === "text") : false;
            renderEyeWithoutSlash(btn, isShown);
        });
    }

    function renderNotificationFilterList(filterName) {
        activeNotifFilter = filterName || "all";
        var listEl = document.getElementById("notificationList");
        if (!listEl) return;
        var source = loadServerNotifs();
        var filtered = source.filter(function (item) {
            if (activeNotifFilter === "all") return true;
            if (activeNotifFilter === "unread") return item.unread;
            return item.category === activeNotifFilter;
        });
        var unreadCount = source.filter(function (n) { return n.unread; }).length;
        var countText = document.getElementById("notifCountText");
        var badge = document.getElementById("notifUnreadBadge");
        if (countText) countText.textContent = unreadCount + " unread";
        if (badge) {
            badge.textContent = String(unreadCount);
            badge.hidden = unreadCount === 0;
        }
        listEl.innerHTML = "";
        if (!filtered.length) {
            var emptyDiv = document.createElement("div");
            emptyDiv.className = "bw-notif-empty";
            emptyDiv.textContent = "No notifications in this view.";
            listEl.appendChild(emptyDiv);
            return;
        }
        filtered.forEach(function (item) {
            var row = document.createElement("div");
            row.className = "bw-notif-item" + (item.unread ? " is-unread" : "");
            var body = document.createElement("div");
            body.className = "bw-notif-item-body";
            var strong = document.createElement("div");
            strong.className = "bw-notif-item-title";
            strong.textContent = item.title;
            var desc = document.createElement("div");
            desc.className = "bw-notif-item-msg";
            desc.textContent = item.text;
            var meta = document.createElement("div");
            meta.className = "bw-notif-time";
            meta.textContent = item.channel + " • " + item.category;
            body.appendChild(strong);
            body.appendChild(desc);
            body.appendChild(meta);
            var actions = document.createElement("div");
            actions.className = "bw-notif-item-actions";
            if (item.unread) {
                var read = document.createElement("button");
                read.type = "button";
                read.className = "bw-notif-mini-btn js-notif-read";
                read.setAttribute("data-id", item.id);
                read.textContent = "✓";
                read.setAttribute("aria-label", "Mark as read");
                actions.appendChild(read);
            }
            var dismiss = document.createElement("button");
            dismiss.type = "button";
            dismiss.className = "bw-notif-mini-btn js-notif-dismiss";
            dismiss.setAttribute("data-id", item.id);
            dismiss.textContent = "×";
            dismiss.setAttribute("aria-label", "Dismiss");
            actions.appendChild(dismiss);
            row.appendChild(body);
            row.appendChild(actions);
            listEl.appendChild(row);
        });
    }

    function setLabelForInput(inputEl, newText, newPlaceholder, newTitle) {
        if (!inputEl) return;
        if (inputEl.tagName !== "SELECT") {
            inputEl.placeholder = newPlaceholder;
        }
        inputEl.title = newTitle;
        var group = inputEl.closest(".bw-form-group, .form-group");
        if (group) {
            group.title = newTitle;
            var lbl = group.querySelector("label");
            if (lbl) {
                lbl.textContent = newText;
                lbl.title = newTitle;
            }
        }
    }

    function showSettingsBlock(el, visible) {
        if (!el) return;
        el.hidden = !visible;
        el.style.display = visible ? "" : "none";
    }

    function adaptSettingsFieldsToAccountType() {
        var accSelect = document.getElementById("setAccountType");
        if (!accSelect) return;
        var role = (accSelect.value || "Student").trim();
        var schoolBlock = document.getElementById("setSchoolFields");
        var workBlock = document.getElementById("setWorkFields");
        var orgInput = document.getElementById("setSchool");
        var roleDetailInput = document.getElementById("setCourse");
        var extraDetailInput = document.getElementById("setYearLevel");
        var occupationInput = document.getElementById("setOccupation");
        var incomeInput = document.getElementById("setIncomeSource");

        if (role === "Prefer not to say") {
            showSettingsBlock(schoolBlock, false);
            showSettingsBlock(workBlock, false);
            return;
        }

        var isStudent = role === "Student" || role === "Working Student";
        showSettingsBlock(schoolBlock, isStudent || role === "Other");
        showSettingsBlock(workBlock, role !== "Student");

        if (extraDetailInput) {
            var yearGroup = extraDetailInput.closest(".bw-form-group, .form-group");
            if (yearGroup) yearGroup.style.display = isStudent || role === "Other" ? "" : "none";
        }

        if (role === "Business Owner") {
            setLabelForInput(orgInput, "Business / Shop Name", "e.g. Jenelle's Cafe or Online Shop", "Enter your business or store name");
            setLabelForInput(roleDetailInput, "Business Type / Industry", "e.g. Food & Beverage, Retail, Services", "Enter your business category or industry");
            setLabelForInput(occupationInput, "Your role", "e.g. Owner, Manager", "Enter your role in the business");
            setLabelForInput(incomeInput, "Primary income source", "e.g. Shop sales", "Enter where the income comes from");
        } else if (role === "Employed") {
            setLabelForInput(occupationInput, "Job title", "e.g. Analyst, Designer", "Enter your job title");
            setLabelForInput(incomeInput, "Employer / income source", "e.g. Company salary", "Enter your employer or income source");
        } else if (role === "Freelancer / Self-employed") {
            setLabelForInput(occupationInput, "Specialty / service", "e.g. Web design, Virtual assistance", "Enter the service you offer");
            setLabelForInput(incomeInput, "Client / income source", "e.g. Freelance clients", "Enter where the income comes from");
        } else {
            setLabelForInput(orgInput, "School or university", "e.g. Polytechnic University of the Philippines", "Enter your school or university");
            setLabelForInput(roleDetailInput, "Course / Program", "e.g. BS Computer Science", "Enter your course or program");
            setLabelForInput(extraDetailInput, "Year level", "e.g. 2nd Year", "Enter your year level");
            setLabelForInput(occupationInput, "Occupation", "e.g. Analyst, Designer", "Enter your occupation");
            setLabelForInput(incomeInput, "Primary income source", "e.g. Salary, Allowance, Freelance", "Enter your primary income source");
        }
    }

    function restoreSettingsProfileFieldsAndRemoveOr() {
        if (!document.body) return;

        document.querySelectorAll("span, p, div, label").forEach(function (el) {
            if (el.children.length !== 0) return;
            var rawTxt = (el.textContent || "").replace(/\s+/g, " ").trim();
            if (/^or$/i.test(rawTxt)) {
                var wrap = el.closest(".bw-auth-divider, .bw-or-row") || el;
                if (wrap && !wrap.querySelector("form, input, button, a")) {
                    wrap.style.setProperty("display", "none", "important");
                }
            } else if (/^section\s+[a-z0-9]+$/i.test(rawTxt)) {
                el.style.setProperty("display", "none", "important");
            }
        });

        var pageAttr = document.body.getAttribute("data-page") || "";
        if (pageAttr === "Settings" || /\/Home\/Settings/i.test(window.location.pathname)) {
            var prof = readSavedProfile();
            try {
                var stateEl = document.getElementById("baonwiseInitialState");
                var student = stateEl ? (JSON.parse(stateEl.textContent).student || null) : null;
                if (student && student.email) {
                    prof = {
                        fullName: student.fullName || student.firstName || "",
                        preferredName: student.firstName || "",
                        email: student.email || "",
                        accountType: student.accountType || "Student",
                        school: student.school || "",
                        course: student.course || "",
                        yearLevel: student.yearLevel || "",
                        mobileNumber: student.mobileNumber || "",
                        occupation: student.occupation || "",
                        incomeSource: student.incomeSource || ""
                    };
                    var freqEl = document.getElementById("setIncomeFrequency");
                    if (freqEl && student.incomeFrequency) freqEl.value = student.incomeFrequency;
                }
            } catch (e) { /* keep saved profile */ }
            function setField(id, value) {
                document.querySelectorAll("[id='" + id + "']").forEach(function (input) {
                    input.value = value || "";
                });
            }
            setField("setFullName", prof.fullName);
            setField("setPreferredName", prof.preferredName);
            setField("setEmail", prof.email);
            setField("setMobileNumber", prof.mobileNumber);
            setField("setAccountType", prof.accountType);
            setField("setSchool", prof.school);
            setField("setCourse", prof.course);
            setField("setYearLevel", prof.yearLevel);
            setField("setOccupation", prof.occupation);
            setField("setIncomeSource", prof.incomeSource);

            try {
                var finance = stateEl ? JSON.parse(stateEl.textContent) : null;
                if (finance) {
                    setField("setWeeklyAllowance", finance.weeklyAllowance);
                    setField("setMonthlyLimit", finance.monthlyBudgetLimit && finance.monthlyBudgetLimit.limitAmount);
                    setField("setSspValue", finance.guaranteedSavings && finance.guaranteedSavings.percent);
                    var savedDays = Array.isArray(finance.schoolDays) ? finance.schoolDays.map(Number) : [];
                    document.querySelectorAll("#setSchoolDaysChips input[type=checkbox]").forEach(function (cb) {
                        cb.checked = savedDays.indexOf(parseInt(cb.value, 10)) !== -1;
                    });
                }
            } catch (err) { /* leave the budget fields as they are */ }

            adaptSettingsFieldsToAccountType();
        }
    }

    function saveSettingsProfileNow() {
        var prefEl = document.getElementById("setPreferredName");
        var fullEl = document.getElementById("setFullName");
        var lastEl = document.getElementById("setLastName");
        var accEl = document.getElementById("setAccountType");
        var emailEl = document.getElementById("setEmail");
        var schoolEl = document.getElementById("setSchool");
        var courseEl = document.getElementById("setCourse");

        var prefName = (prefEl ? prefEl.value : "").trim();
        var fullName = (fullEl ? fullEl.value : "").trim();
        var lastName = (lastEl ? lastEl.value : "").trim();
        var accType = (accEl ? accEl.value : "").trim() || "Student";
        var finalName = prefName || fullName || lastName;

        var existing = readSavedProfile();
        var updated = Object.assign({}, existing, {
            preferredName: finalName || existing.preferredName || "",
            fullName: fullName || existing.fullName || "",
            lastName: lastName || existing.lastName || "",
            accountType: accType,
            email: emailEl ? emailEl.value.trim() : (existing.email || ""),
            school: schoolEl ? schoolEl.value.trim() : (existing.school || ""),
            course: courseEl ? courseEl.value.trim() : (existing.course || "")
        });

        writeSavedProfile(updated);
        applySavedProfileToHeader(updated);
    }

    function persistSettingsProfile() {
        var tokenEl = document.querySelector('input[name="__RequestVerificationToken"]');
        if (!tokenEl) return;
        function field(id) {
            var el = document.getElementById(id);
            return el ? el.value : "";
        }
        var days = Array.prototype.slice
            .call(document.querySelectorAll("#setSchoolDaysChips input[type=checkbox]:checked"))
            .map(function (c) { return parseInt(c.value, 10); })
            .filter(function (n) { return !Number.isNaN(n); });
        fetch("/Auth/UpdateProfile", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json", "RequestVerificationToken": tokenEl.value },
            body: JSON.stringify({
                preferredName: field("setPreferredName"),
                fullName: field("setFullName"),
                email: field("setEmail"),
                mobileNumber: field("setMobileNumber"),
                accountType: field("setAccountType") || "Student",
                school: field("setSchool"),
                course: field("setCourse"),
                yearLevel: field("setYearLevel"),
                occupation: field("setOccupation"),
                incomeSource: field("setIncomeSource"),
                incomeFrequency: field("setIncomeFrequency") || "weekly",
                currencyCode: field("globalCurrencySelect") || "PHP",
                weeklyAllowance: parseFloat(field("setWeeklyAllowance")) || 0,
                monthlyBudgetLimit: parseFloat(field("setMonthlyLimit")) || 0,
                schoolDays: days.length ? days : [1, 2, 3, 4, 5]
            })
        }).then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (data) {
                if (!res.ok || data.success === false) {
                    var errors = data.errors || {};
                    var nameErr = document.getElementById("setPreferredNameError");
                    var emailErr = document.getElementById("setEmailError");
                    if (nameErr) nameErr.textContent = errors.preferredName || errors.fullName || "";
                    if (emailErr) emailErr.textContent = errors.email || "";
                    if (!errors.preferredName && !errors.fullName && !errors.email && nameErr) {
                        nameErr.textContent = data.message || "Could not save the profile.";
                    }
                    return;
                }
                window.location.reload();
            });
        }).catch(function () {
            var nameErr = document.getElementById("setPreferredNameError");
            if (nameErr) nameErr.textContent = "Could not reach the server.";
        });
    }

    function bindProfilePhotoUpload() {
        var fileInputs = document.querySelectorAll('input[type="file"][accept*="image"], #profilePhotoInput, #avatarFileInput, #setAvatarInput');
        fileInputs.forEach(function (inp) {
            if (inp.dataset.bwPhotoBound === "1") return;
            inp.dataset.bwPhotoBound = "1";
            inp.addEventListener("change", function (e) {
                var file = e.target && e.target.files && e.target.files[0];
                if (!file) return;
                var reader = new FileReader();
                reader.onload = function (ev) {
                    var dataUrl = ev.target && ev.target.result;
                    if (!dataUrl) return;
                    var existing = readSavedProfile();
                    var updated = Object.assign({}, existing, { avatarDataUrl: dataUrl });
                    writeSavedProfile(updated);
                    applySavedProfileToHeader(updated);
                };
                reader.readAsDataURL(file);
            });
        });

        document.querySelectorAll("button, a, label").forEach(function (btn) {
            if (btn.dataset.bwRemoveBound === "1") return;
            var txt = (btn.textContent || "").trim().toLowerCase();
            if (txt === "remove" || /remove\s*photo|remove\s*avatar/i.test(txt)) {
                var inSettingsProfile = btn.closest(".bw-settings-profile-head, .bw-card, #setProfileForm");
                if (inSettingsProfile) {
                    btn.dataset.bwRemoveBound = "1";
                    btn.addEventListener("click", function () {
                        var existing = readSavedProfile();
                        delete existing.avatarDataUrl;
                        writeSavedProfile(existing);
                        applySavedProfileToHeader(existing);
                    });
                }
            }
        });
    }

    function normalizeTx(rawTx) {
        var item = rawTx || {};
        var rawType = String(item.type || item.Type || "expense").toLowerCase().trim();
        var txType = (rawType === "income" || rawType === "inflow" || rawType === "+") ? "income" : "expense";
        var amt = Math.abs(Number(item.amount !== undefined ? item.amount : item.Amount) || 0);

        return {
            id: item.id || item.Id || (Date.now() + Math.floor(Math.random() * 1000)),
            type: txType,
            description: String(item.description || item.Description || item.title || item.Title || "").trim(),
            amount: amt,
            category: String(item.category || item.Category || (txType === "income" ? "Weekly Baon / Allowance" : "Food")).trim(),
            date: String(item.date || item.Date || getTodayIso()).trim(),
            notes: String(item.notes || item.Notes || "").trim()
        };
    }

    function readServerTransactions() {
        var el = document.getElementById("baonwiseInitialState");
        if (!el) return null;
        try {
            var data = JSON.parse(el.textContent);
            if (!Array.isArray(data.allTransactions)) return null;
            return data.allTransactions.map(normalizeTx);
        } catch (e) {
            return null;
        }
    }

    function readTxList() {
        var serverList = readServerTransactions();
        if (serverList) {
            try { localStorage.setItem(TX_KEY, JSON.stringify(serverList)); } catch (e) { /* ignore */ }
            return serverList;
        }
        try {
            var raw = localStorage.getItem(TX_KEY);
            if (raw === null) {
                if (document.getElementById("baonwiseInitialState")) return [];
                var seeded = getDefaultTransactions();
                localStorage.setItem(TX_KEY, JSON.stringify(seeded));
                return seeded;
            }
            var arr = JSON.parse(raw);
            if (!Array.isArray(arr)) return [];
            return arr.map(normalizeTx);
        } catch (err) {
            return getDefaultTransactions();
        }
    }

    function writeTxList(arr) {
        var cleanArr = Array.isArray(arr) ? arr.map(normalizeTx) : [];
        try {
            localStorage.setItem(TX_KEY, JSON.stringify(cleanArr));
        } catch (err) {
            // ignore
        }
        try {
            window.dispatchEvent(new CustomEvent(TX_UPDATED_EVENT, { detail: { transactions: cleanArr } }));
        } catch (e) {
            // ignore
        }
    }

    function addTransactionRecord(txInput) {
        var record = normalizeTx(txInput);
        if (!record.description || !(record.amount > 0) || !record.date) return null;
        var list = readTxList();
        list.unshift(record);
        writeTxList(list);
        syncAllTransactionViews();
        return record;
    }

    function fillCategoryDropdown(forceDefault) {
        var select = document.getElementById("txCategorySelect");
        if (!select) return;
        var checkedType = document.querySelector('#addTransactionForm input[name="Type"]:checked');
        var txType = checkedType ? checkedType.value : "expense";
        var cats = txType === "income" ? INCOME_CATS.slice() : EXPENSE_CATS.slice();
        try {
            var saved = JSON.parse(localStorage.getItem("baonwise_state_v2") || "{}");
            var stored = saved.categories && saved.categories[txType === "income" ? "income" : "expense"];
            if (Array.isArray(stored) && stored.length) {
                cats = stored.filter(function (item) { return item && !item.archived && item.name; }).map(function (item) { return item.name; });
            }
        } catch (e) { /* keep the built-in list */ }
        var prevVal = select.value;
        select.innerHTML = "";
        cats.forEach(function (name) {
            var opt = document.createElement("option");
            opt.value = name;
            opt.textContent = name;
            select.appendChild(opt);
        });
        if (!forceDefault && prevVal && cats.indexOf(prevVal) !== -1) {
            select.value = prevVal;
        } else {
            select.value = cats[0];
        }
    }

    function openTxModalSafe() {
        var backdrop = document.getElementById("addTxModalBackdrop");
        if (!backdrop) return;
        var dateInput = document.getElementById("txDateInput");
        if (dateInput && !dateInput.value) {
            dateInput.value = getTodayIso();
        }
        fillCategoryDropdown(false);
        backdrop.hidden = false;
        backdrop.removeAttribute("hidden");
        backdrop.style.display = "flex";
        backdrop.classList.add("is-open");
        backdrop.setAttribute("aria-hidden", "false");
    }

    function closeTxModalSafe() {
        var backdrop = document.getElementById("addTxModalBackdrop");
        if (!backdrop) return;
        backdrop.classList.remove("is-open");
        backdrop.setAttribute("aria-hidden", "true");
        backdrop.style.display = "none";
        backdrop.hidden = true;
    }

    function formatStoredDate(value) {
        var raw = String(value || "").slice(0, 10);
        var parts = raw.split("-");
        if (parts.length !== 3) return String(value || "");
        var parsed = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        if (isNaN(parsed.getTime())) return String(value || "");
        return parsed.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
    }

    function buildTxRowElement(tx) {
        var tr = document.createElement("tr");
        var isInc = tx.type === "income";
        tr.innerHTML =
            '<td><div class="bw-tx-title"></div><div class="bw-tx-note"></div></td>' +
            '<td><span class="bw-cat-chip"></span></td>' +
            '<td class="bw-muted-sm"></td>' +
            '<td><span class="bw-type-badge ' + (isInc ? "is-income" : "is-expense") + '">' + (isInc ? "Income" : "Expense") + "</span></td>" +
            '<td class="bw-text-right bw-tx-amount ' + (isInc ? "is-positive" : "is-negative") + '">' +
            (isInc ? "+" : "-") + convertAndFormatFromPhp(tx.amount) +
            "</td>";
        tr.children[0].querySelector(".bw-tx-title").textContent = tx.description;
        var noteEl = tr.children[0].querySelector(".bw-tx-note");
        if (tx.notes) {
            noteEl.textContent = tx.notes;
        } else {
            noteEl.remove();
        }
        tr.children[1].querySelector(".bw-cat-chip").textContent = tx.category;
        tr.children[2].textContent = formatStoredDate(tx.date);
        return tr;
    }

    function renderTxRows() {
        var list = readTxList();

        var homeTbody = document.getElementById("recentTransactionsTbody");
        var homeEmptyBox = document.getElementById("recentTransactionsEmpty");
        if (homeTbody) {
            var todayKey = new Date();
            var todayIso = todayKey.getFullYear() + "-" + String(todayKey.getMonth() + 1).padStart(2, "0") + "-" + String(todayKey.getDate()).padStart(2, "0");
            var todayList = list.filter(function (tx) {
                return String(tx.date || "").slice(0, 10) === todayIso;
            });
            var homeWrap = document.getElementById("recentTransactionsTableWrap");
            if (!todayList.length) {
                homeTbody.innerHTML = "";
                if (homeWrap) homeWrap.hidden = true;
                if (homeEmptyBox) homeEmptyBox.hidden = false;
            } else {
                if (homeWrap) homeWrap.hidden = false;
                if (homeEmptyBox) homeEmptyBox.hidden = true;
                homeTbody.innerHTML = "";
                todayList.forEach(function (tx) {
                    homeTbody.appendChild(buildTxRowElement(tx));
                });
            }
        }

        var pageAttr = document.body ? document.body.getAttribute("data-page") : "";
        var isTxPage = pageAttr === "Transactions" || /\/Home\/Transactions/i.test(window.location.pathname);
        var txTbody =
            document.getElementById("transactionsTbody") ||
            document.getElementById("allTransactionsTbody") ||
            document.getElementById("txTableBody") ||
            (isTxPage ? document.querySelector("table.bw-table tbody, main table tbody") : null);

        if (txTbody && txTbody !== homeTbody && txTbody.id !== "txLedgerTbody") {
            var txEmptyBox =
                document.getElementById("transactionsEmpty") ||
                document.getElementById("txEmptyState") ||
                document.getElementById("recentTransactionsEmpty");

            if (!list.length) {
                txTbody.innerHTML = "";
                if (txEmptyBox) txEmptyBox.hidden = false;
            } else {
                if (txEmptyBox) txEmptyBox.hidden = true;
                txTbody.innerHTML = "";
                list.forEach(function (tx) {
                    txTbody.appendChild(buildTxRowElement(tx));
                });
            }
        }
    }

    function ensureCanvasInCardByHeading(headingPhrase, canvasId) {
        var headings = document.querySelectorAll("h1, h2, h3, h4");
        for (var i = 0; i < headings.length; i++) {
            var h = headings[i];
            if ((h.textContent || "").toLowerCase().indexOf(headingPhrase.toLowerCase()) !== -1) {
                var card = h.closest(".bw-card, .card, section, article") || h.parentElement;
                if (!card) return null;
                var existingCanvas = document.getElementById(canvasId);
                if (existingCanvas) return existingCanvas;
                var wrap = document.createElement("div");
                wrap.className = "bw-compact-chart-box";
                var canvas = document.createElement("canvas");
                canvas.id = canvasId;
                wrap.appendChild(canvas);
                card.appendChild(wrap);
                return canvas;
            }
        }
        return null;
    }

    function upsertChart(key, canvas, config) {
        if (!canvas || typeof window.Chart !== "function") return;
        if (chartsMap[key]) {
            chartsMap[key].data = config.data;
            chartsMap[key].options = config.options;
            chartsMap[key].update();
            return;
        }
        chartsMap[key] = new window.Chart(canvas.getContext("2d"), config);
    }

    function renderAllAnalyticsGraphs() {
        var pageAttr = document.body ? document.body.getAttribute("data-page") : "";
        var isAnalytics = pageAttr === "Analytics" || /\/Home\/Analytics/i.test(window.location.pathname);
        if (!isAnalytics || typeof window.Chart !== "function") return;

        var rate = (CURRENCY_META[getSavedCurrency()] || CURRENCY_META.PHP).rateFromPhp;
        var txList = readTxList();
        var totalIncome = 0;
        var totalExpense = 0;
        var catTotals = {};
        var monthTotals = {};
        var weekTotals = { "Week 1": 0, "Week 2": 0, "Week 3": 0, "Week 4": 0 };

        txList.forEach(function (rawTx) {
            var tx = normalizeTx(rawTx);
            var amt = (Number(tx.amount) || 0) * rate;
            if (amt <= 0) return;
            if (tx.type === "income") {
                totalIncome += amt;
            } else {
                totalExpense += amt;
                var cat = tx.category || "Food";
                catTotals[cat] = (catTotals[cat] || 0) + amt;

                var dStr = String(tx.date || "");
                var mKey = dStr.length >= 7 ? dStr.slice(0, 7) : "Current Month";
                monthTotals[mKey] = (monthTotals[mKey] || 0) + amt;

                var dayNum = parseInt(dStr.slice(8, 10), 10) || 1;
                var wKey = dayNum <= 7 ? "Week 1" : dayNum <= 14 ? "Week 2" : dayNum <= 21 ? "Week 3" : "Week 4";
                weekTotals[wKey] = (weekTotals[wKey] || 0) + amt;
            }
        });

        var incExpCanvas = ensureCanvasInCardByHeading("Income vs Expenses", "bwChartIncomeVsExpense");
        upsertChart("incExp", incExpCanvas, {
            type: "bar",
            data: {
                labels: ["Income", "Expenses"],
                datasets: [{
                    label: "Amount",
                    data: [totalIncome, totalExpense],
                    backgroundColor: ["#3F8262", "#B86B52"],
                    borderRadius: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } }
            }
        });

        var catCanvas = ensureCanvasInCardByHeading("Spending by Category", "bwChartSpendingCategory");
        var catKeys = Object.keys(catTotals);
        var hasCats = catKeys.length > 0;
        var palette = ["#B86B52", "#5E3E2F", "#D49A2A", "#3F8262", "#D98A73", "#8A624E", "#E3AC42", "#6E5A4F"];
        upsertChart("category", catCanvas, {
            type: "doughnut",
            data: {
                labels: hasCats ? catKeys : ["No expenses yet"],
                datasets: [{
                    data: hasCats ? catKeys.map(function (k) { return catTotals[k]; }) : [1],
                    backgroundColor: hasCats ? catKeys.map(function (_, i) { return palette[i % palette.length]; }) : ["#EAE0D5"],
                    borderColor: hasCats ? catKeys.map(function () { return "#FBF6F0"; }) : ["#DECDBE"],
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "60%",
                animation: { animateRotate: true, animateScale: true, duration: 700 },
                plugins: { legend: { position: "bottom" } }
            }
        });

        var weekCanvas = ensureCanvasInCardByHeading("Weekly Spending Trend", "bwChartWeeklyTrend");
        var weekKeys = ["Week 1", "Week 2", "Week 3", "Week 4"];
        upsertChart("weekly", weekCanvas, {
            type: "line",
            data: {
                labels: weekKeys,
                datasets: [{
                    label: "Weekly Expenses",
                    data: weekKeys.map(function (w) { return weekTotals[w]; }),
                    borderColor: "#B86B52",
                    backgroundColor: "rgba(184, 107, 82, 0.18)",
                    fill: true,
                    tension: 0.35
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } }
            }
        });

        var monthCanvas = ensureCanvasInCardByHeading("Monthly Spending Trend", "bwChartMonthlyTrend");
        var monthKeys = Object.keys(monthTotals);
        upsertChart("monthly", monthCanvas, {
            type: "bar",
            data: {
                labels: monthKeys.length ? monthKeys : ["Current Month"],
                datasets: [{
                    label: "Monthly Expenses",
                    data: monthKeys.length ? monthKeys.map(function (m) { return monthTotals[m]; }) : [totalExpense],
                    backgroundColor: "#5E3E2F",
                    borderRadius: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } }
            }
        });
    }

    function syncAllTransactionViews() {
        renderTxRows();
        applyCurrencyConversionToPage();
        renderAllAnalyticsGraphs();
    }

    function applySavedProfileToHeader(overrideObj) {
        try {
            var p = overrideObj || readSavedProfile();
            var serverName = "";
            try {
                var stateEl = document.getElementById("baonwiseInitialState");
                if (stateEl) serverName = ((JSON.parse(stateEl.textContent).student || {}).firstName || "").trim();
            } catch (e) { /* keep local name */ }
            var name = (serverName || p.preferredName || p.fullName || p.lastName || "").trim();
            var roleText = (p.accountType || "").trim();

            if (name) {
                document.querySelectorAll(".js-student-name, .bw-profile-name, .bw-settings-profile-name").forEach(function (el) {
                    el.textContent = name;
                });
                var greet = document.getElementById("welcomeGreeting");
                if (greet) greet.textContent = "Hi, " + name + "!";
            }

            document.querySelectorAll(".js-student-avatar, .bw-profile-avatar, .bw-settings-profile-head .bw-avatar, .bw-sidebar .bw-avatar").forEach(function (av) {
                if (p.avatarDataUrl) {
                    av.innerHTML = '<img src="' + p.avatarDataUrl + '" alt="' + (name || "Profile") + '" style="width:100%;height:100%;object-fit:cover;object-position:center;border-radius:inherit;display:block;" />';
                } else if (name) {
                    av.textContent = name.charAt(0).toUpperCase();
                }
            });

            if (roleText) {
                document.querySelectorAll(".js-student-role, .js-student-program, .bw-profile-role").forEach(function (el) {
                    el.textContent = roleText;
                });
            }
        } catch (err) {
            // ignore
        }
    }

    applyPersistentTheme(getSavedTheme());

    window.addEventListener("storage", function (e) {
        if (!e || e.key === TX_KEY) {
            syncAllTransactionViews();
        }
    });

    window.addEventListener(TX_UPDATED_EVENT, function () {
        syncAllTransactionViews();
    });

    document.addEventListener("click", function (e) {
        var readBtn = e.target.closest(".js-notif-read");
        if (readBtn) {
            e.preventDefault();
            e.stopImmediatePropagation();
            var readId = readBtn.getAttribute("data-id");
            postNotif("/Home/MarkNotificationRead/" + readId).then(function () {
                loadServerNotifs().forEach(function (n) { if (n.id === readId) n.unread = false; });
                renderNotificationFilterList(activeNotifFilter);
            });
            return;
        }
        var dismissBtn = e.target.closest(".js-notif-dismiss");
        if (dismissBtn) {
            e.preventDefault();
            e.stopImmediatePropagation();
            var dismissId = dismissBtn.getAttribute("data-id");
            postNotif("/Home/DeleteNotification/" + dismissId).then(function () {
                serverNotifs = loadServerNotifs().filter(function (n) { return n.id !== dismissId; });
                renderNotificationFilterList(activeNotifFilter);
            });
            return;
        }
        var markAll = e.target.closest("#markAllNotifsReadBtn");
        if (markAll) {
            e.preventDefault();
            e.stopImmediatePropagation();
            postNotif("/Home/MarkAllNotificationsRead").then(function () {
                loadServerNotifs().forEach(function (n) { n.unread = false; });
                renderNotificationFilterList(activeNotifFilter);
            });
            return;
        }

        var eyeBtn = e.target.closest(".js-toggle-password, .bw-password-eye-btn, .bw-input-action-btn, [data-toggle='password'], button[aria-label*='password' i], button[title*='password' i]");
        if (eyeBtn) {
            var input = findPasswordInputForEyeBtn(eyeBtn);
            if (input) {
                e.preventDefault();
                e.stopImmediatePropagation();
                var revealNow = (input.type === "password");
                if (revealNow) {
                    input.dataset.bwWasPassword = "1";
                    input.type = "text";
                    input.setAttribute("type", "text");
                } else {
                    input.type = "password";
                    input.setAttribute("type", "password");
                }
                renderEyeWithoutSlash(eyeBtn, revealNow);
                return;
            }
        }

        var openTxBtn = e.target.closest("#openAddTxModalBtn, .js-open-add-tx-btn, [data-open-add-tx], button, a");
        if (openTxBtn && (
            openTxBtn.id === "openAddTxModalBtn" ||
            openTxBtn.classList.contains("js-open-add-tx-btn") ||
            openTxBtn.hasAttribute("data-open-add-tx") ||
            /^\+?\s*add\s+transaction$/i.test((openTxBtn.textContent || "").trim())
        )) {
            if (document.getElementById("addTxModalBackdrop")) {
                e.preventDefault();
                openTxModalSafe();
                return;
            }
        }

        var showChartsBtn = e.target.closest("#toggleHomeInsightsBtn, #showChartsInsightsBtn, .js-show-charts-btn");
        if (showChartsBtn) {
            var insightsPanel = document.getElementById("homeInsightsPanel");
            if (insightsPanel) {
                e.preventDefault();
                var willOpen = insightsPanel.hasAttribute("hidden");
                insightsPanel.hidden = !willOpen;
                showChartsBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
                var insightsLabel = document.getElementById("toggleHomeInsightsLabel");
                if (insightsLabel) insightsLabel.textContent = willOpen ? "Hide Charts & Insights" : "Show Charts & Insights";
                return;
            }
        }

        var notifTab = e.target.closest("#notifFilterTabs .bw-notif-tab");
        if (notifTab) {
            e.preventDefault();
            e.stopImmediatePropagation();
            document.querySelectorAll("#notifFilterTabs .bw-notif-tab").forEach(function (t) {
                t.classList.remove("is-active");
                t.setAttribute("aria-selected", "false");
            });
            notifTab.classList.add("is-active");
            notifTab.setAttribute("aria-selected", "true");
            renderNotificationFilterList(notifTab.getAttribute("data-filter") || "all");
            return;
        }

        var closeTxBtn = e.target.closest("#closeAddTxModalBtn, #cancelAddTxBtn");
        if (closeTxBtn) {
            e.preventDefault();
            closeTxModalSafe();
            return;
        }

        var backdrop = e.target.closest("#addTxModalBackdrop");
        if (backdrop && e.target === backdrop) {
            closeTxModalSafe();
        }
    }, true);

    document.addEventListener("change", function (e) {
        if (e.target && e.target.type === "file" && /image/i.test(e.target.accept || "")) {
            var file = e.target.files && e.target.files[0];
            if (file) {
                var reader = new FileReader();
                reader.onload = function (ev) {
                    var dataUrl = ev.target && ev.target.result;
                    if (!dataUrl) return;
                    var existing = readSavedProfile();
                    var updated = Object.assign({}, existing, { avatarDataUrl: dataUrl });
                    writeSavedProfile(updated);
                    applySavedProfileToHeader(updated);
                };
                reader.readAsDataURL(file);
            }
        }

        var currSel = e.target.closest("#globalCurrencySelect");
        if (currSel) {
            try {
                localStorage.setItem(CURRENCY_KEY, currSel.value);
            } catch (err) {
                // ignore
            }
            syncAllTransactionViews();
            return;
        }
        if (e.target.id === "setAccountType") {
            adaptSettingsFieldsToAccountType();
            saveSettingsProfileNow();
            return;
        }
        if (e.target.closest("#setProfileForm input, #setProfileForm select")) {
            saveSettingsProfileNow();
            return;
        }
        if (e.target.closest('#addTransactionForm input[name="Type"]')) {
            fillCategoryDropdown(true);
        }
    });

    document.addEventListener("input", function (e) {
        if (e.target.closest("#setProfileForm input, #setProfileForm textarea")) {
            saveSettingsProfileNow();
        }
    });

    document.addEventListener("submit", function (e) {
        var settingsForm = e.target.closest("#setProfileForm");
        if (settingsForm) {
            e.preventDefault();
            saveSettingsProfileNow();
            persistSettingsProfile();
            return;
        }
        var budgetForm = e.target.closest("#setBudgetPrefsForm");
        if (budgetForm) {
            e.preventDefault();
            persistSettingsProfile();
            return;
        }
        var savingsForm = e.target.closest("#setSavingsPrefsForm");
        if (savingsForm) {
            e.preventDefault();
            var tokenEl = document.querySelector('input[name="__RequestVerificationToken"]');
            if (!tokenEl) return;
            var enabled = document.getElementById("setSspEnabled");
            var paused = document.getElementById("setSspPaused");
            var modeEl = document.getElementById("setSspMode");
            var valueEl = document.getElementById("setSspValue");
            var raw = parseFloat(valueEl ? valueEl.value : "0") || 0;
            var percent = 0;
            if (enabled && enabled.checked && !(paused && paused.checked)) {
                if (!modeEl || modeEl.value === "percentage") {
                    percent = Math.min(80, raw);
                } else {
                    var allowanceEl = document.getElementById("setWeeklyAllowance");
                    var allowance = parseFloat(allowanceEl ? allowanceEl.value : "0") || 0;
                    var weeklyIncome = 0;
                    try {
                        var stateEl = document.getElementById("baonwiseInitialState");
                        var finance = stateEl ? JSON.parse(stateEl.textContent) : null;
                        weeklyIncome = Number(finance && finance.weeklyIncome) || 0;
                    } catch (err) { weeklyIncome = 0; }
                    var weeklyBudget = allowance + weeklyIncome;
                    percent = weeklyBudget > 0 ? Math.min(80, (raw / weeklyBudget) * 100) : 0;
                }
            }
            fetch("/Home/SaveGuaranteedSavings", {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json", "RequestVerificationToken": tokenEl.value },
                body: JSON.stringify({ percent: Math.round(percent * 100) / 100 })
            }).then(function (res) {
                if (res.ok) window.location.reload();
            });
            return;
        }
        var form = e.target.closest("#addTransactionForm, #txForm, #addTxForm");
        if (!form) return;
        e.preventDefault();

        var descEl = document.getElementById("txDescriptionInput") || form.querySelector('input[name*="Description"], input[name*="Title"]');
        var amtEl = document.getElementById("txAmountInput") || form.querySelector('input[name*="Amount"], input[type="number"]');
        var catEl = document.getElementById("txCategorySelect") || form.querySelector('select[name*="Category"]');
        var dateEl = document.getElementById("txDateInput") || form.querySelector('input[name*="Date"], input[type="date"]');
        var notesEl = document.getElementById("txNotesInput") || form.querySelector('input[name*="Notes"], textarea[name*="Notes"]');
        var typeRadio = form.querySelector('input[name="Type"]:checked') || form.querySelector('select[name*="Type"]');

        var desc = (descEl ? descEl.value : "").trim();
        var amt = parseFloat(amtEl ? amtEl.value : "0");
        var cat = (catEl ? catEl.value : "").trim() || "Food";
        var dt = (dateEl ? dateEl.value : "").trim() || getTodayIso();
        var notes = (notesEl ? notesEl.value : "").trim();
        var txType = typeRadio ? typeRadio.value : "expense";

        if (!desc || !(amt > 0)) {
            var errEl = document.getElementById("txDescriptionError");
            if (errEl && !desc) errEl.textContent = "Ilagay ang description.";
            return;
        }

        addTransactionRecord({
            type: txType,
            description: desc,
            amount: amt,
            category: cat,
            date: dt,
            notes: notes
        });
        if (form.reset) form.reset();
        closeTxModalSafe();
    });

    function readPageData() {
        var el = document.getElementById("baonwiseInitialState");
        if (!el) return null;
        try { return JSON.parse(el.textContent); } catch (e) { return null; }
    }

    function downloadFile(name, text, type) {
        var blob = new Blob([text], { type: type || "text/plain" });
        var url = URL.createObjectURL(blob);
        var link = document.createElement("a");
        link.href = url;
        link.download = name;
        link.click();
        URL.revokeObjectURL(url);
    }

    function csvCell(value) {
        var text = value == null ? "" : String(value);
        return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    }

    function splitCsvLine(line) {
        var cells = [];
        var current = "";
        var quoted = false;
        for (var i = 0; i < line.length; i++) {
            var ch = line[i];
            if (quoted) {
                if (ch === '"') {
                    if (line[i + 1] === '"') { current += '"'; i++; }
                    else quoted = false;
                } else current += ch;
            } else if (ch === '"') quoted = true;
            else if (ch === ",") { cells.push(current); current = ""; }
            else current += ch;
        }
        cells.push(current);
        return cells;
    }

    function pageTransactions(data) {
        if (!data) return [];
        return data.allTransactions || data.recentTransactions || [];
    }

    function bindDataManagement() {
        if (!document.getElementById("dataManagementCard")) return;
        var tokenEl = document.querySelector('input[name="__RequestVerificationToken"]');
        var token = tokenEl ? tokenEl.value : "";

        function postJson(url, body) {
            return fetch(url, {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json", "RequestVerificationToken": token },
                body: body ? JSON.stringify(body) : "{}"
            });
        }

        var exportTx = document.getElementById("exportTxCsvBtn");
        if (exportTx) exportTx.addEventListener("click", function () {
            var rows = pageTransactions(readPageData());
            var lines = ["Date,Description,Category,Type,Amount,Notes"];
            rows.forEach(function (tx) {
                lines.push([tx.date, tx.description, tx.category, tx.type, tx.amount, tx.notes].map(csvCell).join(","));
            });
            downloadFile("baonwise-transactions.csv", lines.join("\n"), "text/csv");
        });

        var exportSummary = document.getElementById("exportSummaryBtn");
        if (exportSummary) exportSummary.addEventListener("click", function () {
            var data = readPageData() || {};
            var lines = ["Item,Amount",
                "Weekly allowance," + (data.weeklyAllowance || 0),
                "Weekly spent," + (data.weeklySpent || 0),
                "Monthly income," + (data.monthlyIncome || 0),
                "Monthly expenses," + (data.monthlyExpenses || 0),
                "Monthly limit," + ((data.monthlyBudgetLimit && data.monthlyBudgetLimit.limitAmount) || 0),
                "Yearly budget," + (data.yearlyBudgetLimit || 0)];
            downloadFile("baonwise-summary.csv", lines.join("\n"), "text/csv");
        });

        var exportAll = document.getElementById("exportAllBtn");
        if (exportAll) exportAll.addEventListener("click", function () {
            downloadFile("baonwise-data.json", JSON.stringify(readPageData() || {}, null, 2), "application/json");
        });

        var importBtn = document.getElementById("importTxCsvBtn");
        if (importBtn) importBtn.addEventListener("click", function () {
            var fileInput = document.getElementById("importTxCsvInput");
            var file = fileInput && fileInput.files && fileInput.files[0];
            if (!file) return;
            var reader = new FileReader();
            reader.onload = function () {
                var lines = String(reader.result || "").split(/\r?\n/).filter(function (line) { return line.trim(); });
                if (lines.length < 2) return;
                var header = splitCsvLine(lines[0]).map(function (h) { return h.trim().toLowerCase(); });
                var jobs = lines.slice(1).map(function (line) {
                    var cells = splitCsvLine(line);
                    var row = {};
                    header.forEach(function (name, index) { row[name] = (cells[index] || "").trim(); });
                    var amount = parseFloat(row.amount);
                    if (!row.description || !(amount > 0)) return Promise.resolve();
                    return postJson("/Home/AddTransaction", {
                        type: (row.type || "expense").toLowerCase() === "income" ? "income" : "expense",
                        description: row.description,
                        amount: amount,
                        category: row.category || "Other Expense",
                        date: row.date || new Date().toISOString().slice(0, 10),
                        notes: row.notes || ""
                    });
                });
                Promise.all(jobs).then(function () { window.location.reload(); });
            };
            reader.readAsText(file);
        });

        function confirmThen(message, action) {
            if (window.confirm(message)) action();
        }

        var resetGoals = document.getElementById("resetGoalsBtn");
        if (resetGoals) resetGoals.addEventListener("click", function () {
            confirmThen("Clear the savings goals stored in this browser and set planned savings to zero?", function () {
                try {
                    var raw = localStorage.getItem("baonwise_state_v2");
                    if (raw) {
                        var state = JSON.parse(raw);
                        state.savingsGoals = [];
                        localStorage.setItem("baonwise_state_v2", JSON.stringify(state));
                    }
                } catch (e) { /* the server reset still runs */ }
                postJson("/Home/SaveGuaranteedSavings", { percent: 0 }).then(function () { window.location.reload(); });
            });
        });

        var resetPrefs = document.getElementById("resetPrefsBtn");
        if (resetPrefs) resetPrefs.addEventListener("click", function () {
            confirmThen("Reset theme and saved display preferences on this browser?", function () {
                ["baonwise_theme_pref", "baonwise_persistent_theme", "baonwise_currency_pref"].forEach(function (key) {
                    localStorage.removeItem(key);
                });
                window.location.reload();
            });
        });

        function wipeLocalFinancialRecords() {
            ["baonwise_transactions_v1", "baonwise_categories_v1"].forEach(function (key) {
                localStorage.removeItem(key);
            });
            try {
                var raw = localStorage.getItem("baonwise_state_v2");
                if (!raw) return;
                var state = JSON.parse(raw);
                state.transactions = [];
                state.weeklyAllowance = 0;
                state.monthlyLimit = 0;
                state.yearlyBudget = 0;
                state.savingsGoals = [];
                state.categoryBudgets = [];
                state.notifications = [];
                if (state.savingsPlan) state.savingsPlan.value = 0;
                localStorage.setItem("baonwise_state_v2", JSON.stringify(state));
            } catch (e) {
                localStorage.removeItem("baonwise_state_v2");
            }
        }

        function clearAllRecords() {
            return postJson("/Home/ClearRecords").then(function (res) {
                if (!res.ok) throw new Error("clear failed");
                wipeLocalFinancialRecords();
                window.location.reload();
            });
        }

        var clearMessage = "Clear every transaction and reset the weekly, monthly, and yearly amounts to zero? This cannot be undone.";

        var resetBudget = document.getElementById("resetBudgetBtn");
        if (resetBudget) resetBudget.addEventListener("click", function () {
            confirmThen(clearMessage, clearAllRecords);
        });

        var clearTx = document.getElementById("clearTxBtn");
        if (clearTx) clearTx.addEventListener("click", function () {
            confirmThen(clearMessage, clearAllRecords);
        });

        var startFresh = document.getElementById("startFreshBtn");
        if (startFresh) startFresh.addEventListener("click", function () {
            confirmThen(clearMessage, clearAllRecords);
        });

        function deleteAccount() {
            confirmThen("Delete this account and all of its records? This cannot be undone.", function () {
                postJson("/Auth/DeleteAccount").then(function (res) {
                    if (res.ok) window.location.href = "/Home/Login";
                });
            });
        }
        ["deleteAccountBtn", "acctDeleteJumpBtn"].forEach(function (id) {
            var btn = document.getElementById(id);
            if (btn) btn.addEventListener("click", deleteAccount);
        });
    }

    var POPPED_KEY = "baonwise_popped_notifs_v1";

    function poppedNotifKeys() {
        try { return JSON.parse(sessionStorage.getItem(POPPED_KEY) || "[]"); }
        catch (e) { return []; }
    }

    function rememberPoppedNotifs(keys) {
        var merged = poppedNotifKeys().concat(keys);
        sessionStorage.setItem(POPPED_KEY, JSON.stringify(merged.slice(-120)));
    }

    function placeNotifStack(stack) {
        var anchor = document.querySelector(".bw-welcome-row") || document.querySelector(".bw-topbar");
        var top = 150;
        if (anchor) top = Math.round(anchor.getBoundingClientRect().bottom + 16);
        stack.style.top = top + "px";
    }

    function showNotifPopup(item) {
        var stack = document.getElementById("bwNotifPopStack");
        if (!stack) {
            stack = document.createElement("div");
            stack.id = "bwNotifPopStack";
            stack.className = "bw-notif-pop-stack";
            stack.setAttribute("aria-live", "assertive");
            document.body.appendChild(stack);
            window.addEventListener("resize", function () { placeNotifStack(stack); });
        }
        placeNotifStack(stack);
        var danger = /over|exceed|high spending|alert/i.test(item.title || "");
        var card = document.createElement("article");
        card.className = "bw-notif-pop" + (danger ? " is-danger" : "");
        card.setAttribute("role", "alert");
        var head = document.createElement("div");
        head.className = "bw-notif-pop-head";
        var title = document.createElement("div");
        title.className = "bw-notif-pop-title";
        title.textContent = item.title || "Notification";
        var close = document.createElement("button");
        close.type = "button";
        close.className = "bw-notif-pop-close";
        close.setAttribute("aria-label", "Dismiss notification");
        close.textContent = "×";
        close.addEventListener("click", function () { card.remove(); });
        head.appendChild(title);
        head.appendChild(close);
        var msg = document.createElement("p");
        msg.className = "bw-notif-pop-msg";
        msg.textContent = item.text || "";
        var meta = document.createElement("div");
        meta.className = "bw-notif-pop-meta";
        meta.textContent = (item.channel || "In-app") + " • " + (item.category || "budget");
        card.appendChild(head);
        card.appendChild(msg);
        card.appendChild(meta);
        stack.appendChild(card);
        setTimeout(function () {
            card.classList.add("is-out");
            setTimeout(function () { card.remove(); }, 260);
        }, 8000);
    }

    function popNewNotifications() {
        var seen = {};
        poppedNotifKeys().forEach(function (key) { seen[key] = true; });
        var fresh = [];
        var remember = [];
        loadServerNotifs().forEach(function (item) {
            if (!item.unread) return;
            var signature = item.title + "|" + item.text;
            remember.push(String(item.id));
            if (seen[String(item.id)] || seen[signature]) return;
            if (fresh.some(function (row) { return row.title === item.title && row.text === item.text; })) return;
            fresh.push(item);
            seen[signature] = true;
        });
        fresh.slice(0, 3).forEach(showNotifPopup);
        rememberPoppedNotifs(remember.concat(fresh.map(function (item) { return item.title + "|" + item.text; })));
    }

    document.addEventListener("DOMContentLoaded", function () {
        var logoutBtn = document.getElementById("setLogoutBtn");
        if (logoutBtn) {
            logoutBtn.addEventListener("click", function () {
                var form = document.querySelector("#accountDropdownPanel form");
                if (form) form.submit();
            });
        }
        applyPersistentTheme(getSavedTheme());
        restoreSettingsProfileFieldsAndRemoveOr();
        bindProfilePhotoUpload();
        syncAllEyeButtons();
        setTimeout(syncAllEyeButtons, 150);
        renderNotificationFilterList(activeNotifFilter);
        popNewNotifications();
        bindDataManagement();
        fillCategoryDropdown(false);
        setTimeout(function () { fillCategoryDropdown(false); }, 100);
        applySavedProfileToHeader();
        syncAllTransactionViews();
    });
})();
