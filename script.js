'use strict';

(() => {
  // Store settings: keep the WhatsApp number in international format.
  const CONFIG = {
    whatsappNumber: '256792234115',
    apiUrl: 'https://script.google.com/macros/s/AKfycbxnGteBQcs3VsizDFKt5sMbONVIb2EqIxhsIBKeH6_p4ASgVRwBUOFAl-NalWy2kWGuKg/exec', //Google Apps Script /exec
    cartStorageKey: 'kampala_carry_cart_v1',
    instagramUrl: '',
    web3formsAccessKey: '',
    // false = no ordering unless live stock has loaded (prevents overselling).
    // true  = if stock can't be loaded, still accept orders marked "not confirmed".
    allowOrdersWithoutStock: false,
    catalogueTimeoutMs: 12000,
    orderLogTimeoutMs: 25000,
    pendingOrderKey: 'kampala_carry_pending_order_v1',
    lastOrderKey: 'kampala_carry_last_order_v1',
    pendingOrderMs: 60 * 60 * 1000, // how long a retry reuses the same reference
    lastOrderMs: 48 * 60 * 60 * 1000, // how long "open in WhatsApp again" is offered
    lowStockAt: 5,
    pickupAddress: 'Shop A05, First Floor, King Fahad Plaza, Wilson Road, Kampala, Uganda',
    maxQuantity: 99
  };

  // Delivery prices are kept in one place so the form and receipt stay consistent.
  const ZONES = {
    pickup: {
      label: 'Pickup at Shop A05, King Fahad Plaza',
      fee: 0,
      confirmFare: false,
      hint: 'Collect from Shop A05, First Floor, King Fahad Plaza. There is no delivery charge.'
    },
    central: {
      label: 'CBD, Kololo, Naguru, Bukoto or Ntinda',
      fee: 5000,
      confirmFare: false,
      hint: 'Delivery is UGX 5,000. Same-day dispatch may be available for orders confirmed before 1pm.'
    },
    outer: {
      label: 'Kisaasi, Kira, Najjera, Rubaga or Muyenga',
      fee: 8000,
      confirmFare: false,
      hint: 'Delivery is UGX 8,000. Your rider will confirm the arrival estimate.'
    },
    confirm: {
      label: 'Entebbe, Wakiso or another area',
      fee: 0,
      confirmFare: true,
      hint: 'The rider fare is not included yet. We will confirm it on WhatsApp before you decide.'
    }
  };

  const state = {
    cart: [],
    view: 'empty',
    drawerOpen: false,
    menuOpen: false,
    zone: '',
    deliveryFee: 0,
    farePending: false,
    quickViewCard: null,
    returnFocusTo: null,
    previousBodyOverflow: '',
    products: new Map(),
    // loading | ready | error | untracked (no apiUrl configured)
    stockStatus: CONFIG.apiUrl ? 'loading' : 'untracked',
    catalogueSignature: '',
    catalogueRequest: null,
    // true once the Apps Script reports that it checks stock itself
    serverChecksStock: false,
    cartNotice: '',
    submitting: false
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const el = {
    productGrid: $('#product-grid'),
    productCards: $$('.product-card'),
    filters: $$('.filter-bar__btn'),

    menuButton: $('#menu-toggle'),
    menu: $('#primary-menu'),
    menuBackdrop: $('#mobile-menu-backdrop'),

    openCart: $('#open-cart-btn'),
    closeCart: $('#close-cart-btn'),
    cartBackdrop: $('#cart-backdrop'),
    drawer: $('#cart-drawer'),
    cartCount: $('#cart-count'),
    drawerSubtitle: $('#cart-drawer-subtitle'),
    drawerItemCount: $('#drawer-item-count'),
    emptyView: $('#cart-empty-view'),
    activeView: $('#cart-active-view'),
    cartItems: $('#cart-items-container'),
    subtotal: $('#cart-subtotal'),
    deliveryFee: $('#cart-delivery-fee'),
    total: $('#cart-total'),

    form: $('#checkout-form'),
    name: $('#customer-name'),
    phone: $('#customer-phone'),
    location: $('#customer-location'),
    locationLabel: $('#customer-location-label'),
    zone: $('#delivery-zone'),
    zoneHint: $('#delivery-zone-hint'),
    notes: $('#customer-notes'),
    phoneIcon: $('#phone-valid-icon'),
    phoneHint: $('#phone-hint'),
    formStatus: $('#form-status-text'),
    submit: $('#pay-now-btn'),

    receiptView: $('#cart-receipt-view'),
    receiptHeading: $('#cart-receipt-heading'),
    receiptName: $('#receipt-customer-name'),
    receiptOrderId: $('#receipt-order-id'),
    receiptItems: $('#receipt-items-list'),
    receiptSubtotal: $('#receipt-subtotal'),
    receiptFee: $('#receipt-delivery-fee'),
    receiptTotal: $('#receipt-grand-total'),
    receiptTotalLabel: $('#receipt-total-label'),
    cartNotice: $('#cart-notice'),
    lastOrder: $('#last-order'),
    lastOrderId: $('#last-order-id'),
    lastOrderLink: $('#last-order-link'),
    receiptHold: $('#receipt-hold'),
    toast: $('#toast'),
    catalogueStatus: $('#catalogue-status'),
    catalogueStatusText: $('#catalogue-status-text'),
    catalogueRetry: $('#catalogue-retry'),
    receiptDeliveryLabel: $('#receipt-delivery-label'),
    receiptContact: $('#receipt-contact'),
    receiptAddress: $('#receipt-address'),
    receiptNotes: $('#receipt-notes'),
    receiptRetry: $('#receipt-wa-retry-link'),
    continueShopping: $('#continue-shopping-btn'),

    quickView: $('#quick-view'),
    quickViewClose: $('#quick-view-close'),
    quickViewImage: $('#quick-view-image'),
    quickViewTitle: $('#quick-view-title'),
    quickViewSelected: $('#quick-view-selected'),
    quickViewDescription: $('#quick-view-description'),
    quickViewPrice: $('#quick-view-price'),
    quickViewDimensions: $('#quick-view-dimensions'),
    quickViewInside: $('#quick-view-inside'),
    quickViewLaptop: $('#quick-view-laptop'),
    quickViewMaterial: $('#quick-view-material'),
    quickViewAdd: $('#quick-view-add'),

    floatingWhatsApp: $('.whatsapp-float'),
    footerWhatsApp: $('.site-footer__whatsapp'),
    footerWhatsAppItem: $('[data-whatsapp-item]'),
    instagramItem: $('[data-instagram-item]'),
    instagramLink: $('[data-store-instagram-link]')
  };

  // Utilities
  function checkPageElements() {
    const required = [
      'productGrid', 'menuButton', 'menu', 'menuBackdrop',
      'openCart', 'closeCart', 'cartBackdrop', 'drawer', 'cartCount',
      'drawerSubtitle', 'drawerItemCount', 'emptyView', 'activeView',
      'cartItems', 'subtotal', 'deliveryFee', 'total',
      'form', 'name', 'phone', 'location', 'locationLabel', 'zone',
      'zoneHint', 'notes', 'phoneIcon', 'phoneHint', 'formStatus', 'submit',
      'receiptView', 'receiptHeading', 'receiptName', 'receiptOrderId',
      'receiptItems', 'receiptSubtotal', 'receiptFee', 'receiptTotal',
      'receiptDeliveryLabel', 'receiptContact', 'receiptAddress',
      'receiptNotes', 'receiptRetry', 'continueShopping',
      'quickView', 'quickViewClose', 'quickViewImage', 'quickViewTitle',
      'quickViewSelected', 'quickViewDescription', 'quickViewPrice',
      'quickViewDimensions', 'quickViewInside', 'quickViewLaptop',
      'quickViewMaterial', 'quickViewAdd', 'receiptTotalLabel', 'cartNotice',
      'toast', 'catalogueStatus', 'catalogueStatusText', 'catalogueRetry',
      'lastOrder', 'lastOrderId', 'lastOrderLink', 'receiptHold'
    ];
    const missing = required.filter((key) => !el[key]);
    if (missing.length) throw new Error(`Kampala Carry: missing elements: ${missing.join(', ')}`);
  }

  const money = (amount) => `UGX ${Number(amount).toLocaleString('en-US')}`;
  const priceFromText = (text) => Number(String(text).replace(/[^\d]/g, '')) || 0;
  const cleanPhone = (value) => value.replace(/[\s\-().]/g, '');
  const validPhone = (value) => /^(?:07\d{8}|\+2567\d{8}|2567\d{8})$/.test(cleanPhone(value));
  const whatsappReady = () => /^2567\d{8}$/.test(CONFIG.whatsappNumber);
  const itemCount = () => state.cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartSubtotal = () => state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const selectedZone = () => ZONES[state.zone] || null;

  function deliveryLabel() {
    const zone = selectedZone();
    if (!zone) return 'Choose an area';
    if (zone.confirmFare) return 'To confirm on WhatsApp';
    return state.zone === 'pickup' ? 'Free · shop pickup' : money(zone.fee);
  }

  function totalLabel(subtotal = cartSubtotal()) {
    if (!state.zone) return 'Choose an area';
    return `${money(subtotal + state.deliveryFee)}${state.farePending ? ' + rider fare' : ''}`;
  }

  function orderId() {
    const suffix = window.crypto?.randomUUID
      ? window.crypto.randomUUID().slice(0, 8).toUpperCase()
      : Math.random().toString(36).slice(2, 10).toUpperCase();
    return `KC-${suffix}`;
  }

  // Contact links
  function setupContactLinks() {
    const ready = whatsappReady();
    const url = ready ? `https://wa.me/${CONFIG.whatsappNumber}` : '';

    [el.floatingWhatsApp, el.footerWhatsApp].forEach((link) => {
      if (!link) return;
      link.hidden = !ready;
      if (ready) link.href = url;
    });
    if (ready && el.footerWhatsApp) {
      const number = CONFIG.whatsappNumber.replace(/^(\d{3})(\d{3})(\d{3})(\d{3})$/, '+$1 $2 $3 $4');
      el.footerWhatsApp.textContent = `WhatsApp · ${number}`;
    }
    if (el.footerWhatsAppItem) el.footerWhatsAppItem.hidden = !ready;

    if (el.instagramItem && el.instagramLink) {
      el.instagramItem.hidden = !CONFIG.instagramUrl;
      if (CONFIG.instagramUrl) {
        el.instagramLink.href = CONFIG.instagramUrl;
        el.instagramLink.target = '_blank';
        el.instagramLink.rel = 'noopener noreferrer';
      }
    }
  }

  // Delivery selector and form labels
  function updateZone() {
    const zone = selectedZone();
    const pickup = state.zone === 'pickup';

    state.deliveryFee = zone?.fee || 0;
    state.farePending = Boolean(zone?.confirmFare);

    el.location.required = !pickup;
    el.locationLabel.textContent = pickup ? 'Pickup note (optional)' : 'Delivery address / landmark *';
    el.location.placeholder = pickup
      ? 'Optional: when you plan to collect your order'
      : state.zone === 'confirm'
        ? 'Enter your area and a nearby landmark'
        : 'e.g. Ntinda, near Acacia Mall';
    el.location.autocomplete = pickup ? 'off' : 'street-address';
    el.zoneHint.textContent = zone?.hint || 'Choose an option to calculate delivery or pickup.';
    render();
  }

  function orderDeliveryText(order) {
    if (order.zone === 'pickup') return 'No delivery charge — customer pickup at Shop A05';
    if (order.farePending) return 'Rider fare to be confirmed on WhatsApp';
    return money(order.deliveryFee);
  }

  function orderTotalText(order) {
    return `${money(order.subtotal + order.deliveryFee)}${order.farePending ? ' + rider fare' : ''}`;
  }

  // Product filters and colour options
  function filterProducts(button) {
    const category = button.dataset.category || 'all';
    el.productGrid.classList.toggle('is-filtered', category !== 'all');

    el.filters.forEach((filter) => {
      const active = filter === button;
      filter.classList.toggle('filter-bar__btn--active', active);
      filter.setAttribute('aria-pressed', String(active));
    });

    el.productCards.forEach((card) => {
      card.hidden = category !== 'all' && card.dataset.category !== category;
    });
  }

  function changeProductColour(card, swatch) {
    const image = $('.product-card__image', card);
    const colour = swatch.getAttribute('aria-label') || 'Standard';
    card.dataset.chosen = colour;
    const source = swatch.dataset.image || image?.dataset.defaultImage;

    $$('.product-card__swatch', card).forEach((button) => {
      const active = button === swatch;
      button.classList.toggle('product-card__swatch--active', active);
      button.setAttribute('aria-pressed', String(active));
    });

    const colourLabel = $('.product-card__color-name', card);
    if (colourLabel) colourLabel.textContent = colour;
    if (image && source) {
      image.hidden = false;
      image.dataset.fallbackAttempted = 'false';
      image.src = source;
      image.alt = `${$('.product-card__title', card)?.textContent.trim() || 'Bag'} in ${colour}`;
      $('.product-card__media', card)?.classList.remove('is-image-unavailable');
    }
  }

  function setupProductCards() {
    el.productCards.forEach((card) => {
      const title = $('.product-card__title', card)?.textContent.trim() || 'Bag';
      const media = $('.product-card__media', card);
      if (media) {
        media.tabIndex = 0;
        media.setAttribute('role', 'button');
        media.setAttribute('aria-label', `View details for ${title}`);
      }

      const image = $('.product-card__image', card);
      if (!image) return;
      image.dataset.defaultImage = image.dataset.defaultImage || image.getAttribute('src') || '';

      const handleError = () => {
        const fallback = image.dataset.defaultImage;
        if (fallback && image.getAttribute('src') !== fallback && image.dataset.fallbackAttempted !== 'true') {
          image.dataset.fallbackAttempted = 'true';
          image.src = fallback;
          return;
        }
        image.hidden = true;
        media?.classList.add('is-image-unavailable');
      };
      image.addEventListener('error', handleError);
    });
  }

  // Quick View
  function openQuickView(card) {
    if (!card || el.quickView.open) return;

    const image = $('.product-card__image', card);
    const title = $('.product-card__title', card)?.textContent.trim() || 'Bag';
    const selected = $('.product-card__swatch--active', card);
    const colour = selected?.getAttribute('aria-label')
      || $('.product-card__color-name', card)?.textContent.trim()
      || 'Standard';

    el.quickViewImage.src = image?.getAttribute('src') || '';
    el.quickViewImage.alt = image?.alt || `${title} in ${colour}`;
    el.quickViewTitle.textContent = title;
    el.quickViewSelected.textContent = `Selected colour: ${colour}`;
    el.quickViewDescription.textContent = $('.product-card__desc', card)?.textContent.trim() || '';
    el.quickViewPrice.textContent = $('.product-card__price', card)?.textContent.trim() || '';
    el.quickViewDimensions.textContent = card.dataset.dimensions || 'Ask us for exact measurements.';
    el.quickViewInside.textContent = card.dataset.inside || 'Ask us about the pocket layout.';
    el.quickViewLaptop.textContent = card.dataset.laptop || 'Please check with us before ordering.';
    el.quickViewMaterial.textContent = card.dataset.material || 'Material and empty weight details are available on request.';

    state.quickViewCard = card;
    applyButtonState(el.quickViewAdd, card.dataset.productId);
    el.quickView.showModal();
  }

  function closeQuickView() {
    if (el.quickView.open) el.quickView.close();
    state.quickViewCard = null;
  }

  // Mobile menu
  function setMenuOpen(open, restoreFocus = true) {
    state.menuOpen = open;
    el.menu.classList.toggle('is-open', open);
    el.menuButton.setAttribute('aria-expanded', String(open));
    el.menuButton.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    el.menuBackdrop.hidden = !open;
    document.body.classList.toggle('mobile-menu-open', open);

    if (open) $('.navbar__link', el.menu)?.focus();
    else if (restoreFocus) el.menuButton.focus();
  }

  function closeMenuOnDesktop() {
    if (!window.matchMedia) return;
    const query = window.matchMedia('(min-width: 700px)');
    const close = (event) => {
      if (event.matches && state.menuOpen) setMenuOpen(false, false);
    };
    if (query.addEventListener) query.addEventListener('change', close);
    else query.addListener(close);
  }

  // Order item creation
  function addToBag(card) {
    const productId = card.dataset.productId;
    const product = state.products.get(productId);
    const title = product?.title || $('.product-card__title', card)?.textContent.trim() || 'Bag';
    const price = product ? product.price : priceFromText($('.product-card__price', card)?.textContent || '');
    const image = $('.product-card__image', card);
    const swatch = $('.product-card__swatch--active', card);
    const colour = swatch?.getAttribute('aria-label')
      || $('.product-card__color-name', card)?.textContent.trim()
      || 'Standard';

    if (state.submitting) return;
    if (!productId || price <= 0) {
      console.error(`Kampala Carry: product details are incomplete for "${title}".`);
      return;
    }

    const key = colour.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const id = `${productId}-${key}`;
    const existing = state.cart.find((item) => item.id === id);

    if (remainingStock(productId) < 1) {
      showToast(stockLimit(productId)
        ? `Only ${stockLimit(productId)} of this bag available, and they are already in your order.`
        : addButtonState(productId).label);
      render();
      return;
    }

    if (existing) {
      existing.quantity += 1;
    } else {
      state.cart.push({
        id, productId, title, colour, price,
        image: image?.getAttribute('src') || '',
        quantity: 1
      });
    }

    state.cartNotice = '';
    state.view = 'active';
    saveCart();
    render();
    openDrawer();
  }

  function cartButton(action, item, label, text) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = action === 'remove' ? 'cart-item__remove' : '';
    button.dataset.action = action;
    button.dataset.id = item.id;
    button.setAttribute('aria-label', label);
    button.textContent = text;
    button.disabled = state.submitting;
    return button;
  }

  function makeCartItem(item) {
    const row = document.createElement('article');
    row.className = 'cart-item';

    const image = document.createElement('img');
    image.className = 'cart-item__img';
    image.src = item.image;
    image.alt = item.title;
    image.loading = 'lazy';
    image.addEventListener('error', () => {
      const placeholder = document.createElement('div');
      placeholder.className = 'cart-item__img cart-item__img--placeholder';
      placeholder.setAttribute('aria-hidden', 'true');
      image.replaceWith(placeholder);
    }, { once: true });

    const details = document.createElement('div');
    const title = document.createElement('h4');
    title.className = 'cart-item__title';
    title.textContent = item.title;

    const colour = document.createElement('p');
    colour.className = 'cart-item__meta';
    colour.textContent = `Colour: ${item.colour}`;

    const price = document.createElement('strong');
    price.className = 'cart-item__price';
    price.textContent = money(item.price * item.quantity);

    const quantity = document.createElement('div');
    quantity.className = 'cart-item__qty';
    const decrease = cartButton('decrease', item, `Remove one ${item.title}`, '−');
    const count = document.createElement('span');
    count.textContent = String(item.quantity);
    count.setAttribute('aria-label', `Quantity ${item.quantity}`);
    const increase = cartButton('increase', item, `Add one ${item.title}`, '+');
    increase.disabled = state.submitting || remainingStock(item.productId) < 1;
    quantity.append(decrease, count, increase);

    const remove = cartButton('remove', item, `Remove ${item.title} from your bag`, 'Remove');
    details.append(title, colour, price, quantity);
    if (state.stockStatus === 'ready' && remainingStock(item.productId) === 0) {
      const stock = stockLimit(item.productId);
      details.append(createElement('p', 'cart-item__limit', `Limit reached: ${stock} in stock across all colours.`));
    }
    row.append(image, details, remove);
    return row;
  }

  const findCartButton = (action, id) => $$('button[data-action]', el.cartItems)
    .find((entry) => entry.dataset.id === id && entry.dataset.action === action && !entry.disabled);

  function renderCartItems() {
    const focused = el.cartItems.contains(document.activeElement) ? document.activeElement.dataset : null;
    const fragment = document.createDocumentFragment();
    state.cart.forEach((item) => fragment.append(makeCartItem(item)));
    el.cartItems.replaceChildren(fragment);
    if (focused) findCartButton(focused.action, focused.id)?.focus();
  }

  function updateCartItem(event) {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest('button[data-action]');
    if (!button || button.disabled || state.submitting) return;

    const { action, id } = button.dataset;
    const item = state.cart.find((entry) => entry.id === id);
    if (!item) return;

    if (action === 'increase') {
      if (remainingStock(item.productId) < 1) return;
      item.quantity += 1;
    } else if (action === 'decrease') {
      item.quantity -= 1;
    } else if (action === 'remove') {
      item.quantity = 0;
    } else {
      return;
    }

    state.cart = state.cart.filter((entry) => entry.quantity > 0);
    if (!state.cart.length) state.view = 'empty';
    render();

    // The list is redrawn, so put keyboard focus back where it was.
    (findCartButton(action, id) || el.closeCart).focus();
  }

  // Checkout and WhatsApp
  function validateCheckout() {
    const hasItems = state.cart.length > 0;
    const hasZone = Boolean(selectedZone());
    const nameValid = el.name.value.trim().length >= 2;
    const phoneValue = el.phone.value.trim();
    const phoneValid = validPhone(phoneValue);
    const locationValid = state.zone === 'pickup' || el.location.value.trim().length >= 3;
    const detailsValid = hasItems && hasZone && nameValid && phoneValid && locationValid;
    const canSubmit = detailsValid && whatsappReady() && canOrder()
      && !state.submitting && state.view === 'active';

    el.phone.classList.toggle('is-valid', Boolean(phoneValue) && phoneValid);
    el.phoneIcon.hidden = !(phoneValue && phoneValid);
    el.phoneHint.textContent = !phoneValue
      ? 'Use a Ugandan number so our rider can reach you.'
      : phoneValid
        ? 'That number looks right.'
        : 'Enter a number such as 0772 123 456 or +256772123456.';

    el.submit.disabled = !canSubmit;
    el.submit.textContent = state.submitting ? 'Checking stock…' : 'Continue to WhatsApp';
    if (state.submitting) el.formStatus.textContent = 'Confirming your order against current stock.';
    else if (state.stockStatus === 'loading') el.formStatus.textContent = 'Checking current stock…';
    else if (!canOrder()) el.formStatus.textContent = 'Live stock is unavailable. Close the bag and tap “Try again”.';
    else if (!hasItems) el.formStatus.textContent = 'Add a bag before continuing.';
    else if (!whatsappReady()) el.formStatus.textContent = 'The shop’s WhatsApp number has not been configured yet.';
    else if (!hasZone) el.formStatus.textContent = 'Choose pickup or a delivery area to calculate the charge.';
    else if (canSubmit) el.formStatus.textContent = 'Your details are ready. Continue to WhatsApp to review the order.';
    else el.formStatus.textContent = 'Please complete the required details to continue.';

    return canSubmit;
  }

  function makeOrder() {
    const subtotal = cartSubtotal();
    const zone = selectedZone();
    const pickupNote = el.location.value.trim();

    return {
      id: orderId(),
      items: state.cart.map((item) => ({ ...item })),
      subtotal,
      zone: state.zone,
      zoneLabel: zone.label,
      deliveryFee: state.deliveryFee,
      farePending: state.farePending,
      stockConfirmed: state.stockStatus !== 'error',
      customer: {
        name: el.name.value.trim(),
        phone: el.phone.value.trim(),
        location: state.zone === 'pickup'
          ? `${CONFIG.pickupAddress}${pickupNote ? ` — ${pickupNote}` : ''}`
          : pickupNote,
        notes: el.notes.value.trim()
      }
    };
  }

  function whatsappUrl(order) {
    const itemLines = order.items.map((item) =>
      `• ${item.quantity} × ${item.title} (${item.colour}) — ${money(item.price * item.quantity)}`
    ).join('\n');

    const message = [
      'Hello Kampala Carry, I would like to place an order:',
      '',
      `Order reference: ${order.id}`,
      'Items:',
      itemLines,
      '',
      `Subtotal: ${money(order.subtotal)}`,
      `Delivery / pickup: ${orderDeliveryText(order)}`,
      `${order.farePending ? 'Estimated total' : 'Total'}: ${orderTotalText(order)}`,
      `Delivery area: ${order.zoneLabel}`,
      '',
      'Customer details:',
      `Name: ${order.customer.name}`,
      `Phone: ${order.customer.phone}`,
      `Location: ${order.customer.location}`,
      `Notes: ${order.customer.notes || 'None'}`,
      ...(order.stockConfirmed ? [] : ['', 'Stock was not confirmed online. Please check availability.'])
    ].join('\n');

    return `https://wa.me/${CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;
  }

  function addReceiptItem(orderItem, fragment) {
    const row = document.createElement('div');
    row.className = 'cart-receipt__row';

    const details = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = orderItem.title;

    const meta = document.createElement('div');
    meta.className = 'cart-item__meta';
    meta.textContent = `${orderItem.colour} · Qty ${orderItem.quantity}`;
    details.append(title, meta);

    const price = document.createElement('span');
    price.textContent = money(orderItem.price * orderItem.quantity);

    row.append(details, price);
    fragment.append(row);
  }

  function renderReceipt(order, holdHours) {
    el.receiptHold.hidden = !holdHours;
    el.receiptHold.textContent = holdHours
      ? `We’re holding these bags for ${holdHours} hours while we confirm your order.`
      : '';
    el.receiptName.textContent = order.customer.name.split(/\s+/)[0] || order.customer.name;
    el.receiptOrderId.textContent = `ORDER ${order.id}`;
    el.receiptSubtotal.textContent = money(order.subtotal);
    el.receiptFee.textContent = orderDeliveryText(order);
    el.receiptTotal.textContent = orderTotalText(order);
    el.receiptTotalLabel.textContent = order.farePending ? 'Estimated total' : 'Total';
    el.receiptDeliveryLabel.textContent = order.zone === 'pickup' ? 'Collecting from' : 'Delivering to';
    el.receiptContact.textContent = `${order.customer.name} · ${order.customer.phone}`;
    el.receiptAddress.textContent = order.customer.location;
    el.receiptNotes.hidden = !order.customer.notes;
    el.receiptNotes.textContent = order.customer.notes ? `Note: ${order.customer.notes}` : '';
    el.receiptRetry.href = whatsappUrl(order);

    const fragment = document.createDocumentFragment();
    order.items.forEach((item) => addReceiptItem(item, fragment));
    el.receiptItems.replaceChildren(fragment);

    state.view = 'receipt';
    render();
    el.receiptHeading.focus({ preventScroll: true });
    el.drawer.scrollTop = 0;
  }

  async function sendOrderEmail(order) {
    if (!CONFIG.web3formsAccessKey) return;

    const items = order.items.map((item) =>
      `${item.quantity} × ${item.title} (${item.colour}) — ${money(item.price * item.quantity)}`
    ).join('\n');

    const response = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        access_key: CONFIG.web3formsAccessKey,
        subject: `New Kampala Carry order ${order.id}`,
        order_id: order.id,
        customer_name: order.customer.name,
        customer_phone: order.customer.phone,
        delivery_zone: order.zoneLabel,
        delivery_fee: orderDeliveryText(order),
        delivery_location: order.customer.location,
        delivery_notes: order.customer.notes || 'None',
        items,
        total: orderTotalText(order)
      })
    });

    if (!response.ok) throw new Error(`Order notification failed (${response.status}).`);
    const result = await response.json();
    if (!result.success) throw new Error(result.message || 'The order notification was not accepted.');
  }async function logOrderToSheet(order) {
    if (!CONFIG.apiUrl) return;

    const payload = {
      orderId: order.id,
      customerName: order.customer.name,
      customerPhone: order.customer.phone,
      deliveryZone:
        order.zone === 'pickup' ? 'pickup'
        : order.zone === 'central' ? 'inner'
        : order.zone === 'outer' ? 'outer'
        : 'other',
      deliveryAddress: order.customer.location,
      notes: order.customer.notes,
      items: order.items.map((item) => ({
        id: item.productId,
        name: item.title,
        color: item.colour,
        qty: item.quantity
      }))
    };

    const response = await fetch(CONFIG.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    if (!response.ok) throw new Error(`Sheet order log failed (${response.status})`);
  }

  // Resolves to { status: 'saved' | 'rejected' | 'unknown' } plus the server's details.
  async function recordOrder(order, replaces) {
    if (!CONFIG.apiUrl) return { status: 'saved' };

    const zones = { pickup: 'pickup', central: 'inner', outer: 'outer', confirm: 'other' };
    const payload = {
      orderId: order.id,
      replaces,
      customerName: order.customer.name,
      customerPhone: order.customer.phone,
      deliveryZone: zones[order.zone],
      deliveryAddress: order.customer.location,
      notes: order.customer.notes,
      items: order.items.map((item) => ({
        id: item.productId,
        name: item.title,
        color: item.colour,
        qty: item.quantity,
        price: item.price
      }))
    };

    try {
      const text = await fetchWithTimeout(CONFIG.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      }, CONFIG.orderLogTimeoutMs);
      const reply = JSON.parse(text);
      if (reply.ok === true) {
        return { status: 'saved', orderId: reply.orderId, holdHours: Number(reply.holdHours) || 0 };
      }
      if (reply.ok === false) {
        return { status: 'rejected', code: reply.code, message: String(reply.error || '') };
      }
    } catch (error) {
      console.error('Kampala Carry: the order reply could not be read.', error);
    }
    return { status: 'unknown' };
  }

  // Resolves to { error } if the order must not go ahead, otherwise { holdHours }.
  async function placeOrder(order) {
    const notConfirmed = 'We couldn’t confirm your order. Check your connection and tap “Continue to WhatsApp” again.';

    // An older Apps Script can't check stock itself, so check from the browser first.
    if (CONFIG.apiUrl && !state.serverChecksStock) {
      const fresh = await loadCatalogue();
      if (!fresh && !CONFIG.allowOrdersWithoutStock) return { error: notConfirmed };
      if (!fresh) order.stockConfirmed = false;
      const changes = fresh ? reconcileCart() : [];
      if (changes.length) return { error: `${changes.join(' ')} Please review your bag, then continue.` };
    }

    // Sending the same details again reuses the reference, so it isn't recorded twice.
    const signature = orderSignature(order);
    const earlier = pendingOrder();
    if (earlier?.signature === signature) order.id = earlier.id;
    const replaces = earlier && earlier.id !== order.id ? earlier.id : '';
    setPendingOrder({ id: order.id, signature });

    const reply = await recordOrder(order, replaces);

    if (reply.status === 'rejected') {
      setPendingOrder(reply.code === 'DUPLICATE' ? null : earlier);
      await loadCatalogue();
      const message = reply.message || 'The order wasn’t accepted. Please check your bag.';
      return { error: [message, ...reconcileCart()].join(' ') };
    }
    if (reply.status === 'unknown') {
      if (!CONFIG.allowOrdersWithoutStock) return { error: notConfirmed };
      order.stockConfirmed = false;
    }

    // The reference in WhatsApp must match the one in the sheet.
    if (reply.orderId) order.id = String(reply.orderId);
    setPendingOrder(null);
    return { holdHours: reply.holdHours };
  }

  const orderSignature = (order) => JSON.stringify([
    order.items.map((item) => [item.id, item.quantity, item.price]),
    order.zone,
    order.customer
  ]);

  // Opened during the click so pop-up blockers allow it; filled in after the stock check.
  function openHoldingTab() {
    const tab = window.open('', '_blank');
    if (!tab) return null;
    try {
      tab.opener = null;
      tab.document.title = 'Kampala Carry';
      tab.document.body.textContent = 'Checking stock, then opening WhatsApp. If nothing happens, go back to the Kampala Carry tab.';
    } catch (_) {}
    return tab;
  }

  async function submitOrder(event) {
    event.preventDefault();
    if (state.submitting || state.view !== 'active' || !validateCheckout()) return;

    const order = makeOrder(); // a snapshot, taken before any waiting
    const tab = openHoldingTab();
    state.submitting = true;
    state.cartNotice = '';
    render();

    let result;
    try {
      result = await placeOrder(order);
    } catch (error) {
      console.error('Kampala Carry: the order could not be prepared.', error);
      result = { error: 'Something went wrong. Please try again.' };
    }
    state.submitting = false;

    if (result.error) {
      tab?.close();
      state.cartNotice = result.error;
      state.view = state.cart.length ? 'active' : 'empty';
      render();
      if (state.drawerOpen) el.drawer.scrollTop = 0;
      else showToast(result.error);
      return;
    }
    completeOrder(order, result.holdHours, tab);
  }

  // Hand over to WhatsApp and empty the bag so it can't be ordered twice.
  function completeOrder(order, holdHours, tab) {
    const url = whatsappUrl(order);
    if (tab && !tab.closed) tab.location.replace(url);
    sendOrderEmail(order).catch((error) => {
      console.error('Kampala Carry: optional email notification failed.', error);
    });

    renderReceipt(order);
  }

  // Drawer and keyboard focus
  function openDrawer() {
    if (state.drawerOpen) return;

    state.returnFocusTo = document.activeElement;
    state.previousBodyOverflow = document.body.style.overflow;
    state.drawerOpen = true;

    el.drawer.classList.add('is-open');
    el.drawer.setAttribute('aria-hidden', 'false');
    el.drawer.inert = false;
    el.openCart.setAttribute('aria-expanded', 'true');
    el.cartBackdrop.hidden = false;
    document.body.style.overflow = 'hidden';
    el.closeCart.focus();
  }

  function closeDrawer(restoreFocus = true) {
    if (!state.drawerOpen) return;

    state.drawerOpen = false;
    el.drawer.classList.remove('is-open');
    el.drawer.setAttribute('aria-hidden', 'true');
    el.drawer.inert = true;
    el.openCart.setAttribute('aria-expanded', 'false');
    el.cartBackdrop.hidden = true;
    document.body.style.overflow = state.previousBodyOverflow;

    const previous = state.returnFocusTo;
    const canReturn = previous?.isConnected
      && !previous.closest('[hidden]')
      && !previous.disabled;

    if (restoreFocus) (canReturn ? previous : el.openCart).focus();
    state.returnFocusTo = null;
  }

  function trapDrawerTab(event) {
    if (!state.drawerOpen || event.key !== 'Tab') return;

    const selector = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const focusable = $$(selector, el.drawer).filter((node) => !node.hidden && !node.closest('[hidden]'));
    if (!focusable.length) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const index = focusable.indexOf(document.activeElement);

    if (index < 0) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && index === 0) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && index === focusable.length - 1) {
      event.preventDefault();
      first.focus();
    }
  }

  // Event binding
  function bindCatalogueEvents() {
    el.filters.forEach((button) => button.addEventListener('click', () => filterProducts(button)));

    el.catalogueRetry.addEventListener('click', loadCatalogue);

    el.productGrid.addEventListener('keydown', (event) => {
      if (!['Enter', ' '].includes(event.key) || !event.target.matches?.('.product-card__media')) return;
      event.preventDefault();
      openQuickView(event.target.closest('.product-card'));
    });

    el.productGrid.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const card = target?.closest('.product-card');
      if (!card) return;
    
      const swatch = target.closest('.product-card__swatch');
      if (swatch) return changeProductColour(card, swatch);
      if (target.closest('.product-card__media, .product-card__title')) return openQuickView(card);
      if (target.closest('.product-card__add-btn')) addToBag(card);
    });
    el.quickViewClose.addEventListener('click', closeQuickView);
    el.quickView.addEventListener('click', (event) => {
      if (event.target === el.quickView) closeQuickView();
    });
    el.quickView.addEventListener('close', () => { state.quickViewCard = null; });
    el.quickViewAdd.addEventListener('click', () => {
      const card = state.quickViewCard;
      if (!card) return;
      closeQuickView();
      addToBag(card);
    });
  }

  function bindNavigationEvents() {
    el.menuButton.addEventListener('click', () => setMenuOpen(!state.menuOpen));
    el.menuBackdrop.addEventListener('click', () => setMenuOpen(false));
    $$('.navbar__link', el.menu).forEach((link) => {
      link.addEventListener('click', () => {
        if (state.menuOpen) setMenuOpen(false, false);
      });
    });
    closeMenuOnDesktop();
  }

  // Leaving the receipt: the bag was already emptied when the order was sent.
  function resetShoppingBag() {
    state.cart = [];
    state.view = 'empty';
    state.zone = '';
    el.form.reset();
    updateZone();
    closeDrawer(false);
    el.openCart.focus();
  }

  function bindCartEvents() {
    el.openCart.addEventListener('click', () => {
      if (state.view !== 'receipt') state.view = state.cart.length ? 'active' : 'empty';
      render();
      openDrawer();
      if (!state.submitting) loadCatalogue();
    });

    el.closeCart.addEventListener('click', () => closeDrawer());
    el.cartBackdrop.addEventListener('click', () => closeDrawer());
    el.cartItems.addEventListener('click', updateCartItem);
    el.continueShopping.addEventListener('click', resetShoppingBag);

    $('#explore-collection-btn')?.addEventListener('click', (event) => {
      event.preventDefault();
      closeDrawer(false);
      el.productGrid.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // Keep two open tabs from overwriting each other's bag.
    window.addEventListener('storage', (event) => {
      if (event.key !== CONFIG.cartStorageKey || state.submitting) return;
      loadCart();
      reconcileCart();
      render();
    });

    // Stock may have changed while the tab was in the background.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !state.submitting) loadCatalogue();
    });

    el.form.addEventListener('submit', submitOrder);
    [el.name, el.phone, el.location, el.notes].forEach((input) => {
      input.addEventListener('input', validateCheckout);
    });

    el.zone.addEventListener('change', () => {
      const wasPickup = state.zone === 'pickup';
      state.zone = el.zone.value;
      if (wasPickup !== (state.zone === 'pickup')) el.location.value = '';
      updateZone();
    });
  }

  function bindKeyboardEvents() {
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && state.menuOpen) setMenuOpen(false);
      if (event.key === 'Escape' && state.drawerOpen) closeDrawer();
      trapDrawerTab(event);
    });
  }

  // Keep the cart, totals and checkout state in sync.
  function render() {
    const count = itemCount();
    const subtotal = cartSubtotal();

    el.cartCount.textContent = String(count);
    el.cartCount.hidden = count === 0;
    el.cartCount.setAttribute('aria-label', `${count} ${count === 1 ? 'item' : 'items'} in your bag`);
    el.openCart.setAttribute('aria-label', `Open shopping bag, ${count} ${count === 1 ? 'item' : 'items'}`);

    el.drawerSubtitle.hidden = count === 0;
    el.drawerItemCount.textContent = `${count} ${count === 1 ? 'ITEM' : 'ITEMS'}`;
    el.drawer.dataset.view = state.view;
    el.emptyView.hidden = state.view !== 'empty';
    el.activeView.hidden = state.view !== 'active';
    el.receiptView.hidden = state.view !== 'receipt';

    el.cartNotice.textContent = state.cartNotice;
    el.cartNotice.hidden = !state.cartNotice;

    renderCartItems();
    renderStockState();
    renderLastOrder();
    el.subtotal.textContent = money(subtotal);
    el.deliveryFee.textContent = deliveryLabel();
    el.total.textContent = count ? totalLabel(subtotal) : money(0);
    validateCheckout();
  }

  async function initialize() {
    checkPageElements();
    el.drawer.inert = true;
    el.drawer.setAttribute('aria-hidden', 'true');
    el.cartBackdrop.hidden = true;

    loadCart();
    setupContactLinks();
    setupProductImages();
    bindCatalogueEvents();
    bindNavigationEvents();
    bindCartEvents();
    bindKeyboardEvents();
    state.zone = el.zone.value;
    updateZone();
    loadCatalogue();

    if (!whatsappReady()) console.warn('Kampala Carry: configure the shop WhatsApp number before accepting orders.');
  }

  try {
    initialize();
  } catch (error) {
    console.error(error);
  }
})();
