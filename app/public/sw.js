/* Service worker: static-asset cache, offline fallback, web push. See sw-rules.js for the (tested) rules. */
importScripts("/sw-rules.js");
var R = self.SWRules;

// install: precache the offline page + logos. NO skipWaiting: a new worker waits until the user accepts the update.
self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(R.PRECACHE).then(function (cache) {
      return Promise.all(
        R.PRECACHE_URLS.map(function (u) {
          return cache.add(new Request(u, { cache: "reload" })).catch(function () {
            /* a missing optional file must not block install */
          });
        }),
      );
    }),
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys
          .filter(function (k) {
            return k.indexOf("ssb-") === 0 && k !== R.PRECACHE && k !== R.ASSETS && k !== R.NAV_CACHE;
          })
          .map(function (k) {
            return caches.delete(k);
          }),
      );
    }),
  );
});

self.addEventListener("message", function (event) {
  var d = event.data || {};
  if (d.type === "SKIP_WAITING") self.skipWaiting();
  if (d.type === "CLEAR_CACHES") {
    // on logout: drop the runtime cache (it holds no user data, but the contract says clear it)
    event.waitUntil(caches.delete(R.ASSETS));
  }
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  var kind = R.classifyRequest(
    { url: req.url, method: req.method, mode: req.mode, hasAuthorization: req.headers.has("authorization"), destination: req.destination },
    self.location.origin,
  );
  if (kind === "bypass") return; // not intercepted at all: straight to the network

  if (kind === "navigate") {
    // network-first; the response is NEVER stored. Offline page only when the network fails.
    event.respondWith(
      fetch(req)
        .catch(function () {
          // one quick retry: a brief blip (tunnel, Wi-Fi hand-over) should not show the fallback page
          return new Promise(function (res) { setTimeout(res, 600); }).then(function () { return fetch(req); });
        })
        .catch(function () {
          return caches.match(R.OFFLINE_URL).then(function (r) {
            if (!r) return new Response("Offline", { status: 503, headers: { "content-type": "text/plain" } });
            var online = !self.navigator || self.navigator.onLine !== false;
            var path = new URL(req.url).pathname + new URL(req.url).search;
            return r.text().then(function (html) {
              return new Response(R.offlineVariant(R.stripExternalScripts(html), online, path), { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
            });
          });
        }),
    );
    return;
  }

  // hashed build assets / logos: cache-first
  event.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (R.isCacheableResponse(res)) {
          var copy = res.clone();
          caches.open(R.ASSETS).then(function (c) {
            c.put(req, copy);
          });
        }
        return res;
      });
    }),
  );
});

// ---- web push (payload schema v1, see BACKEND_CHANGES.md) ----
self.addEventListener("push", function (event) {
  var text = "";
  try {
    text = event.data ? event.data.text() : "";
  } catch (e) {
    text = "";
  }
  var payload = R.parsePushPayload(text);
  // userVisibleOnly: every push MUST show a notification
  event.waitUntil(self.registration.showNotification(payload.title, R.notificationOptions(payload)));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var path = R.safeDeepLink(event.notification.data && event.notification.data.url);
  var target = new URL(path, self.location.origin).href;
  // iOS home-screen apps often ignore navigate() on a resumed window and can cold-start at start_url instead of
  // the openWindow() URL. So the target is also left in the cache; the page picks it up when it starts or becomes
  // visible (pwa.client.ts) and clears it. Each step below may fail without stopping the others.
  var remember = caches
    .open(R.NAV_CACHE)
    .then(function (c) {
      return c.put(self.location.origin + R.PENDING_NAV_KEY, new Response(JSON.stringify({ url: path, t: Date.now() }), { headers: { "content-type": "application/json" } }));
    })
    .catch(function () {});
  event.waitUntil(
    remember.then(function () {
      return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
        var c = R.pickClient(list, self.location.origin);
        if (!c) return self.clients.openWindow(target);
        var tell = function () {
          try {
            c.postMessage({ type: "NAVIGATE", url: path });
          } catch (e) {
            /* window gone */
          }
        };
        return Promise.resolve()
          .then(function () {
            return c.focus();
          })
          .catch(function () {
            return c;
          })
          .then(function (f) {
            var w = f || c;
            if (!w.navigate) return tell();
            return Promise.resolve()
              .then(function () {
                return w.navigate(target);
              })
              .then(function (r) {
                if (!r) tell();
              }, tell);
          });
      });
    }),
  );
});

// The worker has no access token, so it only re-creates the browser subscription; the page upserts it on its next start.
self.addEventListener("pushsubscriptionchange", function (event) {
  var key = event.oldSubscription && event.oldSubscription.options && event.oldSubscription.options.applicationServerKey;
  if (!key) return;
  event.waitUntil(
    self.registration.pushManager
      .subscribe({ userVisibleOnly: true, applicationServerKey: key })
      .then(function () {
        return self.clients.matchAll({ type: "window", includeUncontrolled: true });
      })
      .then(function (list) {
        list.forEach(function (c) {
          c.postMessage({ type: "PUSH_RESUBSCRIBED" });
        });
      })
      .catch(function () {
        /* permission revoked or push service unavailable: nothing to do */
      }),
  );
});
