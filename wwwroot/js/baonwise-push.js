/* Registers this browser for Web Push and saves reminder preferences. */
(function () {
    "use strict";

    var subscribed = false;
    var braveBrowser = false;

    function token() {
        var meta = document.querySelector('meta[name="csrf-token"]');
        if (meta && meta.content) return meta.content;
        var input = document.querySelector('input[name="__RequestVerificationToken"]');
        return input ? input.value : "";
    }

    function urlBase64ToUint8Array(base64String) {
        var padding = "=".repeat((4 - (base64String.length % 4)) % 4);
        var base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
        var raw = atob(base64);
        var output = new Uint8Array(raw.length);
        for (var i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
        return output;
    }

    function setPill(text) {
        var pill = document.getElementById("pushPermissionStatusPill");
        if (!pill) return;
        pill.textContent = text;
        pill.title = text;
    }

    function setHelp(text) {
        var help = document.getElementById("pushPermissionHelp");
        if (!help) return;
        help.hidden = !text;
        help.textContent = text || "";
    }

    function detectBrave() {
        if (!navigator.brave || typeof navigator.brave.isBrave !== "function") {
            return Promise.resolve(false);
        }
        return navigator.brave.isBrave().then(function (value) {
            braveBrowser = !!value;
            return braveBrowser;
        }).catch(function () {
            return false;
        });
    }

    function pushServiceBlocked(err) {
        var message = (err && err.message) ? String(err.message) : "";
        return /push service/i.test(message);
    }

    function explainPushFailure(err) {
        if (pushServiceBlocked(err) && braveBrowser) {
            return {
                pill: "Brave push is off",
                help: "Brave blocks browser push until Google services for push messaging is on. Open brave://settings/privacy, turn on Use Google services for push messaging, relaunch Brave, then request permission again."
            };
        }
        if (pushServiceBlocked(err)) {
            return {
                pill: "Push service blocked",
                help: "This browser could not reach its push service. Check the network or VPN, then try again in Chrome or Edge."
            };
        }
        var message = (err && err.message) ? err.message : "Failed";
        return {
            pill: message.length > 48 ? message.slice(0, 48) : message,
            help: ""
        };
    }

    function pushSupported() {
        return "serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined";
    }

    function saveAlertPrefs() {
        var daily = document.getElementById("notifPrefDaily");
        var mobile = document.getElementById("setMobileNumber");
        var zone = document.getElementById("setTimezone");
        var time = document.getElementById("notifPreferredTime");
        if (!daily) return;
        fetch("/Home/SaveAlertSettings", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json", "RequestVerificationToken": token() },
            body: JSON.stringify({
                mobileNumber: mobile ? mobile.value : "",
                dailyReminderEnabled: daily ? daily.checked : true,
                smsAlertsEnabled: false,
                pushAlertsEnabled: subscribed,
                timeZoneId: zone ? zone.value : "Asia/Manila",
                dailyReminderTime: time ? time.value : "08:00"
            })
        }).then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (data) {
                if (!res.ok && data.message && window.BaonWise && window.BaonWise.showToast) {
                    window.BaonWise.showToast(data.message, "danger");
                }
            });
        }).catch(function () { /* leave the switches as the user set them */ });
    }

    function readyWorker() {
        return navigator.serviceWorker.register("/sw.js").then(function () {
            return navigator.serviceWorker.ready;
        });
    }

    function saveSubscription(subscription) {
        var json = subscription.toJSON();
        var keys = json.keys || {};
        if (!json.endpoint || !keys.p256dh || !keys.auth) {
            throw new Error("The browser subscription was incomplete.");
        }
        return fetch("/Home/PushSubscribe", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json", "RequestVerificationToken": token() },
            body: JSON.stringify({
                endpoint: json.endpoint,
                p256dh: keys.p256dh,
                auth: keys.auth
            })
        }).then(function (res) {
            return res.json().catch(function () { return {}; }).then(function (body) {
                if (!res.ok) throw new Error(body.message || "Could not save this browser");
            });
        });
    }

    function createSubscription(registration, publicKey) {
        return registration.pushManager.getSubscription().then(function (existing) {
            if (existing) return existing;
            return registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(publicKey)
            });
        }).catch(function () {
            return registration.pushManager.getSubscription().then(function (existing) {
                return existing ? existing.unsubscribe() : null;
            }).then(function () {
                return registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: urlBase64ToUint8Array(publicKey)
                });
            });
        });
    }

    function subscribe(askPermission) {
        if (!pushSupported()) {
            subscribed = false;
            setPill("Unsupported");
            return Promise.resolve();
        }

        var permissionPromise = askPermission
            ? Notification.requestPermission()
            : Promise.resolve(Notification.permission);

        return Promise.all([detectBrave(), permissionPromise]).then(function (results) {
            var permission = results[1];
            if (permission !== "granted") {
                subscribed = false;
                setHelp("");
                setPill(permission === "denied" ? "Blocked" : "Off");
                return;
            }
            setHelp("");
            setPill("Connecting...");
            return readyWorker()
                .then(function (registration) {
                    return fetch("/Home/PushPublicKey", { credentials: "same-origin" })
                        .then(function (res) {
                            if (!res.ok) throw new Error("Could not load the push key");
                            return res.json();
                        })
                        .then(function (data) {
                            if (!data.configured || !data.publicKey) throw new Error("Server key missing");
                            return createSubscription(registration, data.publicKey);
                        });
                })
                .then(saveSubscription)
                .then(function () {
                    subscribed = true;
                    setHelp("");
                    setPill("On");
                    saveAlertPrefs();
                });
        }).catch(function (err) {
            subscribed = false;
            var explained = explainPushFailure(err);
            setPill(explained.pill);
            setHelp(explained.help);
        });
    }

    function boot() {
        if (pushSupported()) {
            readyWorker().catch(function () { /* push stays off until the worker registers */ });
            detectBrave().then(function () {
                if (Notification.permission === "granted") {
                    subscribe(false);
                } else {
                    setHelp("");
                    setPill(Notification.permission === "denied" ? "Blocked" : "Off");
                }
            });
        } else {
            setPill("Unsupported");
        }

        var stateEl = document.getElementById("baonwiseInitialState");
        if (stateEl) {
            try {
                var data = JSON.parse(stateEl.textContent);
                var student = data.student || {};
                var dailyBox = document.getElementById("notifPrefDaily");
                var mobileBox = document.getElementById("setMobileNumber");
                if (dailyBox) dailyBox.checked = student.dailyReminderEnabled !== false;
                if (mobileBox && student.mobileNumber) mobileBox.value = student.mobileNumber;
            } catch (e) { /* keep the form defaults */ }
        }
        var button = document.getElementById("requestPushPermBtn");
        if (button) button.addEventListener("click", function (e) { e.preventDefault(); subscribe(true); });
        ["notifPrefDaily", "notifPreferredTime", "setTimezone", "setMobileNumber"].forEach(function (id) {
            var el = document.getElementById(id);
            if (!el) return;
            el.addEventListener("change", saveAlertPrefs);
        });
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
})();
