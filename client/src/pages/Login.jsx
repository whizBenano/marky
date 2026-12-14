import { createSignal, Show } from 'solid-js';
import { A, useNavigate, useSearchParams } from '@solidjs/router';
import { auth } from '../lib/auth.js';
import Field from '../components/Field.jsx';

export const homeFor = (user) => ({ admin: '/admin', installer: '/jobs' })[user.role] || '/';

/** Only follow same-site relative redirects. */
export const safeNext = (next) => (next && next.startsWith('/') && !next.startsWith('//') ? next : null);

export default function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = createSignal('');
  const [password, setPassword] = createSignal('');
  const [error, setError] = createSignal('');
  const [busy, setBusy] = createSignal(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const user = await auth.login(email(), password());
      navigate(safeNext(params.next) || homeFor(user), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="auth-page card">
      <h1>Log in</h1>
      <Show when={params.next === '/checkout'}>
        <div class="notice">Please log in to complete your purchase. Your cart is saved.</div>
      </Show>
      <form onSubmit={submit}>
        <Field label="Email" name="email" type="email" autocomplete="email" required
               value={email()} onInput={(e) => setEmail(e.currentTarget.value)} />
        <Field label="Password" name="password" type="password" autocomplete="current-password" required
               value={password()} onInput={(e) => setPassword(e.currentTarget.value)} />
        <Show when={error()}><div class="notice notice-error">{error()}</div></Show>
        <button class="btn btn-block btn-lg" disabled={busy()}>{busy() ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p>New to Marky? <A href={`/signup${params.next ? `?next=${encodeURIComponent(params.next)}` : ''}`}>Create an account</A></p>
    </div>
  );
}
