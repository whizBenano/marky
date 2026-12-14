import { Show } from 'solid-js';
import { A, useNavigate } from '@solidjs/router';
import { auth } from '../lib/auth.js';
import { cart } from '../lib/cart.js';

export default function Layout(props) {
  const navigate = useNavigate();
  const signOut = () => {
    auth.logout();
    navigate('/');
  };

  return (
    <>
      <header class="site-header">
        <div class="container header-inner">
          <A href="/" class="brand" end>
            <span class="brand-mark">M</span>arky
          </A>
          <nav class="nav">
            <A href="/" end>Shop</A>
            <Show when={auth.hasRole('customer')}>
              <A href="/orders">My orders</A>
            </Show>
            <Show when={auth.hasRole('admin')}>
              <A href="/admin" end>Orders</A>
              <A href="/admin/installers">Installers</A>
              <A href="/admin/products">Products</A>
            </Show>
            <Show when={auth.hasRole('installer')}>
              <A href="/jobs">My jobs</A>
            </Show>
          </nav>
          <div class="header-actions">
            <Show when={!auth.user() || auth.hasRole('customer')}>
              <A href="/cart" class="cart-link" aria-label={`Cart, ${cart.count()} items`}>
                Cart <span class="cart-count">{cart.count()}</span>
              </A>
            </Show>
            <Show
              when={auth.user()}
              fallback={<A href="/login" class="btn btn-sm">Log in</A>}
            >
              {(u) => (
                <>
                  <A href="/profile" class="user-link">{u().full_name.split(' ')[0]}</A>
                  <button class="btn btn-sm btn-ghost" onClick={signOut}>Log out</button>
                </>
              )}
            </Show>
          </div>
        </div>
      </header>
      <main class="container main">{props.children}</main>
      <footer class="site-footer">
        <div class="container">
          © {new Date().getFullYear()} Marky · Security, networking & power equipment, delivered and installed.
        </div>
      </footer>
    </>
  );
}
