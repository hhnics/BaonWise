(function () {
    "use strict";

    var STORAGE_KEYS = {
        theme: "baonwise_theme_pref",
        profile: "baonwise_student_profile_v1",
        transactions: "baonwise_transactions_v1",
        categories: "baonwise_categories_v1"
    };

    var DEFAULT_CATEGORIES = {
        expense: [
            { name: "Food", icon: "utensils", color: "#c96a4b" },
            { name: "Transportation", icon: "bus", color: "#C47B5A" },
            { name: "School Supplies", icon: "book-open", color: "#5b7c6e" },
            { name: "Coffee & Snacks", icon: "coffee", color: "#8c6239" },
            { name: "Load & Bills", icon: "smartphone", color: "#6c5b7b" },
            { name: "Shopping", icon: "shopping-bag", color: "#b06c82" },
            { name: "Health & Personal", icon: "heart", color: "#3b82f6" },
            { name: "Other Expense", icon: "tag", color: "#64748b" }
        ],
        income: [
            { name: "Weekly Baon / Allowance", icon: "wallet", color: "#2e7d5b" },
            { name: "Monthly Allowance", icon: "coins", color: "#3b82f6" },
            { name: "Part-time / Side Hustle", icon: "laptop", color: "#6366f1" },
            { name: "Gift / Bonus", icon: "sparkles", color: "#d97706" },
            { name: "Other Income", icon: "trending-up", color: "#0f766e" }
        ]
    };

    var DEFAULT_PROFILE = {
        fullName: "Jenelle Villanueva",
        preferredName: "Jenelle",
        email: "jenelle@student.edu.ph",
        mobileNumber: "",
        accountType: "Student",
        school: "Polytechnic University of the Philippines",
        course: "BS Computer Science",
        yearLevel: "2nd Year",
        occupation: "",
        incomeSource: "",
        avatarDataUrl: ""
    };

    function readJson(key, fallback) {
        try {
            var raw = localStorage.getItem(key);
            if (!raw) return fallback;
            return JSON.parse(raw);
        } catch (e) {
            return fallback;
        }
    }

    function writeJson(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (e) {
            // Ignore storage quota errors
        }
    }

    function formatPeso(amount) {
        var num = Number(amount) || 0;
        var sign = num < 0 ? "-" : "";
        return sign + "₱" + Math.abs(num).toLocaleString("en-PH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function getInitials(name) {
        var clean = String(name || "J").trim();
        if (!clean) return "J";
        var parts = clean.split(/\s+/);
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }

    function showToastMessage(msg, type) {
        if (window.BaonWise && typeof window.BaonWise.showToast === "function") {
            window.BaonWise.showToast(msg, type || "success");
            return;
        }
        var container = document.getElementById("bwToastContainer");
        if (!container) return;
        var toast = document.createElement("div");
        toast.className = "bw-toast is-" + (type || "success");
        toast.textContent = msg;
        toast.style.cssText = "padding:10px 14px;border-radius:10px;background:#1f2937;color:#fff;font-size:13px;margin-top:8px;box-shadow:0 8px 20px rgba(0,0,0,.18);";
        container.appendChild(toast);
        setTimeout(function () {
            if (toast && toast.parentNode) toast.parentNode.removeChild(toast);
        }, 2800);
    }

    // =========================================================================
    // 1. DARK / LIGHT MODE PERSISTENCE
    // =========================================================================
    function resolveThemePreference(pref) {
        if (pref === "system" && window.matchMedia) {
            return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        }
        return pref === "dark" ? "dark" : "light";
    }

    function applyTheme(pref) {
        var chosen = pref || localStorage.getItem(STORAGE_KEYS.theme) || "light";
        if (window.BaonWiseTheme) {
            window.BaonWiseTheme.apply(chosen);
            return;
        }
        var effective = resolveThemePreference(chosen);
        localStorage.setItem(STORAGE_KEYS.theme, chosen);
        document.documentElement.setAttribute("data-theme", effective);
        document.documentElement.setAttribute("data-bw-mode", effective);
        if (document.body) document.body.setAttribute("data-theme", effective);
    }

    function initThemeSystem() {
        applyTheme(localStorage.getItem(STORAGE_KEYS.theme) || "light", false);

        document.addEventListener("click", function (e) {
            var btn = e.target.closest("#themeToggleBtn, .js-theme-toggle");
            if (!btn) return;
            e.preventDefault();
            e.stopImmediatePropagation();

            var saved = localStorage.getItem("baonwise_theme_pref") || "light";
            var showing = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
            var next = (saved === "dark" || (saved === "system" && showing === "dark")) ? "light" : "dark";
            applyTheme(next);
            showToastMessage(next === "dark" ? "Dark mode enabled" : "Light mode enabled", "success");
        }, true);

        document.addEventListener("change", function (e) {
            var radio = e.target.closest('input[name="setThemeMode"]');
            if (!radio || !radio.checked) return;
            applyTheme(radio.value, true);
            showToastMessage("Theme updated to " + radio.value, "success");
        }, true);
    }

    // =========================================================================
    // 2. PASSWORD EYE TOGGLE (SHOW / HIDE IN LETTERS & NUMBERS)
    // =========================================================================
    function setPasswordInputVisibility(inputEl, btnEl, visible) {
        if (!inputEl) return;
        inputEl.setAttribute("type", visible ? "text" : "password");
        if (btnEl) {
            btnEl.setAttribute("aria-pressed", visible ? "true" : "false");
            btnEl.setAttribute("data-visible", visible ? "true" : "false");
            btnEl.setAttribute("aria-label", visible ? "Hide password" : "Show password");
            btnEl.setAttribute("title", visible ? "Hide password" : "Show password");

            var eyeOff = btnEl.querySelector(".bw-eye-off");
            var eyeOpen = btnEl.querySelector(".bw-eye-open");
            if (eyeOff) eyeOff.hidden = visible;
            if (eyeOpen) eyeOpen.hidden = !visible;
        }
    }

    function initPasswordEyeToggle() {
        document.addEventListener("click", function (e) {
            var btn = e.target.closest(".js-toggle-password, .bw-password-eye-btn, .bw-input-action-btn");
            if (!btn) return;

            var targetId = btn.getAttribute("data-target");
            var inputEl = targetId ? document.getElementById(targetId) : null;

            if (!inputEl && btn.parentElement) {
                inputEl = btn.parentElement.querySelector('input[type="password"], input[type="text"], input.bw-password-input');
            }
            if (!inputEl && btn.closest(".bw-form-group")) {
                inputEl = btn.closest(".bw-form-group").querySelector('input[type="password"], input[type="text"], input.bw-password-input');
            }
            if (!inputEl) return;

            e.preventDefault();
            e.stopImmediatePropagation();

            var isCurrentlyVisible = inputEl.getAttribute("type") === "text";
            setPasswordInputVisibility(inputEl, btn, !isCurrentlyVisible);
        }, true);
    }

    // =========================================================================
    // 3. PROFILE CUSTOMIZATION IN SETTINGS + LIVE SIDEBAR/TOPBAR SYNC
    // =========================================================================
    function readSignedInProfile() {
        var el = document.getElementById("baonwiseInitialState");
        if (!el) return null;
        try {
            var student = (JSON.parse(el.textContent) || {}).student;
            if (!student || !student.email) return null;
            return {
                fullName: student.fullName || "",
                preferredName: student.firstName || "",
                email: student.email || "",
                mobileNumber: student.mobileNumber || "",
                accountType: student.accountType || "Student",
                school: student.school || "",
                course: student.course || "",
                yearLevel: student.yearLevel || "",
                occupation: student.occupation || "",
                incomeSource: student.incomeSource || "",
                avatarDataUrl: ""
            };
        } catch (e) {
            return null;
        }
    }

    function getProfileState() {
        var signedIn = readSignedInProfile();
        var saved = readJson(STORAGE_KEYS.profile, null);
        if (signedIn) {
            var profile = Object.assign({}, signedIn);
            if (saved && saved.email && saved.email.toLowerCase() === signedIn.email.toLowerCase() && saved.avatarDataUrl) {
                profile.avatarDataUrl = saved.avatarDataUrl;
            }
            writeJson(STORAGE_KEYS.profile, profile);
            return profile;
        }
        return Object.assign({}, DEFAULT_PROFILE, saved || {});
    }

    function saveProfileState(nextProfile) {
        var base = readSignedInProfile() || DEFAULT_PROFILE;
        var merged = Object.assign({}, base, nextProfile || {});
        writeJson(STORAGE_KEYS.profile, merged);
        renderProfileEverywhere(merged);
        return merged;
    }

    function renderProfileEverywhere(profile) {
        var signedIn = readSignedInProfile();
        var p = Object.assign({}, signedIn || DEFAULT_PROFILE);
        if (profile) {
            Object.keys(profile).forEach(function (key) {
                if (profile[key] !== "" && profile[key] != null) p[key] = profile[key];
            });
        }
        var displayName = (p.preferredName || p.fullName || "Student").trim() || "Student";
        var subtitle = p.accountType === "Student"
            ? [p.course, p.school].filter(Boolean).join(" • ") || "Student"
            : [p.accountType, p.occupation || p.incomeSource].filter(Boolean).join(" • ") || p.accountType;
        var initials = getInitials(displayName);

        document.querySelectorAll(".js-student-name").forEach(function (el) {
            el.textContent = displayName;
        });

        document.querySelectorAll(".js-student-program, .js-student-role").forEach(function (el) {
            el.textContent = subtitle;
        });

        var greetingEl = document.getElementById("welcomeGreeting");
        if (greetingEl) {
            greetingEl.textContent = "Hi, " + displayName + "!";
        }

        document.querySelectorAll(".js-student-avatar").forEach(function (avatarEl) {
            if (p.avatarDataUrl) {
                avatarEl.innerHTML = '<img src="' + p.avatarDataUrl + '" alt="' + displayName.replace(/"/g, "&quot;") + '" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block;" />';
                avatarEl.classList.add("has-photo");
            } else {
                avatarEl.textContent = initials;
                avatarEl.classList.remove("has-photo");
            }
        });

        var setNameDisp = document.getElementById("setProfileNameDisplay");
        var setMetaDisp = document.getElementById("setProfileMetaDisplay");
        if (setNameDisp) setNameDisp.textContent = p.fullName ? (displayName + " (" + p.fullName + ")") : displayName;
        if (setMetaDisp) setMetaDisp.textContent = subtitle;

        var fieldMap = {
            setFullName: p.fullName,
            setPreferredName: p.preferredName,
            setEmail: p.email,
            setMobileNumber: p.mobileNumber,
            setAccountType: p.accountType,
            setSchool: p.school,
            setCourse: p.course,
            setYearLevel: p.yearLevel,
            setOccupation: p.occupation,
            setIncomeSource: p.incomeSource
        };

        Object.keys(fieldMap).forEach(function (id) {
            document.querySelectorAll("[id='" + id + "']").forEach(function (input) {
                if (document.activeElement !== input) input.value = fieldMap[id] || "";
            });
        });
    }

    function setSettingsFormEditable(editable) {
        var ids = [
            "setFullName", "setPreferredName", "setEmail", "setMobileNumber",
            "setAccountType", "setSchool", "setCourse", "setYearLevel",
            "setOccupation", "setIncomeSource"
        ];
        ids.forEach(function (id) {
            var el = document.getElementById(id);
            if (el) el.disabled = !editable;
        });
        var saveRow = document.getElementById("setProfileSaveRow");
        if (saveRow) saveRow.hidden = !editable;
    }

    function initProfileCustomization() {
        renderProfileEverywhere(getProfileState());
        setSettingsFormEditable(false);

        document.addEventListener("click", function (e) {
            var editBtn = e.target.closest("#setEditProfileBtn, #acctEditProfileJumpBtn");
            if (editBtn) {
                e.preventDefault();
                e.stopImmediatePropagation();
                renderProfileEverywhere(getProfileState());
                setSettingsFormEditable(true);
                var prefInput = document.getElementById("setPreferredName");
                if (prefInput) {
                    prefInput.disabled = false;
                    prefInput.focus();
                }
                return;
            }

            var cancelBtn = e.target.closest("#setCancelProfileBtn");
            if (cancelBtn) {
                e.preventDefault();
                e.stopImmediatePropagation();
                renderProfileEverywhere(getProfileState());
                setSettingsFormEditable(false);
                return;
            }

            var removeAvatarBtn = e.target.closest("#setRemoveAvatarBtn");
            if (removeAvatarBtn) {
                e.preventDefault();
                e.stopImmediatePropagation();
                var current = getProfileState();
                current.avatarDataUrl = "";
                saveProfileState(current);
                showToastMessage("Profile photo removed", "success");
            }
        }, true);

        document.addEventListener("change", function (e) {
            var fileInput = e.target.closest("#setAvatarFileInput");
            if (!fileInput || !fileInput.files || !fileInput.files[0]) return;
            var file = fileInput.files[0];
            if (!file.type.startsWith("image/")) {
                showToastMessage("Please choose an image file (JPG, PNG, WEBP).", "error");
                return;
            }

            var reader = new FileReader();
            reader.onload = function (ev) {
                var img = new Image();
                img.onload = function () {
                    var canvas = document.createElement("canvas");
                    var size = 256;
                    canvas.width = size;
                    canvas.height = size;
                    var ctx = canvas.getContext("2d");
                    if (ctx) {
                        var minSide = Math.min(img.width, img.height);
                        var sx = (img.width - minSide) / 2;
                        var sy = (img.height - minSide) / 2;
                        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
                        var resizedDataUrl = canvas.toDataURL("image/jpeg", 0.85);
                        var current = getProfileState();
                        current.avatarDataUrl = resizedDataUrl;
                        saveProfileState(current);
                        showToastMessage("Profile photo updated!", "success");
                    }
                };
                img.src = ev.target.result;
            };
            reader.readAsDataURL(file);
        }, true);

        document.addEventListener("submit", function (e) {
            var form = e.target.closest("#setProfileForm");
            if (!form) return;
            e.preventDefault();

            var prefNameEl = document.getElementById("setPreferredName");
            var fullNameEl = document.getElementById("setFullName");
            var emailEl = document.getElementById("setEmail");
            var mobileEl = document.getElementById("setMobileNumber");
            var typeEl = document.getElementById("setAccountType");
            var schoolEl = document.getElementById("setSchool");
            var courseEl = document.getElementById("setCourse");
            var yearEl = document.getElementById("setYearLevel");
            var occEl = document.getElementById("setOccupation");
            var incSrcEl = document.getElementById("setIncomeSource");

            var prefName = (prefNameEl ? prefNameEl.value : "").trim();
            var fullName = (fullNameEl ? fullNameEl.value : "").trim();
            var email = (emailEl ? emailEl.value : "").trim();

            var nameErr = document.getElementById("setPreferredNameError");
            var emailErr = document.getElementById("setEmailError");
            if (nameErr) nameErr.textContent = "";
            if (emailErr) emailErr.textContent = "";

            if (!prefName && !fullName) {
                if (nameErr) nameErr.textContent = "Please enter your preferred name or full name.";
                return;
            }
            if (email && email.indexOf("@") === -1) {
                if (emailErr) emailErr.textContent = "Please enter a valid email address.";
                return;
            }

            var current = getProfileState();
            saveProfileState({
                preferredName: prefName || fullName,
                fullName: fullName || prefName,
                email: email || current.email,
                mobileNumber: mobileEl ? mobileEl.value.trim() : current.mobileNumber,
                accountType: typeEl ? typeEl.value : current.accountType,
                school: schoolEl ? schoolEl.value.trim() : current.school,
                course: courseEl ? courseEl.value.trim() : current.course,
                yearLevel: yearEl ? yearEl.value : current.yearLevel,
                occupation: occEl ? occEl.value.trim() : current.occupation,
                incomeSource: incSrcEl ? incSrcEl.value.trim() : current.incomeSource,
                avatarDataUrl: current.avatarDataUrl
            });

            setSettingsFormEditable(false);
        }, true);
    }

    // =========================================================================
    // 4. ADD TRANSACTION + CATEGORIES (FOOD, ETC.) + LIVE UI / LEDGER UPDATE
    // =========================================================================
    function getCategoriesState() {
        var appState = readJson("baonwise_state_v2", null);
        var fromApp = appState && appState.categories;
        if (fromApp && Array.isArray(fromApp.expense) && Array.isArray(fromApp.income)) {
            return {
                expense: fromApp.expense.filter(function (item) { return item && !item.archived; }),
                income: fromApp.income.filter(function (item) { return item && !item.archived; })
            };
        }
        var saved = readJson(STORAGE_KEYS.categories, null);
        if (!saved || !Array.isArray(saved.expense) || !Array.isArray(saved.income)) {
            return {
                expense: DEFAULT_CATEGORIES.expense.slice(),
                income: DEFAULT_CATEGORIES.income.slice()
            };
        }
        return {
            expense: saved.expense.length ? saved.expense : DEFAULT_CATEGORIES.expense.slice(),
            income: saved.income.length ? saved.income : DEFAULT_CATEGORIES.income.slice()
        };
    }

    function getTransactionsState() {
        var stateScript = document.getElementById("baonwiseInitialState");
        if (stateScript && stateScript.textContent) {
            try {
                var parsed = JSON.parse(stateScript.textContent);
                var serverRows = parsed && (parsed.allTransactions || parsed.recentTransactions);
                if (Array.isArray(serverRows)) return serverRows;
            } catch (e) {
                // Fall through to the browser copy.
            }
        }
        var saved = readJson(STORAGE_KEYS.transactions, null);
        return Array.isArray(saved) ? saved : [];
    }

    function saveTransactionsState(list) {
        writeJson(STORAGE_KEYS.transactions, list);
    }

    function populateTransactionCategorySelect(selectedType) {
        var select = document.getElementById("txCategorySelect");
        if (!select) return;

        var type = selectedType || "expense";
        var checkedRadio = document.querySelector('#addTransactionForm input[name="Type"]:checked');
        if (!selectedType && checkedRadio) {
            type = checkedRadio.value;
        }

        var cats = getCategoriesState();
        var list = type === "income" ? cats.income : cats.expense;
        var prevVal = select.value;

        select.innerHTML = "";
        list.forEach(function (item) {
            var name = typeof item === "string" ? item : item.name;
            var opt = document.createElement("option");
            opt.value = name;
            opt.textContent = name;
            select.appendChild(opt);
        });

        if (prevVal && Array.prototype.some.call(select.options, function (o) { return o.value === prevVal; })) {
            select.value = prevVal;
        } else if (select.options.length > 0) {
            select.selectedIndex = 0;
        }
    }

    function openAddTxModal() {
        var backdrop = document.getElementById("addTxModalBackdrop");
        if (!backdrop) return;

        var form = document.getElementById("addTransactionForm");
        var editIdInput = document.getElementById("txEditIdInput");
        var titleEl = document.getElementById("addTxModalTitle");
        var submitLabelEl = document.getElementById("submitAddTxLabel");
        var dateInput = document.getElementById("txDateInput");

        if (editIdInput) editIdInput.value = "";
        if (form && (!editIdInput || !editIdInput.value)) {
            var descEl = document.getElementById("txDescriptionInput");
            var amtEl = document.getElementById("txAmountInput");
            var notesEl = document.getElementById("txNotesInput");
            if (descEl) descEl.value = "";
            if (amtEl) amtEl.value = "";
            if (notesEl) notesEl.value = "";
            if (titleEl) titleEl.textContent = "Add Transaction";
            if (submitLabelEl) submitLabelEl.textContent = "Save Transaction";
        }

        if (dateInput && !dateInput.value) {
            var now = new Date();
            dateInput.value = now.getFullYear() + "-" +
                String(now.getMonth() + 1).padStart(2, "0") + "-" +
                String(now.getDate()).padStart(2, "0");
        }

        populateTransactionCategorySelect();

        backdrop.hidden = false;
        backdrop.classList.add("is-open");
        backdrop.setAttribute("aria-hidden", "false");

        var firstInput = document.getElementById("txDescriptionInput");
        if (firstInput) setTimeout(function () { firstInput.focus(); }, 30);
    }

    function closeAddTxModal() {
        var backdrop = document.getElementById("addTxModalBackdrop");
        if (!backdrop) return;
        backdrop.classList.remove("is-open");
        backdrop.setAttribute("aria-hidden", "true");
        backdrop.hidden = true;
        var editIdInput = document.getElementById("txEditIdInput");
        if (editIdInput) editIdInput.value = "";
    }

    function formatLedgerDate(value) {
        var raw = String(value || "").slice(0, 10);
        var parts = raw.split("-");
        if (parts.length !== 3) return raw;
        var parsed = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        if (isNaN(parsed.getTime())) return raw;
        return parsed.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
    }

    function renderTransactionsIntoViews(txList) {
        var sorted = (txList || []).slice().sort(function (a, b) {
            return String(b.date || "").localeCompare(String(a.date || "")) || Number(b.id || 0) - Number(a.id || 0);
        });

        var recentTbody = document.getElementById("recentTransactionsTbody");
        var recentEmpty = document.getElementById("recentTransactionsEmpty");
        if (recentTbody) {
            var now = new Date();
            var todayIso = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
            var topFive = sorted.filter(function (tx) {
                return String(tx.date || "").slice(0, 10) === todayIso;
            });
            var recentWrap = document.getElementById("recentTransactionsTableWrap");
            recentTbody.innerHTML = "";
            if (topFive.length === 0) {
                if (recentWrap) recentWrap.hidden = true;
                if (recentEmpty) recentEmpty.hidden = false;
            } else {
                if (recentWrap) recentWrap.hidden = false;
                if (recentEmpty) recentEmpty.hidden = true;
                topFive.forEach(function (tx) {
                    var isIncome = tx.type === "income";
                    var tr = document.createElement("tr");
                    tr.innerHTML =
                        '<td><div class="bw-tx-title">' + escapeHtml(tx.description) + '</div>' +
                        (tx.notes ? '<div class="bw-tx-note">' + escapeHtml(tx.notes) + '</div>' : '') +
                        '</td>' +
                        '<td><span class="bw-cat-chip"><span>' + escapeHtml(tx.category || "Food") + '</span></span></td>' +
                        '<td class="bw-muted-sm">' + escapeHtml(formatLedgerDate(tx.date)) + '</td>' +
                        '<td><span class="bw-type-badge ' + (isIncome ? 'is-income' : 'is-expense') + '">' + (isIncome ? 'Income' : 'Expense') + '</span></td>' +
                        '<td class="bw-text-right bw-tx-amount ' + (isIncome ? 'is-positive' : 'is-negative') + '">' +
                        (isIncome ? '+' : '-') + formatPeso(tx.amount) +
                        '</td>';
                    recentTbody.appendChild(tr);
                });
            }
        }

        var totalIncome = 0;
        var totalExpenses = 0;
        sorted.forEach(function (tx) {
            var amt = Number(tx.amount) || 0;
            if (tx.type === "income") totalIncome += amt;
            else totalExpenses += amt;
        });

        var sumInc = document.getElementById("txSummaryIncome");
        var sumExp = document.getElementById("txSummaryExpenses");
        var sumCnt = document.getElementById("txSummaryCount");
        if (sumInc) sumInc.textContent = formatPeso(totalIncome);
        if (sumExp) sumExp.textContent = formatPeso(totalExpenses);
        if (sumCnt) sumCnt.textContent = String(sorted.length);
    }

    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&")
            .replace(/</g, "<")
            .replace(/>/g, ">")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "'");
    }

    function initAddTransactionSystem() {
        populateTransactionCategorySelect("expense");
        renderTransactionsIntoViews(getTransactionsState());

        document.addEventListener("click", function (e) {
            var openBtn = e.target.closest("#openAddTxModalBtn, .js-open-add-tx");
            if (openBtn) {
                e.preventDefault();
                e.stopImmediatePropagation();
                openAddTxModal();
                return;
            }

            var closeBtn = e.target.closest("#closeAddTxModalBtn, #cancelAddTxBtn");
            if (closeBtn) {
                e.preventDefault();
                e.stopImmediatePropagation();
                closeAddTxModal();
                return;
            }

            var backdrop = e.target.closest("#addTxModalBackdrop");
            if (backdrop && e.target === backdrop) {
                closeAddTxModal();
                return;
            }

            var delBtn = e.target.closest(".js-delete-local-tx");
            if (delBtn) {
                e.preventDefault();
                var targetId = delBtn.getAttribute("data-tx-id");
                var guidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
                var tokenEl = document.querySelector('#addTransactionForm input[name="__RequestVerificationToken"]');
                if (targetId && guidRe.test(targetId) && tokenEl) {
                    fetch("/Home/DeleteTransaction/" + targetId, {
                        method: "POST",
                        credentials: "same-origin",
                        headers: { "RequestVerificationToken": tokenEl.value }
                    }).then(function () { window.location.reload(); });
                    return;
                }
                var updated = getTransactionsState().filter(function (t) {
                    return String(t.id) !== String(targetId);
                });
                saveTransactionsState(updated);
                renderTransactionsIntoViews(updated);
                showToastMessage("Transaction removed", "success");
            }
        }, true);

        document.addEventListener("change", function (e) {
            var typeRadio = e.target.closest('#addTransactionForm input[name="Type"]');
            if (typeRadio && typeRadio.checked) {
                populateTransactionCategorySelect(typeRadio.value);
            }
        }, true);

        document.addEventListener("submit", function (e) {
            var form = e.target.closest("#addTransactionForm");
            if (!form) return;
            e.preventDefault();
            e.stopImmediatePropagation();

            var descInput = document.getElementById("txDescriptionInput");
            var amtInput = document.getElementById("txAmountInput");
            var catSelect = document.getElementById("txCategorySelect");
            var dateInput = document.getElementById("txDateInput");
            var notesInput = document.getElementById("txNotesInput");
            var editIdInput = document.getElementById("txEditIdInput");
            var checkedType = form.querySelector('input[name="Type"]:checked');

            var descErr = document.getElementById("txDescriptionError");
            var amtErr = document.getElementById("txAmountError");
            var dateErr = document.getElementById("txDateError");
            if (descErr) descErr.textContent = "";
            if (amtErr) amtErr.textContent = "";
            if (dateErr) dateErr.textContent = "";

            var description = (descInput ? descInput.value : "").trim();
            var amount = parseFloat(amtInput ? amtInput.value : "0");
            var category = (catSelect ? catSelect.value : "").trim() || "Food";
            var date = (dateInput ? dateInput.value : "").trim();
            var notes = (notesInput ? notesInput.value : "").trim();
            var type = checkedType ? checkedType.value : "expense";

            var hasError = false;
            if (!description) {
                if (descErr) descErr.textContent = "Please enter a description.";
                hasError = true;
            }
            if (!(amount > 0)) {
                if (amtErr) amtErr.textContent = "Amount must be greater than 0.";
                hasError = true;
            }
            if (!date) {
                if (dateErr) dateErr.textContent = "Please select a date.";
                hasError = true;
            }
            if (hasError) return;

            var existingId = editIdInput ? editIdInput.value : "";
            var guidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
            var isEdit = existingId && guidRe.test(existingId);
            var tokenEl = form.querySelector('input[name="__RequestVerificationToken"]');
            var url = isEdit ? "/Home/UpdateTransaction/" + existingId : "/Home/AddTransaction";
            fetch(url, {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    "RequestVerificationToken": tokenEl ? tokenEl.value : ""
                },
                body: JSON.stringify({
                    type: type,
                    description: description,
                    amount: amount,
                    category: category,
                    date: date,
                    notes: notes
                })
            }).then(function (res) {
                return res.json().catch(function () { return {}; }).then(function (data) {
                    if (!res.ok || !data.success) {
                        if (descErr) descErr.textContent = data.message || "Could not save this transaction.";
                        return;
                    }
                    window.location.reload();
                });
            }).catch(function () {
                if (descErr) descErr.textContent = "Could not reach the server.";
            });
        }, true);
    }

    // =========================================================================
    // 5. DROPDOWNS, ESCAPE KEY & BOOTSTRAP
    // =========================================================================
    function initDropdownsAndShortcuts() {
        document.addEventListener("click", function (e) {
            var bellBtn = e.target.closest("#notificationBellBtn");
            if (bellBtn) {
                e.preventDefault();
                e.stopImmediatePropagation();
                var notifPanel = document.getElementById("notificationDropdownPanel");
                var accPanel = document.getElementById("accountDropdownPanel");
                if (accPanel) accPanel.hidden = true;
                if (notifPanel) {
                    var willOpen = notifPanel.hidden;
                    notifPanel.hidden = !willOpen;
                    bellBtn.setAttribute("aria-expanded", String(willOpen));
                }
                return;
            }

            var accBtn = e.target.closest("#accountMenuBtn");
            if (accBtn) {
                e.preventDefault();
                e.stopImmediatePropagation();
                var notifPanel2 = document.getElementById("notificationDropdownPanel");
                var accPanel2 = document.getElementById("accountDropdownPanel");
                if (notifPanel2) notifPanel2.hidden = true;
                if (accPanel2) {
                    var willOpen2 = accPanel2.hidden;
                    accPanel2.hidden = !willOpen2;
                    accBtn.setAttribute("aria-expanded", String(willOpen2));
                }
                return;
            }

            if (!e.target.closest(".bw-dropdown-wrap")) {
                document.querySelectorAll(".bw-dropdown-panel").forEach(function (p) {
                    p.hidden = true;
                });
            }
        }, true);

        document.addEventListener("keydown", function (e) {
            if (e.key === "Escape") {
                closeAddTxModal();
                document.querySelectorAll(".bw-dropdown-panel").forEach(function (p) {
                    p.hidden = true;
                });
            }
        });
    }

    function bootAll() {
        initThemeSystem();
        initPasswordEyeToggle();
        initProfileCustomization();
        initAddTransactionSystem();
        initDropdownsAndShortcuts();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", bootAll);
    } else {
        bootAll();
    }
})();