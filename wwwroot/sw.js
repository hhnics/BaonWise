self.addEventListener("install", function (event) {
    self.skipWaiting();
});

self.addEventListener("activate", function (event) {
    event.waitUntil(self.clients.claim());
});

self.addEventListener("push", function (event) {
    var payload = { title: "BaonWise", body: "You have a new budget alert." };
    if (event.data) {
        try { payload = event.data.json(); } catch (e) { payload.body = event.data.text(); }
    }
    event.waitUntil(self.registration.showNotification(payload.title || payload.Title || "BaonWise", {
        body: payload.body || payload.Body || "",
        icon: "/images/baonwise-logo.png"
    }));
});

self.addEventListener("notificationclick", function (event) {
    event.notification.close();
    event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (windows) {
        for (var i = 0; i < windows.length; i++) {
            if (windows[i].url.indexOf(self.location.origin) === 0 && "focus" in windows[i]) return windows[i].focus();
        }
        if (clients.openWindow) return clients.openWindow("/");
    }));
});
