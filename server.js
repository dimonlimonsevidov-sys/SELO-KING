const express = require('express');
const session = require('express-session');
const { createOAuth, generateState } = require('unioauth');
const fs = require('fs');
const path = require('path');
const app = express();

const ADMIN_PASSWORD = '!ТЦКбусики!';
const ADMIN_TOKEN = 'Sf-L-A-VA-kuba-ni-1488';

const DISCORD_CLIENT_ID = '1576631330475745330';
const DISCORD_CLIENT_SECRET = 'nBWyGFw_gbL16by75DpCrL4uS44nKWfX';
const DISCORD_REDIRECT_URI = 'https://selo-king-production/auth/discord/callback.up.railway.app.up.railway.app/auth/discord/callback';

const oauth = createOAuth({
  discord: {
    clientId: DISCORD_CLIENT_ID,
    clientSecret: DISCORD_CLIENT_SECRET,
    redirectUri: DISCORD_REDIRECT_URI,
  }
});

app.set('trust proxy', 1);
app.use(session({
  secret: 'dsadwrij[gira8903275021-0',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    httpOnly: true,
  }
}));

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DATA_FILE = path.join(__dirname, 'votes.json');

// Новая структура: { "grid-king": { "RysFG": { "user_123": "Ник", "user_456": "Ник2" } } }
function loadVotes() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
  catch { return {}; }
}
function saveVotes(v) { fs.writeFileSync(DATA_FILE, JSON.stringify(v, null, 2)); }

// --- ГОЛОСОВАНИЕ С ЗАЩИТОЙ ---
app.post('/api/vote', (req, res) => {
  // 1. Проверяем, авторизован ли пользователь
  if (!req.session.user) {
    return res.status(401).json({ error: 'auth_required', message: 'Войдите через Discord, чтобы голосовать' });
  }

  const { category, nominee } = req.body;
  const user = req.session.user;
  const votes = loadVotes();

  if (!votes[category]) votes[category] = {};

  // 2. Проверяем, не голосовал ли он УЖЕ в этой категории (за кого-то другого)
  // Если хотите разрешить менять голос, эту проверку нужно убрать и добавить логику удаления старого голоса.
  for (const [nName, voters] of Object.entries(votes[category])) {
    if (voters[user.id]) {
      return res.status(400).json({ error: 'already_voted', message: 'Вы уже голосовали в этой номинации!' });
    }
  }

  // 3. Записываем голос
  if (!votes[category][nominee]) votes[category][nominee] = {};
  votes[category][nominee][user.id] = user.name; // Сохраняем ID и ник

  saveVotes(votes);
  res.json({ ok: true });
});

// --- ПОЛУЧЕНИЕ РЕЗУЛЬТАТОВ (для всех) ---
// Теперь результаты доступны всем, чтобы люди видели, кто за кого голосовал
app.get('/api/votes-public', (req, res) => {
  res.json(loadVotes());
});

// --- АДМИНКА ---
app.post('/api/admin/login', (req, res) => {
  if (req.body.password === ADMIN_PASSWORD) {
    res.json({ token: ADMIN_TOKEN });
  } else {
    res.status(401).json({ error: 'wrong password' });
  }
});

app.get('/api/results', (req, res) => {
  const token = req.headers['x-admin-token'];
  if (token !== ADMIN_TOKEN) return res.status(401).json({ error: 'unauthorized' });
  res.json(loadVotes());
});

app.post('/api/results/reset', (req, res) => {
  if (req.headers['x-admin-token'] !== ADMIN_TOKEN) return res.status(401).json({ error: 'unauthorized' });
  saveVotes({});
  res.json({ ok: true });
});

// --- АВТОРИЗАЦИЯ DISCORD ---
app.get('/auth/discord', (req, res) => {
  const state = generateState();
  req.session.oauthState = state;
  const url = oauth.discord.getRedirectUrl({ state }); 
  res.redirect(url);
});

app.get('/auth/discord/callback', async (req, res) => {
  const { code, state } = req.query;
  if (!state || state !== req.session.oauthState) {
    return res.status(400).send('Ошибка безопасности. Попробуйте снова.');
  }
  try {
    const user = await oauth.discord.handleCallback(req);
    req.session.user = { id: user.id, name: user.name, avatar: user.avatar };
    res.redirect('/');
  } catch (err) {
    console.error('Ошибка входа:', err);
    res.redirect('/?error=login_failed');
  }
});

app.get('/auth/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});

app.get('/api/me', (req, res) => {
  if (req.session.user) {
    res.json({ loggedIn: true, user: req.session.user });
  } else {
    res.json({ loggedIn: false });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => console.log('✅ Сервер запущен на http://localhost:' + PORT));
