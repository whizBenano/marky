import { onMount } from 'solid-js';
import { Router, Route } from '@solidjs/router';
import { auth } from './lib/auth.js';
import Layout from './components/Layout.jsx';
import Protected from './components/Protected.jsx';
import Catalog from './pages/Catalog.jsx';
import Product from './pages/Product.jsx';
import Cart from './pages/Cart.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import Profile from './pages/Profile.jsx';
import Checkout from './pages/Checkout.jsx';
import Pay, { PaymentCallback } from './pages/Pay.jsx';
import Orders, { OrderDetail } from './pages/Orders.jsx';
import Jobs from './pages/Jobs.jsx';
import Dashboard from './pages/admin/Dashboard.jsx';
import AdminOrder from './pages/admin/AdminOrder.jsx';
import Installers from './pages/admin/Installers.jsx';
import Products from './pages/admin/Products.jsx';

/** Wrap a page so it requires login (and optionally a role). */
const guard = (Page, roles) => () => <Protected roles={roles}><Page /></Protected>;

function NotFound() {
  return <div class="empty"><h2>Page not found</h2><a href="/">Back to shop</a></div>;
}

export default function App() {
  // Refresh the stored user so role/address changes made elsewhere are picked up.
  onMount(() => auth.refresh().catch(() => {}));

  return (
    <Router root={Layout}>
      <Route path="/" component={Catalog} />
      <Route path="/product/:slug" component={Product} />
      <Route path="/cart" component={Cart} />
      <Route path="/login" component={Login} />
      <Route path="/signup" component={Signup} />

      <Route path="/profile" component={guard(Profile)} />
      <Route path="/checkout" component={guard(Checkout, ['customer'])} />
      <Route path="/pay/:id" component={guard(Pay, ['customer'])} />
      <Route path="/payment/callback" component={guard(PaymentCallback, ['customer'])} />
      <Route path="/orders" component={guard(Orders, ['customer'])} />
      <Route path="/orders/:id" component={guard(OrderDetail)} />

      <Route path="/jobs" component={guard(Jobs, ['installer'])} />

      <Route path="/admin" component={guard(Dashboard, ['admin'])} />
      <Route path="/admin/orders/:id" component={guard(AdminOrder, ['admin'])} />
      <Route path="/admin/installers" component={guard(Installers, ['admin'])} />
      <Route path="/admin/products" component={guard(Products, ['admin'])} />

      <Route path="*404" component={NotFound} />
    </Router>
  );
}
