// Daftar: reminders. The push message is empty: the worker asks the server (with the session cookie) what is due.
self.addEventListener("notificationclick", event => {
    event.notification.close();
    event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true })
        .then(windows => windows.find(client => "focus" in client)?.focus() ?? self.clients.openWindow("/")));
});

self.addEventListener("push", event => {
    const show = (title, options) => self.registration.showNotification(title, { icon: "/icons/icon-192.png", ...options });
    const fallback = () => show("Daftar · دفتر", { body: "⏰", tag: "p004" });
    event.waitUntil(fetch("/api/push", { credentials: "include", cache: "no-store", headers: { Accept: "application/json" } })
        .then(response => response.json())
        .then(json => {
            const reminders = json.ok ? json.data.reminders : [];
            return reminders.length ? Promise.all(reminders.map(r => show(r.title, { body: r.body, tag: r.ref }))) : fallback();
        })
        .catch(fallback));
});
