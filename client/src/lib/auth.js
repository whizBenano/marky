import { createSignal } from 'solid-js';
import { api, getToken, setToken, setUnauthorizedHandler } from './api.js';

const USER_KEY = 'marky_user';
const [user, setUserSignal] = createSignal(JSON.parse(localStorage.getItem(USER_KEY) || 'null'));

function setUser(u) {
  setUserSignal(u);
  if (u) localStorage.setItem(USER_KEY, JSON.stringify(u));
  else localStorage.removeItem(USER_KEY);
}

export function logout() {
  setToken(null);
  setUser(null);
}
setUnauthorizedHandler(logout);

async function startSession(path, body) {
  const data = await api(path, { method: 'POST', body });
  setToken(data.token);
  setUser(data.user);
  return data.user;
}

export const auth = {
  user,
  setUser,
  isLoggedIn: () => !!user(),
  hasRole: (...roles) => roles.includes(user()?.role),
  login: (email, password) => startSession('/auth/login', { email, password }),
  signup: (details) => startSession('/auth/signup', details),
  logout,
  /** Re-fetch the current user (e.g. after a profile change or on app start). */
  async refresh() {
    if (!getToken()) return null;
    const { user: u } = await api('/auth/me');
    setUser(u);
    return u;
  },
};
