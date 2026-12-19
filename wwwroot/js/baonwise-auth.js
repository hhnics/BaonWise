/* BaonWise: connects the Login / Register / Onboarding forms to the ASP.NET backend. */
(function () {
    "use strict";

    var token = (document.querySelector('meta[name="csrf-token"]') || {}).content || "";

    (function initPhoneCover() {
        var createBtn = document.getElementById("phoneCreateAccountBtn");
        var loginBtn = document.getElementById("phoneLoginBtn");
        var backBtn = document.getElementById("phoneCoverBack");
        if (!createBtn || !loginBtn) return;

        var path = window.location.pathname.toLowerCase();
        var onRegister = path.indexOf("/register") !== -1;
        var onLogin = path.indexOf("/login") !== -1;

        function showForm() {
            document.body.classList.add("is-auth-open");
            if (window.location.hash !== "#form") {
                history.replaceState(null, "", window.location.pathname + window.location.search + "#form");
            }
        }

        function showCover() {
            document.body.classList.remove("is-auth-open");
            if (window.location.hash === "#form") {
                history.replaceState(null, "", window.location.pathname + window.location.search);
            }
        }

        if (window.location.hash === "#form") showForm();

        createBtn.addEventListener("click", function (event) {
            if (!onRegister) return;
            event.preventDefault();
            showForm();
        });
        loginBtn.addEventListener("click", function (event) {
            if (!onLogin) return;
            event.preventDefault();
            showForm();
        });
        if (backBtn) backBtn.addEventListener("click", showCover);
    })();

    function $(id) { return document.getElementById(id); }

    function postJson(url, body) {
        return fetch(url, {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json", "RequestVerificationToken": token },
            body: JSON.stringify(body)
        }).then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (data) {
                data.ok = res.ok;
                return data;
            });
        });
    }

    // Shows server-side errors in the spans the pages already have. map: serverField -> span id
    function showErrors(map, data, fallbackSpanId) {
        Object.keys(map).forEach(function (k) { var el = $(map[k]); if (el) el.textContent = ""; });
        var errors = data.errors || {};
        var shown = false;
        Object.keys(errors).forEach(function (field) {
            var el = $(map[field] || fallbackSpanId);
            if (el) { el.textContent = errors[field]; shown = true; }
        });
        if (!shown) {
            var el = $(fallbackSpanId);
            if (el) el.textContent = data.message || "Something went wrong. Please try again.";
        }
    }

    function setBusy(form, busy) {
        var btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = busy;
    }

    // A new account must not inherit another person's budget saved in this browser.
    function clearAccountCache() {
        ["baonwise_state_v2", "baonwise_student_profile_v1", "baonwise_transactions_v1", "baonwise_categories_v1"].forEach(function (key) {
            try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
        });
    }

    // ---------- Login ----------
    var loginForm = $("bwLoginForm");
    if (loginForm) {
        var loginMap = { email: "loginEmailError", password: "loginPasswordError", form: "loginPasswordError" };
        loginForm.addEventListener("submit", function (e) {
            e.preventDefault();
            setBusy(loginForm, true);
            postJson("/Auth/Login", {
                email: $("loginEmail").value,
                password: $("loginPassword").value,
                rememberMe: $("loginRememberMe") ? $("loginRememberMe").checked : false
            }).then(function (data) {
                if (data.ok && data.success) {
                    clearAccountCache();
                    window.location.href = data.redirectUrl || "/";
                    return;
                }
                showErrors(loginMap, data, "loginPasswordError");
                setBusy(loginForm, false);
            }).catch(function () {
                showErrors(loginMap, { message: "Could not reach the server." }, "loginPasswordError");
                setBusy(loginForm, false);
            });
        });
    }

    // ---------- Register (step 1) ----------
    var regForm = $("bwRegisterForm");
    var onboardForm = $("bwOnboardingForm");
    if (regForm) {
        var regMap = {
            firstName: "regFirstNameError", lastName: "regLastNameError", email: "regEmailError",
            password: "regPasswordError", confirmPassword: "regConfirmPasswordError", form: "regConfirmPasswordError"
        };
        regForm.addEventListener("submit", function (e) {
            e.preventDefault();
            setBusy(regForm, true);
            postJson("/Auth/Register", {
                firstName: $("regFirstName").value,
                lastName: $("regLastName").value,
                email: $("regEmail").value,
                password: $("regPassword").value,
                confirmPassword: $("regConfirmPassword").value
            }).then(function (data) {
                if (data.ok && data.success) {
                    clearAccountCache();
                    if (data.csrfToken) token = data.csrfToken;
                    regForm.hidden = true;
                    var googleOption = $("registerGoogleOption");
                    if (googleOption) googleOption.hidden = true;
                    if (onboardForm) {
                        onboardForm.hidden = false;
                        var nameInput = $("onboardPreferredName");
                        if (nameInput && !nameInput.value) nameInput.value = data.firstName || "";
                    } else {
                        window.location.href = "/";
                    }
                    return;
                }
                showErrors(regMap, data, "regConfirmPasswordError");
                setBusy(regForm, false);
            }).catch(function () {
                showErrors(regMap, { message: "Could not reach the server." }, "regConfirmPasswordError");
                setBusy(regForm, false);
            });
        });
    }

    // ---------- Reset password (from the email link) ----------
    var resetForm = $("bwResetForm");
    if (resetForm) {
        resetForm.addEventListener("submit", function (e) {
            e.preventDefault();
            setBusy(resetForm, true);
            postJson("/Auth/ResetPassword", {
                email: $("resetEmail").value,
                token: $("resetToken").value,
                password: $("resetPassword").value,
                confirmPassword: $("resetConfirmPassword").value
            }).then(function (data) {
                if (data.ok && data.success) {
                    window.location.href = data.redirectUrl || "/Home/Login";
                    return;
                }
                showErrors({ password: "resetPasswordError", confirmPassword: "resetConfirmPasswordError", form: "resetConfirmPasswordError" }, data, "resetConfirmPasswordError");
                setBusy(resetForm, false);
            }).catch(function () {
                showErrors({}, { message: "Could not reach the server." }, "resetConfirmPasswordError");
                setBusy(resetForm, false);
            });
        });
    }

    // ---------- Onboarding (step 2) ----------
    if (onboardForm) {
        var typeSel = $("onboardAccountType");
        function toggleFields() {
            var isStudent = typeSel.value === "Student" || typeSel.value === "Working Student";
            var s = $("onboardStudentFields"), w = $("onboardWorkFields");
            if (s) s.hidden = !isStudent;
            if (w) w.hidden = isStudent;
        }
        if (typeSel) { typeSel.addEventListener("change", toggleFields); toggleFields(); }

        var onboardMap = {
            preferredName: "onboardNameError", weeklyAllowance: "onboardWeeklyError",
            monthlyBudgetLimit: "onboardMonthlyError", form: "onboardMonthlyError"
        };
        onboardForm.addEventListener("submit", function (e) {
            e.preventDefault();
            setBusy(onboardForm, true);
            var days = Array.prototype.slice
                .call(document.querySelectorAll("#onboardSchoolDays input[type=checkbox]:checked"))
                .map(function (c) { return parseInt(c.value, 10); });
            function val(id) { var el = $(id); return el ? el.value : ""; }
            var weekly = parseFloat(val("onboardWeeklyAllowance"));
            var monthly = parseFloat(val("onboardMonthlyLimit"));
            if (!(weekly > 0)) {
                showErrors(onboardMap, { errors: { weeklyAllowance: "Enter your weekly allowance." } }, "onboardWeeklyError");
                setBusy(onboardForm, false);
                return;
            }
            if (!(monthly >= 0) || val("onboardMonthlyLimit") === "") {
                showErrors(onboardMap, { errors: { monthlyBudgetLimit: "Enter your monthly spending limit." } }, "onboardMonthlyError");
                setBusy(onboardForm, false);
                return;
            }
            if (days.length === 0) {
                showErrors(onboardMap, { message: "Choose at least one school day." }, "onboardMonthlyError");
                setBusy(onboardForm, false);
                return;
            }

            postJson("/Auth/UpdateProfile", {
                preferredName: val("onboardPreferredName"),
                accountType: val("onboardAccountType"),
                school: val("onboardSchool"),
                course: val("onboardCourse"),
                yearLevel: val("onboardYearLevel"),
                occupation: val("onboardOccupation"),
                incomeSource: val("onboardIncomeSource"),
                incomeFrequency: val("onboardIncomeFrequency"),
                currencyCode: val("onboardCurrency"),
                weeklyAllowance: parseFloat(val("onboardWeeklyAllowance")) || 0,
                monthlyBudgetLimit: parseFloat(val("onboardMonthlyLimit")) || 0,
                schoolDays: days
            }).then(function (data) {
                if (data.ok && data.success) {
                    clearAccountCache();
                    window.location.href = data.redirectUrl || "/";
                    return;
                }
                showErrors(onboardMap, data, "onboardMonthlyError");
                setBusy(onboardForm, false);
            }).catch(function () {
                showErrors(onboardMap, { message: "Could not reach the server." }, "onboardMonthlyError");
                setBusy(onboardForm, false);
            });
        });
    }
})();
