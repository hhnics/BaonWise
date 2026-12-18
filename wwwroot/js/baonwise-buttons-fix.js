(function () {
    "use strict";

    function onReady(fn) {
        if (document.readyState === "loading") {
            document.addEventListener("DOMContentLoaded", fn);
        } else {
            fn();
        }
    }

    function safe(name, fn) {
        try {
            fn();
        } catch (err) {
            console.warn("[BaonWise Fix] " + name + ":", err);
        }
    }

    function setModalOpen(modalId, open) {
        var modal = document.getElementById(modalId);
        if (!modal) return;
        modal.hidden = !open;
        modal.classList.toggle("is-open", Boolean(open));
        modal.setAttribute("aria-hidden", open ? "false" : "true");
    }

    onReady(function () {
        // 1. Theme Toggle (Light / Dark)
        safe("themeToggle", function () {
            var saved = localStorage.getItem("baonwise_theme_pref") || "light";
            if (window.BaonWiseTheme) window.BaonWiseTheme.apply(saved);

            document.querySelectorAll('input[name="setThemeMode"]').forEach(function (radio) {
                radio.addEventListener("change", function () {
                    if (!radio.checked) return;
                    if (window.BaonWiseTheme) window.BaonWiseTheme.apply(radio.value);
                });
            });
        });

        // 2. Notification Bell & Account Menu Dropdowns
        safe("dropdowns", function () {
            ["notificationDropdownPanel", "accountDropdownPanel"].forEach(function (panelId) {
                var panel = document.getElementById(panelId);
                if (!panel) return;
                panel.addEventListener("click", function (e) {
                    e.stopPropagation();
                });
            });
        });

        // 3. Add Transaction Modal Open / Close
        safe("addTransactionModal", function () {
            document.querySelectorAll("#openAddTxModalBtn, .js-open-add-tx").forEach(function (btn) {
                btn.addEventListener("click", function (e) {
                    e.preventDefault();
                    var dateInput = document.getElementById("txDateInput");
                    if (dateInput && !dateInput.value) {
                        var now = new Date();
                        var iso = now.getFullYear() + "-" +
                            String(now.getMonth() + 1).padStart(2, "0") + "-" +
                            String(now.getDate()).padStart(2, "0");
                        dateInput.value = iso;
                    }
                    setModalOpen("addTxModalBackdrop", true);
                });
            });

            var closeBtn = document.getElementById("closeAddTxModalBtn");
            var cancelBtn = document.getElementById("cancelAddTxBtn");
            var backdrop = document.getElementById("addTxModalBackdrop");

            if (closeBtn) closeBtn.addEventListener("click", function () { setModalOpen("addTxModalBackdrop", false); });
            if (cancelBtn) cancelBtn.addEventListener("click", function () { setModalOpen("addTxModalBackdrop", false); });
            if (backdrop) {
                backdrop.addEventListener("click", function (e) {
                    if (e.target === backdrop) setModalOpen("addTxModalBackdrop", false);
                });
            }
        });

        // 3b. Mobile navigation toggle
        safe("mobileMenu", function () {
            var btn = document.getElementById("mobileMenuToggleBtn");
            var sidebar = document.getElementById("appSidebar");
            var backdrop = document.getElementById("sidebarBackdrop");
            if (!btn || !sidebar || !backdrop) return;

            function setOpen(open) {
                sidebar.classList.toggle("is-open", open);
                backdrop.classList.toggle("is-visible", open);
                btn.setAttribute("aria-expanded", open ? "true" : "false");
                btn.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
            }

            btn.addEventListener("click", function () {
                setOpen(!sidebar.classList.contains("is-open"));
            });
            backdrop.addEventListener("click", function () {
                setOpen(false);
            });
            sidebar.querySelectorAll("a").forEach(function (link) {
                link.addEventListener("click", function () {
                    setOpen(false);
                });
            });
            document.addEventListener("keydown", function (event) {
                if (event.key === "Escape") setOpen(false);
            });
            window.addEventListener("resize", function () {
                if (window.innerWidth > 1199) setOpen(false);
            });
        });

        // 4. Forgot Password Toggle on Login
        safe("forgotPassword", function () {
            var forgotBtn = document.getElementById("forgotPasswordBtn");
            var forgotBox = document.getElementById("forgotPasswordBox");
            var cancelForgot = document.getElementById("cancelForgotBtn");
            var sendReset = document.getElementById("sendResetLinkBtn");
            var loginEmail = document.getElementById("loginEmail");
            var forgotEmail = document.getElementById("forgotPasswordEmail");
            var forgotErr = document.getElementById("forgotPasswordError");
            var forgotOk = document.getElementById("forgotPasswordSuccess");

            if (forgotBtn && forgotBox) {
                forgotBtn.addEventListener("click", function (e) {
                    e.preventDefault();
                    forgotBox.hidden = !forgotBox.hidden;
                    if (!forgotBox.hidden && forgotEmail && loginEmail && loginEmail.value.trim()) {
                        forgotEmail.value = loginEmail.value.trim();
                    }
                });
            }
            if (cancelForgot && forgotBox) {
                cancelForgot.addEventListener("click", function (e) {
                    e.preventDefault();
                    forgotBox.hidden = true;
                });
            }
            if (sendReset) {
                sendReset.addEventListener("click", function (e) {
                    e.preventDefault();
                    var addr = ((forgotEmail && forgotEmail.value) || (loginEmail && loginEmail.value) || "").trim();
                    if (!addr || addr.indexOf("@") === -1) {
                        if (forgotErr) forgotErr.textContent = "Please enter a valid email address.";
                        if (forgotOk) forgotOk.hidden = true;
                        return;
                    }
                    if (forgotErr) forgotErr.textContent = "";
                    if (forgotOk) forgotOk.hidden = true;
                    sendReset.disabled = true;
                    var csrf = (document.querySelector('meta[name="csrf-token"]') || {}).content || "";
                    fetch("/Auth/ForgotPassword", {
                        method: "POST",
                        credentials: "same-origin",
                        headers: { "Content-Type": "application/json", "RequestVerificationToken": csrf },
                        body: JSON.stringify({ email: addr })
                    }).then(function (res) {
                        return res.json().catch(function () { return {}; }).then(function (data) {
                            if (!res.ok || !data.success) {
                                if (forgotErr) forgotErr.textContent = data.message || "Could not send the reset email.";
                                return;
                            }
                            if (forgotOk) {
                                forgotOk.textContent = "";
                                forgotOk.appendChild(document.createTextNode(data.message || "If that email is registered, a reset link is on its way."));
                                if (data.resetUrl) {
                                    forgotOk.appendChild(document.createElement("br"));
                                    var link = document.createElement("a");
                                    link.href = data.resetUrl;
                                    link.className = "bw-btn bw-btn-primary bw-btn-sm bw-forgot-reset-btn";
                                    link.textContent = "Choose a new password";
                                    forgotOk.appendChild(link);
                                }
                                var loginErr = document.getElementById("loginPasswordError");
                                if (loginErr) loginErr.textContent = "";
                                forgotOk.hidden = false;
                            }
                        });
                    }).catch(function () {
                        if (forgotErr) forgotErr.textContent = "Could not reach the server.";
                    }).finally(function () {
                        sendReset.disabled = false;
                    });
                });
            }
        });

        // 5. Profile Edit Button in Settings
        safe("profileEdit", function () {
            var editBtn = document.getElementById("setEditProfileBtn");
            var cancelBtn = document.getElementById("setCancelProfileBtn");
            var saveRow = document.getElementById("setProfileSaveRow");
            var fields = [
                "setFullName", "setPreferredName", "setEmail", "setMobileNumber",
                "setAccountType", "setSchool", "setCourse", "setYearLevel",
                "setOccupation", "setIncomeSource"
            ];

            function setEditing(editing) {
                fields.forEach(function (id) {
                    var el = document.getElementById(id);
                    if (el) el.disabled = !editing;
                });
                if (saveRow) saveRow.hidden = !editing;
            }

            if (editBtn) {
                editBtn.addEventListener("click", function (e) {
                    e.preventDefault();
                    setEditing(true);
                });
            }
            if (cancelBtn) {
                cancelBtn.addEventListener("click", function (e) {
                    e.preventDefault();
                    setEditing(false);
                });
            }
        });

        // Escape closes open modals & dropdowns
        document.addEventListener("keydown", function (e) {
            if (e.key === "Escape") {
                setModalOpen("addTxModalBackdrop", false);
                setModalOpen("bwConfirmModalBackdrop", false);
                document.querySelectorAll(".bw-dropdown-panel").forEach(function (p) {
                    p.hidden = true;
                });
            }
        });
    });
})();