importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyACmzAd6nJs87LHbDuQArFMo_eRViWz8k8",
  authDomain: "github-ef205.firebaseapp.com",
  projectId: "github-ef205",
  storageBucket: "github-ef205.firebasestorage.app",
  messagingSenderId: "447003356172",
  appId: "1:447003356172:web:7a8d47f053428056cb1229"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[SW] Фоновое уведомление:', payload);
  self.registration.showNotification(payload.notification.title, {
    body: payload.notification.body,
    icon: 'https://cdn-icons-png.flaticon.com/512/3119/3119338.png'
  });
});