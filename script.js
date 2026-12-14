import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, signInWithPopup, GoogleAuthProvider, GithubAuthProvider,
  OAuthProvider, onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, sendPasswordResetEmail, updateProfile, signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
    
import { 
  getFirestore, doc, setDoc, getDoc, serverTimestamp,
  collection, addDoc, query, where, onSnapshot, deleteDoc // Для работы с базой записей
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import { getMessaging, getToken, onMessage } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";

// 🔥 ТВОЙ КОНФИГ FIREBASE
const firebaseConfig = {
  apiKey: "AIzaSyACmzAd6nJs87LHbDuQArFMo_eRViWz8k8",
  authDomain: "github-ef205.firebaseapp.com",
  projectId: "github-ef205",
  storageBucket: "github-ef205.firebasestorage.app",
  messagingSenderId: "447003356172",
  appId: "1:447003356172:web:7a8d47f053428056cb1229"
};

const app  = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db   = getFirestore(app);

// ⚠️ ВСТАВЬ СЮДА СВОЙ VAPID-КЛЮЧ ИЗ FIREBASE
const VAPID_KEY = 'BEWprLe7cG_gkHueJ1VFMddZGKB-U1fagRTUVUOEDIH6aoarU0X2Wa_NX9Usz3jN6A9x46OiNdiZ-QZUkgjyOIA'; 
const messaging = getMessaging(app);

const $ = (id) => document.getElementById(id);
const loginView   = $('loginView');
const profileView = $('profileView');
const loading     = $('loading');

const pushBtn = $('pushBtn');
const pushOffBtn = $('pushOffBtn');

// --- СОХРАНЕНИЕ ПОЛЬЗОВАТЕЛЯ В FIRESTORE ---
async function saveUserToDb(user) {
  try {
    await setDoc(doc(db, "users", user.uid), {
      uid: user.uid,
      email: user.email || '—',
      displayName: user.displayName || 'Пользователь',
      provider: user.providerData[0]?.providerId || 'password',
      lastLogin: serverTimestamp()
    }, { merge: true });
    console.log("✅ Данные сохранены в Firestore");
  } catch (e) {
    console.error("❌ Ошибка записи в Firestore:", e);
  }
}

function showToast(message, type = 'info') {
  const t = document.createElement('div');
  t.className = 'toast toast-' + type;
  t.textContent = message;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3000);
}

function renderProfile(user) {
  $('userName').textContent  = user.displayName || 'Пользователь';
  $('userEmail').textContent = user.email || '—';
  
  if (user.photoURL) {
    $('userPhoto').src = user.photoURL;
    $('userPhoto').hidden = false;
    $('avatarLetter').hidden = true;
  } else {
    $('avatarLetter').textContent = (user.displayName || user.email || 'U').charAt(0).toUpperCase();
    $('avatarLetter').hidden = false;
    $('userPhoto').hidden = true;
  }

  const providers = { 'google.com': 'Google', 'github.com': 'GitHub', 'apple.com': 'Apple', 'password': 'Email' };
  const pId = user.providerData[0]?.providerId || 'password';
  $('userProvider').textContent = providers[pId] || pId;
  
  $('userUid').textContent = user.uid;
  $('userVerified').textContent = user.emailVerified ? 'Да' : 'Нет';
  
  const formatDate = (ts) => ts ? new Date(ts).toLocaleString('ru-RU', {day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit'}) : '—';
  $('userCreated').textContent = formatDate(user.metadata?.creationTime);
  $('userLastLogin').textContent = formatDate(user.metadata?.lastSignInTime);

  saveUserToDb(user);
}

function showScreen(user) {
  loading.style.display = 'none';
  if (user) {
    renderProfile(user);
    loginView.hidden = true;
    profileView.hidden = false;
    checkPushStatus();
    listenToItems(user.uid); // Загружаем записи из базы
  } else {
    profileView.hidden = true;
    loginView.hidden = false;
    $('itemsList').innerHTML = ''; // Очищаем при выходе
  }
}

// --- ЛОГИКА ДЛЯ ЗАПИСЕЙ (CRUD) ---
function renderItems(snapshot) {
  const list = $('itemsList');
  list.innerHTML = '';

  if (snapshot.empty) {
    list.innerHTML = '<p style="color: rgba(255,255,255,0.4); text-align: center; font-size: 13px;">Пока нет записей</p>';
    return;
  }

  snapshot.forEach((docSnap) => {
    const data = docSnap.data();
    const itemDiv = document.createElement('div');
    itemDiv.style.cssText = `
      background: rgba(109, 92, 255, 0.1);
      border: 1px solid rgba(109, 92, 255, 0.3);
      padding: 10px 12px;
      border-radius: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    `;
    itemDiv.innerHTML = `
      <div style="overflow: hidden;">
        <div style="font-weight: 600; color: #fff; font-size: 14px; text-overflow: ellipsis; white-space: nowrap;">${data.title}</div>
        <div style="color: rgba(255,255,255,0.6); font-size: 12px; text-overflow: ellipsis; white-space: nowrap;">${data.desc}</div>
      </div>
      <button class="delete-btn" data-id="${docSnap.id}" style="background: none; border: none; color: #ff5c7a; cursor: pointer; font-size: 20px; line-height: 1;">&times;</button>
    `;
    list.appendChild(itemDiv);
  });

  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.id;
      try {
        await deleteDoc(doc(db, "items", id));
        showToast('Запись удалена', 'success');
      } catch (e) {
        showToast('Ошибка удаления', 'error');
      }
    };
  });
}

$('addItemBtn').onclick = async () => {
  const title = $('itemTitle').value.trim();
  const desc = $('itemDesc').value.trim();

  if (!title || !desc) {
    showToast('Заполните оба поля', 'error');
    return;
  }

  if (!auth.currentUser) {
    showToast('Вы не авторизованы', 'error');
    return;
  }

  try {
    await addDoc(collection(db, "items"), {
      title: title,
      desc: desc,
      uid: auth.currentUser.uid,
      createdAt: serverTimestamp()
    });
    showToast('Запись добавлена!', 'success');
    $('itemTitle').value = '';
    $('itemDesc').value = '';
  } catch (e) {
    console.error(e);
    showToast('Ошибка добавления', 'error');
  }
};

function listenToItems(userId) {
  const q = query(collection(db, "items"), where("uid", "==", userId));
  onSnapshot(q, (snapshot) => {
    renderItems(snapshot);
  });
}

// --- ПУШ-УВЕДОМЛЕНИЯ (FCM) ---
pushBtn.onclick = async () => {
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      showToast('Вы запретили уведомления', 'error');
      return;
    }

    const token = await getToken(messaging, { vapidKey: VAPID_KEY });
    
    if (token) {
      console.log('🔔 Токен для уведомлений:', token);
      showToast('Уведомления успешно включены!', 'success');
      
      if (auth.currentUser) {
        await setDoc(doc(db, "users", auth.currentUser.uid), {
          fcmToken: token
        }, { merge: true });
      }

      pushBtn.hidden = true;
      pushOffBtn.hidden = false;
    } else {
      showToast('Не удалось получить токен', 'error');
    }
  } catch (e) {
    console.error('Ошибка FCM:', e);
    showToast('Ошибка включения уведомлений', 'error');
  }
};

pushOffBtn.onclick = async () => {
  try {
    if (auth.currentUser) {
      await setDoc(doc(db, "users", auth.currentUser.uid), {
        fcmToken: null
      }, { merge: true });
    }

    const registration = await navigator.serviceWorker.getRegistration();
    if (registration) {
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await subscription.unsubscribe();
      }
    }

    showToast('Уведомления отключены', 'success');
    pushOffBtn.hidden = true;
    pushBtn.hidden = false;
  } catch (e) {
    console.error('Ошибка отключения FCM:', e);
    showToast('Ошибка отключения', 'error');
  }
};

async function checkPushStatus() {
  if (Notification.permission === 'granted') {
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration) {
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        pushBtn.hidden = true;
        pushOffBtn.hidden = false;
        return;
      }
    }
  }
  pushBtn.hidden = false;
  pushOffBtn.hidden = true;
}

onMessage(messaging, (payload) => {
  console.log('Пришло уведомление:', payload);
  showToast(`${payload.notification.title}: ${payload.notification.body}`, 'info');
});

// --- АВТОРИЗАЦИЯ ---
const providers = { 
  Google: () => new GoogleAuthProvider(), 
  GitHub: () => new GithubAuthProvider(), 
  Apple: () => { const p = new OAuthProvider('apple.com'); p.addScope('email'); return p; } 
};

document.querySelectorAll('.btn[data-provider]').forEach(btn => {
  btn.onclick = async () => {
    const original = btn.innerHTML;
    btn.innerHTML = '<span>Подключение…</span>';
    btn.disabled = true;
    try {
      await signInWithPopup(auth, providers[btn.dataset.provider]());
      showToast('Успешный вход', 'success');
    } catch (e) {
      showToast('Ошибка входа', 'error');
    } finally { btn.innerHTML = original; btn.disabled = false; }
  };
});

const validate = () => {
  const email = $('emailInput').value.trim();
  const pass = $('passwordInput').value;
  if (!email || pass.length < 6) {
    showToast('Пароль должен быть от 6 символов', 'error');
    return null;
  }
  return { email, pass };
};

$('loginBtn').onclick = async (e) => {
  e.preventDefault();
  const data = validate();
  if (!data) return;
  $('loginBtn').textContent = '...';
  try {
    await signInWithEmailAndPassword(auth, data.email, data.pass);
    showToast('Вход выполнен', 'success');
    $('emailForm').reset();
  } catch (e) {
    showToast('Неверный логин или пароль', 'error');
  } finally { $('loginBtn').textContent = 'Войти'; }
};

$('registerBtn').onclick = async (e) => {
  e.preventDefault();
  const data = validate();
  if (!data) return;
  $('registerBtn').textContent = '...';
  try {
    const res = await createUserWithEmailAndPassword(auth, data.email, data.pass);
    await updateProfile(res.user, { displayName: data.email.split('@')[0] });
    showToast('Аккаунт создан!', 'success');
    $('emailForm').reset();
  } catch (e) {
    showToast('Ошибка (возможно email занят)', 'error');
  } finally { $('registerBtn').textContent = 'Регистрация'; }
};

$('resetBtn').onclick = async () => {
  const email = $('emailInput').value.trim();
  if(!email) return showToast('Введите email', 'error');
  try {
    await sendPasswordResetEmail(auth, email);
    showToast('Письмо отправлено', 'success');
  } catch(e) { showToast('Ошибка', 'error'); }
};

$('emailForm').onsubmit = (e) => { e.preventDefault(); $('loginBtn').click(); };
$('logoutBtn').onclick = () => { signOut(auth); showToast('Вы вышли'); };

onAuthStateChanged(auth, showScreen);