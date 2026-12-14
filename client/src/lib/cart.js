import { createStore, produce } from 'solid-js/store';

const CART_KEY = 'marky_cart';
const [items, setItems] = createStore(JSON.parse(localStorage.getItem(CART_KEY) || '[]'));

const save = () => localStorage.setItem(CART_KEY, JSON.stringify(items));
const find = (productId) => items.findIndex((i) => i.product_id === productId);

export const cart = {
  items,
  count: () => items.reduce((n, i) => n + i.quantity, 0),
  subtotal: () => items.reduce((s, i) => s + i.price * i.quantity, 0),
  installationTotal: () =>
    items.reduce((s, i) => s + (i.install_requested ? i.installation_fee * i.quantity : 0), 0),
  total: () => cart.subtotal() + cart.installationTotal(),

  add(product, quantity = 1, installRequested = false) {
    const idx = find(product.id);
    if (idx >= 0) {
      setItems(idx, produce((it) => {
        it.quantity = Math.min(it.quantity + quantity, product.stock);
        it.install_requested = it.install_requested || installRequested;
        it.price = product.price;
        it.stock = product.stock;
      }));
    } else {
      setItems(items.length, {
        product_id: product.id,
        slug: product.slug,
        name: product.name,
        category_slug: product.category_slug,
        image_url: product.image_url,
        price: product.price,
        stock: product.stock,
        installable: product.installable,
        installation_fee: product.installation_fee,
        quantity: Math.min(quantity, product.stock),
        install_requested: product.installable && installRequested,
      });
    }
    save();
  },
  setQuantity(productId, quantity) {
    const idx = find(productId);
    if (idx < 0) return;
    if (quantity < 1) return cart.remove(productId);
    setItems(idx, 'quantity', Math.min(quantity, items[idx].stock));
    save();
  },
  setInstall(productId, value) {
    const idx = find(productId);
    if (idx < 0) return;
    setItems(idx, 'install_requested', value);
    save();
  },
  remove(productId) {
    setItems((list) => list.filter((i) => i.product_id !== productId));
    save();
  },
  clear() {
    setItems([]);
    save();
  },
};
